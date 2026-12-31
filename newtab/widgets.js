// Dashboard widgets for the start page.
import { hijriRegion, zoneCity } from '../shared/region.js';
import {
  h, ICONS, svgNode, WEATHER_ICONS, faviconFor, imgWithFallback, hostOf, timeAgo, formatBytes, openUrl, toast,
} from '../shared/ui.js';
import { BROWSER, BM_ROOT, BM_BAR, bookmarkFolder, noSeparators, browserFavicon, readingList as browserReadingList } from '../shared/browser.js';
import { cacheGet, cacheSet, getNotes, addNote, noteTitle, requestOrigin, allowFraming, getList, setList } from '../shared/store.js';
import { dayKey, eventsOn, eventDialog } from '../shared/calendar.js';
import { mailAllowed, allowMail, unreadMail } from '../shared/mail.js';

// ---------- network helpers ----------
async function fetchJSON(url, ms = 9000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function cached(key, maxAge, loader) {
  const c = await cacheGet(key, maxAge);
  if (c && !c.stale) return c.data;
  try {
    const d = await loader();
    await cacheSet(key, d);
    return d;
  } catch (e) {
    if (c) return c.data; // serve stale data when offline
    throw e;
  }
}

function errorBox(msg, retry) {
  return h('div', { class: 'w-error' }, msg, retry ? h('button', { class: 'btn sm', onclick: retry }, 'Retry') : null);
}
const spinner = () => h('div', { class: 'spinner' });
const icon = (name, cls = 'ico') => h('span', { class: cls, icon: ICONS[name] });

// ======================================================================
// Weather (Open-Meteo, no key needed)
// ======================================================================
function wmo(code, isDay) {
  if (code === 0) return [isDay ? 'clearDay' : 'clearNight', 'Clear sky'];
  if (code <= 2) return [isDay ? 'partlyDay' : 'partlyNight', code === 1 ? 'Mainly clear' : 'Partly cloudy'];
  if (code === 3) return ['cloudy', 'Overcast'];
  if (code === 45 || code === 48) return ['fog', 'Fog'];
  if (code >= 51 && code <= 57) return ['drizzle', 'Drizzle'];
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return ['rain', 'Rain'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', 'Snow'];
  if (code >= 95) return ['storm', 'Thunderstorm'];
  return ['cloudy', 'Cloudy'];
}

async function geocode(name) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`;
  const d = await fetchJSON(url);
  const r = d.results?.[0];
  if (!r) return null;
  return { city: r.name, lat: r.latitude, lon: r.longitude, tz: r.timezone, country: r.country || '' };
}

const weather = {
  name: 'Weather',
  icon: 'cloudSun',
  desc: 'Current conditions and a 5-day forecast for any city.',
  defaults: () => ({ city: '', lat: null, lon: null, tz: '', units: 'metric', forecast: true }),
  fields: () => [
    { key: 'city', label: 'City', type: 'text', placeholder: 'e.g. London, Tokyo, New York' },
    { key: 'units', label: 'Units', type: 'select', options: [['metric', 'Celsius, m/s, mm'], ['imperial', 'Fahrenheit, mph, inch']] },
    { key: 'forecast', label: 'Show 5-day forecast', type: 'toggle' },
  ],
  async beforeSave(cfg, prev) {
    if (cfg.city && cfg.city.trim().toLowerCase() !== (prev.city || '').toLowerCase()) {
      const g = await geocode(cfg.city.trim()).catch(() => null);
      if (!g) throw new Error(`Couldn't find "${cfg.city}". Try another spelling.`);
      Object.assign(cfg, g);
    }
    return cfg;
  },
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    body.replaceChildren(spinner());
    if (c.lat == null) {
      // no city chosen yet: start with the one the browser's time zone is named after
      const place = zoneCity && await geocode(zoneCity).catch(() => null);
      if (!place) {
        body.replaceChildren(h('div', { class: 'w-error' }, 'Choose a city to see its weather.', h('button', { type: 'button', class: 'btn sm primary', onclick: () => ctx.openSettings() }, 'Choose city')));
        return;
      }
      Object.assign(c, place);
      ctx.save(place);
    }
    const imperial = c.units === 'imperial';
    const url = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
      latitude: c.lat, longitude: c.lon, timezone: 'auto', forecast_days: '6',
      current: 'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day,relative_humidity_2m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      wind_speed_unit: imperial ? 'mph' : 'ms',
      temperature_unit: imperial ? 'fahrenheit' : 'celsius',
      precipitation_unit: imperial ? 'inch' : 'mm',
    });
    let d;
    try {
      d = await cached(`wx:${c.lat},${c.lon},${c.units}`, 15 * 60e3, () => fetchJSON(url));
    } catch {
      body.replaceChildren(errorBox("Couldn't load the weather.", () => ctx.rerender()));
      return;
    }
    const cur = d.current;
    const [ico, label] = wmo(cur.weather_code, cur.is_day);
    const tz = d.timezone || c.tz;
    const now = new Date();
    const dateStr = `${now.toLocaleDateString('en-US', { weekday: 'long', timeZone: tz })}, ${now.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', timeZone: tz })}`;
    const deg = imperial ? '°F' : '°C';
    const r1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
    const grid = h('div', { class: 'wx' },
      h('div', {},
        h('div', { class: 'wx-city', title: [c.city, c.country].filter(Boolean).join(', ') }, c.city),
        h('div', { class: 'wx-date' }, dateStr),
        h('div', { class: 'wx-now', title: label },
          h('span', { class: 'wx-ico', icon: WEATHER_ICONS[ico] }),
          h('span', { class: 'wx-temp' }, `${Math.round(cur.temperature_2m)}${deg}`))),
      h('div', { class: 'wx-stats' },
        icon('thermometer', 'i'), h('span', {}, 'Feels like'), h('b', {}, `${Math.round(cur.apparent_temperature)}${deg}`),
        icon('umbrella', 'i'), h('span', {}, 'Rain'), h('b', {}, `${imperial ? cur.precipitation.toFixed(2) : r1(cur.precipitation)} ${imperial ? 'in' : 'mm'}`),
        icon('wind', 'i'), h('span', {}, 'Wind'), h('b', {}, `${r1(cur.wind_speed_10m)} ${imperial ? 'mph' : 'm/s'}`),
        icon('droplet', 'i'), h('span', {}, 'Humidity'), h('b', {}, `${Math.round(cur.relative_humidity_2m)}%`)),
    );
    if (c.forecast && d.daily?.time) {
      const fc = h('div', { class: 'wx-fc' });
      d.daily.time.slice(1, 6).forEach((day, i) => {
        const idx = i + 1;
        const [fi, fl] = wmo(d.daily.weather_code[idx], 1);
        const pop = d.daily.precipitation_probability_max?.[idx];
        fc.append(h('div', { class: 'wx-day', title: `${fl}${pop != null ? ` · ${pop}% chance of rain` : ''}` },
          new Date(day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }),
          h('span', { class: 'wx-ico', icon: WEATHER_ICONS[fi] }),
          h('div', {}, h('b', {}, `${Math.round(d.daily.temperature_2m_max[idx])}°`), ' ', h('span', {}, `${Math.round(d.daily.temperature_2m_min[idx])}°`))));
      });
      grid.append(fc);
    }
    body.replaceChildren(grid);
  },
};

