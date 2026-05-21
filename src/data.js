// Mock Data & Simulation Engine for NVDA/NVDX Terminal

// Base Initial Prices
let currentNVDA = 142.50;
let currentNVDX = 68.20;

const historySize = 60; // Keep last 60 data points for charting
export const priceHistory = [];

// Initialize historical data to make chart look populated
let histNVDA = 140.00;
let histNVDX = 65.50;
for (let i = historySize; i > 0; i--) {
    const time = new Date(Date.now() - i * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    priceHistory.push({
        time,
        nvda: parseFloat(histNVDA.toFixed(2)),
        nvdx: parseFloat(histNVDX.toFixed(2))
    });

    // Random walk
    const move = (Math.random() - 0.48) * 0.5; // slight upward bias
    histNVDA += move;
    histNVDX += move * 2.05; // ~2x leverage with slight drag
}

export const generateMarketTick = () => {
    // NVDA volatility model
    const volatility = 0.0015; // 0.15% max move per tick
    const changePercent = (Math.random() - 0.49) * volatility; // slight upward bias
    const nvdaChange = currentNVDA * changePercent;

    currentNVDA = currentNVDA + nvdaChange;

    // NVDX is 2x Daily Target
    // We simulate 2x movement of the underlying NVDA change percentage, plus minor tracking error
    const trackingError = (Math.random() - 0.5) * 0.0002;
    const nvdxChangePercent = (changePercent * 2) + trackingError;
    const nvdxChange = currentNVDX * nvdxChangePercent;

    currentNVDX = currentNVDX + nvdxChange;

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    // Manage history array
    if (priceHistory.length >= historySize) {
        priceHistory.shift();
    }

    const newDataPoint = {
        time,
        nvda: parseFloat(currentNVDA.toFixed(2)),
        nvdx: parseFloat(currentNVDX.toFixed(2))
    };

    priceHistory.push(newDataPoint);

    return {
        nvda: newDataPoint.nvda,
        nvdx: newDataPoint.nvdx,
        nvdaChange: nvdaChange >= 0 ? '+' : '',
        nvdaChangePct: (changePercent * 100).toFixed(3),
        nvdxChange: nvdxChange >= 0 ? '+' : '',
        nvdxChangePct: (nvdxChangePercent * 100).toFixed(3),
        history: [...priceHistory]
    };
};

export const simulatedNews = [
    { id: 1, time: '10:45 AM', headline: 'NVIDIA CEO Announces Next-Gen Blackwell Architecture Delivery Timeline', impact: 'bullish' },
    { id: 2, time: '10:12 AM', headline: 'Semiconductor ETF Sees Record Weekly Inflows Driven by AI Demand', impact: 'bullish' },
    { id: 3, time: '09:30 AM', headline: 'Global Supply Chain Constraints Easing for Advanced Packaging', impact: 'neutral' },
    { id: 4, time: 'Yesterday', headline: 'Analyst Upgrades NVDA Price Target to $165 on Data Center Growth', impact: 'bullish' },
    { id: 5, time: 'Yesterday', headline: 'Tech Sector Faces Minor Pullback Amid Broader Market Rotation', impact: 'bearish' }
];

export const getPredictions = (currentPrice) => {
    const rsi = Math.floor(Math.random() * (75 - 45 + 1)) + 45; // Simulated RSI
    const momentum = rsi > 60 ? 'Strong Bullish' : rsi < 50 ? 'Bearish' : 'Neutral';

    // AI Simulated Targets
    return {
        shortTermTarget: parseFloat((currentPrice * 1.015).toFixed(2)), // +1.5%
        endOfDayTarget: parseFloat((currentPrice * 1.03).toFixed(2)),   // +3.0%
        momentumScore: rsi,
        signal: momentum,
        confidence: Math.floor(Math.random() * 20) + 75 // 75-95%
    };
};

export const getAdvancedStats = () => {
    return {
        betaNVDX: '1.98',
        impliedVol: '48.5%',
        avgTrueRange: '$3.45',
        correlation: '0.99',
        shortInterest: '2.1%'
    };
};
