// The panel. The same code runs in three places:
//   page: docked inside the start page    side: the browser's side panel    full: one section as a whole page
import {
  BROWSER, FIREFOX, BM_ROOT, BM_BAR, BM_OTHER, noSeparators, readingList, loadLocalIcons, browserFavicon,
} from '../shared/browser.js';
import { otherLanguage } from '../shared/region.js';
import {
  h, $, ICONS, iconNode, debounce, faviconFor, imgWithFallback, siteIcon, hostOf, timeAgo, formatBytes, dayLabel,
  showMenu, openDialog, confirmDialog, promptDialog, field, select, toggle, toast, openUrl, normalizeUrl, setIconSource, setIconLinks,
} from '../shared/ui.js';
import {
  getNotes, saveNotes, addNote, noteTitle, DEFAULT_SETTINGS, DEFAULT_BAR, DEFAULT_BAR_ORDER, getBar, saveBar, normalizeBar, stableJson,
} from '../shared/store.js';
import { syncTabRules } from '../shared/frames.js';
import { createWebPanels } from './web.js';
import { registerExtraPanels } from './extra.js';

const SECTIONS = {
  bookmarks: ['Bookmarks', 'bookmark'],
  downloads: ['Downloads', 'download'],
  history: ['History', 'history'],
  notes: ['Notes', 'notes'],
  translate: ['Translate', 'translate'],
  window: ['Windows & Tabs', 'window'],
  reading: ['Reading List', 'reading'],
  mail: ['Mail', 'mail'],
  contacts: ['Contacts', 'contacts'],
  calendar: ['Calendar', 'calendar'],
  tasks: ['Tasks', 'tasks'],
  feeds: ['Feeds', 'rss'],
  sessions: ['Sessions', 'sessions'],
};

let host = 'side';
let hooks = {};
let bar = normalizeBar();
let lastBarJson = '';
let webPanels;
let current = null;
let unmount = null;
let showSeq = 0;
let myWindowId = null;
let lastRequestTs = 0;
const badges = {};

// ---------- view helpers ----------
const view = {
  title: (t) => { $('#title').textContent = t; },
  actions: (...nodes) => $('#actions').replaceChildren(...nodes.flat().filter(Boolean)),
  toolbar: (...nodes) => $('#toolbar').replaceChildren(...nodes.flat().filter(Boolean)),
  content: () => $('#content'),
  back: (fn) => {
    const b = $('#back');
    b.classList.toggle('hidden', !fn);
    b.onclick = fn || null;
  },
};
const iconBtn = (ic, title, onclick, extra = {}) => h('button', { type: 'button', class: 'icon-btn', title, 'aria-label': title, icon: ICONS[ic], onclick, ...extra });
const ico = (name) => h('span', { class: 'ico', icon: ICONS[name] });
function searchBox(placeholder, onInput, value = '') {
  const input = h('input', { class: 'input', type: 'search', placeholder, value, spellcheck: 'false', 'aria-label': placeholder });
  input.addEventListener('input', debounce(() => onInput(input.value.trim()), 180));
  return h('div', { class: 'search-box' }, h('span', { icon: ICONS.search }), input);
}
/** The web page in front, or undefined when that is HomeShelf itself or a browser page. */
async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, windowId: myWindowId ?? chrome.windows.WINDOW_ID_CURRENT });
  return /^(https?|file|ftp):/.test(tab?.url || '') ? tab : undefined;
}
function middleClickOpen(el, url) {
  el.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); chrome.tabs.create({ url, active: false }); } });
  el.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
}
function sortButton(options, get, set) {
  const b = iconBtn('sort', 'Sort', () => {
    const r = b.getBoundingClientRect();
    const [by, dir] = get();
    showMenu(r.left, r.bottom + 4, [
      { header: 'Sort by' },
      ...options.map(([k, label]) => ({ label, checked: by === k, onClick: () => set(k, dir) })),
      'sep',
      { label: 'Ascending', checked: dir > 0, disabled: by === 'manual', onClick: () => set(by, 1) },
      { label: 'Descending', checked: dir < 0, disabled: by === 'manual', onClick: () => set(by, -1) },
    ]);
  });
  return b;
}
function storedSort(key, fallback) {
  let v = fallback;
  try { v = JSON.parse(localStorage.getItem(key)) || fallback; } catch { /* use fallback */ }
  return { get: () => v, set: (...n) => { v = n; try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ } } };
}

// ---------- panel bar state ----------
function persistBar() { lastBarJson = stableJson(bar); return saveBar(bar); }
/** Change the bar, save it and redraw. */
function editBar(fn) { fn(bar); persistBar(); applyLayout(); renderRail(); onBarEdit?.(); }
let onBarEdit = null;

const isWeb = (id) => typeof id === 'string' && id.startsWith('web:');
const known = (id) => (isWeb(id) ? bar.web.some((w) => w.id === id) : id in SECTIONS);
const nameOf = (id) => (isWeb(id) ? bar.web.find((w) => w.id === id)?.title : SECTIONS[id]?.[0]) || '';
const isFloating = (id = current) => (bar.floats[id] ?? bar.floating);
const isOpen = () => host !== 'page' || bar.open;

function applyLayout() {
  const b = document.body;
  b.classList.toggle('panel-right', bar.side === 'right');
  if (host !== 'page') return;
  b.classList.toggle('panel-open', bar.open);
  b.classList.toggle('panel-floating', bar.open && isFloating());
  const w = Math.max(260, Math.min(bar.widths[current] ?? bar.width, Math.max(260, innerWidth - 120)));
  document.documentElement.style.setProperty('--panel-w', `${w}px`);
  hooks.onLayout?.();
}

export function closePanel() {
  if (host !== 'page' || !bar.open) return;
  bar.open = false; persistBar();
  leaveSection();
  applyLayout(); renderRail();
}
export function togglePanel() {
  if (bar.open) { closePanel(); return; }
  const shown = [...bar.order, ...bar.web.map((w) => w.id)].filter((id) => !bar.hidden.includes(id));
  show(shown.includes(bar.section) ? bar.section : shown[0] || bar.section);
}

// ---------- rail ----------
let dragBarId = null; // id of the button being dragged, or the owners array of a divider

// A divider belongs to the button below it. When that button is hidden, the line shows above the next one.
const siblings = (id) => (isWeb(id) ? bar.web.map((w) => w.id) : bar.order);
/** Buttons whose divider shows right above this one. `all` counts hidden buttons too, as the Customize dialog does. */
function dividerAbove(id, all = false) {
  let owners = [], first = true;
  for (const x of siblings(id)) {
    if (bar.dividers.includes(x)) owners.push(x);
    if (x === id) return first ? [] : owners;
    if (all || !bar.hidden.includes(x)) { owners = []; first = false; }
  }
  return [];
}
const canDivide = (id, all = false) => !dividerAbove(id, all).length && siblings(id).find((x) => all || !bar.hidden.includes(x)) !== id;
const moveDivider = (owners, to) => { bar.dividers = [...bar.dividers.filter((x) => !owners.includes(x) && x !== to), ...(to ? [to] : [])]; };
function removeDivider(owners) {
  const before = [...bar.dividers];
  editBar(() => moveDivider(owners));
  toast('Divider removed', { action: 'Undo', onAction: () => editBar((b) => { b.dividers = before; }) });
}
const canDropOn = (drag, id, all) => !!drag && drag !== id && (Array.isArray(drag) ? canDivide(id, all) : isWeb(drag) === isWeb(id));
/** Drop a button or divider above `id`. With `onDivider` the button lands above the line instead of below it. */
function dropOn(drag, id, { all = false, onDivider = false } = {}) {
  if (Array.isArray(drag)) { moveDivider(drag, id); return; }
  // lines keep their place: one above the dragged button passes to the button after it
  const list = siblings(drag);
  if (bar.dividers.includes(drag)) moveDivider([drag], list[list.indexOf(drag) + 1]);
  const owners = dividerAbove(id, all);
  moveBefore(drag, id);
  if (owners.length) moveDivider(owners, onDivider ? id : drag);
}
function railDivider(owners, below) {
  const el = h('div', { class: 'rail-sep own', role: 'separator', draggable: 'true', title: 'Drag to move, right-click to remove',
    oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); showMenu(e.clientX, e.clientY, [{ label: 'Remove divider', icon: ICONS.close, onClick: () => removeDivider(owners) }, 'sep', ...barMenuItems()]); } });
  el.addEventListener('dragstart', (e) => {
    dragBarId = owners; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hb-panel', 'divider');
    requestAnimationFrame(() => el.classList.add('dragging'));
  });
  el.addEventListener('dragend', () => { dragBarId = null; renderRail(); });
  const ok = () => dragBarId && !Array.isArray(dragBarId) && isWeb(dragBarId) === isWeb(below);
  el.addEventListener('dragover', (e) => { if (!ok()) return; e.preventDefault(); e.stopPropagation(); markDrop(el); });
  el.addEventListener('drop', (e) => { if (!ok()) return; e.preventDefault(); e.stopPropagation(); const d = dragBarId; dragBarId = null; if (d !== below) editBar(() => dropOn(d, below, { onDivider: true })); else editBar(() => passDividerDown(owners, below)); });
  return el;
}
/** Dropping the button right below a line onto that line moves it above the line. */
function passDividerDown(owners, id) { const list = siblings(id); moveDivider(owners, list.slice(list.indexOf(id) + 1).find((x) => !bar.hidden.includes(x))); }
function markDrop(el) {
  $('#rail').querySelectorAll('.drop-before').forEach((x) => x.classList.remove('drop-before'));
  el.classList.add('drop-before');
}
function railButton(id) {
  const web = isWeb(id) ? bar.web.find((w) => w.id === id) : null;
  const on = id === current && isOpen();
  const b = h('button', {
    type: 'button', class: `icon-btn${on ? ' on' : ''}${web ? ' web' : ''}`, title: nameOf(id), 'aria-label': nameOf(id), 'aria-pressed': on ? 'true' : 'false',
    draggable: 'true', dataset: { id },
    onclick: () => { if (on && host === 'page') closePanel(); else show(id); },
    oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); railMenu(e.clientX, e.clientY, id); },
  });
  if (web) {
    b.append(siteIcon(web.title, web.url));
    b.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); chrome.tabs.create({ url: web.url, active: false }); } });
    if (web.muted) b.append(h('span', { class: 'corner', icon: ICONS.mute }));
  } else b.append(iconNode(ICONS[SECTIONS[id][1]]));
  if (badges[id]) b.append(h('span', { class: 'badge' }, badges[id] > 99 ? '99+' : String(badges[id])));
  b.addEventListener('dragstart', (e) => {
    dragBarId = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hb-panel', id);
    requestAnimationFrame(() => b.classList.add('dragging'));
  });
  b.addEventListener('dragend', () => { dragBarId = null; renderRail(); });
  b.addEventListener('dragover', (e) => {
    if (!canDropOn(dragBarId, id)) return;
    e.preventDefault(); e.stopPropagation(); markDrop(b);
  });
  b.addEventListener('drop', (e) => {
    if (!canDropOn(dragBarId, id)) return;
    e.preventDefault(); e.stopPropagation();
    const moving = dragBarId; dragBarId = null;
    editBar(() => dropOn(moving, id));
  });
  return b;
}
function moveBefore(id, before) {
  const list = isWeb(id) ? bar.web : bar.order;
  const key = (x) => (typeof x === 'string' ? x : x.id);
  const from = list.findIndex((x) => key(x) === id);
  const [item] = list.splice(from, 1);
  const to = before == null ? list.length : list.findIndex((x) => key(x) === before);
  list.splice(to < 0 ? list.length : to, 0, item);
}

