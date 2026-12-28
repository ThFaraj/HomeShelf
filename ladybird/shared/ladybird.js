// Ladybird has most of Firefox's extension features, but not all of them (checked with 2026.52.1).
// This fills the gaps before the rest of HomeShelf runs. Each one is skipped once Ladybird has the real thing.
// No DOM access at load: the background script imports this too.

const add = (target, name, value) => { if (target && target[name] === undefined) target[name] = value; };

/** A feature that can't work yet. It fails with a message for the user instead of a script error. */
function missing(what) {
  return async () => { throw Object.assign(new Error(`Ladybird can’t ${what} yet`), { ladybird: true }); };
}

// Top sites: worked out from the history, one entry for each site, most visited first.
add(chrome, 'topSites', {
  async get() {
    const items = await chrome.history.search({ text: '', startTime: 0, maxResults: 1000 });
    const sites = new Map();
    for (const { url, title, visitCount = 1 } of items) {
      if (!/^https?:/.test(url || '')) continue;
      const { origin } = new URL(url);
      const s = sites.get(origin) || { url: `${origin}/`, title: '', visits: 0, best: 0 };
      s.visits += visitCount;
      if (title && visitCount > s.best) { s.title = title; s.best = visitCount; }
      sites.set(origin, s);
    }
    return [...sites.values()].sort((a, b) => b.visits - a.visits).slice(0, 12).map(({ url, title }) => ({ url, title }));
  },
});

// Rules that let sites which refuse framing open in web panels: Ladybird 2026.53 is due to add them. Without them,
// only sites that allow framing load there.
add(chrome, 'declarativeNetRequest', {
  getDynamicRules: async () => [], getSessionRules: async () => [],
  updateDynamicRules: async () => {}, updateSessionRules: async () => {},
});

// There are no tab groups, so moving a tab in the Windows & Tabs panel has no group to join or leave.
for (const name of ['group', 'ungroup']) {
  const real = chrome.tabs?.[name];
  if (real) chrome.tabs[name] = (...args) => real.apply(chrome.tabs, args).catch((e) => { if (!/not supported/i.test(e?.message)) throw e; });
}

// Bookmarks and history can be read but not changed.
for (const name of ['create', 'update', 'move', 'remove', 'removeTree']) add(chrome.bookmarks, name, missing('let extensions change bookmarks'));
add(chrome.history, 'deleteUrl', missing('let extensions remove history'));
add(chrome.commands, 'openShortcutSettings', missing('open its shortcut settings from here'));

// Ladybird has these, but they only fail. Say so in plain words.
const downloads = {
  pause: 'pause downloads', resume: 'resume downloads', open: 'open downloaded files from here',
  show: 'show downloads in their folder', showDefaultFolder: 'open the downloads folder', removeFile: 'delete downloaded files',
};
if (chrome.downloads) {
  // It can't sort them or search them by text either: get them all and do that here.
  const search = chrome.downloads.search;
  chrome.downloads.search = async ({ query, orderBy, limit, ...rest } = {}) => {
    let items = await search.call(chrome.downloads, rest);
    for (const word of query || []) items = items.filter((d) => `${d.filename} ${d.url}`.toLowerCase().includes(word.toLowerCase()));
    if (orderBy?.[0] === '-startTime') items.sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
    return limit ? items.slice(0, limit) : items;
  };
  for (const [name, what] of Object.entries(downloads)) {
    const real = chrome.downloads[name];
    chrome.downloads[name] = async (...args) => {
      try { return await real.apply(chrome.downloads, args); } catch (e) {
        if (/not supported/i.test(e?.message)) return missing(what)();
        throw e;
      }
    };
  }
}

// Buttons that don't handle a failure themselves show it as a short message.
if (globalThis.document) {
  addEventListener('unhandledrejection', async (e) => {
    if (!e.reason?.ladybird) return;
    e.preventDefault();
    (await import('./ui.js')).toast(e.reason.message);
  });
}
