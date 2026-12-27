// Storage layer: defaults, load/save helpers, notes, panel requests.
import { uid, setIconLinks } from './ui.js';
import { addFrameRule, originPatterns } from './frames.js';
import { CELL_SETS, cellFor } from './organize.js';

const T = (title, url) => ({ id: uid(), title, url });

// What a new user starts with: a few well-known sites for each category in organize.js.
export const DEFAULT_TILES = [
  T('Gmail', 'https://mail.google.com/'),
  T('Google Drive', 'https://drive.google.com/'),
  T('Notion', 'https://www.notion.so/'),
  T('Claude', 'https://claude.ai/'),
  T('ChatGPT', 'https://chatgpt.com/'),
  T('Google Gemini', 'https://gemini.google.com/'),
  T('GitHub', 'https://github.com/'),
  T('Stack Overflow', 'https://stackoverflow.com/'),
  T('MDN', 'https://developer.mozilla.org/'),
  T('Wikipedia', 'https://www.wikipedia.org/'),
  T('Khan Academy', 'https://www.khanacademy.org/'),
  T('Duolingo', 'https://www.duolingo.com/'),
  T('NASA', 'https://www.nasa.gov/'),
  T('Nat Geo', 'https://www.nationalgeographic.com/'),
  T('Britannica', 'https://www.britannica.com/'),
  T('Google Maps', 'https://www.google.com/maps'),
  T('Allrecipes', 'https://www.allrecipes.com/'),
  T('BBC', 'https://www.bbc.com/'),
];
const SHOPPING_TILES = [
  T('Amazon', 'https://www.amazon.com/'),
  T('eBay', 'https://www.ebay.com/'),
  T('AliExpress', 'https://www.aliexpress.com/'),
  T('Etsy', 'https://www.etsy.com/'),
  T('IKEA', 'https://www.ikea.com/'),
];

export function defaultWidgets() {
  return [
    { id: uid(), type: 'weather', size: 'normal', config: {} },
    { id: uid(), type: 'currency', size: 'normal', config: {} },
  ];
}

export function defaultGroups() {
  const cells = CELL_SETS[6].cells.map((c) => ({ ...c, id: uid() }));
  const cellId = (url) => cells.find((c) => c.name === cellFor(url)).id;
  return [
    { id: uid(), name: 'Home', cells, tiles: DEFAULT_TILES.map((t) => ({ ...t, id: uid(), cell: cellId(t.url) })), widgets: defaultWidgets() },
    { id: uid(), name: 'Shopping', tiles: SHOPPING_TILES.map((t) => ({ ...t, id: uid() })), widgets: [] },
  ];
}

export const DEFAULT_SETTINGS = {
  showSearch: true,
  tileStyle: 'icon',      // icon | thumb
  tileSize: 'm',          // xs | s | m | l | xl
  maxColumns: 7,          // 0 = as many as fit
  showTitles: true,       // true | 'hover' | false
  showAdd: true,
  allowDrag: true,
  cellColumns: 0,         // 0 = automatic
  cellStyle: 'cards',     // cards | lines
  fitScreen: true,
  reopen: 'last',         // last | first | default
  defaultGroup: '',
  openIn: 'current',      // current | new
  iconSource: 'google',   // google | browser | duckduckgo
  showWidgets: true,
  widgetColumns: 2,
  widgetOpacity: 100,
  bgType: 'default',      // default | preset | daily | color | image
  bgPreset: 'dusk',
  bgColor: '#38383d',
  bgImage: '',
  bgDim: 30,
  accent: '#5d8dfb',
  showRail: true,
  showNav: true,
  pageWidth: 'normal',    // narrow | normal | wide
};

export const BG_PRESETS = {
  dusk: ['Dusk', 'linear-gradient(160deg, #2b3350 0%, #57486f 48%, #b0657a 100%)'],
  aurora: ['Aurora', 'radial-gradient(900px 600px at 20% 0%, #1f7a6d 0%, transparent 70%), radial-gradient(1000px 700px at 90% 20%, #39468f 0%, transparent 70%), #141c2c'],
  dunes: ['Dunes', 'linear-gradient(170deg, #40344a 0%, #8a5a4c 55%, #c99a62 100%)'],
  forest: ['Forest', 'linear-gradient(165deg, #16241f 0%, #2c4d40 60%, #6b8a5e 100%)'],
  ocean: ['Ocean', 'linear-gradient(180deg, #12233a 0%, #1f4e6b 60%, #3f8795 100%)'],
  graphite: ['Graphite', 'linear-gradient(180deg, #2c2c30 0%, #1b1b1e 100%)'],
};

export async function loadState() {
  const st = await chrome.storage.local.get(['groups', 'activeGroup', 'settings', 'iconLinks']);
  setIconLinks(st.iconLinks);
  let groups = st.groups;
  if (!Array.isArray(groups) || !groups.length) {
    groups = defaultGroups();
    await chrome.storage.local.set({ groups, activeGroup: groups[0].id });
  }
  const settings = { ...DEFAULT_SETTINGS, ...(st.settings || {}) };
  await migrateTasks(groups);
  const want = settings.reopen === 'first' ? groups[0].id : settings.reopen === 'default' ? settings.defaultGroup : st.activeGroup;
  const activeGroup = groups.some((g) => g.id === want) ? want : groups[0].id;
  return { groups, settings, activeGroup };
}