// ======================================================================
// Currency (fawazahmed0 exchange-api: free, no key)
// ======================================================================
const FX_BASES = [
  (date, base) => `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/${base}.min.json`,
  (date, base) => `https://${date}.currency-api.pages.dev/v1/currencies/${base}.min.json`,
];
async function fxFetch(date, file) {
  let lastErr;
  for (const mk of FX_BASES) {
    try { return await fetchJSON(mk(date, file)); } catch (e) { lastErr = e; }
  }
  throw lastErr;
}
const fxRates = (base) => cached(`fx:${base}`, 6 * 3600e3, () => fxFetch('latest', base.toLowerCase()));
const fxNames = () => cached('fx:names', 7 * 86400e3, async () => {
  let lastErr;
  for (const u of ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies.min.json',
    'https://latest.currency-api.pages.dev/v1/currencies.min.json']) {
    try { return await fetchJSON(u); } catch (e) { lastErr = e; }
  }
  throw lastErr;
});

let _dn;
function currencyName(code, apiNames) {
  try {
    _dn ||= new Intl.DisplayNames(['en'], { type: 'currency' });
    const n = _dn.of(code.toUpperCase());
    if (n && n.toUpperCase() !== code.toUpperCase()) return n;
  } catch { /* ignore */ }
  return apiNames?.[code.toLowerCase()] || code.toUpperCase();
}
function fmtFx(v) {
  if (!Number.isFinite(v)) return '';
  const a = Math.abs(v);
  const digits = a >= 1000 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : 6;
  return Number(v.toFixed(digits)).toString();
}
function isoDate(d) { return d.toISOString().slice(0, 10); }

async function fxHistory(from, to, range) {
  const key = `fxh:${from}:${to}`;
  const { [key]: hist = {} } = await chrome.storage.local.get(key);
  const step = range === '1Y' ? 30 : range === '3M' ? 7 : 3;
  const n = range === '1Y' ? 13 : range === '3M' ? 14 : 11;
  const dates = [];
  const base = new Date(); base.setUTCDate(base.getUTCDate() - 1);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base); d.setUTCDate(d.getUTCDate() - i * step);
    dates.push(isoDate(d));
  }
  const missing = dates.filter((d) => hist[d] == null);
  await Promise.allSettled(missing.map(async (d) => {
    for (let back = 0; back < 3; back++) {
      const dd = new Date(d + 'T00:00:00Z'); dd.setUTCDate(dd.getUTCDate() - back);
      try {
        const j = await fxFetch(isoDate(dd), from.toLowerCase());
        const v = j[from.toLowerCase()]?.[to.toLowerCase()];
        if (v != null) { hist[d] = v; return; }
      } catch { /* try previous day */ }
    }
  }));
  await chrome.storage.local.set({ [key]: hist });
  return dates.filter((d) => hist[d] != null).map((d) => [d, hist[d]]);
}

function chartSvg(points, width) {
  const W = Math.max(220, width), H = 150, pl = 4, pr = 4, pt = 10, pb = 18;
  const vals = points.map((p) => p[1]);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= min * 0.01 || 0.01; max += max * 0.01 || 0.01; }
  const x = (i) => pl + (i / (points.length - 1 || 1)) * (W - pl - pr);
  const y = (v) => pt + (1 - (v - min) / (max - min)) * (H - pt - pb);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - pb} L${x(0).toFixed(1)},${H - pb} Z`;
  const gridY = [0, 0.5, 1].map((f) => pt + f * (H - pt - pb));
  const fmtD = (s) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">
    <defs><linearGradient id="fxGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${gridY.map((gy) => `<line class="grid" x1="0" x2="${W}" y1="${gy}" y2="${gy}"/>`).join('')}
    <path class="area" d="${area}"/><path class="line" d="${line}"/>
    <text x="${pl}" y="${H - 4}">${fmtD(points[0][0])}</text>
    <text x="${W - pr}" y="${H - 4}" text-anchor="end">${fmtD(points[points.length - 1][0])}</text>
    <text x="${W - pr}" y="${pt + 9}" text-anchor="end">${fmtFx(max)}</text>
    <text x="${W - pr}" y="${H - pb - 3}" text-anchor="end">${fmtFx(min)}</text>
  </svg>`;
}