export function renderRail() {
  if (host === 'full') return;
  const rail = $('#rail');
  const shown = bar.order.filter((id) => !bar.hidden.includes(id));
  const withDividers = (ids) => ids.flatMap((id) => { const owners = dividerAbove(id); return [owners.length ? railDivider(owners, id) : null, railButton(id)]; }).filter(Boolean);
  const web = bar.web.filter((w) => !bar.hidden.includes(w.id));
  const top = rail.querySelector('.rail-scroll')?.scrollTop || 0;
  const scroll = h('div', { class: 'rail-scroll' }, withDividers(shown), h('div', { class: 'rail-sep' }), withDividers(web.map((w) => w.id)),
    iconBtn('plus', 'Add to sidebar', () => webPanels.addDialog(), { id: 'addWebPanel' }));
  // drop a link or tab on the bar to add it
  scroll.addEventListener('dragover', (e) => { if (!dragBarId && e.dataTransfer.types.includes('text/uri-list')) e.preventDefault(); });
  scroll.addEventListener('drop', (e) => {
    const url = (e.dataTransfer.getData('text/uri-list') || '').split('\n')[0].trim();
    if (dragBarId || !/^https?:/.test(url)) return;
    e.preventDefault(); e.stopPropagation(); webPanels.addDialog(url);
  });
  rail.replaceChildren(
    scroll,
    h('div', { class: 'rail-foot' },
      ...(hooks.railExtras?.(iconBtn) || []),
      host === 'side' ? iconBtn('home', 'Open Start Page', () => chrome.tabs.create({})) : null,
      iconBtn('customize', 'Customize sidebar', customizeDialog),
      iconBtn('settings', 'Settings', () => (hooks.openSettings ? hooks.openSettings() : chrome.tabs.create({ url: chrome.runtime.getURL('newtab/newtab.html#settings') }))),
      host === 'page' ? iconBtn('panelToggle', bar.open ? 'Hide panel (F4)' : 'Show panel (F4)', togglePanel) : null),
  );
  scroll.scrollTop = top;
}

function barMenuItems() {
  return [
    { label: 'Add to sidebar…', icon: ICONS.plus, onClick: () => webPanels.addDialog() },
    { label: 'Customize sidebar…', icon: ICONS.customize, onClick: customizeDialog },
    { label: bar.side === 'left' ? 'Move panel to the right' : 'Move panel to the left', icon: ICONS.swapH, onClick: () => editBar((b) => { b.side = b.side === 'left' ? 'right' : 'left'; }) },
    bar.removed.length ? { label: 'Removed sites…', icon: ICONS.history, onClick: () => webPanels.removedDialog() } : null,
    { label: 'Reset bar to default', icon: ICONS.refresh, onClick: resetBar },
  ];
}
function resetBar() {
  editBar((b) => { b.order = [...DEFAULT_BAR_ORDER]; b.hidden = []; b.dividers = [...DEFAULT_BAR.dividers]; b.widths = {}; b.floats = {}; b.side = DEFAULT_BAR.side; b.floating = false; });
  toast('Panel bar reset. Your web panels were kept.');
}
function railMenu(x, y, id) {
  const web = isWeb(id) ? bar.web.find((w) => w.id === id) : null;
  const page = host === 'page';
  const above = dividerAbove(id);
  showMenu(x, y, [
    { label: 'Open', icon: ICONS.panelToggle, onClick: () => show(id) },
    ...(web ? webPanels.menuItems(web) : []),
    page ? 'sep' : null,
    page ? { label: 'Separate Width', checked: id in bar.widths, onClick: () => editBar((b) => { if (id in b.widths) delete b.widths[id]; else b.widths[id] = b.width; }) } : null,
    page ? { label: 'Floating', checked: isFloating(id), onClick: () => editBar((b) => { b.floats[id] = !isFloating(id); }) } : null,
    'sep',
    above.length ? { label: 'Remove divider above', icon: ICONS.divider, onClick: () => removeDivider(above) }
      : { label: 'Add divider above', icon: ICONS.divider, disabled: !canDivide(id), onClick: () => editBar(() => moveDivider([], id)) },
    { label: web ? 'Hide from sidebar' : 'Remove from sidebar', icon: ICONS.close, onClick: () => hideFromBar(id) },
    web ? { label: 'Remove site', icon: ICONS.trash, danger: true, onClick: () => webPanels.remove(web.id) } : null,
    'sep',
    ...barMenuItems(),
  ]);
}
function setHidden(id, off) {
  if (off && id === current) closePanel(); // don't leave a panel open whose button is gone
  editBar((b) => { b.hidden = b.hidden.filter((x) => x !== id); if (off) b.hidden.push(id); });
}
function hideFromBar(id) {
  setHidden(id, true);
  toast(`${nameOf(id)} ${isWeb(id) ? 'hidden' : 'removed'}. Use + to bring it back.`, { action: 'Undo', onAction: () => setHidden(id, false) });
}

