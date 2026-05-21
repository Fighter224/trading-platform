import express from 'express';
import cors from 'cors';
import YahooFinance from 'yahoo-finance2';
import { RSI } from 'technicalindicators';

// v3: Must instantiate before use
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// Helper: format large numbers
function fmt(val) {
    if (!val) return 'N/A';
    if (typeof val === 'number') {
        if (val >= 1e12) return (val / 1e12).toFixed(2) + 'T';
        if (val >= 1e9) return (val / 1e9).toFixed(2) + 'B';
        if (val >= 1e6) return (val / 1e6).toFixed(2) + 'M';
        return val.toLocaleString();
    }
    return String(val);
}

// ── QUOTES ──────────────────────────────────────────────────────────────────
// GET /api/quotes  →  { nvda: {...}, nvdx: {...}, nvdq: {...}, soxl: {...}, infq: {...} }
app.get('/api/quotes', async (req, res) => {
    try {
        const symbols = ['NVDA', 'NVDX', 'NVDQ', 'SOXL', 'INFQ'];
        const quotesData = await Promise.all(
            symbols.map(s => yahooFinance.quote(s).catch(e => null))
        );

        const result = {};
        quotesData.forEach((q, i) => {
            if (!q) return;
            const sym = symbols[i].toLowerCase();
            result[sym] = {
                price: q.regularMarketPrice,
                change: q.regularMarketChange,
                changePercent: q.regularMarketChangePercent,
                volume: q.regularMarketVolume,
                dayHigh: q.regularMarketDayHigh,
                dayLow: q.regularMarketDayLow,
                fiftyTwoHigh: q.fiftyTwoWeekHigh,
                fiftyTwoLow: q.fiftyTwoWeekLow,
                marketState: q.marketState,
            };
        });

        res.json(result);
    } catch (error) {
        console.error('Error fetching quotes:', error.message);
        res.status(500).json({ error: 'Failed to fetch quotes' });
    }
});

