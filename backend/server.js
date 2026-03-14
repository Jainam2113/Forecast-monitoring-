const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 5000;
const BASE_URL = 'https://data.elexon.co.uk/bmrs/api/v1';

app.use(cors());
app.use(express.json());

// ── In-memory cache (5 min TTL) ───────────────────────────────────────────────
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL) { cache.delete(key); return null; }
  return entry.data;
}
function setCache(key, data) { cache.set(key, { data, ts: Date.now() }); }

// ── Paginated Elexon fetch ────────────────────────────────────────────────────
async function fetchAllPages(url, params) {
  let allData = [];
  let page = 1;
  while (page <= 100) {
    const res = await axios.get(url, {
      params: { ...params, page, pageSize: 1000 },
      timeout: 30000,
    });
    const items = Array.isArray(res.data) ? res.data : (res.data?.data || []);
    if (!items.length) break;
    allData = allData.concat(items);
    if (items.length < 1000) break;
    page++;
  }
  return allData;
}

// ── Helper: round ISO string down to nearest 30-min slot ─────────────────────
function slot(isoStr) {
  const d = new Date(isoStr);
  const m = d.getUTCMinutes() < 30 ? 0 : 30;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), m)).toISOString();
}

// ── GET /api/actuals ──────────────────────────────────────────────────────────
app.get('/api/actuals', async (req, res) => {
  try {
    const { from, to } = req.query;
    if (!from || !to) return res.status(400).json({ error: 'from and to required' });
    const key = `actuals:${from}:${to}`;
    const hit = getCached(key);
    if (hit) return res.json(hit);

    const raw = await fetchAllPages(`${BASE_URL}/datasets/FUELHH/stream`, {
      publishDateTimeFrom: from, publishDateTimeTo: to,
    });

    const map = new Map();
    for (const item of raw) {
      if (item.fuelType !== 'WIND') continue;
      const ex = map.get(item.startTime);
      if (!ex || item.publishTime > ex.publishTime) map.set(item.startTime, item);
    }

    const result = [...map.values()]
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map(({ startTime, generation }) => ({ startTime, generation }));

    setCache(key, result);
    res.json(result);
  } catch (err) {
    console.error('/api/actuals:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/forecasts ────────────────────────────────────────────────────────
app.get('/api/forecasts', async (req, res) => {
  try {
    const { from, to } = req.query;
    if (!from || !to) return res.status(400).json({ error: 'from and to required' });
    const key = `forecasts:${from}:${to}`;
    const hit = getCached(key);
    if (hit) return res.json(hit);

    const data = await fetchAllPages(`${BASE_URL}/datasets/WINDFOR/stream`, {
      publishDateTimeFrom: from, publishDateTimeTo: to,
    });

    setCache(key, data);
    res.json(data);
  } catch (err) {
    console.error('/api/forecasts:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/combined ─────────────────────────────────────────────────────────
app.get('/api/combined', async (req, res) => {
  try {
    const { startTime, endTime, horizonHours = 4 } = req.query;
    if (!startTime || !endTime) return res.status(400).json({ error: 'startTime and endTime required' });

    const key = `combined:${startTime}:${endTime}:${horizonHours}`;
    const hit = getCached(key);
    if (hit) return res.json(hit);

    const start   = new Date(startTime);
    const end     = new Date(endTime);
    const horizon = parseFloat(horizonHours);

    const fetchFrom = new Date(start.getTime() - horizon * 7200000).toISOString();
    const fetchTo   = end.toISOString();

    const [actualsRaw, forecastsRaw] = await Promise.all([
      fetchAllPages(`${BASE_URL}/datasets/FUELHH/stream`, {
        publishDateTimeFrom: fetchFrom, publishDateTimeTo: fetchTo,
      }),
      fetchAllPages(`${BASE_URL}/datasets/WINDFOR/stream`, {
        publishDateTimeFrom: fetchFrom, publishDateTimeTo: fetchTo,
      }),
    ]);

    // Actuals — O(n), deduplicate WIND by startTime keeping latest publishTime
    const actualsMap = new Map();
    for (const item of actualsRaw) {
      if (item.fuelType !== 'WIND') continue;
      const ex = actualsMap.get(item.startTime);
      if (!ex || item.publishTime > ex.publishTime) actualsMap.set(item.startTime, item);
    }

    // Forecasts — O(n), keep latest forecast created >= horizonHours before target
    const forecastsMap = new Map();
    for (const item of forecastsRaw) {
      if (!item.startTime || !item.publishTime || item.generation == null) continue;
      const horizActual = (new Date(item.startTime) - new Date(item.publishTime)) / 3600000;
      if (horizActual < horizon || horizActual > 48) continue;
      const ex = forecastsMap.get(item.startTime);
      if (!ex || item.publishTime > ex.publishTime) forecastsMap.set(item.startTime, item);
    }

    // Build O(1) lookup by 30-min slot
    const aLookup = new Map();
    for (const [k, v] of actualsMap) aLookup.set(slot(k), v);
    const fLookup = new Map();
    for (const [k, v] of forecastsMap) fLookup.set(slot(k), v);

    const actuals = [], forecasts = [];
    let cur = new Date(start);
    while (cur <= end) {
      const s = slot(cur.toISOString());
      const a = aLookup.get(s);
      if (a) actuals.push({ startTime: a.startTime, generation: a.generation });
      const f = fLookup.get(s);
      if (f) forecasts.push({ startTime: f.startTime, generation: f.generation, publishTime: f.publishTime });
      cur = new Date(cur.getTime() + 1800000);
    }

    const result = { actuals, forecasts };
    setCache(key, result);
    res.json(result);
  } catch (err) {
    console.error('/api/combined:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`✅ Backend running on port ${PORT}`));