function customizeDialog() {
  const list = h('div', { class: 'cust-list' });
  let dragging = null;
  let drawn = '';
  const over = (el) => { list.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); el.classList.add('over'); };
  const state = () => JSON.stringify([bar.order, bar.hidden, bar.dividers, bar.web.map((w) => w.id)]);
  const draw = () => {
    drawn = state();
    const row = (id) => {
      const t = toggle(!bar.hidden.includes(id), { 'aria-label': `Show ${nameOf(id)}` });
      t.querySelector('input').addEventListener('change', (e) => { onBarEdit = null; setHidden(id, !e.target.checked); drawn = state(); onBarEdit = sync; });
      const web = isWeb(id) ? bar.web.find((w) => w.id === id) : null;
      const el = h('div', { class: 'cust-row', draggable: 'true' }, h('span', { class: 'ico grip', icon: ICONS.drag }),
        web ? siteIcon(web.title, web.url) : ico(SECTIONS[id][1]), h('span', { class: 't' }, nameOf(id)),
        web ? iconBtn('trash', `Remove ${web.title}`, () => { webPanels.remove(id); draw(); }) : null, t);
      el.addEventListener('dragstart', (e) => { dragging = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hb-panel', id); });
      el.addEventListener('dragover', (e) => { if (canDropOn(dragging, id, true)) { e.preventDefault(); over(el); } });
      el.addEventListener('drop', (e) => { if (!canDropOn(dragging, id, true)) return; e.preventDefault(); const d = dragging; dragging = null; editBar(() => dropOn(d, id, { all: true })); draw(); });
      el.addEventListener('dragend', () => { dragging = null; draw(); });
      return el;
    };
    const divider = (id) => {
      const el = h('div', { class: 'cust-row cust-sep', draggable: 'true', dataset: { above: id } }, h('span', { class: 'ico grip', icon: ICONS.drag }), h('span', { class: 'line' }),
        iconBtn('trash', 'Remove divider', () => { editBar(() => moveDivider([id])); draw(); }));
      const ok = () => dragging && !Array.isArray(dragging) && dragging !== id && isWeb(dragging) === isWeb(id);
      el.addEventListener('dragstart', (e) => { dragging = [id]; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hb-panel', 'divider'); });
      el.addEventListener('dragover', (e) => { if (ok()) { e.preventDefault(); over(el); } });
      el.addEventListener('drop', (e) => { if (!ok()) return; e.preventDefault(); const d = dragging; dragging = null; editBar(() => dropOn(d, id, { all: true, onDivider: true })); draw(); });
      el.addEventListener('dragend', () => { dragging = null; draw(); });
      return el;
    };
    const rows = (ids) => ids.flatMap((id) => (dividerAbove(id, true).length ? [divider(id), row(id)] : [row(id)]));
    list.replaceChildren(...rows(bar.order), ...(bar.web.length ? [h('div', { class: 'section-label' }, 'Your sites'), ...rows(bar.web.map((w) => w.id))] : []));
  };
  const sync = () => { if (!dragging && state() !== drawn) draw(); }; // e.g. after Undo
  onBarEdit = sync;
  draw();
  const addDivider = () => {
    const id = [...bar.order, ...bar.web.map((w) => w.id)].findLast((x) => canDivide(x, true) && !bar.hidden.includes(x));
    if (!id) { toast('Every button already has a divider'); return false; }
    editBar(() => moveDivider([], id)); draw();
    const el = [...list.querySelectorAll('.cust-sep')].find((x) => x.dataset.above === id);
    el.classList.add('new'); el.scrollIntoView({ block: 'center' });
    return false; // keep the dialog open
  };
  openDialog({
    title: 'Customize sidebar',
    onClose: () => { if (onBarEdit === sync) onBarEdit = null; },
    body: h('div', {}, h('p', { class: 'muted', style: { margin: '0 0 8px' } }, 'Switch off anything you don’t use, and drag buttons or dividers to move them.'), list),
    actions: [{ label: 'Reset to default', left: true, onClick: () => { resetBar(); draw(); return false; } }, { label: 'Add divider', onClick: addDivider }, { label: 'Add…', onClick: () => { webPanels.addDialog(); } }, { label: 'Done', primary: true }],
  });
}

function setBadge(id, n) { if ((badges[id] || 0) === (n || 0)) return; badges[id] = n || 0; renderRail(); }
async function updateDownloadBadge() {
  const active = await chrome.downloads.search({ state: 'in_progress' }).catch(() => []);
  setBadge('downloads', active.length);
}

// ---------- switching sections ----------
function leaveSection() {
  try { unmount?.(); } catch { /* ignore */ }
  unmount = null; current = null; showSeq++;
  webPanels.hide();
}
export async function show(id, extra = {}) {
  if (!known(id)) id = 'bookmarks';
  leaveSection();
  const seq = showSeq;
  current = id;
  if (host !== 'full') {
    bar.section = id;
    if (host === 'page') { bar.open = true; persistBar(); } else chrome.storage.local.set({ panelSection: id });
  }
  applyLayout();
  renderRail();
  view.back(null);
  view.actions();
  view.toolbar();
  view.content().replaceChildren();
  view.content().scrollTop = 0;
  view.title(nameOf(id));
  $('#panelMain').classList.toggle('is-web', isWeb(id));
  const cleanup = isWeb(id) ? webPanels.show(id) : await PANELS[id](extra);
  // a faster click may already have moved on to another section
  if (seq === showSeq) unmount = cleanup; else try { cleanup?.(); } catch { /* ignore */ }
}

// ======================================================================
// Bookmarks
// ======================================================================
async function bookmarkDialog({ node = null, url = '', title = '', parentId = BM_BAR } = {}) {
  const isFolder = node && !node.url;
  const titleIn = h('input', { class: 'input', value: node ? node.title : title });
  const urlIn = h('input', { class: 'input', value: node ? node.url || '' : url, spellcheck: 'false' });
  const tree = await chrome.bookmarks.getTree();
  const opts = [];
  const walk = (n, depth) => {
    if (n.url) return;
    if (n.id !== BM_ROOT && n.id !== node?.id) opts.push([n.id, `${' '.repeat(Math.max(0, depth - 1))}${n.title}`]);
    if (n.id !== node?.id) (n.children || []).forEach((c) => walk(c, depth + 1));
  };
  walk(tree[0], 0);
  const folderSel = select(opts, node ? node.parentId : parentId);
  openDialog({
    title: node ? (isFolder ? 'Edit folder' : 'Edit bookmark') : 'Add bookmark',
    body: h('div', {}, field('Name', titleIn), !isFolder ? field('Address', urlIn) : null, field('Folder', folderSel)),
    actions: [
      { label: 'Cancel' },
      { label: 'Save', primary: true, onClick: async () => {
        try {
          if (node) {
            await chrome.bookmarks.update(node.id, isFolder ? { title: titleIn.value } : { title: titleIn.value, url: normalizeUrl(urlIn.value) });
            if (folderSel.value !== node.parentId) await chrome.bookmarks.move(node.id, { parentId: folderSel.value });
          } else {
            await chrome.bookmarks.create({ parentId: folderSel.value, title: titleIn.value, url: normalizeUrl(urlIn.value) });
            toast('Bookmarked');
          }
        } catch (e) { toast(e.message); return false; }
      } },
    ],
  });
}

const PANELS = {};

PANELS.bookmarks = async () => {
  let query = '';
  let exp;
  try { exp = new Set(JSON.parse(localStorage.getItem('bm-expanded') || 'null') || [BM_BAR]); } catch { exp = new Set([BM_BAR]); }
  const saveExp = () => { try { localStorage.setItem('bm-expanded', JSON.stringify([...exp])); } catch { /* ignore */ } };
  let dragId = null;
  const sort = storedSort('bm-sort', ['manual', 1]);
  const sorted = (nodes) => {
    const [by, dir] = sort.get();
    if (by === 'manual') return nodes;
    const val = { title: (n) => (n.title || '').toLowerCase(), url: (n) => n.url || '', added: (n) => n.dateAdded || 0 }[by];
    return [...nodes].sort((x, y) => (!!x.url - !!y.url) || (val(x) > val(y) ? 1 : val(x) < val(y) ? -1 : 0) * dir);
  };

  view.toolbar(searchBox('Search bookmarks', (q) => { query = q; draw(); }));
  view.actions(
    iconBtn(host === 'side' ? 'star' : 'plus', host === 'side' ? 'Bookmark this page' : 'Add bookmark', async () => {
      const tab = await activeTab();
      if (!tab) { bookmarkDialog({ parentId: BM_BAR }); return; }
      const existing = await chrome.bookmarks.search({ url: tab.url }).catch(() => []);
      if (existing.length) { bookmarkDialog({ node: existing[0] }); return; }
      bookmarkDialog({ url: tab.url, title: tab.title, parentId: BM_BAR });
    }),
    iconBtn('folder', 'New folder', async () => {
      const name = await promptDialog('New folder', 'Name', '', { okLabel: 'Create' });
      if (name) await chrome.bookmarks.create({ parentId: BM_BAR, title: name });
    }),
    sortButton([['manual', 'Manually'], ['title', 'Title'], ['url', 'Address'], ['added', 'Date added']], sort.get, (...v) => { sort.set(...v); draw(); }),
  );

  const content = view.content();

  function bmRow(n, depth) {
    const isFolder = !n.url;
    const open = exp.has(n.id);
    const row = h('div', {
      class: 'row-item', draggable: n.parentId !== BM_ROOT ? 'true' : null, tabindex: '0', title: n.url || n.title,
      style: { paddingInlineStart: `${8 + depth * 14}px` },
    },
    isFolder ? h('span', { class: 'chev' + (open ? ' open' : ''), icon: ICONS.chevron }) : h('span', { class: 'chev none' }),
    isFolder ? ico(open ? 'folderOpen' : 'folder') : imgWithFallback(browserFavicon(n.url, 32), n.title, n.url),
    h('span', { class: 't' }, n.title || (isFolder ? 'Untitled folder' : n.url)),
    isFolder && bar.folderBadge && n.children?.length ? h('span', { class: 'm' }, String(n.children.length)) : null);
    const toggleOpen = () => { if (open) exp.delete(n.id); else exp.add(n.id); saveExp(); draw(); };
    row.addEventListener('click', (e) => (isFolder ? toggleOpen() : openUrl(n.url, e)));
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter') row.click(); });
    if (!isFolder) middleClickOpen(row, n.url);
    row.addEventListener('contextmenu', async (e) => {
      e.preventDefault();
      if (isFolder) {
        const kids = noSeparators(await chrome.bookmarks.getChildren(n.id)).filter((c) => c.url);
        showMenu(e.clientX, e.clientY, [
          { label: `Open all (${kids.length})`, icon: ICONS.external, disabled: !kids.length, onClick: () => kids.forEach((k) => chrome.tabs.create({ url: k.url, active: false })) },
          { label: 'New folder inside…', icon: ICONS.folder, onClick: async () => { const t = await promptDialog('New folder', 'Name', '', { okLabel: 'Create' }); if (t) { await chrome.bookmarks.create({ parentId: n.id, title: t }); exp.add(n.id); saveExp(); } } },
          n.parentId !== BM_ROOT ? { label: 'Rename / move…', icon: ICONS.edit, onClick: () => bookmarkDialog({ node: n }) } : null,
          n.parentId !== BM_ROOT ? 'sep' : null,
          n.parentId !== BM_ROOT ? { label: 'Delete folder', icon: ICONS.trash, danger: true, onClick: async () => {
            const count = (await chrome.bookmarks.getSubTree(n.id))[0].children?.length || 0;
            if (count && !(await confirmDialog(`Delete “${n.title}”?`, 'The folder and everything in it will be deleted.'))) return;
            chrome.bookmarks.removeTree(n.id);
          } } : null,
        ]);
      } else {
        showMenu(e.clientX, e.clientY, [
          { label: 'Open in new tab', icon: ICONS.newTab, onClick: () => chrome.tabs.create({ url: n.url }) },
          { label: 'Open in new window', icon: ICONS.window, onClick: () => chrome.windows.create({ url: n.url }) },
          { label: 'Copy address', icon: ICONS.copy, onClick: () => navigator.clipboard.writeText(n.url).then(() => toast('Copied')) },
          { label: 'Add to sidebar', icon: ICONS.web, disabled: !/^https?:/.test(n.url), onClick: () => webPanels.addDialog(n.url) },
          'sep',
          { label: 'Edit…', icon: ICONS.edit, onClick: () => bookmarkDialog({ node: n }) },
          { label: 'Delete', icon: ICONS.trash, danger: true, onClick: () => chrome.bookmarks.remove(n.id) },
        ]);
      }
    });
    // drag & drop
    row.addEventListener('dragstart', (e) => {
      dragId = n.id; e.dataTransfer.effectAllowed = 'move';
      if (n.url) { e.dataTransfer.setData('text/uri-list', n.url); e.dataTransfer.setData('text/plain', n.url); }
      requestAnimationFrame(() => row.classList.add('dragging'));
    });
    row.addEventListener('dragend', () => { dragId = null; row.classList.remove('dragging'); clearMarks(); });
    row.addEventListener('dragover', (e) => {
      if (!dragId || dragId === n.id) return;
      if (sort.get()[0] !== 'manual' && !isFolder) return;
      e.preventDefault(); clearMarks();
      const r = row.getBoundingClientRect();
      const into = isFolder && e.clientY > r.top + r.height * 0.3;
      row.classList.add(into ? 'drop-into' : 'drop-before');
    });
    row.addEventListener('drop', async (e) => {
      if (!dragId) return;
      e.preventDefault();
      const into = row.classList.contains('drop-into');
      clearMarks();
      try {
        if (into) { await chrome.bookmarks.move(dragId, { parentId: n.id }); exp.add(n.id); saveExp(); }
        else if (n.parentId !== BM_ROOT) {
          // Firefox counts places without the moved bookmark, Chrome with it
          const [from] = FIREFOX ? await chrome.bookmarks.get(dragId) : [];
          const index = from?.parentId === n.parentId && from.index < n.index ? n.index - 1 : n.index;
          await chrome.bookmarks.move(dragId, { parentId: n.parentId, index });
        }
      } catch (err) { toast(err.message); }
    });
    return row;
  }
  const clearMarks = () => content.querySelectorAll('.drop-into, .drop-before').forEach((x) => x.classList.remove('drop-into', 'drop-before'));

  async function draw() {
    if (query) {
      const res = noSeparators(await chrome.bookmarks.search(query)).filter((n) => n.url).slice(0, 200);
      content.replaceChildren(res.length ? h('div', {}, res.map((n) => {
        const r = bmRow(n, 0);
        r.querySelector('.chev')?.remove();
        r.querySelector('.t').append(h('small', {}, hostOf(n.url)));
        return r;
      })) : h('div', { class: 'empty' }, 'No bookmarks match.'));
      return;
    }
    const [root] = await chrome.bookmarks.getTree();
    const frag = h('div');
    const walk = (nodes, depth) => {
      for (const n of noSeparators(nodes)) {
        frag.append(bmRow(n, depth));
        if (!n.url && exp.has(n.id)) {
          if (n.children?.length) walk(sorted(n.children), depth + 1);
          else frag.append(h('div', { class: 'row-item muted', style: { paddingInlineStart: `${36 + (depth + 1) * 14}px`, cursor: 'default' } }, 'Empty'));
        }
      }
    };
    walk(root.children.filter((c) => c.children?.length || c.id === BM_BAR || c.id === BM_OTHER), 0);
    const st = content.scrollTop;
    content.replaceChildren(frag);
    content.scrollTop = st;
  }
  const redraw = debounce(draw, 120);
  const evs = ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered', 'onImportEnded'];
  evs.forEach((ev) => chrome.bookmarks[ev]?.addListener(redraw));
  await draw();
  return () => evs.forEach((ev) => chrome.bookmarks[ev]?.removeListener(redraw));
};

// ======================================================================
// Reading List
// ======================================================================
PANELS.reading = async () => {
  const content = view.content();
  if (!readingList) { content.replaceChildren(h('div', { class: 'empty' }, `Reading List needs a newer version of ${BROWSER}.`)); return null; }
  let showRead = localStorage.getItem('rl-show-read') === '1';
  view.actions(iconBtn('plus', host === 'side' ? 'Add this page' : 'Add a page', async () => {
    let tab = await activeTab();
    if (!tab) {
      const url = normalizeUrl(await promptDialog('Add to Reading List', 'Address', '', { okLabel: 'Add', placeholder: 'https://…' }));
      if (!url) return;
      tab = { url, title: hostOf(url) };
    }
    if (!/^https?:/.test(tab.url)) { toast('This page can’t be added'); return; }
    try { await readingList.addEntry({ title: tab.title || tab.url, url: tab.url, hasBeenRead: false }); toast('Added to Reading List'); } catch (e) { toast(/exists/i.test(e.message) ? 'Already in your Reading List' : e.message); }
  }));

  function row(it) {
    const r = h('div', { class: 'row-item', title: it.url, tabindex: '0' },
      imgWithFallback(faviconFor(it.url, 32), it.title, it.url),
      h('span', { class: 't' }, it.title || it.url, h('small', {}, `${hostOf(it.url)} · ${timeAgo(it.creationTime)}`)),
      h('span', { class: 'acts' },
        iconBtn(it.hasBeenRead ? 'refresh' : 'check', it.hasBeenRead ? 'Mark as unread' : 'Mark as read', (e) => {
          e.stopPropagation(); readingList.updateEntry({ url: it.url, hasBeenRead: !it.hasBeenRead });
        }),
        iconBtn('trash', 'Remove', (e) => { e.stopPropagation(); readingList.removeEntry({ url: it.url }); })));
    r.addEventListener('click', (e) => { openUrl(it.url, e); if (!it.hasBeenRead) readingList.updateEntry({ url: it.url, hasBeenRead: true }); });
    middleClickOpen(r, it.url);
    r.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: 'Open in new tab', icon: ICONS.newTab, onClick: () => chrome.tabs.create({ url: it.url }) },
        { label: it.hasBeenRead ? 'Mark as unread' : 'Mark as read', icon: ICONS.check, onClick: () => readingList.updateEntry({ url: it.url, hasBeenRead: !it.hasBeenRead }) },
        { label: 'Copy address', icon: ICONS.copy, onClick: () => navigator.clipboard.writeText(it.url) },
        'sep',
        { label: 'Remove', icon: ICONS.trash, danger: true, onClick: () => readingList.removeEntry({ url: it.url }) },
      ]);
    });
    return r;
  }

  async function draw() {
    const all = (await readingList.query({})).sort((a, b) => b.creationTime - a.creationTime);
    const unread = all.filter((i) => !i.hasBeenRead), read = all.filter((i) => i.hasBeenRead);
    content.replaceChildren(...[
      h('div', { class: 'section-label' }, `Unread · ${unread.length}`),
      unread.length ? h('div', {}, unread.map(row)) : h('div', { class: 'empty' }, 'Nothing to read. Use + to save the current page.'),
      read.length ? h('div', { class: 'section-label' }, `Read · ${read.length}`,
        h('button', { class: 'btn sm ghost', onclick: () => { showRead = !showRead; localStorage.setItem('rl-show-read', showRead ? '1' : '0'); draw(); } }, showRead ? 'Hide' : 'Show')) : null,
      read.length && showRead ? h('div', {}, read.map(row)) : null,
    ].filter(Boolean));
  }
  const redraw = debounce(draw, 120);
  const evs = ['onEntryAdded', 'onEntryRemoved', 'onEntryUpdated'];
  evs.forEach((ev) => readingList[ev]?.addListener(redraw));
  await draw();
  return () => evs.forEach((ev) => readingList[ev]?.removeListener(redraw));
};