const currency = {
  name: 'Currency',
  icon: 'money',
  desc: 'Convert currencies, see rates and a chart of how they changed.',
  defaults: () => ({ from: 'USD', to: 'EUR', amount: 1, tab: 'convert', list: hijriRegion ? 'SAR, EUR, GBP, AED, KWD, EGP, JPY, CNY' : 'EUR, GBP, JPY, CNY, INR, CAD, AUD, CHF', range: '1M' }),
  fields: () => [
    { key: 'list', label: 'Currencies tab shows', type: 'text', hint: 'Comma-separated currency codes, e.g. EUR, GBP, JPY' },
  ],
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    body.replaceChildren(spinner());
    let names = {};
    try { names = await fxNames(); } catch { /* names are optional */ }
    const tabs = h('div', { class: 'fx-tabs' });
    const view = h('div');
    const setTab = (t) => { c.tab = t; ctx.save({ tab: t }); draw(); };
    for (const [id, label] of [['convert', 'Convert'], ['rates', 'Currencies'], ['chart', 'Chart']]) {
      tabs.append(h('button', { class: 'fx-tab', dataset: { t: id }, onclick: () => setTab(id) }, label));
    }
    body.replaceChildren(tabs, view);

    const codes = Object.keys(names).filter((k) => /^[a-z]{3}$/.test(k)).map((k) => k.toUpperCase()).sort();
    const allCodes = codes.length ? codes : ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'CAD', 'AUD', 'CHF', 'SAR', 'AED', 'KWD', 'EGP'];
    const opt = (sel) => h('select', { class: 'input' }, allCodes.map((code) => {
      const o = h('option', { value: code }, `${code} ${currencyName(code, names)}`);
      if (code === sel) o.selected = true;
      return o;
    }));

    async function draw() {
      tabs.querySelectorAll('.fx-tab').forEach((b) => b.classList.toggle('on', b.dataset.t === c.tab));
      view.replaceChildren(spinner());
      try {
        if (c.tab === 'convert') await drawConvert();
        else if (c.tab === 'rates') await drawRates();
        else await drawChart();
      } catch {
        view.replaceChildren(errorBox("Couldn't load exchange rates.", () => draw()));
      }
    }

    async function drawConvert() {
      let rates = await fxRates(c.from);
      const amountIn = h('input', { class: 'input', type: 'number', step: 'any', value: c.amount, 'aria-label': 'Amount' });
      const resultIn = h('input', { class: 'input', type: 'number', step: 'any', 'aria-label': 'Converted amount' });
      const fromSel = opt(c.from), toSel = opt(c.to);
      const rate = () => rates[c.from.toLowerCase()]?.[c.to.toLowerCase()];
      const meta = h('div', { class: 'fx-meta' });
      const recalc = (dir = 'down') => {
        const r = rate();
        if (r == null) { resultIn.value = ''; return; }
        if (dir === 'down') resultIn.value = fmtFx(parseFloat(amountIn.value || '0') * r);
        else amountIn.value = fmtFx(parseFloat(resultIn.value || '0') / r);
        meta.textContent = `1 ${c.from} = ${fmtFx(r)} ${c.to} · rates from ${rates.date}`;
      };
      amountIn.addEventListener('input', () => { recalc('down'); ctx.save({ amount: parseFloat(amountIn.value) || 0 }); });
      resultIn.addEventListener('input', () => { recalc('up'); ctx.save({ amount: parseFloat(amountIn.value) || 0 }); });
      fromSel.addEventListener('change', async () => {
        c.from = fromSel.value; ctx.save({ from: c.from });
        try { rates = await fxRates(c.from); } catch { toast("Couldn't load rates"); }
        recalc();
      });
      toSel.addEventListener('change', () => { c.to = toSel.value; ctx.save({ to: c.to }); recalc(); });
      const swap = h('button', { class: 'fx-swap', title: 'Swap', icon: ICONS.swap, onclick: async () => {
        [c.from, c.to] = [c.to, c.from];
        fromSel.value = c.from; toSel.value = c.to;
        ctx.save({ from: c.from, to: c.to });
        try { rates = await fxRates(c.from); } catch { toast("Couldn't load rates"); }
        recalc();
      } });
      const grid = h('div', { class: 'fx-conv' }, amountIn, swap, fromSel, resultIn, toSel);
      // grid placement: col1 inputs, col2 swap, col3 selects
      amountIn.style.gridArea = '1 / 1'; resultIn.style.gridArea = '2 / 1';
      fromSel.style.gridArea = '1 / 3'; toSel.style.gridArea = '2 / 3';
      view.replaceChildren(grid, meta);
      recalc();
    }

    async function drawRates() {
      const rates = await fxRates(c.from);
      const list = String(c.list || '').split(/[\s,]+/).map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z]{3}$/.test(s) && s !== c.from);
      const fromSel = opt(c.from);
      fromSel.addEventListener('change', () => { c.from = fromSel.value; ctx.save({ from: c.from }); draw(); });
      const rows = h('div', { class: 'fx-rates' }, list.map((code) => {
        const r = rates[c.from.toLowerCase()]?.[code.toLowerCase()];
        return h('div', { class: 'fx-rate' }, h('span', {}, `${code} · ${currencyName(code, names)}`), h('b', {}, r != null ? fmtFx(r) : '—'));
      }));
      view.replaceChildren(h('div', { class: 'row', style: { marginBottom: '10px' } }, h('span', { class: 'muted' }, '1'), fromSel), rows,
        h('div', { class: 'fx-meta' }, `Rates from ${rates.date}. Edit the list in widget settings.`));
    }

    async function drawChart() {
      const fromSel = opt(c.from), toSel = opt(c.to);
      const seg = h('div', { class: 'seg' }, ['1M', '3M', '1Y'].map((r) => h('button', { type: 'button', class: r === c.range ? 'on' : '', onclick: () => { c.range = r; ctx.save({ range: r }); draw(); } }, r)));
      fromSel.addEventListener('change', () => { c.from = fromSel.value; ctx.save({ from: c.from }); draw(); });
      toSel.addEventListener('change', () => { c.to = toSel.value; ctx.save({ to: c.to }); draw(); });
      const controls = h('div', { class: 'row', style: { marginBottom: '10px' } }, fromSel, toSel);
      view.replaceChildren(controls, seg, spinner());
      const [pts, latest] = await Promise.all([fxHistory(c.from, c.to, c.range), fxRates(c.from)]);
      const today = latest[c.from.toLowerCase()]?.[c.to.toLowerCase()];
      if (today != null && latest.date && !pts.some((p) => p[0] === latest.date)) pts.push([latest.date, today]);
      if (pts.length < 2) { view.replaceChildren(controls, seg, errorBox('Not enough history for this pair yet.')); return; }
      const first = pts[0][1], last = pts[pts.length - 1][1];
      const pct = ((last - first) / first) * 100;
      const head = h('div', { class: 'fx-chart-head' },
        h('b', {}, `${fmtFx(last)} ${c.to}`),
        h('span', { class: 'chg ' + (pct >= 0 ? 'up' : 'down') }, `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}% (${c.range})`));
      const chart = h('div', { class: 'fx-chart' }, svgNode(chartSvg(pts, (body.clientWidth || 360))));
      view.replaceChildren(controls, head, chart, h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '6px' } }, seg));
    }

    draw();
  },
};

