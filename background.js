// Background script (a service worker in Chrome): side panel behaviour, right-click menu items.
import { FIREFOX, openSidePanel, readingList } from './shared/browser.js';
import { upgradeFrameRules, registerFrameScript, tabLeft } from './shared/frames.js';
import { mailFeed } from './shared/mail.js';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// ---------- icon links ----------
// Remember the icon address of sites the user has in HomeShelf, and only those, when they are open in a tab.
// It is kept with the user's data, so it survives updates.
async function saveIconLinks(tabs) {
  const found = tabs.flatMap(({ url, favIconUrl: icon }) => {
    if (!/^https?:/.test(url || '') || !icon) return [];
    const { origin, protocol } = new URL(url);
    const ok = icon.startsWith('https:') || (protocol === 'http:' && icon.startsWith('http:')) || (icon.startsWith('data:image/') && icon.length < 20000);
    return ok ? [[origin, icon]] : [];
  });
  if (!found.length) return;
  const { groups = [], panelBar, iconLinks = {} } = await chrome.storage.local.get(['groups', 'panelBar', 'iconLinks']);
  const mine = new Set();
  const add = (list) => list.forEach((t) => { if (Array.isArray(t.tiles)) add(t.tiles); else if (URL.canParse(t.url)) mine.add(new URL(t.url).origin); });
  add([...groups, ...(panelBar?.web || [])]);
  const next = Object.fromEntries(Object.entries(iconLinks).filter(([origin]) => mine.has(origin)));
  for (const [origin, icon] of found) if (mine.has(origin)) next[origin] = icon;
  if (JSON.stringify(next) !== JSON.stringify(iconLinks)) await chrome.storage.local.set({ iconLinks: next });
}
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (change.favIconUrl) saveIconLinks([tab]); });

// ---------- mail ----------
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if (m?.type !== 'mail-feed') return undefined;
  mailFeed().then(reply);
  return true; // the answer comes later
});

async function addMenus() {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: 'hb-add-page', title: 'Add page to Start Page', contexts: ['page'] });
  chrome.contextMenus.create({ id: 'hb-add-link', title: 'Add link to Start Page', contexts: ['link'] });
  chrome.contextMenus.create({ id: 'hb-reading', title: 'Add page to Reading List', contexts: ['page'] });
  chrome.contextMenus.create({ id: 'hb-web', title: 'Add page to sidebar', contexts: ['page'] });
  chrome.contextMenus.create({ id: 'hb-sep', type: 'separator', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'hb-note', title: 'Add selection to Notes', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'hb-translate', title: 'Translate selection', contexts: ['selection'] });
}

// The toolbar button opens the side panel. Chrome does that by itself once told to.
const panelOnClick = async () => { if (!FIREFOX) await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {}); };
if (FIREFOX) {
  chrome.action.onClicked.addListener(() => { chrome.sidebarAction.toggle(); });
  chrome.tabs.onUpdated.addListener((id, { url }) => { if (url) tabLeft(id, url); });
  chrome.tabs.onRemoved.addListener((id) => { tabLeft(id); });
}

async function setup() {
  chrome.tabs.query({}).then(saveIconLinks).catch(() => {});
  await panelOnClick();
  await registerFrameScript().catch((e) => console.warn('HomeShelf: frame script', e.message));
  await upgradeFrameRules().catch((e) => console.warn('HomeShelf: frame rules', e.message));
  await addMenus();
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(panelOnClick);

function flash(tabId, text = '✓') {
  chrome.action.setBadgeBackgroundColor({ color: '#5d8dfb' });
  chrome.action.setBadgeText({ tabId, text });
  setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }), 1800);
}

// Picture of the page for thumbnail-style speed dials. The menu click gives one-time access to the tab.
async function pageThumb(tab) {
  try {
    const shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 80 });
    const bmp = await createImageBitmap(await (await fetch(shot)).blob());
    const W = 440, H = 275;
    const sw = Math.min(bmp.width, bmp.height * (W / H));
    const c = new OffscreenCanvas(W, H);
    c.getContext('2d').drawImage(bmp, 0, 0, sw, sw * (H / W), 0, 0, W, H);
    const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.75 })).arrayBuffer());
    let bin = '';
    for (const x of bytes) bin += String.fromCharCode(x);
    return `data:image/jpeg;base64,${btoa(bin)}`;
  } catch { return ''; }
}

async function addTile(url, title, thumb = '') {
  const { groups = [], activeGroup } = await chrome.storage.local.get(['groups', 'activeGroup']);
  if (!groups.length) return false;
  const g = groups.find((x) => x.id === activeGroup) || groups[0];
  if (g.tiles.some((t) => t.url === url)) return 'exists';
  let host = url;
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { /* keep url */ }
  g.tiles.push({ id: uid(), title: (title || host).slice(0, 60), url, added: Date.now(), ...(thumb && { thumb }) });
  await chrome.storage.local.set({ groups });
  return true;
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const windowId = tab?.windowId;
  switch (info.menuItemId) {
    case 'hb-note':
    case 'hb-translate': {
      // open first: it must run while the click still counts as a user gesture
      openSidePanel(windowId);
      const text = (info.selectionText || '').trim();
      if (info.menuItemId === 'hb-note') {
        chrome.storage.local.get('notes').then(async ({ notes = [] }) => {
          const now = Date.now();
          const note = { id: uid(), text, url: tab?.url || info.pageUrl || '', pageTitle: tab?.title || '', created: now, updated: now };
          notes.unshift(note);
          await chrome.storage.local.set({ notes });
          await chrome.storage.local.set({ panelRequest: { section: 'notes', noteId: note.id, ts: Date.now() } });
        });
      } else {
        chrome.storage.local.set({ panelRequest: { section: 'translate', text, ts: Date.now() } });
      }
      break;
    }
    case 'hb-web':
      openSidePanel(windowId);
      chrome.storage.local.set({ panelRequest: { section: 'bookmarks', addWeb: tab?.url || info.pageUrl, ts: Date.now() } });
      break;
    case 'hb-add-page':
      (tab ? pageThumb(tab) : Promise.resolve('')).then((thumb) => addTile(tab?.url || info.pageUrl, tab?.title, thumb)).then((r) => flash(tab?.id, r === 'exists' ? '=' : r ? '+1' : '!'));
      break;
    case 'hb-add-link':
      addTile(info.linkUrl, info.selectionText || '').then((r) => flash(tab?.id, r === 'exists' ? '=' : r ? '+1' : '!'));
      break;
    case 'hb-reading':
      if (readingList && /^https?:/.test(tab?.url || '')) {
        readingList.addEntry({ url: tab.url, title: tab.title || tab.url, hasBeenRead: false })
          .then(() => flash(tab.id), () => flash(tab.id, '='));
      }
      break;
    default:
  }
});