// ======================================================================
// Downloads
// ======================================================================
PANELS.downloads = async () => {
  let query = '';
  const iconCache = new Map();
  const content = view.content();
  view.toolbar(searchBox('Search downloads', (q) => { query = q; draw(); }));
  view.actions(
    iconBtn('folderShow', 'Open downloads folder', () => chrome.downloads.showDefaultFolder()),
    iconBtn('trash', 'Clear list', async () => {
      await chrome.downloads.erase({ state: 'complete' });
      await chrome.downloads.erase({ state: 'interrupted' });
    }),
  );

  async function fileIcon(d) {
    if (iconCache.has(d.id)) return iconCache.get(d.id);
    let url = '';
    try { url = await chrome.downloads.getFileIcon(d.id, { size: 32 }); } catch { /* none */ }
    if (url) iconCache.set(d.id, url);
    return url;
  }

  function status(d) {
    if (d.state === 'in_progress') {
      if (d.paused) return `Paused · ${formatBytes(d.bytesReceived)}${d.totalBytes > 0 ? ` of ${formatBytes(d.totalBytes)}` : ''}`;
      const left = d.estimatedEndTime ? Math.max(0, (Date.parse(d.estimatedEndTime) - Date.now()) / 1000) : null;
      const leftStr = left == null ? '' : left < 60 ? ` · ${Math.ceil(left)}s left` : ` · ${Math.ceil(left / 60)} min left`;
      return `${formatBytes(d.bytesReceived)}${d.totalBytes > 0 ? ` of ${formatBytes(d.totalBytes)}` : ''}${leftStr}`;
    }
    if (d.state === 'interrupted') return d.error === 'USER_CANCELED' ? 'Canceled' : `Failed${d.error ? ` · ${d.error.toLowerCase().replace(/_/g, ' ')}` : ''}`;
    if (d.exists === false) return 'Deleted';
    return [formatBytes(d.fileSize || d.totalBytes), hostOf(d.finalUrl || d.url), timeAgo(Date.parse(d.endTime || d.startTime))].filter(Boolean).join(' · ');
  }

  async function row(d) {
    const name = (d.filename || d.url).split(/[\\/]/).pop() || d.url;
    const ic = await fileIcon(d);
    const pct = d.totalBytes > 0 ? Math.round((d.bytesReceived / d.totalBytes) * 100) : 0;
    const acts = h('span', { class: 'acts' });
    if (d.state === 'in_progress') {
      acts.append(
        d.paused ? iconBtn('play', 'Resume', (e) => { e.stopPropagation(); chrome.downloads.resume(d.id); })
          : iconBtn('pause', 'Pause', (e) => { e.stopPropagation(); chrome.downloads.pause(d.id); }),
        iconBtn('close', 'Cancel', (e) => { e.stopPropagation(); chrome.downloads.cancel(d.id); }));
    } else {
      if (d.state === 'complete' && d.exists !== false) acts.append(iconBtn('folderShow', 'Show in folder', (e) => { e.stopPropagation(); chrome.downloads.show(d.id); }));
      if (d.state === 'interrupted' && d.canResume) acts.append(iconBtn('refresh', 'Retry', (e) => { e.stopPropagation(); chrome.downloads.resume(d.id); }));
      acts.append(iconBtn('close', 'Remove from list', (e) => { e.stopPropagation(); chrome.downloads.erase({ id: d.id }); }));
    }
    const r = h('div', { class: 'row-item dl-item' + (d.exists === false || d.state === 'interrupted' ? ' gone' : ''), title: d.filename || d.url },
      ic ? h('img', { class: 'fico', src: ic, alt: '' }) : h('span', { class: 'ico', icon: ICONS.download, style: { width: '24px', height: '24px' } }),
      h('div', { class: 't' }, h('span', { class: 'name' }, name),
        d.state === 'in_progress' ? h('div', { class: 'bar' + (d.paused ? ' paused' : '') }, h('i', { style: { width: `${d.totalBytes > 0 ? pct : 15}%` } })) : null,
        h('small', {}, status(d))),
      acts);
    r.addEventListener('click', () => {
      if (d.state === 'complete' && d.exists !== false) chrome.downloads.open(d.id);
      else if (d.state !== 'in_progress') chrome.tabs.create({ url: d.finalUrl || d.url });
    });
    r.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: 'Open', icon: ICONS.external, disabled: !(d.state === 'complete' && d.exists !== false), onClick: () => chrome.downloads.open(d.id) },
        { label: 'Show in folder', icon: ICONS.folderShow, disabled: d.exists === false, onClick: () => chrome.downloads.show(d.id) },
        { label: 'Copy download link', icon: ICONS.link, onClick: () => navigator.clipboard.writeText(d.finalUrl || d.url) },
        { label: 'Go to download page', icon: ICONS.globe, disabled: !d.referrer, onClick: () => chrome.tabs.create({ url: d.referrer }) },
        'sep',
        { label: 'Remove from list', icon: ICONS.close, onClick: () => chrome.downloads.erase({ id: d.id }) },
        { label: 'Delete file', icon: ICONS.trash, danger: true, disabled: !(d.state === 'complete' && d.exists !== false), onClick: async () => {
          if (await confirmDialog('Delete file?', `“${name}” will be deleted from your computer.`)) chrome.downloads.removeFile(d.id).then(() => chrome.downloads.erase({ id: d.id }));
        } },
      ]);
    });
    return r;
  }

  let timer = null;
  async function draw() {
    const items = await chrome.downloads.search({ query: query ? [query] : undefined, orderBy: ['-startTime'], limit: 150 });
    const groups = new Map();
    for (const d of items) {
      const label = d.state === 'in_progress' ? 'In progress' : dayLabel(Date.parse(d.startTime));
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(d);
    }
    const parts = [];
    for (const [label, list] of groups) {
      parts.push(h('div', { class: 'section-label' }, label));
      parts.push(...(await Promise.all(list.map(row))));
    }
    const st = content.scrollTop;
    content.replaceChildren(...(parts.length ? parts : [h('div', { class: 'empty' }, query ? 'No downloads match.' : 'No downloads yet.')]));
    content.scrollTop = st;
    const running = items.some((d) => d.state === 'in_progress' && !d.paused);
    clearTimeout(timer);
    if (running) timer = setTimeout(draw, 1000);
    updateDownloadBadge();
  }
  const redraw = debounce(draw, 150);
  chrome.downloads.onCreated.addListener(redraw);
  chrome.downloads.onChanged.addListener(redraw);
  chrome.downloads.onErased.addListener(redraw);
  await draw();
  return () => {
    clearTimeout(timer);
    chrome.downloads.onCreated.removeListener(redraw);
    chrome.downloads.onChanged.removeListener(redraw);
    chrome.downloads.onErased.removeListener(redraw);
  };
};