// ── CHART ────────────────────────────────────────────────────────────────────
// Timeframe map: tf → { period1 (ms ago), interval, labelFn }
const TF_CONFIG = {
    '1m': { msAgo: 2 * 60 * 60 * 1000, interval: '1m', label: (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) },
    '5m': { msAgo: 8 * 60 * 60 * 1000, interval: '5m', label: (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
    '15m': { msAgo: 24 * 60 * 60 * 1000, interval: '15m', label: (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
    '1h': { msAgo: 5 * 24 * 60 * 60 * 1000, interval: '60m', label: (d) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) },
    '4h': { msAgo: 14 * 24 * 60 * 60 * 1000, interval: '60m', label: (d) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit' }) },
    '1d': { msAgo: 60 * 24 * 60 * 60 * 1000, interval: '1d', label: (d) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' }) },
    '1mo': { msAgo: 365 * 24 * 60 * 60 * 1000, interval: '1mo', label: (d) => new Date(d).toLocaleDateString([], { year: 'numeric', month: 'short' }) },
};

// GET /api/chart?tf=5m&symbol=NVDA  →  [{ time, price }, ...]
app.get('/api/chart', async (req, res) => {
    try {
        const symbol = req.query.symbol ? req.query.symbol.toUpperCase() : 'NVDA';
        const tf = TF_CONFIG[req.query.tf] ? req.query.tf : '5m';
        const cfg = TF_CONFIG[tf];
        const period1 = new Date(Date.now() - cfg.msAgo);
        const queryOptions = { period1, interval: cfg.interval };

        const data = await yahooFinance.chart(symbol, queryOptions);
        const result = [];

        for (const q of data.quotes) {
            if (!q.close) continue;
            const t = cfg.label(q.date);
            result.push({
                time: t,
                price: parseFloat(q.close.toFixed(2)),
                open: parseFloat((q.open || q.close).toFixed(2)),
                high: parseFloat((q.high || q.close).toFixed(2)),
                low: parseFloat((q.low || q.close).toFixed(2)),
                close: parseFloat(q.close.toFixed(2))
            });
        }

        res.json(result);
    } catch (error) {
        console.error('Error fetching chart:', error.message);
        res.status(500).json({ error: 'Failed to fetch chart data' });
    }
});

// ── NEWS ─────────────────────────────────────────────────────────────────────
// GET /api/news?symbol=NVDA  →  [{ id, time, headline, impact, link }, ...]
app.get('/api/news', async (req, res) => {
    try {
        const symbol = req.query.symbol ? req.query.symbol.toUpperCase() : 'NVDA';
        const result = await yahooFinance.search(`${symbol} stock`);
        const articles = (result.news || []).slice(0, 8);

        const formatted = articles.map((item, i) => {
            const title = item.title || '';
            const bullishWords = ['buy', 'surge', 'gain', 'up', 'beat', 'record', 'strong', 'upgrade', 'rally', 'bull'];
            const bearishWords = ['sell', 'drop', 'fall', 'down', 'miss', 'weak', 'downgrade', 'loss', 'cut', 'bear'];
            const lc = title.toLowerCase();
            const isBullish = bullishWords.some(w => lc.includes(w));
            const isBearish = bearishWords.some(w => lc.includes(w));

            return {
                id: i,
                time: new Date((item.providerPublishTime || Date.now() / 1000) * 1000)
                    .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                headline: title,
                impact: isBullish ? 'bullish' : isBearish ? 'bearish' : 'neutral',
                link: item.link || '#',
            };
        });

        res.json(formatted);
    } catch (error) {
        console.error('Error fetching news:', error.message);
        res.status(500).json({ error: 'Failed to fetch news' });
    }
});

// ── STATS ─────────────────────────────────────────────────────────────────────
// GET /api/stats?symbol=NVDA  →  { beta, volume, 52wk range, market cap, etc. }
app.get('/api/stats', async (req, res) => {
    try {
        const symbol = req.query.symbol ? req.query.symbol.toUpperCase() : 'NVDA';
        const data = await yahooFinance.quote(symbol);

        res.json({
            [`${symbol} Beta`]: data.beta?.toFixed(2) || 'N/A',
            [`${symbol} Mkt Cap`]: fmt(data.marketCap),
            [`${symbol} Price`]: data.regularMarketPrice?.toFixed(2) || 'N/A',
            [`${symbol} 52W High`]: data.fiftyTwoWeekHigh?.toFixed(2) || 'N/A',
            [`${symbol} 52W Low`]: data.fiftyTwoWeekLow?.toFixed(2) || 'N/A',
            [`${symbol} Volume`]: fmt(data.regularMarketVolume),
            [`${symbol} Avg Vol (3m)`]: fmt(data.averageDailyVolume3Month),
            'Market State': data.marketState || 'N/A',
        });
    } catch (error) {
        console.error('Error fetching stats:', error.message);
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
});

// ── RSI ─────────────────────────────────────────────────────────────────────
// GET /api/rsi?symbol=NVDA  →  { rsi: 27.5 }
app.get('/api/rsi', async (req, res) => {
    try {
        const symbol = req.query.symbol ? req.query.symbol.toUpperCase() : 'NVDA';
        const period1 = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000); // last 60 days
        const data = await yahooFinance.chart(symbol, { period1, interval: '1d' });

        const closes = data.quotes.map(q => q.close).filter(c => c != null);

        if (closes.length < 15) {
            return res.json({ rsi: 50 }); // fallback
        }

        const rsiInput = { values: closes, period: 14 };
        const result = RSI.calculate(rsiInput);

        res.json({ rsi: result[result.length - 1] });
    } catch (error) {
        console.error('Error fetching RSI:', error.message);
        res.status(500).json({ error: 'Failed to calc RSI' });
    }
});

app.listen(PORT, () => {
    console.log(`✅  Backend API running on http://localhost:${PORT}`);
});
