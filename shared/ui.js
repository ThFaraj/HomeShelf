// Small UI toolkit shared by the start page and the side panel.

import { bundledIcon } from './site-icons.js';
import { browserFavicon } from './browser.js';

// ---------- element builder ----------
// Turns the extension's own icon and chart markup into nodes. Never pass it user or web content.
export function svgNode(markup) {
  return document.adoptNode(new DOMParser().parseFromString(markup, 'text/html').body.firstElementChild);
}

const parsedIcons = new Map();
export function iconNode(markup) {
  if (!parsedIcons.has(markup)) parsedIcons.set(markup, svgNode(markup));
  return parsedIcons.get(markup).cloneNode(true);
}

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv;
      }
    }
    else if (k === 'icon') el.append(iconNode(v));
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function debounce(fn, ms = 200) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ---------- icons (hand-drawn 24px stroke icons) ----------
const S = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const ICONS = {
  bookmark: S('<path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z"/>'),
  reading: S('<circle cx="6.5" cy="15" r="3.3"/><circle cx="17.5" cy="15" r="3.3"/><path d="M9.8 15h4.4"/><path d="M3.3 14 5.5 7h1.8M20.7 14 18.5 7h-1.8"/>'),
  download: S('<path d="M12 3.5v11"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M4.5 19.5h15"/>'),
  history: S('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5v4h4"/><path d="M12 7.5v4.8l3 1.9"/>'),
  notes: S('<path d="M5.5 3.5h9l4 4v13h-13z"/><path d="M14 3.5v4.5h4.5"/><path d="M8.5 12.5h7M8.5 16h4.5"/>'),
  translate: S('<path d="M3.5 5.5h9M8 3.5v2"/><path d="M10.5 5.5c-.5 3.6-2.8 6.6-6.5 8.2"/><path d="M5.7 8.5c1 2 2.6 3.6 4.8 4.6"/><path d="m12.5 20.5 4-9.5 4 9.5M14 17.3h5"/>'),
  window: S('<rect x="3" y="4.5" width="18" height="15" rx="2.2"/><path d="M3 9h18"/><path d="M6.5 6.8h.01M9.3 6.8h.01"/>'),
  home: S('<path d="m3.5 11 8.5-7 8.5 7"/><path d="M5.5 9.5v10h13v-10"/><path d="M10 19.5v-5h4v5"/>'),
  settings: S('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  more: S('<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>'),
  close: S('<path d="M6 6l12 12M18 6 6 18"/>'),
  divider: S('<path d="M3.5 12h17"/><path d="M8 6h8M8 18h8" opacity=".5"/>'),
  search: S('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>'),
  swap: S('<path d="M7 4v15M3.5 7.5 7 4l3.5 3.5"/><path d="M17 20V5M13.5 16.5 17 20l3.5-3.5"/>'),
  swapH: S('<path d="M4 8h15M15.5 4.5 19 8l-3.5 3.5"/><path d="M20 16H5M8.5 12.5 5 16l3.5 3.5"/>'),
  trash: S('<path d="M4.5 7h15"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/>'),
  edit: S('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  external: S('<path d="M14 4.5h5.5V10"/><path d="M19.5 4.5 11 13"/><path d="M18 14v5.5H4.5V6H10"/>'),
  folder: S('<path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v9.3a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/>'),
  folderOpen: S('<path d="M3.5 18V6.5A1.5 1.5 0 0 1 5 5h4.2l2 2.2H18a1.5 1.5 0 0 1 1.5 1.5V10"/><path d="M3.5 18 6 11h15l-2.5 7z"/>'),
  chevron: S('<path d="m9 6 6 6-6 6"/>'),
  chevronDown: S('<path d="m6 9 6 6 6-6"/>'),
  chevronLeft: S('<path d="m15 6-6 6 6 6"/>'),
  check: S('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  refresh: S('<path d="M20 11a8 8 0 0 0-14.7-4.3L3.5 9"/><path d="M3.5 4v5h5"/><path d="M4 13a8 8 0 0 0 14.7 4.3l1.8-2.3"/><path d="M20.5 20v-5h-5"/>'),
  pause: S('<path d="M8.5 5v14M15.5 5v14"/>'),
  play: S('<path d="M7 4.5v15l12-7.5z"/>'),
  stop: S('<rect x="6" y="6" width="12" height="12" rx="1.5"/>'),
  folderShow: S('<path d="M3.5 6.5A1.5 1.5 0 0 1 5 5h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v9.3a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/><circle cx="12" cy="13.5" r="2.2"/>'),
  copy: S('<rect x="8.5" y="8.5" width="11" height="11" rx="1.8"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
  link: S('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>'),
  globe: S('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5s1.1-6.1 3.5-8.5z"/>'),
  grid: S('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  widgets: S('<rect x="3.5" y="4" width="8" height="7" rx="1.5"/><rect x="3.5" y="14" width="8" height="6" rx="1.5"/><rect x="14" y="4" width="6.5" height="16" rx="1.5"/>'),
  calendar: S('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M7.5 13h.01M12 13h.01M16.5 13h.01M7.5 16.5h.01M12 16.5h.01"/>'),
  clock: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  tasks: S('<path d="m4 6.5 1.5 1.5 3-3"/><path d="m4 12.5 1.5 1.5 3-3"/><path d="m4 18.5 1.5 1.5 3-3"/><path d="M11.5 7h8.5M11.5 13h8.5M11.5 19h8.5"/>'),
  rss: S('<path d="M5 11a8 8 0 0 1 8 8"/><path d="M5 5a14 14 0 0 1 14 14"/><circle cx="6" cy="18" r="1.4" fill="currentColor"/>'),
  star: S('<path d="m12 3.8 2.5 5.2 5.6.8-4 4 1 5.6L12 16.8l-5.1 2.6 1-5.6-4-4 5.6-.8z"/>'),
  money: S('<circle cx="12" cy="12" r="8.5"/><path d="M14.8 8.8c-.6-.9-1.7-1.3-2.8-1.3-1.6 0-2.8.8-2.8 2.1 0 3 5.8 1.6 5.8 4.6 0 1.3-1.3 2.2-3 2.2-1.2 0-2.4-.5-3-1.4"/><path d="M12 5.5v2M12 16.5v2"/>'),
  cloudSun: S('<path d="M8 3.5v1.3M3.5 8H4.8M4.8 4.8l.9.9M11.2 4.8l-.9.9"/><path d="M5.6 10.3A3.3 3.3 0 1 1 11 7.4"/><path d="M7.5 19.5h9.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.4A2.9 2.9 0 0 0 7.5 19.5z"/>'),
  web: S('<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3 8.5h18"/><path d="M8.5 13h7M8.5 16h4"/>'),
  drag: S('<circle cx="9" cy="6" r="1" fill="currentColor"/><circle cx="15" cy="6" r="1" fill="currentColor"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/><circle cx="9" cy="18" r="1" fill="currentColor"/><circle cx="15" cy="18" r="1" fill="currentColor"/>'),
  pin: S('<path d="M9 3.5h6l-1 5 3.5 3.5h-11L10 8.5z"/><path d="M12 12v8.5"/>'),
  volume: S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>'),
  thermometer: S('<path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v6.5"/>'),
  umbrella: S('<path d="M3.5 12a8.5 8.5 0 0 1 17 0z"/><path d="M12 12v6a2 2 0 0 0 4 0"/><path d="M12 3.5v-.5"/>'),
  wind: S('<path d="M3.5 9h11a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3.5 13h15a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3.5 17h7"/>'),
  droplet: S('<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/>'),
  upload: S('<path d="M12 15V4.5"/><path d="m7.5 9 4.5-4.5L16.5 9"/><path d="M4.5 15v4.5h15V15"/>'),
  importIcon: S('<path d="M12 4.5v10"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M4.5 15v4.5h15V15"/>'),
  sparkle: S('<path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z"/>'),
  mail: S('<rect x="3" y="5" width="18" height="14" rx="2.2"/><path d="m3.8 7 8.2 6.2L20.2 7"/>'),
  contacts: S('<circle cx="12" cy="8.3" r="3.8"/><path d="M4.5 20c.7-4 3.7-6 7.5-6s6.800 2 7.500 6"/>'),
  sessions: S('<rect x="3.500" y="7.500" width="14" height="12" rx="2"/><path d="M7 4.500h11.500a2 2 0 0 1 2 2V16"/><path d="M3.500 11.500h14"/>'),
  customize: S('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  phone: S('<rect x="7" y="3" width="10" height="18" rx="2.200"/><path d="M11 18h2"/>'),
  desktop: S('<rect x="3" y="4.500" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.500V20"/>'),
  sort: S('<path d="M7 5v14M3.800 15.800 7 19l3.200-3.200"/><path d="M13 7h7.500M13 12h5.500M13 17h3.500"/>'),
  minus: S('<path d="M5 12h14"/>'),
  image: S('<rect x="3.500" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.600"/><path d="m4 17 5-4 3.500 2.800L16 12l4.500 4"/>'),
  panelToggle: S('<rect x="3" y="4.500" width="18" height="15" rx="2.200"/><path d="M9 4.500v15"/>'),
  newTab: S('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 9v6M9 12h6"/>'),
};

// Weather glyphs
export const WEATHER_ICONS = {
  clearDay: S('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  clearNight: S('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" fill="currentColor" stroke="none" opacity=".85"/>'),
  partlyDay: ICONS.cloudSun,
  partlyNight: S('<path d="M13.5 3.8a5.5 5.5 0 0 0 6.7 6.7 5.5 5.5 0 0 1-6.7-6.7z"/><path d="M6.5 20h9a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.4A2.9 2.9 0 0 0 6.5 20z"/>'),
  cloudy: S('<path d="M7 19h10.5a4 4 0 0 0 .5-8A6 6 0 0 0 6.5 12.6 3.3 3.3 0 0 0 7 19z"/>'),
  fog: S('<path d="M7 13.5h10.5a3.8 3.8 0 0 0 .5-7.5A6 6 0 0 0 6.5 7.6"/><path d="M4 17h16M6 20.5h12"/>'),
  drizzle: S('<path d="M7 14.5h10.5a3.8 3.8 0 0 0 .5-7.5A6 6 0 0 0 6.5 8.6 3 3 0 0 0 7 14.5z"/><path d="M9 18v.5M13 18v.5M17 18v.5M11 21v.5M15 21v.5"/>'),
  rain: S('<path d="M7 14.5h10.5a3.8 3.8 0 0 0 .5-7.5A6 6 0 0 0 6.5 8.6 3 3 0 0 0 7 14.5z"/><path d="m9 17-1 3M13 17l-1 3M17 17l-1 3"/>'),
  snow: S('<path d="M7 14.5h10.5a3.8 3.8 0 0 0 .5-7.5A6 6 0 0 0 6.5 8.6 3 3 0 0 0 7 14.5z"/><path d="M8.5 18.5h.01M12 17.5h.01M15.5 18.5h.01M10 21h.01M14 21h.01"/>'),
  storm: S('<path d="M7 14.5h10.5a3.8 3.8 0 0 0 .5-7.5A6 6 0 0 0 6.5 8.6 3 3 0 0 0 7 14.5z"/><path d="m12.5 14.5-2 3.5h3l-2 3.5"/>'),
};

// ---------- favicons ----------
let _settingsIconSource = 'google';
let _iconLinks = {};
/** Icon addresses the sites themselves use, saved by the service worker: { origin: address }. */
export function setIconLinks(links) { _iconLinks = links || {}; }
export function setIconSource(src) { _settingsIconSource = src || 'google'; }

export function faviconFor(pageUrl, size = 64, source = _settingsIconSource) {
  try {
    const url = new URL(pageUrl);
    if (!/^https?:$/.test(url.protocol)) return browserFavicon(pageUrl, Math.min(size, 32));
    const own = bundledIcon(url);
    if (own) return own;
    if (source === 'google') return `https://www.google.com/s2/favicons?sz=${size >= 64 ? 128 : 64}&domain_url=${encodeURIComponent(url.origin)}`;
    if (source === 'duckduckgo') return `https://icons.duckduckgo.com/ip3/${url.hostname}.ico`;
  } catch { /* fall through */ }
  return browserFavicon(pageUrl, size);
}

export function letterIcon(title, url) {
  const text = (title || hostOf(url) || '?').trim();
  const letter = (text.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase();
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  const hue = hash % 360;
  return h('div', { class: 'letter-icon', style: { background: `hsl(${hue} 45% 42%)` } }, letter);
}

export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

export function normalizeUrl(input) {
  let s = (input || '').trim();
  if (!s) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(s) || /^localhost(:\d+)?/.test(s)) return 'https://' + s;
  return s;
}

export function looksLikeUrl(s) {
  s = (s || '').trim();
  if (!s || /\s/.test(s)) return false;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(s) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(s) || /^localhost(:\d+)?/.test(s);
}

// ---------- time ----------
export function timeAgo(ms) {
  const diff = Date.now() - ms;
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.round(hr / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined });
}

export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n < 10 && i ? n.toFixed(1) : Math.round(n)} ${u[i]}`;
}

export function dayLabel(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t - d) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

// ---------- context menu ----------
let _menu;
export function closeMenu() { _menu?.remove(); _menu = null; }

/** items: [{label, icon, onClick, danger, disabled, checked}] | 'sep' */
export function showMenu(x, y, items) {
  closeMenu();
  const menu = h('div', { class: 'ctx-menu', role: 'menu' });
  for (const it of items) {
    if (!it) continue;
    if (it === 'sep') { menu.append(h('div', { class: 'ctx-sep' })); continue; }
    if (it.header) { menu.append(h('div', { class: 'ctx-header' }, it.header)); continue; }
    const btn = h('button', {
      class: 'ctx-item' + (it.danger ? ' danger' : '') + (it.checked ? ' checked' : ''),
      role: 'menuitem', disabled: it.disabled,
      onclick: (e) => { e.stopPropagation(); closeMenu(); it.onClick?.(e); },
    }, h('span', { class: 'ctx-ico', icon: it.checked ? ICONS.check : it.icon }, it.dot ? h('span', { class: 'cell-dot', style: { '--cell': it.dot } }) : null), h('span', {}, it.label));
    menu.append(btn);
  }
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  const vw = innerWidth, vh = innerHeight;
  menu.style.left = Math.max(6, Math.min(x, vw - r.width - 6)) + 'px';
  menu.style.top = Math.max(6, Math.min(y, vh - r.height - 6)) + 'px';
  _menu = menu;
  menu.querySelector('.ctx-item:not([disabled])')?.focus({ preventScroll: true });
  return menu;
}
document.addEventListener('mousedown', (e) => { if (_menu && !_menu.contains(e.target)) closeMenu(); }, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
addEventListener('blur', closeMenu);
addEventListener('resize', closeMenu);

export function menuFromButton(btn, items) {
  const r = btn.getBoundingClientRect();
  return showMenu(r.left, r.bottom + 4, items);
}

// ---------- dialogs ----------
/**
 * openDialog({title, body: Node, actions: [{label, primary, danger, onClick -> false to keep open}], wide})
 */
export function openDialog({ title, body, actions = [], wide = false, onClose }) {
  const dlg = h('dialog', { class: 'dlg' + (wide ? ' wide' : '') });
  const close = () => { dlg.close(); };
  dlg.addEventListener('close', () => {
    const toasts = dlg.querySelector('.toast-wrap');
    if (toasts) document.body.append(toasts);
    dlg.remove(); onClose?.(); });
  const head = h('header', { class: 'dlg-head' },
    h('h2', {}, title),
    h('button', { class: 'icon-btn', title: 'Close', icon: ICONS.close, onclick: close }));
  const foot = h('footer', { class: 'dlg-foot' });
  for (const a of actions) {
    foot.append(h('button', {
      class: 'btn' + (a.primary ? ' primary' : '') + (a.danger ? ' danger' : '') + (a.left ? ' left' : ''),
      type: a.primary ? 'submit' : 'button',
      onclick: async (e) => {
        e.preventDefault();
        const r = await a.onClick?.(e);
        if (r !== false) close();
      },
    }, a.label));
  }
  const form = h('form', { class: 'dlg-form', method: 'dialog' }, head, h('div', { class: 'dlg-body' }, body), actions.length ? foot : null);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    foot.querySelector('.btn.primary')?.click();
  });
  dlg.append(form);
  document.body.append(dlg);
  dlg.showModal();
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  return { dlg, close };
}

export function confirmDialog(title, message, { okLabel = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    let done = false;
    openDialog({
      title,
      body: h('p', { class: 'muted' }, message),
      actions: [
        { label: 'Cancel', onClick: () => { done = true; resolve(false); } },
        { label: okLabel, primary: true, danger, onClick: () => { done = true; resolve(true); } },
      ],
      onClose: () => { if (!done) resolve(false); },
    });
  });
}

export function promptDialog(title, label, value = '', { okLabel = 'Save', placeholder = '' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const input = h('input', { class: 'input', value, placeholder, autofocus: true });
    openDialog({
      title,
      body: h('label', { class: 'field' }, h('span', {}, label), input),
      actions: [
        { label: 'Cancel', onClick: () => { done = true; resolve(null); } },
        { label: okLabel, primary: true, onClick: () => { done = true; resolve(input.value.trim()); } },
      ],
      onClose: () => { if (!done) resolve(null); },
    });
    setTimeout(() => { input.focus(); input.select(); }, 30);
  });
}

// ---------- form field helpers ----------
export function field(label, control, hint) {
  return h('label', { class: 'field' }, h('span', {}, label), control, hint ? h('small', { class: 'hint' }, hint) : null);
}
export function select(options, value, attrs = {}) {
  const s = h('select', { class: 'input', ...attrs });
  for (const o of options) {
    const [val, text] = Array.isArray(o) ? o : [o.value ?? o, o.label ?? o];
    const opt = h('option', { value: val }, text);
    if (String(val) === String(value)) opt.selected = true;
    s.append(opt);
  }
  return s;
}
export function toggle(checked, attrs = {}) {
  const input = h('input', { type: 'checkbox', ...attrs });
  input.checked = !!checked;
  return h('span', { class: 'switch' }, input, h('span', { class: 'switch-ui' }));
}

// ---------- toast ----------
export function toast(msg, { action, onAction, ms = action ? 6000 : 2400 } = {}) {
  // An open dialog blocks everything outside it, so the message has to live inside to be clickable.
  const home = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  const wrap = $('.toast-wrap') || h('div', { class: 'toast-wrap' });
  if (wrap.parentNode !== home) home.append(wrap);
  const t = h('div', { class: 'toast', role: 'status' }, msg, action ? h('button', { type: 'button', onclick: () => { t.remove(); onAction(); } }, action) : null);
  wrap.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}

// ---------- open helpers ----------
export async function openUrl(url, e, { defaultNewTab = false } = {}) {
  const newTab = defaultNewTab || e?.ctrlKey || e?.metaKey || e?.button === 1;
  const newWindow = e?.shiftKey;
  if (newWindow) return chrome.windows.create({ url });
  if (newTab) return chrome.tabs.create({ url, active: !(e?.ctrlKey || e?.metaKey || e?.button === 1) || defaultNewTab });
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab) return chrome.tabs.update(tab.id, { url });
  return chrome.tabs.create({ url });
}

const ICON_CACHE = 'hb-site-icons';
const iconCache = () => { try { return JSON.parse(localStorage.getItem(ICON_CACHE)) || {}; } catch { return {}; } };
/**
 * A large site logo. Tries the icon service, then the link the site uses, then its usual addresses, then a letter.
 * A result of 16 pixels or less is a placeholder globe or too blurry to use.
 */
export function siteIcon(title, url, cls = 'fav') {
  let origin;
  try { origin = new URL(url).origin; } catch { return letterIcon(title, url); }
  const first = faviconFor(url, 64);
  if (!/^https?:/.test(first) || !/^https?:/.test(origin)) return imgWithFallback(first, title, url, cls);
  const known = iconCache()[origin];
  const fresh = known && Date.now() - known.t < 7 * 864e5;
  const link = _iconLinks[origin];
  if (fresh && !known.src && !link) return letterIcon(title, url);
  const tries = [...new Set([(fresh && known.src) || first, first, ...(link ? [link] : []), `${origin}/apple-touch-icon.png`, `${origin}/favicon.svg`, `${origin}/favicon.ico`])];
  const remember = (src) => {
    if (fresh && known.src === src) return;
    try { localStorage.setItem(ICON_CACHE, JSON.stringify({ ...iconCache(), [origin]: { src, t: Date.now() } })); } catch { /* storage full */ }
  };
  let i = 0;
  const img = h('img', { class: cls, src: tries[0], alt: '', referrerpolicy: 'no-referrer' });
  const next = () => {
    if (++i < tries.length) { img.src = tries[i]; return; }
    if (navigator.onLine) remember('');
    img.replaceWith(letterIcon(title, url));
  };
  img.addEventListener('load', () => { if (img.naturalWidth > 16) remember(tries[i]); else next(); });
  img.addEventListener('error', next);
  return img;
}

export function imgWithFallback(src, title, url, cls = 'fav') {
  if (!src) return letterIcon(title, url);
  const img = h('img', { class: cls, src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => {
    const fb = browserFavicon(url || 'https://example.invalid', 32);
    if (fb && img.src !== fb) img.src = fb; else img.replaceWith(letterIcon(title, url));
  }, { once: false });
  return img;
}