// ======================================================================
// Clock
// ======================================================================
const clock = {
  name: 'Clock',
  icon: 'clock',
  desc: 'Time and date, with extra time zones and an optional Hijri date.',
  defaults: () => ({ hour12: false, hijri: hijriRegion, seconds: false, zones: 'Europe/London, America/New_York' }),
  fields: () => [
    { key: 'hour12', label: '12-hour clock', type: 'toggle' },
    { key: 'seconds', label: 'Show seconds', type: 'toggle' },
    { key: 'hijri', label: 'Show Hijri date (Umm al-Qura)', type: 'toggle' },
    { key: 'zones', label: 'Extra time zones', type: 'text', hint: 'IANA names, comma-separated, e.g. Europe/London, Asia/Tokyo' },
  ],
  render(body, w) {
    const c = { ...this.defaults(), ...w.config };
    const time = h('div', { class: 'clk-time' });
    const date = h('div', { class: 'clk-date' });
    const hijri = h('div', { class: 'clk-hijri' });
    const zones = String(c.zones || '').split(',').map((z) => z.trim()).filter(Boolean).filter((z) => {
      try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; }
    });
    const zoneEls = zones.map((z) => [z, h('b')]);
    const tick = () => {
      const now = new Date();
      time.textContent = now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: c.seconds ? '2-digit' : undefined, hour12: c.hour12 });
      date.textContent = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      if (c.hijri) hijri.textContent = now.toLocaleDateString('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
      for (const [z, el] of zoneEls) el.textContent = now.toLocaleTimeString(undefined, { timeZone: z, hour: '2-digit', minute: '2-digit', hour12: c.hour12 });
    };
    tick();
    body.replaceChildren(h('div', { class: 'clk' }, time, date, c.hijri ? hijri : null,
      zoneEls.length ? h('div', { class: 'clk-zones' }, zoneEls.map(([z, el]) => h('div', { class: 'clk-zone' }, h('span', {}, z.split('/').pop().replace(/_/g, ' ')), el))) : null));
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  },
};

