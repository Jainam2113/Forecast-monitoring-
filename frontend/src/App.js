import React, { useState, useCallback, useEffect } from 'react';
import {
  ResponsiveContainer, ComposedChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { format, parseISO, differenceInHours } from 'date-fns';
import { Wind, AlertCircle, RefreshCw, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import './App.css';

const API_BASE = process.env.REACT_APP_API_URL || '';

// ── Tooltip ───────────────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const actual   = payload.find(p => p.dataKey === 'actual');
  const forecast = payload.find(p => p.dataKey === 'forecast');
  const err = actual?.value != null && forecast?.value != null
    ? actual.value - forecast.value : null;
  return (
    <div className="custom-tooltip">
      <p className="tooltip-time">{payload[0]?.payload?.timeLabel}</p>
      {actual?.value != null && (
        <div className="tooltip-row">
          <span className="dot dot--actual" />
          Actual: <strong>{actual.value.toLocaleString()} MW</strong>
        </div>
      )}
      {forecast?.value != null && (
        <div className="tooltip-row">
          <span className="dot dot--forecast" />
          Forecast: <strong>{forecast.value.toLocaleString()} MW</strong>
        </div>
      )}
      {err != null && (
        <div className={`tooltip-error ${err > 0 ? 'pos' : err < 0 ? 'neg' : ''}`}>
          Error: {err > 0 ? '+' : ''}{err.toLocaleString()} MW
        </div>
      )}
    </div>
  );
};

// ── Stat Card ─────────────────────────────────────────────────────────────────
const StatCard = ({ label, value, unit, Icon, color }) => (
  <div className={`stat-card stat-card--${color}`}>
    <div className="stat-card__header"><Icon size={14} /><span>{label}</span></div>
    <div className="stat-card__value">
      <span className="stat-num">{value ?? '—'}</span>
      {value != null && <span className="stat-unit"> {unit}</span>}
    </div>
  </div>
);

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [startTime,    setStartTime]    = useState(new Date('2024-01-15T00:00:00Z'));
  const [endTime,      setEndTime]      = useState(new Date('2024-01-16T00:00:00Z'));
  const [horizonHours, setHorizonHours] = useState(4);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);
  const [chartData,    setChartData]    = useState([]);
  const [stats,        setStats]        = useState(null);
  const [hasLoaded,    setHasLoaded]    = useState(false);

  const fetchData = useCallback(async () => {
    if (!startTime || !endTime) return;
    if (startTime >= endTime) { setError('Start time must be before end time.'); return; }
    if (differenceInHours(endTime, startTime) > 72) { setError('Max range is 72 hours.'); return; }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        startTime: startTime.toISOString(),
        endTime:   endTime.toISOString(),
        horizonHours,
      });
      const res = await fetch(`${API_BASE}/api/combined?${params}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const { actuals, forecasts } = await res.json();

      // Merge into chart data by startTime key
      const map = new Map();
      for (const a of actuals) {
        const lbl = format(parseISO(a.startTime), 'HH:mm dd/MM');
        map.set(a.startTime, { time: a.startTime, timeLabel: lbl, actual: a.generation });
      }
      for (const f of forecasts) {
        const lbl = format(parseISO(f.startTime), 'HH:mm dd/MM');
        const row = map.get(f.startTime) ?? { time: f.startTime, timeLabel: lbl };
        row.forecast    = f.generation;
        row.publishTime = f.publishTime;
        map.set(f.startTime, row);
      }

      const merged = [...map.values()].sort((a, b) => a.time.localeCompare(b.time));
      setChartData(merged);

      // Compute stats
      const errs = merged
        .filter(d => d.actual != null && d.forecast != null)
        .map(d => d.actual - d.forecast);

      if (errs.length) {
        const mae  = errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length;
        const rmse = Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
        const bias = errs.reduce((s, e) => s + e, 0) / errs.length;
        const actVals = merged.filter(d => d.actual != null).map(d => d.actual);
        setStats({
          mae:      Math.round(mae),
          rmse:     Math.round(rmse),
          bias:     Math.round(bias),
          maxActual: Math.round(Math.max(...actVals)),
          minActual: Math.round(Math.min(...actVals)),
          avgActual: Math.round(actVals.reduce((s, v) => s + v, 0) / actVals.length),
          dataPoints:    merged.length,
          matchedPoints: errs.length,
        });
      } else setStats(null);

      setHasLoaded(true);
    } catch (err) {
      setError(err.message || 'Failed to fetch data.');
    } finally {
      setLoading(false);
    }
  }, [startTime, endTime, horizonHours]);

  useEffect(() => { fetchData(); }, []); // eslint-disable-line

  // Y-axis domain with padding
  let yDomain = ['auto', 'auto'];
  if (chartData.length) {
    const vals = chartData.flatMap(d => [d.actual, d.forecast].filter(v => v != null));
    if (vals.length) {
      const pad = (Math.max(...vals) - Math.min(...vals)) * 0.1;
      yDomain = [Math.floor(Math.min(...vals) - pad), Math.ceil(Math.max(...vals) + pad)];
    }
  }

  return (
    <div className="app">
      {/* Header */}
      <header className="app-header">
        <div className="header-brand">
          <Wind size={24} />
          <h1>WindWatch</h1>
        </div>
        <p className="header-sub">UK Wind Power Forecast Accuracy · Elexon BMRS API</p>
      </header>

      <main className="app-main">
        {/* Controls */}
        <section className="controls-panel">
          <div className="control-group">
            <label>Start Time (UTC)</label>
            <DatePicker
              selected={startTime}
              onChange={setStartTime}
              showTimeSelect
              timeIntervals={30}
              dateFormat="dd/MM/yyyy HH:mm"
              minDate={new Date('2024-01-01')}
              maxDate={new Date('2024-01-31')}
              className="date-input"
            />
          </div>

          <div className="control-group">
            <label>End Time (UTC)</label>
            <DatePicker
              selected={endTime}
              onChange={setEndTime}
              showTimeSelect
              timeIntervals={30}
              dateFormat="dd/MM/yyyy HH:mm"
              minDate={new Date('2024-01-01')}
              maxDate={new Date('2024-01-31')}
              className="date-input"
            />
          </div>

          <div className="control-group">
            <label>Forecast Horizon: <strong>{horizonHours}h</strong></label>
            <input
              type="range"
              min={1} max={48} value={horizonHours}
              onChange={e => setHorizonHours(Number(e.target.value))}
              className="horizon-slider"
            />
            <div className="slider-labels"><span>1h</span><span>48h</span></div>
          </div>

          <div className="control-group control-group--btn">
            <button className="fetch-btn" onClick={fetchData} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
              {loading ? 'Loading…' : 'Load Data'}
            </button>
          </div>
        </section>

        {/* Error */}
        {error && (
          <div className="error-banner">
            <AlertCircle size={16} />
            <span>{error}</span>
            <button onClick={() => setError(null)}>✕</button>
          </div>
        )}

        {/* Stats */}
        {stats && (
          <section className="stats-row">
            <StatCard label="Avg Actual"  value={stats.avgActual.toLocaleString()}  unit="MW" Icon={Wind}        color="blue"   />
            <StatCard label="Peak Actual" value={stats.maxActual.toLocaleString()}  unit="MW" Icon={TrendingUp}  color="green"  />
            <StatCard label="Min Actual"  value={stats.minActual.toLocaleString()}  unit="MW" Icon={TrendingDown} color="orange" />
            <StatCard label="MAE"         value={stats.mae.toLocaleString()}        unit="MW" Icon={Minus}       color="purple" />
            <StatCard label="RMSE"        value={stats.rmse.toLocaleString()}       unit="MW" Icon={AlertCircle} color="red"    />
            <StatCard label="Bias"
              value={(stats.bias > 0 ? '+' : '') + stats.bias.toLocaleString()}
              unit="MW" Icon={TrendingUp} color="teal"
            />
          </section>
        )}

        {/* Chart */}
        <section className="chart-section">
          <div className="chart-header">
            <h2>Generation vs Forecast</h2>
            {stats && (
              <span className="chart-meta">
                {stats.dataPoints} time points · {stats.matchedPoints} matched
              </span>
            )}
          </div>

          <div className="chart-legend">
            <span className="leg leg--actual" />  Actual Generation
            <span className="leg leg--forecast" /> Forecasted Generation
          </div>

          <div className="chart-wrapper">
            {loading && (
              <div className="chart-overlay">
                <div className="spinner" />
                <p>Fetching from Elexon API…</p>
                <p className="sub">Large ranges may take a moment</p>
              </div>
            )}
            {!loading && !hasLoaded && (
              <div className="chart-overlay">
                <Wind size={44} className="empty-icon" />
                <p>Select a range and click <strong>Load Data</strong></p>
                <p className="sub">Data available for January 2024</p>
              </div>
            )}
            {!loading && hasLoaded && !chartData.length && (
              <div className="chart-overlay">
                <AlertCircle size={44} className="empty-icon" />
                <p>No data for this range — try adjusting parameters</p>
              </div>
            )}
            {!loading && chartData.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 24, left: 16, bottom: 64 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis
                    dataKey="timeLabel"
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 10, fontFamily: 'Space Mono' }}
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    interval="preserveStartEnd"
                    angle={-40}
                    textAnchor="end"
                    height={68}
                  />
                  <YAxis
                    tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 10, fontFamily: 'Space Mono' }}
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tickFormatter={v => `${(v / 1000).toFixed(0)}k`}
                    domain={yDomain}
                    width={42}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="actual"   stroke="#4fc3f7" strokeWidth={2.5}
                    dot={false} activeDot={{ r: 4 }} connectNulls={false} />
                  <Line type="monotone" dataKey="forecast" stroke="#66bb6a" strokeWidth={2}
                    dot={false} strokeDasharray="6 3" activeDot={{ r: 4 }} connectNulls={false} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
          <p className="chart-caption">
            Actual (solid blue) vs Forecast (dashed green) · Horizon: {horizonHours}h
          </p>
        </section>

        {/* Table */}
        {!loading && chartData.length > 0 && (
          <section className="table-section">
            <h3 className="table-title">Data Table</h3>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Target Time</th>
                    <th>Actual (MW)</th>
                    <th>Forecast (MW)</th>
                    <th>Error (MW)</th>
                    <th>Published</th>
                  </tr>
                </thead>
                <tbody>
                  {chartData.map((row, i) => {
                    const e = row.actual != null && row.forecast != null
                      ? row.actual - row.forecast : null;
                    return (
                      <tr key={row.time} className={i % 2 === 0 ? 'even' : 'odd'}>
                        <td className="mono">{row.timeLabel}</td>
                        <td className="val-actual">{row.actual?.toLocaleString() ?? '—'}</td>
                        <td className="val-forecast">{row.forecast?.toLocaleString() ?? '—'}</td>
                        <td className={e == null ? '' : e > 0 ? 'err-pos' : e < 0 ? 'err-neg' : ''}>
                          {e != null ? (e > 0 ? '+' : '') + e.toLocaleString() : '—'}
                        </td>
                        <td className="mono">
                          {row.publishTime ? format(parseISO(row.publishTime), 'dd/MM HH:mm') : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      <footer className="app-footer">
        Data: <a href="https://developer.data.elexon.co.uk/" target="_blank" rel="noopener noreferrer">Elexon BMRS</a>
        · FUELHH &amp; WINDFOR · January 2024
      </footer>
    </div>
  );
}
