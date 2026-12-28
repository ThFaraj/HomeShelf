// Everything that differs between Chrome (and Brave) and Firefox. No DOM access: the background script imports this too.
import './ladybird.js'; // first: it adds what Ladybird is missing

// Ladybird follows Firefox, so it counts as Firefox here.
export const FIREFOX = chrome.runtime.getURL('').startsWith('moz-extension:');
/** For messages. */
export const BROWSER = 'Ladybird';

// ---------- side panel ----------
/** Must be called straight from a click, before any await. */
export function openSidePanel(windowId) {
  if (FIREFOX) return chrome.sidebarAction.open().catch(() => {});
  return windowId == null ? undefined : chrome.sidePanel.open({ windowId }).catch(() => {});
}

// ---------- bookmarks ----------
export const BM_ROOT = FIREFOX ? 'root________' : '0';
export const BM_BAR = FIREFOX ? 'toolbar_____' : '1';
export const BM_OTHER = FIREFOX ? 'unfiled_____' : '2';
/** A saved folder id. One that came from the other browser in a backup becomes the bookmarks bar. */
export const bookmarkFolder = (id) => (id && /^\d+$/.test(id) !== FIREFOX ? id : BM_BAR);
/** Firefox lists separators among the bookmarks. */
export const noSeparators = (nodes = []) => nodes.filter((n) => n.type !== 'separator');

// ---------- reading list ----------
// Firefox has none for extensions, so HomeShelf keeps its own there, with the same methods and events as Chrome's.
function ownReadingList() {
  const KEY = 'readingList';
  const get = async () => (await chrome.storage.local.get(KEY))[KEY] || [];
  // one change at a time, so two quick ones don't overwrite each other
  let last = Promise.resolve();
  const change = (fn) => {
    const run = last.then(async () => chrome.storage.local.set({ [KEY]: fn(await get()) }));
    last = run.catch(() => {});
    return run;
  };
  const onEntryUpdated = {
    listeners: new Map(),
    addListener(f) {
      const g = (ch, area) => { if (area === 'local' && ch[KEY]) f(); };
      this.listeners.set(f, g); chrome.storage.onChanged.addListener(g);
    },
    removeListener(f) { chrome.storage.onChanged.removeListener(this.listeners.get(f)); this.listeners.delete(f); },
  };
  return {
    onEntryUpdated, // fires for every change
    query: async ({ hasBeenRead } = {}) => (await get()).filter((e) => hasBeenRead == null || e.hasBeenRead === hasBeenRead),
    addEntry: ({ url, title, hasBeenRead }) => change((list) => {
      if (list.some((e) => e.url === url)) throw new Error('Entry already exists');
      return [...list, { url, title, hasBeenRead, creationTime: Date.now() }];
    }),
    updateEntry: ({ url, ...data }) => change((list) => list.map((e) => (e.url === url ? { ...e, ...data } : e))),
    removeEntry: ({ url }) => change((list) => list.filter((e) => e.url !== url)),
  };
}
export const readingList = FIREFOX ? ownReadingList() : chrome.readingList;

// ---------- site icons ----------
// Chrome has an address for icons it already knows. Firefox only gives them with open tabs and top sites.
let localIcons = new Map();
export async function loadLocalIcons() {
  if (!FIREFOX) return;
  const [tabs, top] = await Promise.all([chrome.tabs.query({}).catch(() => []), chrome.topSites.get({ includeFavicon: true }).catch(() => [])]);
  localIcons = new Map([...top.map((s) => [s.url, s.favicon]), ...tabs.map((t) => [t.url, t.favIconUrl])]
    .filter(([url, icon]) => /^https?:/.test(url || '') && icon?.startsWith('data:')).map(([url, icon]) => [new URL(url).origin, icon]));
}
/** The browser's own copy of a site's icon, never fetched from the network. '' when Firefox has none to give. */
export function browserFavicon(pageUrl, size = 32) {
  if (FIREFOX) return (URL.canParse(pageUrl) && localIcons.get(new URL(pageUrl).origin)) || '';
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', pageUrl);
  u.searchParams.set('size', String(size));
  return u.toString();
}