// ======================================================================
// Calendar
// ======================================================================
const calendar = {
  name: 'Calendar',
  icon: 'calendar',
  desc: 'Month view with your events and optional Hijri dates.',
  watch: ['events'],
  defaults: () => ({ hijri: hijriRegion, weekStart: 0, weekend: hijriRegion ? 'fri-sat' : 'sat-sun' }),
  fields: () => [
    { key: 'hijri', label: 'Show Hijri dates (Umm al-Qura)', type: 'toggle' },
    { key: 'weekStart', label: 'Week starts on', type: 'select', options: [[0, 'Sunday'], [1, 'Monday'], [6, 'Saturday']] },
    { key: 'weekend', label: 'Weekend', type: 'select', options: [['fri-sat', 'Friday & Saturday'], ['sat-sun', 'Saturday & Sunday'], ['none', 'No highlight']] },
  ],
  async render(body, w) {
    const c = { ...this.defaults(), ...w.config };
    const events = await getList('events');
    const ws = Number(c.weekStart) || 0;
    const weekendDays = c.weekend === 'sat-sun' ? [6, 0] : c.weekend === 'fri-sat' ? [5, 6] : [];
    // keep showing the same month when an event is added
    let cur = body.dataset.month ? new Date(`${body.dataset.month}T12:00:00`) : new Date(); cur.setDate(1);
    const hFmtDay = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric' });
    const hFmtMonth = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'long', year: 'numeric' });
    const hFmtFull = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
    const hParts = (d) => {
      const p = hFmtMonth.formatToParts(d);
      return { m: p.find((x) => x.type === 'month')?.value, y: p.find((x) => x.type === 'year' || x.type === 'relatedYear')?.value };
    };
    const draw = () => {
      const y = cur.getFullYear(), m = cur.getMonth();
      body.dataset.month = dayKey(new Date(y, m, 1));
      const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
      const title = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      let hTitle = '';
      if (c.hijri) {
        const A = hParts(first), B = hParts(last);
        hTitle = A.m === B.m ? `${A.m} ${A.y} AH` : A.y === B.y ? `${A.m} – ${B.m} ${B.y} AH` : `${A.m} ${A.y} – ${B.m} ${B.y} AH`;
      }
      const head = h('div', { class: 'cal-head' },
        h('button', { class: 'icon-btn sm', title: 'Previous month', icon: ICONS.chevronLeft, onclick: () => { cur = new Date(y, m - 1, 1); draw(); } }),
        h('div', { class: 't' }, title, c.hijri ? h('small', {}, hTitle) : null),
        h('button', { class: 'btn sm ghost', onclick: () => { cur = new Date(); cur.setDate(1); draw(); } }, 'Today'),
        h('button', { class: 'icon-btn sm', title: 'Next month', icon: ICONS.chevron, onclick: () => { cur = new Date(y, m + 1, 1); draw(); } }));
      const grid = h('div', { class: 'cal-grid' });
      for (let i = 0; i < 7; i++) {
        const dow = (ws + i) % 7;
        grid.append(h('div', { class: 'cal-dow' }, new Date(2023, 0, 1 + dow).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2)));
      }
      const offset = (first.getDay() - ws + 7) % 7;
      const start = new Date(y, m, 1 - offset);
      const today = new Date().toDateString();
      const cells = Math.ceil((offset + last.getDate()) / 7) * 7;
      for (let i = 0; i < cells; i++) {
        const d = new Date(start); d.setDate(start.getDate() + i);
        const cls = ['cal-day'];
        if (d.getMonth() !== m) cls.push('other');
        if (d.toDateString() === today) cls.push('today');
        if (weekendDays.includes(d.getDay())) cls.push('weekend');
        const evs = eventsOn(events, d);
        const tip = [c.hijri ? hFmtFull.format(d) : '', ...evs.map((e) => `${e.time ? `${e.time} ` : ''}${e.title}`)].filter(Boolean).join('\n');
        grid.append(h('button', { type: 'button', class: cls.join(' '), title: tip, onclick: () => eventDialog(evs.length === 1 ? { event: evs[0] } : { date: dayKey(d) }) },
          d.getDate(), c.hijri ? h('small', {}, hFmtDay.format(d)) : null, evs.length ? h('i', { class: 'ev-mark' }) : null));
      }
      body.replaceChildren(head, grid);
    };
    draw();
  },
};

