import React, { useState, useEffect } from 'react';
import { Activity, Wallet, BarChart3, TrendingUp, TrendingDown, Cpu, Calculator, AlertCircle, Newspaper, BrainCircuit } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import ReactApexChart from 'react-apexcharts';
import './index.css';

// Chart Tooltip Component
const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass-panel" style={{ padding: '0.75rem', fontSize: '0.85rem', zIndex: 1000 }}>
        <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-secondary)' }}>{label}</p>
        <p style={{ color: 'var(--accent-nvda)', margin: 0 }}>Price: ${payload[0].value.toFixed(2)}</p>
      </div>
    );
  }
  return null;
};

// Setup initial empty state
const SYMBOLS = ['nvda', 'nvdx', 'nvdq', 'soxl', 'infq'];
const SYMBOL_LABELS = {
  nvda: 'NVIDIA Corp',
  nvdx: '2x Long NVDA',
  nvdq: '2x Inverse NVDA',
  soxl: '3x Bull Semi',
  infq: 'Invesco QQQ'
};

const initMarketData = SYMBOLS.reduce((acc, sym) => {
  acc[sym] = { price: 0, change: 0, changePercent: 0 };
  return acc;
}, {});

const initStats = { 'Loading': '...' };

function App() {
  // Live Data States
  const [marketData, setMarketData] = useState(initMarketData);
  const [chartData, setChartData] = useState([]);
  const [chartTf, setChartTf] = useState('5m');
  const [chartType, setChartType] = useState('line');
  const [loadingChart, setLoadingChart] = useState(false);
  const [newsData, setNewsData] = useState([]);
  const [statsData, setStatsData] = useState(initStats);
  const [nvdaRsi, setNvdaRsi] = useState(50);
  const [isLoading, setIsLoading] = useState(true);
  const [activeChartSymbol, setActiveChartSymbol] = useState('nvda');

  const [portfolio, setPortfolio] = useState({
    cash: 100000.00,
    positions: SYMBOLS.reduce((acc, sym) => {
      acc[sym] = { shares: 0, avgPrice: 0 };
      return acc;
    }, {})
  });

  const [activeTab, setActiveTab] = useState('predictions');

  // Trade Order State
  const [orderAsset, setOrderAsset] = useState('nvdx');
  const [orderQty, setOrderQty] = useState(10);

  // Fetch chart data for a given timeframe
  const fetchChart = async (tf, symbol = activeChartSymbol) => {
    setLoadingChart(true);
    try {
      const res = await fetch(`http://localhost:3001/api/chart?tf=${tf}&symbol=${symbol}`);
      if (res.ok) setChartData(await res.json());
    } catch (err) {
      console.error('Chart fetch failed', err);
    } finally {
      setLoadingChart(false);
    }
  };

  const handleTfChange = (tf) => {
    setChartTf(tf); // This will trigger the useEffect
  };

  // API Polling Effect
  useEffect(() => {
    const fetchQuotes = async () => {
      try {
        const res = await fetch('http://localhost:3001/api/quotes');
        if (res.ok) {
          const data = await res.json();
          setMarketData(prev => {
            const fresh = { ...prev };
            for (let sym of SYMBOLS) if (data[sym]) fresh[sym] = data[sym];
            return fresh;
          });
          setIsLoading(false);
        }
      } catch (err) {
        console.error("Failed to fetch quotes", err);
      }
    };

    const fetchAnalytics = async () => {
      try {
        const [newsRes, statsRes, rsiRes] = await Promise.all([
          fetch(`http://localhost:3001/api/news?symbol=${activeChartSymbol}`),
          fetch(`http://localhost:3001/api/stats?symbol=${activeChartSymbol}`),
          fetch(`http://localhost:3001/api/rsi?symbol=NVDA`)
        ]);

        if (newsRes.ok) setNewsData(await newsRes.json());
        if (statsRes.ok) setStatsData(await statsRes.json());
        if (rsiRes.ok) {
          const { rsi } = await rsiRes.json();
          setNvdaRsi(rsi);
        }
      } catch (err) {
        console.error("Failed to fetch analytics", err);
      }
    };

    // Initial Fetch
    fetchQuotes();
    fetchAnalytics();
    fetchChart(chartTf, activeChartSymbol);

    // Poll for live prices every 10 seconds
    const quoteInterval = setInterval(fetchQuotes, 10000);

    // Poll for chart/news every 60 seconds
    const analyticsInterval = setInterval(() => {
      fetchAnalytics();
      fetchChart(chartTf, activeChartSymbol);
    }, 60000);

    return () => {
      clearInterval(quoteInterval);
      clearInterval(analyticsInterval);
    };
  }, [activeChartSymbol, chartTf]);

  const totalEquity = portfolio.cash + SYMBOLS.reduce((acc, sym) => {
    return acc + (portfolio.positions[sym].shares * marketData[sym].price);
  }, 0);

  const estOrderCost = orderQty * marketData[orderAsset].price;

  const handleBuy = () => {
    if (estOrderCost <= 0) return;
    if (estOrderCost > portfolio.cash) return alert("Insufficient buying power");
    setPortfolio(prev => {
      const currShares = prev.positions[orderAsset].shares;
      const currAvg = prev.positions[orderAsset].avgPrice;
      const newShares = currShares + parseInt(orderQty);
      const newAvg = ((currShares * currAvg) + estOrderCost) / newShares;

      return {
        ...prev,
        cash: prev.cash - estOrderCost,
        positions: {
          ...prev.positions,
          [orderAsset]: { shares: newShares, avgPrice: newAvg }
        }
      };
    });
  };

  const handleSell = () => {
    if (orderQty > portfolio.positions[orderAsset].shares) return alert("Insufficient shares to sell!");
    const realizedValue = orderQty * marketData[orderAsset].price;
    setPortfolio(prev => ({
      ...prev,
      cash: prev.cash + realizedValue,
      positions: {
        ...prev.positions,
        [orderAsset]: {
          shares: prev.positions[orderAsset].shares - parseInt(orderQty),
          avgPrice: prev.positions[orderAsset].shares === parseInt(orderQty) ? 0 : prev.positions[orderAsset].avgPrice
        }
      }
    }));
  };

  const getPnL = (asset) => {
    const pos = portfolio.positions[asset];
    if (pos.shares === 0) return { val: 0, pct: 0 };
    const currentVal = pos.shares * marketData[asset].price;
    const costBasis = pos.shares * pos.avgPrice;
    const profit = currentVal - costBasis;
    const pct = costBasis > 0 ? (profit / costBasis) * 100 : 0;
    return { val: profit, pct: pct };
  };

  if (isLoading) {
    return (
      <div className="app-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p className="animate-pulse-glow" style={{ color: 'var(--accent-nvda)', fontFamily: 'Space Grotesk', fontSize: '1.5rem' }}>
          Connecting to live market data...
        </p>
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Header */}
      <header className="glass-panel" style={{ margin: '1rem 1.5rem', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent-nvda) 0%, #000 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Cpu size={24} color="#000" />
          </div>
          <div>
            <h1 style={{ fontSize: '1.4rem', margin: 0, textTransform: 'uppercase' }} className="text-nvda">NVIDIA Quant</h1>
            <p style={{ fontSize: '0.8rem', color: 'var(--accent-secondary)' }}>Live NVDA/NVDX Execution Engine</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '3rem', alignItems: 'center' }}>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>Buying Power</p>
            <p style={{ fontSize: '1.2rem', fontWeight: 600, fontFamily: 'Space Grotesk' }}>${portfolio.cash.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          </div>
          <div style={{ textAlign: 'right', paddingLeft: '2rem', borderLeft: '1px solid var(--border-subtle)' }}>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>Net Liq Equity</p>
            <p style={{ fontSize: '1.2rem', fontWeight: 600, fontFamily: 'Space Grotesk', color: totalEquity >= 100000 ? 'var(--trade-up)' : 'var(--trade-down)' }}>
              ${totalEquity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
        </div>
      </header>

      {/* Main Grid */}
      <div className="main-grid">
        {/* Left Column - Main Content */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', overflow: 'hidden' }}>

          {/* Ticker / Price Ribbon */}
          <section className="animate-slide-up" style={{ display: 'flex', gap: '1rem', overflowX: 'auto', paddingBottom: '0.5rem', scrollbarWidth: 'none' }}>
            {SYMBOLS.map(sym => (
              <div
                key={sym}
                onClick={() => setActiveChartSymbol(sym)}
                className="glass-panel"
                style={{
                  flex: '1 0 160px',
                  padding: '1rem',
                  cursor: 'pointer',
                  border: activeChartSymbol === sym ? '1px solid var(--accent-nvda)' : '1px solid var(--border-subtle)',
                  background: activeChartSymbol === sym ? 'rgba(118, 185, 0, 0.05)' : 'rgba(255,255,255,0.02)',
                  transition: 'var(--transition-fast)'
                }}
              >
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.25rem', whiteSpace: 'nowrap' }}>
                  <Activity size={12} className={activeChartSymbol === sym ? 'text-nvda' : 'text-secondary'} /> {sym.toUpperCase()}
                  <span style={{ fontSize: '0.65rem' }}>({SYMBOL_LABELS[sym]})</span>
                </p>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                  <h3 style={{ fontSize: '1.4rem', margin: 0, fontFamily: 'Space Grotesk' }} className={marketData[sym].change >= 0 ? 'profit' : 'loss'}>
                    ${marketData[sym].price.toFixed(2)}
                  </h3>
                  <span className={`profit`} style={{ display: 'flex', alignItems: 'center', gap: '0.1rem', fontWeight: 600, fontSize: '0.85rem' }}>
                    <span className={marketData[sym].change >= 0 ? 'profit' : 'loss'}> {marketData[sym].change > 0 ? '+' : ''}{marketData[sym].changePercent.toFixed(2)}%</span>
                  </span>
                </div>
              </div>
            ))}
          </section>

          {/* Chart Area */}
          <section className="glass-panel-elevated animate-slide-up" style={{ animationDelay: '0.1s', flex: 1, minHeight: '380px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, fontSize: '1.1rem' }}>
                <BarChart3 size={18} className="text-nvda" />
                {activeChartSymbol.toUpperCase()} Chart
              </h3>
              {/* Chart Controls: Chart Type & Timeframe */}
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: '0.25rem', background: 'var(--bg-base)', padding: '0.2rem', borderRadius: 'var(--radius-sm)' }}>
                  {['line', 'candle'].map(type => (
                    <button
                      key={type}
                      onClick={() => setChartType(type)}
                      style={{
                        padding: '0.3rem 0.7rem',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        textTransform: 'capitalize',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        transition: 'var(--transition-fast)',
                        background: chartType === type ? 'var(--accent-secondary)' : 'transparent',
                        color: chartType === type ? '#000' : 'var(--text-secondary)',
                      }}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '0.25rem', background: 'var(--bg-base)', padding: '0.2rem', borderRadius: 'var(--radius-sm)' }}>
                  {['1m', '5m', '15m', '1h', '4h', '1d', '1mo'].map(tf => (
                    <button
                      key={tf}
                      onClick={() => handleTfChange(tf)}
                      style={{
                        padding: '0.3rem 0.7rem',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        fontFamily: 'Space Grotesk',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        transition: 'var(--transition-fast)',
                        background: chartTf === tf ? 'var(--accent-nvda)' : 'transparent',
                        color: chartTf === tf ? '#000' : 'var(--text-secondary)',
                      }}
                    >
                      {tf.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ flex: 1, padding: '1rem', position: 'relative' }}>
              {loadingChart && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(10,12,16,0.6)', zIndex: 10, borderRadius: 'var(--radius-md)' }}>
                  <p className="animate-pulse-glow" style={{ color: 'var(--accent-nvda)', fontFamily: 'Space Grotesk' }}>Loading chart...</p>
                </div>
              )}
              {chartData.length > 0 ? (
                chartType === 'line' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={12} tickMargin={10} minTickGap={30} />
                      <YAxis yAxisId="left" stroke="var(--text-muted)" fontSize={12} domain={['dataMin', 'dataMax']} tickFormatter={(v) => `$${v.toFixed(0)}`} />
                      <Tooltip content={<CustomTooltip />} />
                      <Line yAxisId="left" type="monotone" dataKey="price" stroke="var(--accent-nvda)" strokeWidth={2} dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ width: '100%', height: '100%', marginLeft: '-15px' }}>
                    <ReactApexChart
                      type="candlestick"
                      height="100%"
                      options={{
                        chart: { background: 'transparent', toolbar: { show: false }, animations: { enabled: false } },
                        theme: { mode: 'dark' },
                        grid: { borderColor: 'rgba(255,255,255,0.05)', strokeDashArray: 3, xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
                        xaxis: { type: 'category', labels: { style: { colors: 'var(--text-muted)', fontSize: '11px' } }, tickAmount: 6, tooltip: { enabled: false } },
                        yaxis: { labels: { style: { colors: 'var(--text-muted)', fontSize: '11px' }, formatter: (v) => `$${v.toFixed(0)}` }, tooltip: { enabled: true } },
                        plotOptions: { candlestick: { colors: { upward: '#76b900', downward: '#ff4444' } } }
                      }}
                      series={[{
                        data: chartData.map(d => ({
                          x: d.time,
                          y: [d.open, d.high, d.low, d.close]
                        }))
                      }]}
                    />
                  </div>
                )
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
                  Loading Chart Data...
                </div>
              )}
            </div>
          </section>

          {/* Advanced Analytics Tabs */}
          <section className="glass-panel animate-slide-up" style={{ animationDelay: '0.2s', minHeight: '300px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)' }}>
              {[
                { id: 'tradeplan', label: 'Trade Plan (Mon Open)', icon: BrainCircuit },
                { id: 'calculator', label: 'Position Calculator', icon: Calculator },
                { id: 'news', label: 'Live Market News', icon: Newspaper },
                { id: 'stats', label: 'Live Analytics', icon: Activity }
              ].map(tab => (
                <div
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    flex: 1, textAlign: 'center', padding: '1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                    borderBottom: activeTab === tab.id ? '2px solid var(--accent-nvda)' : '2px solid transparent',
                    color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                    background: activeTab === tab.id ? 'rgba(255,255,255,0.02)' : 'transparent',
                    transition: 'var(--transition-fast)'
                  }}
                >
                  <tab.icon size={16} />
                  <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{tab.label}</span>
                </div>
              ))}
            </div>

            <div style={{ padding: '1.5rem', flex: 1, overflowY: 'auto', maxHeight: '350px' }}>

              {/* Trade Plan Tab */}
              {activeTab === 'tradeplan' && (
                <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                  {/* Status Blocks */}
                  <div style={{ display: 'flex', gap: '1rem' }}>
                    <div className="glass-panel" style={{ flex: 1, padding: '1rem', borderLeft: '3px solid var(--accent-nvda)' }}>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Current NVDA RSI (14D)</p>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                        <h3 style={{ margin: 0, fontSize: '1.5rem', fontFamily: 'Space Grotesk', color: nvdaRsi < 30 ? 'var(--trade-up)' : 'var(--text-primary)' }}>
                          {nvdaRsi.toFixed(1)}
                        </h3>
                        {nvdaRsi < 30 && <span className="profit" style={{ fontSize: '0.8rem', fontWeight: 600 }}>OVERSOLD (Rubber Band Tight)</span>}
                      </div>
                    </div>
                    <div className="glass-panel" style={{ flex: 1, padding: '1rem', borderLeft: '3px solid var(--accent-secondary)' }}>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>NVDA Current Price</p>
                      <h3 style={{ margin: 0, fontSize: '1.5rem', fontFamily: 'Space Grotesk' }}>
                        ${marketData.nvda.price.toFixed(2)}
                      </h3>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Watch level: $170 - $172</p>
                    </div>
                  </div>

                  {/* Algorithmic Rules */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

                    {/* Rule 1: NVDQ Exit */}
                    <div style={{ background: 'rgba(255, 68, 68, 0.05)', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255, 68, 68, 0.2)' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: '#ff4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <AlertCircle size={16} /> 1. NVDQ Exit Strategy
                      </h4>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                        If holding NVDQ for the dip, watch for a spike at the Monday open.
                        <strong> If NVDA hits $170–$172</strong>, that is likely the bottom. Consider selling NVDQ there to lock in the inverse gains.
                      </p>
                    </div>

                    {/* Rule 2: Bounce Play */}
                    <div style={{ background: 'rgba(118, 185, 0, 0.05)', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(118, 185, 0, 0.2)' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--accent-nvda)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <TrendingUp size={16} /> 2. The "Bounce" Play
                      </h4>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                        Because the RSI is currently <strong>{nvdaRsi.toFixed(1)}</strong> (near/under 30 means stretched tight), professional traders often start buying <strong>SOXL</strong> or <strong>NVDX</strong>, betting on a 2-3 day recovery bounce.
                      </p>
                    </div>

                    {/* Rule 3: Support Level */}
                    <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '1rem', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Activity size={16} /> 3. Watch the $176 Level
                      </h4>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                        Friday’s low was $176.38. If NVDA opens Monday below that and stays there, the dip is getting deeper. <strong>If it touches $176 and bounces</strong>, the "buy the dip" crowd is back.
                      </p>
                    </div>

                  </div>
                </div>
              )}

              {/* Calculator Tab */}
              {activeTab === 'calculator' && (
                <div className="animate-slide-up" style={{ display: 'flex', gap: '1.5rem' }}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>{activeChartSymbol.toUpperCase()} Exit Target</label>
                      <input type="number" className="input-field" defaultValue={(marketData[activeChartSymbol].price * 1.05).toFixed(2)} />
                    </div>
                    <div style={{ padding: '1rem', background: 'rgba(0,0,0,0.3)', borderRadius: 'var(--radius-sm)' }}>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Implied Move (%)</p>
                      <p className="profit" style={{ fontSize: '1.2rem', fontFamily: 'Space Grotesk' }}>+5.00%</p>
                    </div>
                  </div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--accent-secondary)', marginBottom: '0.5rem' }}>Hypothetical Purchase Amount ($)</label>
                      <input type="number" className="input-field" defaultValue="10000" />
                    </div>
                    <div style={{ padding: '1rem', background: 'rgba(0,210,255,0.05)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(0,210,255,0.2)' }}>
                      <p style={{ fontSize: '0.85rem', color: 'var(--accent-secondary)', marginBottom: '0.5rem' }}>Projected 2x Return</p>
                      <p style={{ fontSize: '1.2rem', fontFamily: 'Space Grotesk', color: 'var(--accent-secondary)', fontWeight: 600 }}>+$1,000.00 (+10.00%)</p>
                    </div>
                  </div>
                </div>
              )}

              {/* News Tab */}
              {activeTab === 'news' && (
                <div className="animate-slide-up" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {newsData.length > 0 ? newsData.map(news => (
                    <div key={news.id} style={{ display: 'flex', gap: '1rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border-subtle)' }}>
                      <div style={{ width: '60px', fontSize: '0.75rem', color: 'var(--text-muted)', paddingTop: '0.2rem' }}>{news.time}</div>
                      <div style={{ flex: 1 }}>
                        <a href={news.link} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
                          <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '0.9rem', color: 'var(--text-primary)', cursor: 'pointer' }}>{news.headline}</h4>
                        </a>
                        <span style={{
                          fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: '4px', textTransform: 'uppercase',
                          background: news.impact === 'bullish' ? 'var(--trade-up-glow)' : news.impact === 'bearish' ? 'var(--trade-down-glow)' : 'rgba(255,255,255,0.05)',
                          color: news.impact === 'bullish' ? 'var(--trade-up)' : news.impact === 'bearish' ? 'var(--trade-down)' : 'var(--text-secondary)'
                        }}>
                          {news.impact}
                        </span>
                      </div>
                    </div>
                  )) : (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>Loading Yahoo Finance News...</div>
                  )}
                </div>
              )}

              {/* Stats Tab */}
              {activeTab === 'stats' && (
                <div className="animate-slide-up" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  {Object.entries(statsData).map(([k, v]) => (
                    <div key={k} style={{ padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', textTransform: 'capitalize' }}>{k.replace(/([A-Z])/g, ' $1').trim()}</span>
                      <span style={{ fontFamily: 'Space Grotesk', fontWeight: 600 }}>{v}</span>
                    </div>
                  ))}
                </div>
              )}

            </div>
          </section>
        </div>

        {/* Right Column - Trading & Portfolio */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '350px' }}>

          {/* Order Entry */}
          <section className="glass-panel-elevated animate-slide-up" style={{ animationDelay: '0.3s', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1.5rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Wallet size={18} className="text-nvda" />
              Order Execution
            </h3>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.5rem', background: 'var(--bg-base)', padding: '0.25rem', borderRadius: 'var(--radius-sm)' }}>
              {SYMBOLS.map(sym => (
                <button
                  key={sym}
                  className="btn"
                  style={{ flex: 1, minWidth: '30%', padding: '0.5rem', background: orderAsset === sym ? 'var(--accent-nvda)' : 'transparent', color: orderAsset === sym ? '#000' : 'var(--text-secondary)', fontSize: '0.8rem' }}
                  onClick={() => setOrderAsset(sym)}
                >
                  {sym.toUpperCase()}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Order Type</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn btn-secondary" style={{ flex: 1, borderColor: 'var(--accent-nvda)' }}>Market</button>
                  <button className="btn btn-secondary" style={{ flex: 1 }}>Limit</button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Quantity (Shares)</label>
                <input
                  type="number"
                  className="input-field"
                  value={orderQty}
                  onChange={(e) => setOrderQty(Math.max(1, e.target.value))}
                  min="1"
                />
              </div>

              <div style={{ padding: '1rem', background: 'rgba(0,0,0,0.3)', borderRadius: 'var(--radius-sm)', marginTop: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Market Price</span>
                  <span style={{ fontFamily: 'Space Grotesk' }}>${marketData[orderAsset].price.toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Est. Total Cost</span>
                  <span style={{ fontFamily: 'Space Grotesk', fontWeight: 600 }}>${estOrderCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <button className="btn btn-buy glow-up" style={{ flex: 1, padding: '1rem' }} onClick={handleBuy}>
                  BUY
                </button>
                <button className="btn btn-sell glow-down" style={{ flex: 1, padding: '1rem' }} onClick={handleSell} disabled={portfolio.positions[orderAsset].shares < orderQty}>
                  SELL
                </button>
              </div>
            </div>
          </section>

          {/* Portfolio Summary */}
          <section className="glass-panel animate-slide-up" style={{ animationDelay: '0.4s', padding: '1.5rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ margin: '0 0 1.5rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Wallet size={18} className="text-secondary" />
              Active Positions
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', flex: 1, overflowY: 'auto' }}>
              {SYMBOLS.map(asset => {
                const pos = portfolio.positions[asset];
                const pnl = getPnL(asset);
                const isProfit = pnl.val >= 0;

                if (pos.shares === 0) return null;

                return (
                  <div key={asset} style={{ padding: '1rem', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', background: 'rgba(255,255,255,0.02)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ fontWeight: 600, textTransform: 'uppercase', color: 'var(--accent-nvda)' }}>
                        {asset}
                      </span>
                      <span className={isProfit ? 'profit' : 'loss'} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontFamily: 'Space Grotesk' }}>
                        {isProfit ? '+' : '-'}${Math.abs(pnl.val).toFixed(2)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      <span>{pos.shares} Shares @ ${pos.avgPrice.toFixed(2)}</span>
                      <span>Val: ${(pos.shares * marketData[asset].price).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', textAlign: 'right', color: isProfit ? 'var(--trade-up)' : 'var(--trade-down)' }}>
                      {isProfit ? '+' : ''}{pnl.pct.toFixed(2)}%
                    </div>
                  </div>
                );
              })}

              {Object.values(portfolio.positions).every(p => p.shares === 0) && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)', height: '100%' }}>
                  No active positions
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default App;