// ======================================================================
// History
// ======================================================================
PANELS.history = async () => {
  let query = '';
  let days = 7;
  const content = view.content();
  view.toolbar(searchBox('Search history', (q) => { query = q; draw(); }));
  // Firefox doesn't let extensions open its history window
  if (!FIREFOX) view.actions(iconBtn('external', 'Open full history', () => chrome.tabs.create({ url: 'chrome://history' })));

  function row(it) {
    const r = h('div', { class: 'row-item', title: it.url, tabindex: '0' },
      imgWithFallback(browserFavicon(it.url, 32), it.title, it.url),
      h('span', { class: 't' }, it.title || it.url, h('small', {}, hostOf(it.url))),
      h('span', { class: 'm hide-on-hover' }, new Date(it.lastVisitTime).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })),
      h('span', { class: 'acts' }, iconBtn('trash', 'Remove from history', async (e) => { e.stopPropagation(); await chrome.history.deleteUrl({ url: it.url }); r.remove(); })));
    r.addEventListener('click', (e) => openUrl(it.url, e));
    middleClickOpen(r, it.url);
    r.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: 'Open in new tab', icon: ICONS.newTab, onClick: () => chrome.tabs.create({ url: it.url }) },
        { label: 'Open in new window', icon: ICONS.window, onClick: () => chrome.windows.create({ url: it.url }) },
        { label: 'Copy address', icon: ICONS.copy, onClick: () => navigator.clipboard.writeText(it.url) },
        { label: `More from ${hostOf(it.url)}`, icon: ICONS.search, onClick: () => { $('#toolbar input').value = hostOf(it.url); query = hostOf(it.url); draw(); } },
        'sep',
        { label: 'Remove from history', icon: ICONS.trash, danger: true, onClick: () => chrome.history.deleteUrl({ url: it.url }).then(draw) },
      ]);
    });
    return r;
  }

  async function draw() {
    const own = chrome.runtime.getURL('');
    const items = (await chrome.history.search({ text: query, startTime: query ? 0 : Date.now() - days * 86400e3, maxResults: query ? 300 : 500 }))
      .filter((it) => !it.url.startsWith(own));
    items.sort((a, b) => b.lastVisitTime - a.lastVisitTime);
    const parts = [];
    let lastLabel = '';
    for (const it of items) {
      const label = dayLabel(it.lastVisitTime);
      if (label !== lastLabel) { parts.push(h('div', { class: 'section-label' }, label)); lastLabel = label; }
      parts.push(row(it));
    }
    if (!query) parts.push(h('div', { class: 'panel-foot' }, h('button', { class: 'btn sm', onclick: () => { days += 14; draw(); } }, 'Show older')));
    const st = content.scrollTop;
    content.replaceChildren(...(items.length ? parts : [h('div', { class: 'empty' }, query ? 'Nothing matches.' : 'No history in the last week.'), ...parts]));
    content.scrollTop = st;
  }
  const redraw = debounce(draw, 400);
  chrome.history.onVisited.addListener(redraw);
  chrome.history.onVisitRemoved.addListener(redraw);
  await draw();
  return () => { chrome.history.onVisited.removeListener(redraw); chrome.history.onVisitRemoved.removeListener(redraw); };
};