export const saveGroups = (groups) => chrome.storage.local.set({ groups });

// chrome.storage hands objects back with keys sorted, so compare with a key-order-independent JSON.
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).filter((k) => v[k] !== undefined && typeof v[k] !== 'function').sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}
export const saveSettings = (settings) => chrome.storage.local.set({ settings });

// ---------- notes (shared by widget and side panel) ----------
export async function getNotes() {
  const { notes = [] } = await chrome.storage.local.get('notes');
  return notes;
}
export async function saveNotes(notes) { await chrome.storage.local.set({ notes }); }
export async function addNote({ text = '', url = '', title = '' } = {}) {
  const notes = await getNotes();
  const now = Date.now();
  const note = { id: uid(), text, url, pageTitle: title, created: now, updated: now };
  notes.unshift(note);
  await saveNotes(notes);
  return note;
}
export function noteTitle(n) {
  const first = (n.text || '').split('\n').find((l) => l.trim());
  return (first || 'Untitled note').replace(/^#+\s*/, '').slice(0, 120);
}

// ---------- side panel requests ----------
export function requestPanel(section, extra = {}) {
  return chrome.storage.local.set({ panelRequest: { section, ...extra, ts: Date.now() } });
}

// ---------- simple cache ----------
export async function cacheGet(key, maxAgeMs) {
  const k = 'cache:' + key;
  const { [k]: v } = await chrome.storage.local.get(k);
  if (!v) return null;
  if (maxAgeMs != null && Date.now() - v.t > maxAgeMs) return { stale: true, data: v.d };
  return { stale: false, data: v.d };
}
export function cacheSet(key, data) {
  return chrome.storage.local.set({ ['cache:' + key]: { t: Date.now(), d: data } });
}

// ---------- framing (webpage widget, web panels) ----------
export const canFrame = (url) => chrome.permissions.contains({ origins: originPatterns(url) }).catch(() => false);
/** Must be called straight from a click: Chrome shows its permission prompt. */
export async function allowFraming(...urls) {
  const origins = [...new Set(urls.flatMap(originPatterns))];
  const granted = await chrome.permissions.request({ origins }).catch(() => false);
  if (!granted) return false;
  for (const url of urls) await addFrameRule(url); // one at a time: each picks the next free rule id
  return true;
}

export async function requestOrigin(url) {
  const u = new URL(url);
  return chrome.permissions.request({ origins: [`${u.protocol}//${u.hostname}/*`] }).catch(() => false);
}

// ---------- small lists: tasks, events, feeds, contacts, saved sessions ----------
export async function getList(key) {
  const { [key]: v } = await chrome.storage.local.get(key);
  return Array.isArray(v) ? v : [];
}
export const setList = (key, value) => chrome.storage.local.set({ [key]: value });

/** Homebase 1.0 kept tasks inside each Tasks widget. Move them to the shared list the panel uses. */
async function migrateTasks(groups) {
  const moved = [];
  for (const g of groups) {
    for (const w of g.widgets || []) {
      if (w.type !== 'tasks' || !Array.isArray(w.config?.items)) continue;
      const list = w.config.title || 'Tasks';
      moved.push(...w.config.items.map((t) => ({ ...t, list })));
      delete w.config.items;
      w.config.list = list;
    }
  }
  if (!moved.length) return;
  const have = await getList('tasks');
  const ids = new Set(have.map((t) => t.id));
  await chrome.storage.local.set({ groups, tasks: [...have, ...moved.filter((t) => !ids.has(t.id))] });
}

// ---------- panel bar ----------
export const DEFAULT_BAR_ORDER = ['bookmarks', 'downloads', 'history', 'notes', 'translate', 'window', 'reading', 'mail', 'contacts', 'calendar', 'tasks', 'feeds', 'sessions'];
export const DEFAULT_BAR = {
  order: DEFAULT_BAR_ORDER, hidden: [], web: [], removed: [],
  dividers: ['mail'], // buttons with a line above them
  side: 'left', floating: false, autoClose: true, width: 340, widths: {}, floats: {},
  navControls: true, zoomControls: false, folderBadge: true,
  open: false, section: 'bookmarks',
};
export function normalizeBar(b) {
  const bar = { ...structuredClone(DEFAULT_BAR), ...(b || {}) };
  bar.order = [...bar.order.filter((id) => DEFAULT_BAR_ORDER.includes(id)), ...DEFAULT_BAR_ORDER.filter((id) => !bar.order.includes(id))];
  if (!Array.isArray(bar.dividers)) bar.dividers = [...DEFAULT_BAR.dividers];
  return bar;
}
export async function getBar() {
  const { panelBar } = await chrome.storage.local.get('panelBar');
  return normalizeBar(panelBar);
}
export const saveBar = (panelBar) => chrome.storage.local.set({ panelBar });

export const BACKUP_KEYS = ['groups', 'settings', 'notes', 'activeGroup', 'tasks', 'events', 'feeds', 'contacts', 'savedSessions', 'panelBar'];