// ======================================================================
// Tasks
// ======================================================================
const tasks = {
  name: 'Tasks',
  icon: 'tasks',
  desc: 'A to-do list, shared with the panel.',
  defaults: () => ({ list: 'Tasks' }),
  fields: () => [{ key: 'list', label: 'List', type: 'text', hint: 'Widgets and the Tasks panel with the same list name show the same tasks.' }],
  async render(body, w) {
    const name = w.config.list || 'Tasks';
    const mine = (t) => (t.list || 'Tasks') === name;
    let items = [];
    // always change the latest stored list, so other tabs and lists are never overwritten
    const change = async (fn) => { await setList('tasks', fn(await getList('tasks'))); };
    const input = h('input', { class: 'input', placeholder: 'Add a task and press Enter', dir: 'auto' });
    const due = h('input', { class: 'input tk-due', type: 'date', title: 'Due date (optional)', 'aria-label': 'Due date' });
    const add = async () => {
      const text = input.value.trim();
      if (!text) return;
      const t = { id: Math.random().toString(36).slice(2), text, done: false, due: due.value, list: name };
      input.value = ''; due.value = '';
      await change((all) => [t, ...all]);
      input.focus();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    const list = h('div');
    const foot = h('div', { class: 'tk-foot' });
    const draw = async () => {
      items = (await getList('tasks')).filter(mine);
      const today = dayKey(new Date());
      const order = (l) => [...l].sort((x, y) => (x.due || '9999').localeCompare(y.due || '9999'));
      const sorted = [...order(items.filter((i) => !i.done)), ...items.filter((i) => i.done)];
      list.replaceChildren(...(sorted.length ? sorted.map((it) => {
        const cb = h('input', { type: 'checkbox', 'aria-label': it.text }); cb.checked = it.done;
        cb.addEventListener('change', () => change((all) => all.map((t) => (t.id === it.id ? { ...t, done: cb.checked } : t))));
        const late = it.due && !it.done && it.due < today;
        return h('div', { class: 'tk-item' + (it.done ? ' done' : '') }, cb, h('span', { class: 't', dir: 'auto' }, it.text),
          it.due ? h('span', { class: 'tk-date' + (late ? ' late' : '') }, it.due === today ? 'Today' : new Date(`${it.due}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) : null,
          h('button', { type: 'button', class: 'icon-btn sm', title: 'Delete', icon: ICONS.trash, onclick: async () => {
            await change((all) => all.filter((t) => t.id !== it.id));
            toast('Task deleted', { action: 'Undo', onAction: () => change((all) => [it, ...all]) });
          } }));
      }) : [h('div', { class: 'empty' }, 'Nothing to do. Nice.')]));
      const done = items.filter((i) => i.done).length;
      foot.replaceChildren(h('span', {}, `${items.length - done} open · ${done} done`),
        done ? h('button', { type: 'button', class: 'btn sm ghost', onclick: () => change((all) => all.filter((t) => !mine(t) || !t.done)) }, 'Clear completed') : '');
    };
    await draw();
    body.replaceChildren(h('div', { class: 'tk-add' }, input, due, h('button', { type: 'button', class: 'btn', onclick: add, icon: ICONS.plus, title: 'Add', style: { padding: '0 8px', width: '34px' } })), list, foot);
    const onStore = (ch, area) => { if (area === 'local' && ch.tasks) draw(); };
    chrome.storage.onChanged.addListener(onStore);
    return () => chrome.storage.onChanged.removeListener(onStore);
  },
};

// ======================================================================
// Mail (unread Gmail)
// ======================================================================
const mail = {
  name: 'Mail',
  icon: 'mail',
  desc: 'Unread Gmail at a glance.',
  multi: false,
  defaults: () => ({ count: 6 }),
  fields: () => [{ key: 'count', label: 'Messages to show', type: 'number', min: 1, max: 20 }],
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    const ask = (msg, label, fn) => body.replaceChildren(h('div', { class: 'w-error' }, msg, h('button', { type: 'button', class: 'btn sm primary', onclick: fn }, label)));
    if (!(await mailAllowed())) { ask('See unread mail from the Google account you’re signed in to.', 'Connect Gmail', async () => { if (await allowMail()) ctx.rerender(); }); return; }
    try {
      const d = await unreadMail();
      ctx.setTitle(`Mail · ${d.count} unread`);
      body.replaceChildren(d.items.length ? h('div', { class: 'w-list' }, d.items.slice(0, c.count).map((m) => h('a', {
        class: 'w-row', href: m.url, title: m.summary, onclick: (e) => linkClick(e, m.url, ctx),
      }, h('span', { class: 't', dir: 'auto' }, h('b', {}, m.from), ` ${m.title}`), h('span', { class: 'm' }, timeAgo(m.time))))) : h('div', { class: 'empty' }, 'No unread mail.'));
    } catch (e) {
      if (e.message === 'signin') ask('Sign in to Gmail in a tab, then refresh this widget.', 'Open Gmail', () => chrome.tabs.create({ url: 'https://mail.google.com/' }));
      else body.replaceChildren(errorBox("Couldn't load Gmail.", () => ctx.rerender()));
    }
  },
};

// ======================================================================
// Notes (shared with the side panel)
// ======================================================================
const notes = {
  name: 'Notes',
  icon: 'notes',
  desc: 'Your notes, shared with the panel.',
  multi: false,
  defaults: () => ({ count: 5 }),
  fields: () => [{ key: 'count', label: 'Notes to show', type: 'number', min: 1, max: 30 }],
  watch: ['notes'],
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    const list = await getNotes();
    const ta = h('textarea', { class: 'input', placeholder: 'Quick note…' });
    const add = async () => {
      if (!ta.value.trim()) return;
      await addNote({ text: ta.value.trim() });
      ta.value = '';
    };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) add(); });
    body.replaceChildren(
      h('div', { class: 'nt-add' }, ta, h('div', { class: 'row', style: { justifyContent: 'space-between' } },
        h('small', { class: 'muted' }, 'Ctrl+Enter to save'),
        h('div', { class: 'row' },
          h('button', { class: 'btn sm ghost', onclick: () => ctx.openPanel('notes') }, 'All notes'),
          h('button', { class: 'btn sm primary', onclick: add }, 'Add note')))),
      list.length ? h('div', {}, list.slice(0, c.count).map((n) => h('div', {
        class: 'nt-item', title: 'Open in the panel', onclick: () => ctx.openPanel('notes', { noteId: n.id }),
      }, h('b', {}, noteTitle(n)), h('p', {}, n.text.split('\n').slice(1).join(' ').trim() || timeAgo(n.updated))))) : h('div', { class: 'empty' }, 'No notes yet.'),
    );
  },
};

// ======================================================================
// Bookmarks
// ======================================================================
const bookmarks = {
  name: 'Bookmarks',
  icon: 'bookmark',
  desc: 'Browse a bookmarks folder.',
  defaults: () => ({ folderId: BM_BAR }),
  fields: () => [{ key: 'folderId', label: 'Folder', type: 'select', options: bookmarkFolderOptions }],
  watch: ['bookmarks'],
  async render(body, w, ctx) {
    const rootId = bookmarkFolder(w.config.folderId);
    const path = [];
    const draw = async (id) => {
      let nodes, folder;
      try { [folder] = await chrome.bookmarks.get(id); nodes = noSeparators(await chrome.bookmarks.getChildren(id)); } catch {
        body.replaceChildren(errorBox('That folder no longer exists. Pick another in settings.')); return;
      }
      const crumbs = path.length ? h('div', { class: 'w-crumbs' },
        h('button', { onclick: () => { path.length = 0; draw(rootId); } }, '…'),
        path.map((p, i) => [h('span', { icon: ICONS.chevron, style: { width: '12px', height: '12px' } }), h('button', { onclick: () => { path.length = i + 1; draw(p.id); } }, p.title)])) : null;
      const rows = nodes.map((n) => n.url
        ? h('a', { class: 'w-row', href: n.url, title: n.url, onclick: (e) => linkClick(e, n.url, ctx) }, imgWithFallback(faviconFor(n.url, 32), n.title, n.url), h('span', { class: 't' }, n.title || n.url))
        : h('div', { class: 'w-row', onclick: () => { path.push({ id: n.id, title: n.title }); draw(n.id); } }, icon('folder'), h('span', { class: 't' }, n.title), h('span', { class: 'm' }, '›')));
      body.replaceChildren(...[crumbs, rows.length ? h('div', { class: 'w-list' }, rows) : h('div', { class: 'empty' }, `“${folder.title}” is empty.`)].filter(Boolean));
    };
    draw(rootId);
  },
};

async function bookmarkFolderOptions() {
  const tree = await chrome.bookmarks.getTree();
  const out = [];
  const walk = (n, depth) => {
    if (!n.url && n.id !== BM_ROOT) out.push([n.id, `${' '.repeat(depth - 1)}${n.title || 'Untitled'}`]);
    (n.children || []).forEach((c) => !c.url && walk(c, depth + 1));
  };
  walk(tree[0], 0);
  return out;
}

// ======================================================================
// Reading list
// ======================================================================
const readingList = {
  name: 'Reading List',
  icon: 'reading',
  desc: 'Pages you saved to read later.',
  defaults: () => ({ count: 8 }),
  fields: () => [{ key: 'count', label: 'Items to show', type: 'number', min: 1, max: 50 }],
  watch: ['readingList'],
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    if (!browserReadingList) { body.replaceChildren(errorBox(`Reading List needs a newer version of ${BROWSER}.`)); return; }
    const items = (await browserReadingList.query({ hasBeenRead: false })).sort((a, b) => b.creationTime - a.creationTime).slice(0, c.count);
    body.replaceChildren(items.length ? h('div', { class: 'w-list' }, items.map((it) => h('a', {
      class: 'w-row', href: it.url, title: it.url,
      onclick: (e) => { browserReadingList.updateEntry({ url: it.url, hasBeenRead: true }); linkClick(e, it.url, ctx); },
    }, imgWithFallback(faviconFor(it.url, 32), it.title, it.url), h('span', { class: 't' }, it.title || it.url), h('span', { class: 'm' }, hostOf(it.url))))) : h('div', { class: 'empty' }, 'All caught up.'),
    h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '6px' } }, h('button', { class: 'btn sm ghost', onclick: () => ctx.openPanel('reading') }, 'Open Reading List')));
  },
};

// ======================================================================
// History
// ======================================================================
const history = {
  name: 'History',
  icon: 'history',
  desc: 'Recently visited pages.',
  defaults: () => ({ count: 10 }),
  fields: () => [{ key: 'count', label: 'Items to show', type: 'number', min: 1, max: 50 }],
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    const own = chrome.runtime.getURL('');
    const items = (await chrome.history.search({ text: '', maxResults: c.count + 10, startTime: 0 })).filter((it) => !it.url.startsWith(own)).slice(0, c.count);
    body.replaceChildren(items.length ? h('div', { class: 'w-list' }, items.map((it) => h('a', {
      class: 'w-row', href: it.url, title: it.url, onclick: (e) => linkClick(e, it.url, ctx),
    }, imgWithFallback(browserFavicon(it.url, 32), it.title, it.url), h('span', { class: 't' }, it.title || it.url), h('span', { class: 'm' }, timeAgo(it.lastVisitTime))))) : h('div', { class: 'empty' }, 'No history yet.'),
    h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '6px' } }, h('button', { class: 'btn sm ghost', onclick: () => ctx.openPanel('history') }, 'Open History')));
  },
};

// ======================================================================
// Top sites
// ======================================================================
const topSites = {
  name: 'Top Sites',
  icon: 'star',
  desc: 'Your most visited websites.',
  defaults: () => ({}),
  fields: () => [],
  async render(body, w, ctx) {
    const sites = (await chrome.topSites.get()).slice(0, 12);
    body.replaceChildren(sites.length ? h('div', { class: 'ts-grid' }, sites.map((s) => h('a', {
      class: 'ts-item', href: s.url, title: s.url, onclick: (e) => linkClick(e, s.url, ctx),
    }, imgWithFallback(faviconFor(s.url, 64), s.title, s.url), h('span', {}, s.title || hostOf(s.url))))) : h('div', { class: 'empty' }, 'Browse a bit and your top sites appear here.'));
  },
};

// ======================================================================
// Downloads
// ======================================================================
const downloads = {
  name: 'Downloads',
  icon: 'download',
  desc: 'Recent downloads with progress.',
  defaults: () => ({ count: 6 }),
  fields: () => [{ key: 'count', label: 'Items to show', type: 'number', min: 1, max: 30 }],
  watch: ['downloads'],
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    const items = await chrome.downloads.search({ orderBy: ['-startTime'], limit: c.count });
    const rows = await Promise.all(items.map(async (d) => {
      const name = (d.filename || d.url).split(/[\\/]/).pop();
      let iconUrl = '';
      try { iconUrl = await chrome.downloads.getFileIcon(d.id, { size: 16 }); } catch { /* none */ }
      const pct = d.totalBytes > 0 ? Math.round((d.bytesReceived / d.totalBytes) * 100) : 0;
      const status = d.state === 'in_progress' ? `${pct}% · ${formatBytes(d.bytesReceived)}` : d.state === 'interrupted' ? 'Failed' : d.exists === false ? 'Deleted' : formatBytes(d.fileSize || d.totalBytes);
      return h('div', {
        class: 'w-row', title: d.filename,
        onclick: () => (d.state === 'complete' && d.exists !== false ? chrome.downloads.open(d.id) : chrome.downloads.show(d.id)),
      }, iconUrl ? h('img', { class: 'fav', src: iconUrl }) : icon('download'),
      h('div', { class: 't' }, name, d.state === 'in_progress' ? h('div', { class: 'dl-bar' }, h('i', { style: { width: pct + '%' } })) : null),
      h('span', { class: 'm' }, status));
    }));
    body.replaceChildren(rows.length ? h('div', { class: 'w-list' }, rows) : h('div', { class: 'empty' }, 'No downloads.'),
      h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '6px' } }, h('button', { class: 'btn sm ghost', onclick: () => ctx.openPanel('downloads') }, 'Open Downloads')));
  },
};

// ======================================================================
// Feeds (RSS / Atom)
// ======================================================================
function parseFeed(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  if (doc.querySelector('parsererror')) throw new Error('Not a valid RSS/Atom feed');
  const title = doc.querySelector('channel > title, feed > title')?.textContent?.trim() || '';
  const items = [...doc.querySelectorAll('item, entry')].map((it) => {
    const link = it.querySelector('link[href]')?.getAttribute('href') || it.querySelector('link')?.textContent?.trim() || '';
    const date = it.querySelector('pubDate, published, updated, date')?.textContent?.trim();
    return { title: it.querySelector('title')?.textContent?.trim() || link, link, time: date ? Date.parse(date) : NaN };
  });
  return { title, items };
}

export const loadFeed = (url) => cached(`feed:${url}`, 30 * 60e3, async () => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return parseFeed(await r.text());
});

const feeds = {
  name: 'Feeds',
  icon: 'rss',
  desc: 'Latest articles from an RSS or Atom feed.',
  defaults: () => ({ url: '', count: 8 }),
  fields: () => [
    { key: 'url', label: 'Feed URL', type: 'text', placeholder: 'https://example.com/feed.xml' },
    { key: 'count', label: 'Items to show', type: 'number', min: 1, max: 30 },
  ],
  async beforeSave(cfg) {
    if (cfg.url) {
      try { new URL(cfg.url); } catch { throw new Error('Enter a full feed URL starting with https://'); }
      const ok = await requestOrigin(cfg.url);
      if (!ok) throw new Error('Access to that site is needed to read its feed.');
    }
    return cfg;
  },
  async render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    if (!c.url) { body.replaceChildren(h('div', { class: 'w-error' }, 'No feed set yet.', h('button', { class: 'btn sm primary', onclick: () => ctx.openSettings() }, 'Add a feed URL'))); return; }
    body.replaceChildren(spinner());
    try {
      const data = await loadFeed(c.url);
      if (!w.config.title && data.title) ctx.setTitle(data.title);
      body.replaceChildren(data.items.length ? h('div', {}, data.items.slice(0, c.count).map((it) => h('a', {
        class: 'fd-item', href: it.link, onclick: (e) => linkClick(e, it.link, ctx),
      }, h('b', {}, it.title), h('span', {}, [hostOf(it.link), Number.isFinite(it.time) ? timeAgo(it.time) : ''].filter(Boolean).join(' · '))))) : h('div', { class: 'empty' }, 'This feed has no items.'));
    } catch (e) {
      const granted = await chrome.permissions.contains({ origins: [new URL(c.url).origin + '/*'] }).catch(() => false);
      body.replaceChildren(h('div', { class: 'w-error' }, granted ? `Couldn't load the feed (${e.message}).` : 'HomeShelf needs permission to read this feed.',
        granted ? h('button', { class: 'btn sm', onclick: () => ctx.rerender() }, 'Retry')
          : h('button', { class: 'btn sm primary', onclick: async () => { if (await requestOrigin(c.url)) ctx.rerender(); } }, 'Allow access')));
    }
  },
};

// ======================================================================
// Webpage
// ======================================================================
const webpage = {
  name: 'Webpage',
  icon: 'web',
  desc: 'Show any website inside a widget.',
  defaults: () => ({ url: '', height: 380, zoom: 80 }),
  fields: () => [
    { key: 'url', label: 'Web address', type: 'text', placeholder: 'https://…' },
    { key: 'height', label: 'Height (px)', type: 'number', min: 120, max: 1200 },
    { key: 'zoom', label: 'Zoom (%)', type: 'number', min: 30, max: 150 },
  ],
  async beforeSave(cfg) {
    if (cfg.url) {
      let u;
      try { u = new URL(/^https?:\/\//.test(cfg.url) ? cfg.url : 'https://' + cfg.url); } catch { throw new Error('Enter a valid web address.'); }
      cfg.url = u.toString();
      const ok = await allowFraming(cfg.url);
      if (!ok) throw new Error('Access to that site is needed to show it in a widget.');
    }
    return cfg;
  },
  render(body, w, ctx) {
    const c = { ...this.defaults(), ...w.config };
    if (!c.url) { body.replaceChildren(h('div', { class: 'w-error' }, 'No page set yet.', h('button', { class: 'btn sm primary', onclick: () => ctx.openSettings() }, 'Choose a page'))); return; }
    const z = Math.min(1.5, Math.max(0.3, (Number(c.zoom) || 100) / 100));
    const H = Number(c.height) || 380;
    const frame = h('iframe', {
      class: 'web-frame', src: c.url, loading: 'lazy', referrerpolicy: 'no-referrer',
      allow: 'clipboard-write; fullscreen',
      style: { width: `${100 / z}%`, height: `${H / z}px`, transform: `scale(${z})` },
    });
    body.replaceChildren(h('div', { class: 'web-wrap', style: { height: `${H}px` } }, frame));
    if (!w.config.title) ctx.setTitle(hostOf(c.url));
  },
};

// ---------- link helper ----------
function linkClick(e, url, ctx) {
  if (!/^https?:/i.test(url) || ctx.settings.openIn === 'new') {
    e.preventDefault();
    openUrl(url, e, { defaultNewTab: ctx.settings.openIn === 'new' });
  }
}

export const WIDGET_TYPES = { weather, currency, clock, calendar, tasks, mail, notes, bookmarks, readingList, history, topSites, downloads, feeds, webpage };
export const WIDGET_ORDER = ['weather', 'currency', 'clock', 'calendar', 'tasks', 'mail', 'notes', 'bookmarks', 'readingList', 'history', 'topSites', 'downloads', 'feeds', 'webpage'];