// ======================================================================
// Notes
// ======================================================================
PANELS.notes = async ({ noteId } = {}) => {
  let query = '';
  let editing = null;
  const content = view.content();
  const sort = storedSort('note-sort', ['updated', -1]);

  async function list() {
    editing = null;
    view.back(null);
    view.title('Notes');
    view.toolbar(searchBox('Search notes', (q) => { query = q; list(); }, query));
    if (query) setTimeout(() => { const i = $('#toolbar input'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 0);
    view.actions(iconBtn('plus', 'New note', async () => { const n = await addNote({}); edit(n.id); }),
      sortButton([['updated', 'Last edited'], ['created', 'Date created'], ['title', 'Title']], sort.get, (...v) => { sort.set(...v); list(); }));
    const [by, dir] = sort.get();
    const val = (n) => (by === 'title' ? noteTitle(n).toLowerCase() : n[by] || 0);
    const notes = (await getNotes()).sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * dir);
    const q = query.toLowerCase();
    const shown = q ? notes.filter((n) => (n.text + ' ' + (n.url || '')).toLowerCase().includes(q)) : notes;
    content.replaceChildren(shown.length ? h('div', {}, shown.map((n) => {
      const rest = n.text.split('\n').filter((l) => l.trim()).slice(1).join(' ');
      const el = h('div', { class: 'note-item', tabindex: '0', onclick: () => edit(n.id) },
        h('b', {}, noteTitle(n)), rest ? h('p', {}, rest) : null,
        h('small', {}, [timeAgo(n.updated), n.url ? hostOf(n.url) : ''].filter(Boolean).join(' · ')));
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showMenu(e.clientX, e.clientY, [
          { label: 'Copy text', icon: ICONS.copy, onClick: () => navigator.clipboard.writeText(n.text) },
          n.url ? { label: 'Open attached page', icon: ICONS.external, onClick: () => chrome.tabs.create({ url: n.url }) } : null,
          'sep',
          { label: 'Delete note', icon: ICONS.trash, danger: true, onClick: async () => { await saveNotes((await getNotes()).filter((x) => x.id !== n.id)); list(); } },
        ]);
      });
      return el;
    })) : h('div', { class: 'empty' }, q ? 'No notes match.' : 'No notes yet. Use + to write one, or select text on any page, right-click and choose “Add selection to Notes”.'));
  }

  async function edit(id) {
    const notes = await getNotes();
    const n = notes.find((x) => x.id === id);
    if (!n) return list();
    editing = id;
    view.title(noteTitle(n));
    view.toolbar();
    view.back(async () => {
      const all = await getNotes();
      const cur = all.find((x) => x.id === id);
      if (cur && !cur.text.trim() && !cur.url) await saveNotes(all.filter((x) => x.id !== id));
      list();
    });
    view.actions(
      iconBtn('link', 'Attach current page', async () => {
        const tab = await activeTab();
        if (!tab) { toast('Open a website first, then attach it from the side panel'); return; }
        await update({ url: tab.url, pageTitle: tab.title });
        drawMeta();
      }),
      iconBtn('copy', 'Copy text', () => navigator.clipboard.writeText(ta.value).then(() => toast('Copied'))),
      iconBtn('trash', 'Delete note', async () => {
        if (ta.value.trim() && !(await confirmDialog('Delete this note?', 'This can’t be undone.'))) return;
        await saveNotes((await getNotes()).filter((x) => x.id !== id));
        list();
      }),
    );
    const ta = h('textarea', { placeholder: 'Write something…', spellcheck: 'true', dir: 'auto' });
    ta.value = n.text;
    const meta = h('div', { class: 'note-meta' });
    let note = n;
    async function update(patch) {
      const all = await getNotes();
      const i = all.findIndex((x) => x.id === id);
      if (i < 0) return;
      all[i] = { ...all[i], ...patch, updated: Date.now() };
      note = all[i];
      await saveNotes(all);
    }
    function drawMeta() {
      meta.replaceChildren(...[
        h('span', {}, `Edited ${timeAgo(note.updated)}`),
        note.url ? h('span', {}, '·') : null,
        note.url ? h('a', { href: note.url, title: note.url, onclick: (e) => { e.preventDefault(); openUrl(note.url, e, { defaultNewTab: true }); } }, note.pageTitle || hostOf(note.url)) : null,
        note.url ? h('button', { class: 'btn sm ghost', onclick: async () => { await update({ url: '', pageTitle: '' }); drawMeta(); } }, 'Detach') : null,
      ].filter(Boolean));
    }
    const save = debounce(async () => { await update({ text: ta.value }); view.title(noteTitle(note)); drawMeta(); }, 350);
    ta.addEventListener('input', save);
    drawMeta();
    content.replaceChildren(h('div', { class: 'note-editor' }, ta, meta));
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  const onStore = (ch, area) => {
    if (area === 'local' && ch.notes && !editing) list();
  };
  chrome.storage.onChanged.addListener(onStore);
  PANELS.notes.open = edit;
  if (noteId) await edit(noteId); else await list();
  return () => chrome.storage.onChanged.removeListener(onStore);
};

// ======================================================================
// Translate
// ======================================================================
const LANGS = [
  ['ar', 'Arabic'], ['bn', 'Bengali'], ['zh', 'Chinese (Simplified)'], ['zh-Hant', 'Chinese (Traditional)'], ['cs', 'Czech'], ['da', 'Danish'],
  ['nl', 'Dutch'], ['en', 'English'], ['fi', 'Finnish'], ['fr', 'French'], ['de', 'German'], ['el', 'Greek'], ['he', 'Hebrew'], ['hi', 'Hindi'],
  ['hu', 'Hungarian'], ['id', 'Indonesian'], ['it', 'Italian'], ['ja', 'Japanese'], ['ko', 'Korean'], ['ms', 'Malay'], ['no', 'Norwegian'],
  ['fa', 'Persian'], ['pl', 'Polish'], ['pt', 'Portuguese'], ['ro', 'Romanian'], ['ru', 'Russian'], ['es', 'Spanish'], ['sv', 'Swedish'],
  ['th', 'Thai'], ['tr', 'Turkish'], ['uk', 'Ukrainian'], ['ur', 'Urdu'], ['vi', 'Vietnamese'],
];
const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur']);
const langName = (c) => LANGS.find((l) => l[0] === c)?.[1] || c;

function guessLang(text) {
  const t = text.slice(0, 400);
  const count = (re) => (t.match(re) || []).length;
  const scores = [
    ['ar', count(/[؀-ۿ]/g)], ['he', count(/[֐-׿]/g)], ['ru', count(/[Ѐ-ӿ]/g)], ['el', count(/[Ͱ-Ͽ]/g)],
    ['ja', count(/[぀-ヿ]/g) * 3], ['ko', count(/[가-힯]/g)], ['zh', count(/[一-鿿]/g)], ['th', count(/[฀-๿]/g)],
    ['hi', count(/[ऀ-ॿ]/g)], ['bn', count(/[ঀ-৿]/g)],
  ].sort((a, b) => b[1] - a[1]);
  return scores[0][1] > 2 ? scores[0][0] : 'en';
}

async function detectLang(text) {
  try {
    if ('LanguageDetector' in self && (await self.LanguageDetector.availability()) === 'available') {
      const det = await self.LanguageDetector.create();
      const [top] = await det.detect(text);
      if (top && top.confidence > 0.5 && top.detectedLanguage !== 'und') return top.detectedLanguage.split('-')[0] === 'zh' ? 'zh' : top.detectedLanguage;
    }
  } catch { /* fall back */ }
  return guessLang(text);
}

const translators = new Map();
const pendingModels = new Map();
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
// Uses the browser's built-in translator when its language pack is already on the device.
// If the pack still needs downloading, the download starts in the background and this
// request falls back to the online service, so the user never waits on a download.
async function translateOnDevice(text, src, dst, onProgress) {
  if (!('Translator' in self)) throw new Error('unsupported');
  const opts = { sourceLanguage: src, targetLanguage: dst };
  const key = `${src}>${dst}`;
  if (!translators.has(key)) {
    const av = await withTimeout(self.Translator.availability(opts), 3000);
    if (av === 'available') {
      translators.set(key, await withTimeout(self.Translator.create(opts), 8000));
    } else if (av === 'downloadable' || av === 'downloading') {
      if (!pendingModels.has(key)) {
        pendingModels.set(key, self.Translator.create({
          ...opts,
          monitor(m) { m.addEventListener('downloadprogress', (e) => onProgress?.(e.loaded)); },
        }).then((t) => translators.set(key, t)).catch(() => {}).finally(() => pendingModels.delete(key)));
      }
      throw new Error('downloading');
    } else throw new Error('unavailable');
  }
  return withTimeout(translators.get(key).translate(text), 15000);
}

// Decodes &amp; and the like; tags stay as plain text.
function decodeEntities(s) {
  return new DOMParser().parseFromString(`<!doctype html><body>${String(s).replace(/</g, '&lt;')}`, 'text/html').body.textContent;
}
async function translateOnline(text, src, dst) {
  const map = (c) => (c === 'zh' ? 'zh-CN' : c === 'zh-Hant' ? 'zh-TW' : c);
  const chunks = [];
  let buf = '';
  for (const piece of text.split(/(?<=[.!?؟。\n])\s*/)) {
    if ((buf + ' ' + piece).length > 450 && buf) { chunks.push(buf); buf = piece; } else buf = buf ? `${buf} ${piece}` : piece;
    while (buf.length > 450) { chunks.push(buf.slice(0, 450)); buf = buf.slice(450); }
  }
  if (buf) chunks.push(buf);
  const out = [];
  for (const c of chunks) {
    const r = await fetch(`https://api.mymemory.translated.net/get?${new URLSearchParams({ q: c, langpair: `${map(src)}|${map(dst)}` })}`);
    const j = await r.json();
    if (j.responseStatus !== 200 && j.responseStatus !== '200') throw new Error(j.responseDetails || 'Translation service error');
    out.push(decodeEntities(j.responseData.translatedText));
  }
  return out.join(' ');
}

PANELS.translate = async ({ text: incoming } = {}) => {
  const content = view.content();
  const other = otherLanguage(LANGS.map(([code]) => code));
  const { translatePrefs: prefs = { from: 'auto', to: other } } = await chrome.storage.local.get('translatePrefs');
  const fromSel = select([['auto', 'Detect language'], ...LANGS], prefs.from);
  const toSel = select(LANGS, prefs.to);
  const savePrefs = () => chrome.storage.local.set({ translatePrefs: { from: fromSel.value, to: toSel.value } });
  fromSel.addEventListener('change', savePrefs);
  toSel.addEventListener('change', () => { savePrefs(); if (input.value.trim()) run(); });
  const input = h('textarea', { class: 'input', placeholder: 'Type or paste text to translate', dir: 'auto' });
  const out = h('div', { class: 'tr-out', 'data-placeholder': 'Translation' });
  const info = h('span', {});
  const goBtn = h('button', { class: 'btn primary', onclick: () => run() }, 'Translate');
  const swap = iconBtn('swapH', 'Swap languages', () => {
    const from = fromSel.value === 'auto' ? (out.dataset.src || 'en') : fromSel.value;
    fromSel.value = toSel.value; toSel.value = from;
    if (out.textContent) { input.value = out.textContent; out.textContent = ''; }
    savePrefs(); if (input.value.trim()) run();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });

  let seq = 0;
  async function run() {
    const text = input.value.trim();
    if (!text) { out.textContent = ''; return; }
    const my = ++seq;
    goBtn.disabled = true;
    out.textContent = ''; info.textContent = 'Translating…';
    try {
      let src = fromSel.value === 'auto' ? await detectLang(text) : fromSel.value;
      let dst = toSel.value;
      if (src === dst) { dst = src === 'en' ? other : 'en'; toSel.value = dst; savePrefs(); }
      out.dataset.src = src;
      let result, engine;
      try {
        result = await translateOnDevice(text, src, dst);
        engine = `on-device (${BROWSER})`;
      } catch (e) {
        result = await translateOnline(text, src, dst);
        engine = e.message === 'downloading' ? 'online (MyMemory) · on-device model downloading for next time' : 'online (MyMemory)';
      }
      if (my !== seq) return;
      out.textContent = result;
      out.dir = RTL_LANGS.has(dst) ? 'rtl' : 'ltr';
      info.textContent = `${fromSel.value === 'auto' ? `Detected ${langName(src)} · ` : ''}${engine}`;
    } catch (e) {
      if (my !== seq) return;
      info.textContent = '';
      out.textContent = `Couldn’t translate: ${e.message}`;
    } finally { goBtn.disabled = false; }
  }

  view.actions(iconBtn('copy', 'Copy translation', () => { if (out.textContent) navigator.clipboard.writeText(out.textContent).then(() => toast('Copied')); }));
  content.replaceChildren(h('div', { class: 'tr' },
    h('div', { class: 'tr-langs' }, fromSel, swap, toSel),
    input,
    h('div', { class: 'tr-actions' },
      h('button', { class: 'btn ghost', onclick: () => { input.value = ''; out.textContent = ''; info.textContent = ''; input.focus(); } }, 'Clear'),
      goBtn),
    out,
    h('div', { class: 'tr-foot' }, info, h('span', {}, 'Ctrl+Enter to translate')),
    h('p', { class: 'muted', style: { fontSize: '12px', margin: '4px 0 0' } }, 'Tip: select text on any page, right-click it and choose “Translate selection”.')));

  PANELS.translate.fill = (t) => { input.value = t; run(); };
  if (incoming) { input.value = incoming; run(); } else input.focus();
  return null;
};

// ======================================================================
// Window (tabs)
// ======================================================================
const GROUP_COLORS = { grey: '#9aa0a6', blue: '#8ab4f8', red: '#f28b82', yellow: '#fdd663', green: '#81c995', pink: '#ff8bcb', purple: '#c58af9', cyan: '#78d9ec', orange: '#fcad70' };

PANELS.window = async () => {
  let query = '';
  let dragTab = null;
  const collapsed = new Set();
  const opened = new Set(['closed']);
  const content = view.content();
  view.toolbar(searchBox('Search tabs', (q) => { query = q; draw(); }));
  view.actions(iconBtn('plus', 'New tab', () => chrome.tabs.create({ windowId: myWindowId ?? undefined })));

  function tabRow(t, groupColor) {
    const fav = t.favIconUrl && !t.favIconUrl.startsWith('chrome://') ? imgWithFallback(t.favIconUrl, t.title, t.url) : imgWithFallback(browserFavicon(t.url || 'about:blank', 32), t.title, t.url);
    const stateIcon = t.audible || t.mutedInfo?.muted
      ? h('span', { class: 'state btn-like', title: t.mutedInfo?.muted ? 'Unmute' : 'Mute', icon: t.mutedInfo?.muted ? ICONS.mute : ICONS.volume,
        onclick: (e) => { e.stopPropagation(); chrome.tabs.update(t.id, { muted: !t.mutedInfo?.muted }); } })
      : t.pinned ? h('span', { class: 'state', title: 'Pinned', icon: ICONS.pin }) : null;
    const r = h('div', {
      class: 'row-item tab-row' + (t.active ? ' active' : '') + (groupColor ? ' in-group' : '') + (t.discarded ? ' discarded' : ''),
      title: `${t.title}\n${t.url}`, draggable: 'true', tabindex: '0', style: groupColor ? { '--tg': groupColor } : null,
    }, fav, h('span', { class: 't' }, t.title || t.url || 'New Tab'), stateIcon,
    h('span', { class: 'acts' }, iconBtn('close', 'Close tab', (e) => { e.stopPropagation(); chrome.tabs.remove(t.id); })));
    r.addEventListener('click', () => { chrome.tabs.update(t.id, { active: true }); chrome.windows.update(t.windowId, { focused: true }); });
    r.addEventListener('auxclick', (e) => { if (e.button === 1) chrome.tabs.remove(t.id); });
    r.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    r.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: t.pinned ? 'Unpin tab' : 'Pin tab', icon: ICONS.pin, onClick: () => chrome.tabs.update(t.id, { pinned: !t.pinned }) },
        { label: t.mutedInfo?.muted ? 'Unmute' : 'Mute', icon: ICONS.mute, onClick: () => chrome.tabs.update(t.id, { muted: !t.mutedInfo?.muted }) },
        { label: 'Duplicate', icon: ICONS.copy, onClick: () => chrome.tabs.duplicate(t.id) },
        { label: 'Reload', icon: ICONS.refresh, onClick: () => chrome.tabs.reload(t.id) },
        { label: 'Move to new window', icon: ICONS.window, onClick: () => chrome.windows.create({ tabId: t.id }) },
        { label: 'Bookmark', icon: ICONS.bookmark, disabled: !/^https?:/.test(t.url), onClick: () => bookmarkDialog({ url: t.url, title: t.title }) },
        { label: 'Add to Reading List', icon: ICONS.reading, disabled: !readingList || !/^https?:/.test(t.url), onClick: () => readingList.addEntry({ url: t.url, title: t.title, hasBeenRead: false }).then(() => toast('Added'), (er) => toast(er.message)) },
        'sep',
        { label: 'Close tabs below', icon: ICONS.close, onClick: async () => { const ts = await chrome.tabs.query({ windowId: t.windowId }); chrome.tabs.remove(ts.filter((x) => x.index > t.index && !x.pinned).map((x) => x.id)); } },
        { label: 'Close other tabs', icon: ICONS.close, onClick: async () => { const ts = await chrome.tabs.query({ windowId: t.windowId }); chrome.tabs.remove(ts.filter((x) => x.id !== t.id && !x.pinned).map((x) => x.id)); } },
        { label: 'Close tab', icon: ICONS.close, danger: true, onClick: () => chrome.tabs.remove(t.id) },
      ]);
    });
    r.addEventListener('dragstart', (e) => { dragTab = t; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/uri-list', t.url || ''); requestAnimationFrame(() => r.classList.add('dragging')); });
    r.addEventListener('dragend', () => { dragTab = null; r.classList.remove('dragging'); content.querySelectorAll('.drop-before').forEach((x) => x.classList.remove('drop-before')); });
    r.addEventListener('dragover', (e) => { if (!dragTab || dragTab.id === t.id) return; e.preventDefault(); content.querySelectorAll('.drop-before').forEach((x) => x.classList.remove('drop-before')); r.classList.add('drop-before'); });
    r.addEventListener('drop', async (e) => {
      if (!dragTab) return;
      e.preventDefault();
      const index = dragTab.windowId === t.windowId && dragTab.index < t.index ? t.index - 1 : t.index;
      try {
        await chrome.tabs.move(dragTab.id, { windowId: t.windowId, index });
        if (t.groupId !== -1) await chrome.tabs.group({ tabIds: dragTab.id, groupId: t.groupId });
        else if (dragTab.groupId !== -1) await chrome.tabs.ungroup(dragTab.id);
      } catch (er) { toast(er.message); }
    });
    return r;
  }

  // Extra lists: duplicates, inactive tabs and recently closed
  async function tabGroupsBelow(wins) {
    const all = wins.flatMap((w) => w.tabs);
    const byUrl = Map.groupBy(all.filter((t) => t.url && !/^(chrome|about|moz-extension):/.test(t.url)), (t) => t.url);
    const dupes = [...byUrl.values()].filter((l) => l.length > 1);
    const stale = all.filter((t) => !t.active && !t.pinned && t.lastAccessed && Date.now() - t.lastAccessed > 21 * 86400e3);
    const closed = await chrome.sessions.getRecentlyClosed({ maxResults: 15 }).catch(() => []);
    const out = [];
    const section = (key, label, rows, action) => {
      if (!rows.length) return;
      const shut = !opened.has(key);
      out.push(h('div', { class: 'win-head', onclick: () => { if (shut) opened.add(key); else opened.delete(key); draw(); } },
        h('span', { class: 'chev' + (shut ? '' : ' open'), icon: ICONS.chevron }), h('span', { class: 'grow' }, `${label} · ${rows.length}`), !shut && action));
      if (!shut) out.push(...rows);
    };
    const extra = dupes.flatMap((l) => l.slice(1));
    section('dupes', 'Duplicate tabs', extra.map((t) => tabRow(t)), h('button', { class: 'btn sm ghost', onclick: (e) => { e.stopPropagation(); chrome.tabs.remove(extra.map((t) => t.id)); } }, 'Close extras'));
    section('stale', 'Inactive for 3 weeks', stale.map((t) => tabRow(t)));
    section('closed', 'Recently closed', closed.map((c) => {
      const t = c.tab || c.window?.tabs?.[0] || {};
      const label = c.window ? `Window with ${c.window.tabs?.length || 0} tabs` : t.title || t.url;
      return h('div', { class: 'row-item', tabindex: '0', title: t.url || '', onclick: () => chrome.sessions.restore((c.tab || c.window).sessionId) },
        c.window ? ico('window') : imgWithFallback(browserFavicon(t.url || 'about:blank', 32), t.title, t.url), h('span', { class: 't' }, label),
        h('span', { class: 'm' }, timeAgo(FIREFOX ? c.lastModified : c.lastModified * 1000)));
    }));
    return out;
  }

  async function draw() {
    const [wins, groups] = await Promise.all([chrome.windows.getAll({ populate: true, windowTypes: ['normal'] }), chrome.tabGroups?.query({}).catch(() => []) ?? []]);
    const gmap = new Map(groups.map((g) => [g.id, g]));
    wins.sort((a, b) => (a.id === myWindowId ? -1 : b.id === myWindowId ? 1 : a.id - b.id));
    const q = query.toLowerCase();
    const parts = [];
    let total = 0;
    wins.forEach((w, wi) => {
      const tabs = w.tabs.filter((t) => !q || (t.title || '').toLowerCase().includes(q) || (t.url || '').toLowerCase().includes(q));
      total += tabs.length;
      if (!tabs.length) return;
      if (wins.length > 1 || q) {
        const isCol = collapsed.has(w.id);
        parts.push(h('div', { class: 'win-head', onclick: () => { if (isCol) collapsed.delete(w.id); else collapsed.add(w.id); draw(); } },
          h('span', { class: 'chev' + (isCol ? '' : ' open'), icon: ICONS.chevron }),
          `${w.id === myWindowId ? 'This window' : `Window ${wi + 1}`} · ${tabs.length} tab${tabs.length === 1 ? '' : 's'}${w.incognito ? ' · Private' : ''}`));
        if (isCol) return;
      }
      let lastGroup = -1;
      for (const t of tabs) {
        const g = t.groupId !== -1 ? gmap.get(t.groupId) : null;
        if (g && t.groupId !== lastGroup) {
          parts.push(h('div', { class: 'tg-head', title: g.collapsed ? 'Collapsed in the tab strip' : '' },
            h('span', { class: 'tg-dot', style: { background: GROUP_COLORS[g.color] || '#999' } }), g.title || 'Unnamed group'));
        }
        lastGroup = t.groupId;
        parts.push(tabRow(t, g ? GROUP_COLORS[g.color] : null));
      }
    });
    if (!q) parts.push(...await tabGroupsBelow(wins));
    view.title(`Windows & Tabs · ${total}`);
    const st = content.scrollTop;
    content.replaceChildren(...(parts.length ? parts : [h('div', { class: 'empty' }, 'No tabs match.')]));
    content.scrollTop = st;
  }
  const redraw = debounce(draw, 120);
  const tabEvs = ['onCreated', 'onRemoved', 'onUpdated', 'onActivated', 'onMoved', 'onAttached', 'onDetached', 'onReplaced'];
  tabEvs.forEach((ev) => chrome.tabs[ev].addListener(redraw));
  const grpEvs = ['onCreated', 'onRemoved', 'onUpdated', 'onMoved'];
  grpEvs.forEach((ev) => chrome.tabGroups?.[ev]?.addListener(redraw));
  chrome.sessions.onChanged.addListener(redraw);
  chrome.windows.onCreated.addListener(redraw);
  chrome.windows.onRemoved.addListener(redraw);
  await draw();
  return () => {
    tabEvs.forEach((ev) => chrome.tabs[ev].removeListener(redraw));
    grpEvs.forEach((ev) => chrome.tabGroups?.[ev]?.removeListener(redraw));
    chrome.sessions.onChanged.removeListener(redraw);
    chrome.windows.onCreated.removeListener(redraw);
    chrome.windows.onRemoved.removeListener(redraw);
  };
};

// ======================================================================
// requests from the context menus and other HomeShelf pages
// ======================================================================
async function handleRequest(req) {
  if (!req || req.ts <= lastRequestTs || Date.now() - req.ts > 15000) return false;
  lastRequestTs = req.ts;
  if (req.addWeb) { webPanels.addDialog(req.addWeb); return false; }
  if (req.section === current) {
    if (req.section === 'notes' && req.noteId && PANELS.notes.open) { PANELS.notes.open(req.noteId); return true; }
    if (req.section === 'translate' && req.text && PANELS.translate.fill) { PANELS.translate.fill(req.text); return true; }
    if (req.section !== 'notes' && req.section !== 'translate') return true;
  }
  await show(req.section, req);
  return true;
}

function wireResizer() {
  const grip = $('#panelGrip');
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    document.body.classList.add('panel-resizing');
    const start = e.clientX;
    const from = $('#panelMain').getBoundingClientRect().width;
    const move = (ev) => {
      const dx = (ev.clientX - start) * (bar.side === 'right' ? -1 : 1);
      const w = Math.round(Math.max(260, Math.min(innerWidth - 120, from + dx)));
      if (current in bar.widths) bar.widths[current] = w; else bar.width = w;
      applyLayout();
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      document.body.classList.remove('panel-resizing');
      persistBar();
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up, { once: true });
    grip.addEventListener('pointercancel', up, { once: true });
  });
  grip.addEventListener('dblclick', () => editBar((b) => { if (current in b.widths) b.widths[current] = DEFAULT_BAR.width; else b.width = DEFAULT_BAR.width; }));
}

/** Builds the panel inside `root`. `hooks`: onLayout, openSettings, railExtras (page only). */
export async function initPanel(root, { host: where = 'side', section, ...rest } = {}) {
  host = where; hooks = rest;
  document.body.classList.add(`host-${host}`);
  root.replaceChildren(...[
    host === 'full' ? null : h('nav', { id: 'rail', class: 'sp-rail', 'aria-label': 'Panels', oncontextmenu: (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, barMenuItems()); } }),
    h('section', { id: 'panelMain', class: 'sp-main', 'aria-label': 'Panel' },
      h('header', { class: 'sp-head' },
        iconBtn('chevronLeft', 'Back', null, { id: 'back', class: 'icon-btn hidden' }),
        h('h1', { id: 'title' }), h('div', { id: 'actions', class: 'sp-actions' }),
        host === 'page' ? iconBtn('close', 'Close panel', closePanel) : null),
      h('div', { id: 'toolbar', class: 'sp-toolbar' }),
      h('div', { id: 'content', class: 'sp-content' }),
      h('div', { id: 'webhost', class: 'sp-web', hidden: true }),
      host === 'page' ? h('div', { id: 'panelGrip', class: 'sp-grip', title: 'Drag to resize, double-click to reset' }) : null),
  ].filter(Boolean));

  try { myWindowId = (await chrome.windows.getCurrent()).id; } catch { /* ignore */ }
  const { panelRequest, panelSection, settings, iconLinks } = await chrome.storage.local.get(['panelRequest', 'panelSection', 'settings', 'iconLinks']);
  await Promise.all([loadLocalIcons(), syncTabRules().catch((e) => console.warn('HomeShelf: frame rules', e.message))]);
  bar = await getBar();
  lastBarJson = stableJson(bar);
  document.documentElement.style.setProperty('--accent', settings?.accent || DEFAULT_SETTINGS.accent);
  setIconSource(settings?.iconSource || DEFAULT_SETTINGS.iconSource);
  setIconLinks(iconLinks);

  webPanels = createWebPanels({ view, iconBtn, getBar: () => bar, editBar, show, setBadge, activeTab, currentId: () => current, hiddenPanels: () => bar.hidden.filter((id) => SECTIONS[id]).map((id) => ({ id, name: nameOf(id), icon: ICONS[SECTIONS[id][1]] })), closeSection: () => (host === 'page' ? closePanel() : show('bookmarks')) });
  registerExtraPanels(PANELS, { view, iconBtn, ico, searchBox, activeTab, middleClickOpen, setBadge, show, host, windowId: () => myWindowId });

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.panelRequest && host === 'side') handleRequest(ch.panelRequest.newValue);
    if (ch.settings) document.documentElement.style.setProperty('--accent', ch.settings.newValue?.accent || DEFAULT_SETTINGS.accent);
    if (ch.panelBar) {
      const json = stableJson(ch.panelBar.newValue);
      if (json === lastBarJson) return;
      // Another tab changed the bar. Take its buttons and options, but keep this page's own open section.
      const { open, section: sec } = bar;
      bar = { ...normalizeBar(ch.panelBar.newValue), open, section: sec };
      lastBarJson = json;
      if (current && !known(current)) { if (host === 'page') closePanel(); else show('bookmarks'); }
      applyLayout(); renderRail();
    }
  });
  const badgeUpdate = debounce(updateDownloadBadge, 400);
  chrome.downloads.onCreated.addListener(badgeUpdate);
  chrome.downloads.onChanged.addListener(badgeUpdate);

  if (host === 'full') { await show(section || 'bookmarks'); return; }
  updateDownloadBadge();
  if (host === 'side') {
    if (!(await handleRequest(panelRequest))) await show(panelSection || 'bookmarks');
    return;
  }
  wireResizer();
  addEventListener('resize', debounce(applyLayout, 100));
  document.addEventListener('keydown', (e) => { if (e.key === 'F4' && !e.ctrlKey && !e.altKey) { e.preventDefault(); togglePanel(); } });
  // floating panels tuck away when the pointer leaves, unless something in them is in use
  root.addEventListener('pointerleave', () => {
    if (!bar.open || !isFloating() || !bar.autoClose) return;
    setTimeout(() => {
      const typing = root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT|IFRAME/.test(document.activeElement.tagName);
      if (!typing && !root.matches(':hover') && !document.querySelector('dialog[open], .ctx-menu, .panel-resizing')) closePanel();
    }, 350);
  });
  if (bar.open) await show(bar.section); else { applyLayout(); renderRail(); }
}
