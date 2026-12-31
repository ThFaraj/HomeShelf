import { BROWSER, FIREFOX, noSeparators, readingList } from '../shared/browser.js';
import {
  h, $, $$, uid, ICONS, iconNode, debounce, faviconFor, imgWithFallback, siteIcon, letterIcon, hostOf, normalizeUrl, looksLikeUrl,
  showMenu, menuFromButton, openDialog, confirmDialog, promptDialog, field, select, toggle, toast, setIconSource, openUrl,
} from '../shared/ui.js';
import {
  loadState, saveGroups, saveSettings, DEFAULT_SETTINGS, defaultGroups, stableJson, getBar, saveBar, BACKUP_KEYS,
} from '../shared/store.js';
import { CELL_SETS, CELL_COLORS, MORE_COLORS, cellFor } from '../shared/organize.js';
import { BG_PRESETS } from '../shared/wallpapers.js';
import { initPanel, show as showPanel, closePanel } from '../panel/panel.js';
import { WIDGET_TYPES, WIDGET_ORDER } from './widgets.js';

let state;
const cleanups = new Map();
let dragTileId = null;
let dragWidgetId = null;
let dragCellId = null;
let folderPath = []; // ids of the open Speed Dial folders, outermost first
let openView = null; // 'bookmarks', 'history'… while one of them fills the page

const group = () => state.groups.find((g) => g.id === state.activeGroup) || state.groups[0];
const S = () => state.settings;

// ---------------------------------------------------------------- persistence
// Remember what this page wrote so storage echoes of our own writes don't trigger a re-render.
const ownWrites = { groups: [], settings: [] };
const remember = (kind, json) => { ownWrites[kind].push(json); if (ownWrites[kind].length > 20) ownWrites[kind].shift(); };
const isOwn = (kind, json) => {
  const i = ownWrites[kind].indexOf(json);
  if (i < 0) return false;
  ownWrites[kind].splice(0, i + 1);
  return true;
};
const persistGroups = () => { remember('groups', stableJson(state.groups)); return saveGroups(state.groups); };
const persistGroupsSoon = debounce(persistGroups, 350);
const persistSettings = () => { remember('settings', stableJson(state.settings)); return saveSettings(state.settings); };

// ---------------------------------------------------------------- undo
const undoStack = [];
/** Call before a change to groups, shortcuts, cells or widgets. */
function checkpoint() { undoStack.push(structuredClone(state.groups)); if (undoStack.length > 30) undoStack.shift(); }
function undo() {
  const prev = undoStack.pop();
  if (!prev) { toast('Nothing to undo'); return; }
  state.groups = prev;
  if (!prev.some((g) => g.id === state.activeGroup)) state.activeGroup = prev[0].id;
  folderPath = [];
  persistGroups(); renderAll();
  if (!$('#drawer').hidden) buildDrawer();
}
const toastUndo = (msg) => toast(msg, { action: 'Undo', onAction: undo });

const openPanel = (section, extra = {}) => showPanel(section, extra);

// ---------------------------------------------------------------- settings → page
const SIZES = ['xs', 's', 'm', 'l', 'xl'];
function applySettings() {
  const s = S();
  const b = document.body;
  b.classList.remove(...SIZES.map((x) => `size-${x}`), 'width-narrow', 'width-normal', 'width-wide', 'width-full');
  b.classList.add(`size-${s.tileSize}`, `width-${s.pageWidth}`);
  b.classList.toggle('no-titles', s.showTitles === false);
  b.classList.toggle('hover-titles', s.showTitles === 'hover');
  b.classList.toggle('thumbs', s.tileStyle === 'thumb');
  b.classList.toggle('no-search', !s.showSearch);
  b.classList.toggle('no-widgets', !s.showWidgets);
  b.classList.toggle('with-rail', !!s.showRail);
  b.classList.toggle('no-nav', !s.showNav);
  b.classList.toggle('cell-lines', s.cellStyle === 'lines');
  const root = document.documentElement.style;
  root.setProperty('--accent', s.accent || DEFAULT_SETTINGS.accent);
  root.setProperty('--wcols', String(Math.max(1, Math.min(4, Number(s.widgetColumns) || 2))));
  root.setProperty('--w-alpha', String(Math.max(0, Math.min(100, Number(s.widgetOpacity))) / 100));
  setIconSource(s.iconSource);
  const bg = $('#bg');
  const image = s.bgType === 'daily' ? `https://picsum.photos/seed/homebase-${new Date().toLocaleDateString('en-CA')}/2560/1440` : s.bgType === 'image' ? s.bgImage : '';
  bg.className = image ? 'image' : s.bgType === 'color' || s.bgType === 'preset' ? 'color' : '';
  bg.style.setProperty('--bg-color', s.bgType === 'preset' ? (BG_PRESETS[s.bgPreset] || BG_PRESETS.dusk)[1] : s.bgColor);
  bg.style.setProperty('--bg-image', image ? `url("${image.replace(/"/g, '%22')}")` : 'none');
  root.setProperty('--cell-alpha', s.bgType === 'default' ? '1' : String(Math.max(0, Math.min(100, Number(s.cellOpacity))) / 100));
  bg.style.setProperty('--bg-dim', String((Number(s.bgDim) || 0) / 100));
  updateColumns();
}

/** Lay the dial out for the space there is. Cells also shrink their icons, down to the smallest size, to avoid scrolling. */
function updateColumns() {
  const dial = $('#dial');
  const avail = $('#main').clientWidth || innerWidth - 120;
  dial.removeAttribute('data-fit');
  dial.style.minHeight = '';
  if (document.body.classList.contains('cells')) {
    const n = dial.querySelectorAll('.cell').length;
    let cols = Number(S().cellColumns);
    if (!cols) {
      // of the layouts that fit, take the one that leaves the fewest gaps on the last row
      const most = Math.min(n, Math.max(1, Math.floor(avail / 380)));
      const gaps = (c) => (c - (n % c)) % c;
      cols = most;
      for (let c = most - 1; c >= most / 2; c--) if (gaps(c) < gaps(cols)) cols = c;
    }
    dial.style.setProperty('--cell-cols', String(Math.max(1, Math.min(cols, Math.max(1, Math.floor(avail / 220))))));
    if (S().fitScreen === false) return;
    // Fill the screen with equal cells. Icons use the size chosen in settings, or a smaller one if they wouldn't fit; widgets start below the fold.
    dial.style.minHeight = `${Math.max(320, innerHeight - (dial.getBoundingClientRect().top + scrollY) - 14)}px`;
    for (let i = Math.max(0, SIZES.indexOf(S().tileSize)); i >= 0; i--) {
      dial.dataset.fit = SIZES[i];
      if (dial.getBoundingClientRect().bottom + scrollY <= innerHeight - 13) break;
    }
    return;
  }
  const colW = parseFloat(getComputedStyle(document.body).getPropertyValue('--col-w')) || 106;
  const fit = Math.max(1, Math.floor(avail / colW));
  const count = curTiles().length + (S().showAdd ? 1 : 0) || 1;
  const max = Number(S().maxColumns);
  dial.style.setProperty('--cols', String(Math.max(1, Math.min(max > 0 ? max : Infinity, fit, count))));
}
addEventListener('resize', debounce(updateColumns, 100));

// ---------------------------------------------------------------- group nav
const NAV_VIEWS = [['bookmarks', 'Bookmarks', 'bookmark'], ['history', 'History', 'history'], ['notes', 'Notes', 'notes'], ['calendar', 'Calendar', 'calendar'], ['mail', 'Mail', 'mail']];

function renderAll() { renderNav(); renderDial(); renderWidgets(); }
function switchGroup(id) {
  state.activeGroup = id;
  folderPath = [];
  chrome.storage.local.set({ activeGroup: id });
  closeView();
  renderAll();
  if (!$('#drawer').hidden) buildDrawer();
}

/** Bookmarks, History and the rest as a full page, opened from the navigation bar. */
function showView(id) {
  openView = id;
  document.body.classList.add('viewing');
  $('#view').replaceChildren(h('iframe', { src: `../sidepanel/sidepanel.html?view=${id}`, title: NAV_VIEWS.find((v) => v[0] === id)?.[1] || id }));
  renderNav();
}
function closeView() {
  if (!openView) return;
  openView = null;
  document.body.classList.remove('viewing');
  $('#view').replaceChildren();
}

function renderNav() {
  const nav = $('#nav');
  const tabs = state.groups.map((g, i) => {
    const on = !openView && g.id === state.activeGroup;
    const b = h('button', {
      type: 'button', class: 'nav-tab' + (on ? ' active' : ''), role: 'tab', 'aria-selected': on ? 'true' : 'false', draggable: 'true',
      onclick: () => switchGroup(g.id),
      ondblclick: () => renameGroup(g),
      oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); groupMenu(e.clientX, e.clientY, g, i); },
    }, g.name);
    b.addEventListener('dragstart', (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hb-group', g.id); nav.dataset.drag = g.id; });
    b.addEventListener('dragend', () => { delete nav.dataset.drag; });
    b.addEventListener('dragover', (e) => {
      if (dragTileId || dragWidgetId || nav.dataset.drag) { e.preventDefault(); b.classList.add('drop-target'); }
    });
    b.addEventListener('dragleave', () => b.classList.remove('drop-target'));
    b.addEventListener('drop', (e) => {
      e.preventDefault(); b.classList.remove('drop-target');
      if (dragTileId) moveTileToGroup(dragTileId, g.id);
      else if (dragWidgetId) moveWidgetToGroup(dragWidgetId, g.id);
      else if (nav.dataset.drag && nav.dataset.drag !== g.id) {
        const from = state.groups.findIndex((x) => x.id === nav.dataset.drag);
        const [m] = state.groups.splice(from, 1);
        state.groups.splice(i, 0, m);
        delete nav.dataset.drag; persistGroups(); renderNav();
      }
    });
    return b;
  });
  const plus = h('button', { type: 'button', class: 'icon-btn', title: 'New group', icon: ICONS.plus, onclick: () => menuFromButton(plus, [
    { label: 'New Speed Dial group…', icon: ICONS.grid, onClick: () => addGroup() },
    { label: 'New dashboard…', icon: ICONS.widgets, onClick: () => addGroup(true) },
  ]) });
  nav.replaceChildren(
    ...tabs, plus, h('span', { class: 'nav-sep' }),
    ...NAV_VIEWS.map(([id, label, ic]) => h('button', { type: 'button', class: 'icon-btn' + (openView === id ? ' active' : ''), title: label, 'aria-label': label, icon: ICONS[ic], onclick: () => (openView === id ? switchGroup(state.activeGroup) : showView(id)) })),
  );
}

function groupMenu(x, y, g, i) {
  const isDefault = S().reopen === 'default' && S().defaultGroup === g.id;
  showMenu(x, y, [
    { label: 'Set as default', checked: isDefault, onClick: () => { S().reopen = isDefault ? 'last' : 'default'; S().defaultGroup = isDefault ? '' : g.id; persistSettings(); toast(isDefault ? 'New tabs open your last group' : `New tabs open ${g.name}`); } },
    { label: 'Rename…', icon: ICONS.edit, onClick: () => renameGroup(g) },
    { label: 'Show shortcuts', checked: !g.noDial, onClick: () => { g.noDial = !g.noDial; persistGroups(); renderDial(); } },
    'sep',
    { label: 'Move left', icon: ICONS.chevronLeft, disabled: i === 0, onClick: () => { state.groups.splice(i - 1, 0, state.groups.splice(i, 1)[0]); persistGroups(); renderNav(); } },
    { label: 'Move right', icon: ICONS.chevron, disabled: i === state.groups.length - 1, onClick: () => { state.groups.splice(i + 1, 0, state.groups.splice(i, 1)[0]); persistGroups(); renderNav(); } },
    'sep',
    { label: 'Hide navigation bar', icon: ICONS.close, onClick: () => { S().showNav = false; persistSettings(); applySettings(); toast('Right-click the page to bring it back'); } },
    { label: 'Remove', icon: ICONS.trash, danger: true, disabled: state.groups.length < 2, onClick: () => deleteGroup(g) },
  ]);
}

async function addGroup(dashboard = false) {
  const name = await promptDialog(dashboard ? 'New dashboard' : 'New group', 'Name', dashboard ? 'Dashboard' : '', { okLabel: 'Create', placeholder: 'e.g. Study, Work, Fun' });
  if (!name) return;
  const g = { id: uid(), name, tiles: [], widgets: [], ...(dashboard && { noDial: true }) };
  state.groups.push(g);
  await persistGroups();
  switchGroup(g.id);
  if (dashboard) openWidgetPicker();
}
async function renameGroup(g) {
  const name = await promptDialog('Rename group', 'Name', g.name);
  if (!name) return;
  g.name = name; persistGroups(); renderNav();
}
async function deleteGroup(g) {
  const n = g.tiles.length, wN = g.widgets.length;
  const ok = await confirmDialog(`Remove “${g.name}”?`, `This removes the group with its ${n} shortcut${n === 1 ? '' : 's'} and ${wN} widget${wN === 1 ? '' : 's'}.`, { okLabel: 'Remove' });
  if (!ok) return;
  checkpoint();
  state.groups = state.groups.filter((x) => x.id !== g.id);
  if (state.activeGroup === g.id) state.activeGroup = state.groups[0].id;
  await persistGroups();
  switchGroup(state.activeGroup);
  toastUndo(`Removed ${g.name}`);
}

// ---------------------------------------------------------------- search
$('#search').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (!q) return;
  if (found[foundAt]) { openTile(found[foundAt], e); return; }
  const byNick = allTiles().find((t) => t.nick && t.nick.toLowerCase() === q.toLowerCase());
  if (byNick) { location.assign(byNick.url); return; }
  if (looksLikeUrl(q)) { location.assign(normalizeUrl(q)); return; }
  // The Search API uses whichever search engine is set in the browser.
  chrome.search.query({ text: q, disposition: 'CURRENT_TAB' }).catch((err) => toast(`Search failed: ${err.message}`));
});

// ---------------------------------------------------------------- quick filter: shortcuts that match the search field
let found = [];
let foundAt = -1; // nothing is chosen until an arrow key is used, so Enter still searches the web
const plain = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

function matchTiles(text) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const seen = new Set();
  return allTiles().filter((t) => t.url).map((t) => {
    const title = plain(t.title), host = plain(hostOf(t.url)), nick = plain(t.nick);
    if (!words.every((w) => title.includes(w) || host.includes(w) || nick.includes(w))) return null;
    const w = words[0];
    return { t, rank: nick === w ? 0 : title.startsWith(w) ? 1 : title.split(/\s+/).some((x) => x.startsWith(w)) ? 2 : host.startsWith(w) ? 3 : 4 };
  }).filter(Boolean).sort((a, b) => a.rank - b.rank).map((x) => x.t)
    .filter((t) => !seen.has(t.url) && seen.add(t.url)).slice(0, 6);
}
function drawFound() {
  const box = $('#found'), q = $('#q');
  found = S().quickFind && document.activeElement === q ? matchTiles(q.value) : [];
  foundAt = -1;
  box.replaceChildren(...found.map((t, i) => h('a', { class: 'found-item', id: `found-${i}`, role: 'option', 'aria-selected': 'false', href: t.url, tabindex: '-1',
    onmousedown: (e) => e.preventDefault(), // keep the cursor in the field
    onclick: (e) => { e.preventDefault(); openTile(t, e); } },
  siteIcon(t.title, t.url), h('span', { class: 't', dir: 'auto' }, t.title), h('small', { class: 'muted', dir: 'ltr' }, hostOf(t.url)))));
  box.hidden = !found.length;
  q.setAttribute('aria-expanded', String(!!found.length));
  q.removeAttribute('aria-activedescendant');
}
function chooseFound(d) {
  foundAt = foundAt + d < -1 ? found.length - 1 : foundAt + d >= found.length ? -1 : foundAt + d;
  $$('#found .found-item').forEach((el, i) => { el.classList.toggle('on', i === foundAt); el.setAttribute('aria-selected', String(i === foundAt)); });
  if (foundAt < 0) $('#q').removeAttribute('aria-activedescendant'); else $('#q').setAttribute('aria-activedescendant', `found-${foundAt}`);
}
$('#q').addEventListener('input', drawFound);
$('#q').addEventListener('focus', drawFound);
$('#q').addEventListener('blur', drawFound);
$('#q').addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) { e.preventDefault(); chooseFound(e.key === 'ArrowDown' ? 1 : -1); }
  else if (e.key === 'Escape') { if (!$('#q').value) $('#q').blur(); }
});

// ---------------------------------------------------------------- speed dial: finding things
const isFolder = (t) => Array.isArray(t.tiles);
function* walkTiles(tiles) { for (const t of tiles) { yield t; if (isFolder(t)) yield* walkTiles(t.tiles); } }
const allTiles = () => state.groups.flatMap((g) => [...walkTiles(g.tiles)]);
function findTile(id) {
  const look = (list, g) => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return { g, list, i, t: list[i] };
      const deep = isFolder(list[i]) && look(list[i].tiles, g);
      if (deep) return deep;
    }
    return null;
  };
  for (const g of state.groups) { const f = look(g.tiles, g); if (f) return f; }
  return null;
}
function openFolders() {
  const out = [];
  let list = group().tiles;
  for (const id of folderPath) {
    const f = list.find((t) => t.id === id && isFolder(t));
    if (!f) break;
    out.push(f); list = f.tiles;
  }
  return out;
}
const curTiles = () => openFolders().at(-1)?.tiles || group().tiles;
// cellsOff shows a group as a plain grid and keeps its cells for later
const cellsOn = () => !folderPath.length && !!group().cells?.length && !group().cellsOff;

function sortedTiles(tiles) {
  const { by = 'manual', dir = 1 } = group().sort || {};
  if (by === 'manual') return tiles;
  const val = { title: (t) => t.title.toLowerCase(), url: (t) => hostOf(t.url || ''), nick: (t) => t.nick || '\uffff', added: (t) => t.added || 0 }[by];
  return [...tiles].sort((a, b) => (isFolder(b) - isFolder(a)) || (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * dir);
}
const canDrag = () => S().allowDrag !== false;

// ---------------------------------------------------------------- speed dial: drawing
function tileIcon(t) {
  if (isFolder(t) && !t.icon) {
    return t.tiles.length ? h('div', { class: 'folder-peek' }, t.tiles.slice(0, 4).map((x) => (isFolder(x) ? h('span', { icon: ICONS.folder }) : tileIcon(x))))
      : h('span', { class: 'folder-icon', icon: ICONS.folder });
  }
  if (t.icon) return imgWithFallback(t.icon, t.title, t.url, 'tile-icon');
  try { new URL(t.url); } catch { return letterIcon(t.title, t.url); }
  return siteIcon(t.title, t.url, 'tile-icon');
}

function tileEl(t) {
  const newTab = S().openIn === 'new';
  const folder = isFolder(t);
  const a = h('a', {
    class: 'tile' + (folder ? ' folder' : ''), href: folder ? '#' : t.url, title: folder ? `${t.title} (${t.tiles.length})` : `${t.title}\n${t.url}`,
    draggable: canDrag() ? 'true' : 'false', dataset: { id: t.id }, target: newTab && !folder ? '_blank' : null, rel: newTab ? 'noopener' : null,
  },
  h('div', { class: 'tile-box' }, S().tileStyle === 'thumb' && t.thumb ? h('img', { class: 'tile-thumb', src: t.thumb, alt: '' }) : tileIcon(t)),
  h('div', { class: 'tile-title', dir: 'auto' }, t.title),
  h('button', { type: 'button', class: 'tile-more', title: 'More', 'aria-label': `More for ${t.title}`, icon: ICONS.more, tabindex: '-1' }));
  a.addEventListener('click', (e) => {
    if (e.target.closest('.tile-more')) {
      e.preventDefault(); e.stopPropagation();
      const r = e.target.closest('.tile-more').getBoundingClientRect();
      tileMenu(r.left, r.bottom + 4, t);
      return;
    }
    if (folder) { e.preventDefault(); folderPath.push(t.id); renderDial(); return; }
    if (!/^https?:|^file:/i.test(t.url)) { e.preventDefault(); openUrl(t.url, e, { defaultNewTab: newTab }); }
  });
  a.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); tileMenu(e.clientX, e.clientY, t); });
  a.addEventListener('dragstart', (e) => {
    dragTileId = t.id;
    e.dataTransfer.effectAllowed = 'copyMove';
    e.dataTransfer.setData('application/x-hb-tile', t.id);
    if (!folder) { e.dataTransfer.setData('text/uri-list', t.url); e.dataTransfer.setData('text/plain', t.url); }
    requestAnimationFrame(() => a.classList.add('dragging'));
  });
  a.addEventListener('dragend', () => { dragTileId = null; a.classList.remove('dragging'); clearDropMarks(); });
  // the middle of a folder takes the shortcut in; anywhere else drops before the tile
  const into = (e) => { const r = a.getBoundingClientRect(); return folder && dragTileId !== t.id && (e.clientX - r.left) > r.width * 0.25; };
  a.addEventListener('dragover', (e) => {
    if (!dragTileId || dragTileId === t.id) return;
    e.preventDefault(); e.stopPropagation();
    clearDropMarks(); a.classList.add(into(e) ? 'drop-into' : 'drop-before');
  });
  a.addEventListener('drop', (e) => {
    if (!dragTileId) return;
    e.preventDefault(); e.stopPropagation();
    if (dragTileId === t.id) { clearDropMarks(); return; }
    if (into(e)) placeTile(dragTileId, { into: t.id }); else placeTile(dragTileId, { before: t.id, cell: t.cell });
  });
  return a;
}

/** Open a shortcut the way a click on it would. */
function openTile(t, e) {
  if (isFolder(t)) { folderPath.push(t.id); renderDial(); return; }
  const newTab = S().openIn === 'new';
  if (!/^https?:|^file:/i.test(t.url)) { openUrl(t.url, e, { defaultNewTab: newTab }); return; }
  if (newTab || e?.ctrlKey || e?.metaKey) chrome.tabs.create({ url: t.url, active: !(e?.ctrlKey || e?.metaKey) }); else location.assign(t.url);
}
/** What the keys 1 to 9 open, as number → shortcut. Only numbers the user gave a shortcut do anything; they work from every group. */
const numberKeys = () => new Map(allTiles().filter((t) => t.key >= 1 && t.key <= 9).map((t) => [t.key, t]));
/** Folders open on the page, so go to the group and folder that hold them first. */
function openKey(t) {
  if (!isFolder(t)) { openTile(t); return; }
  const g = findTile(t.id).g;
  const path = (list) => { for (const x of list) { if (x === t) return [x.id]; const deep = isFolder(x) && path(x.tiles); if (deep) return [x.id, ...deep]; } return null; };
  if (g.id !== state.activeGroup) switchGroup(g.id);
  folderPath = path(g.tiles); renderDial();
}
/** Give a number to one shortcut, or with no shortcut, free it. */
function setKey(n, t) {
  checkpoint();
  for (const x of allTiles()) if (x.key === n) delete x.key;
  if (t) t.key = n;
  if (t && S().numberKeys === 'off') { S().numberKeys = 'show'; persistSettings(); }
  persistGroups(); renderDial();
}
/** Choose which number key opens this shortcut. */
function chooseKey(t) {
  const keys = numberKeys();
  let close;
  ({ close } = openDialog({
    title: `Number key for ${t.title}`,
    body: h('div', {},
      h('p', { class: 'muted' }, 'The number stays with this shortcut wherever you move it.'),
      h('div', { class: 'key-grid' }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
        h('button', { type: 'button', class: `btn${t.key === n ? ' primary' : ''}`, onclick: () => { setKey(n, t); close(); toastUndo(`Press ${n} to open ${t.title}`); } },
          h('b', {}, String(n)), h('small', { dir: 'auto' }, keys.get(n)?.title || 'Free'))))),
    actions: [t.key ? { label: 'Remove number', left: true, onClick: () => { setKey(t.key); } } : null, { label: 'Cancel' }].filter(Boolean),
  }));
}
/** All nine numbers in one place. */
function keysDialog() {
  const rows = h('div');
  const draw = () => {
    const keys = numberKeys();
    rows.replaceChildren(...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
      const pick = h('select', { class: 'input', 'aria-label': `Shortcut for ${n}` }, h('option', { value: '' }, 'None'),
        ...state.groups.map((g) => [g.name, [...walkTiles(g.tiles)]]).filter(([, tiles]) => tiles.length)
          .map(([name, tiles]) => h('optgroup', { label: name }, tiles.map((t) => h('option', { value: t.id }, t.title)))));
      pick.value = keys.get(n)?.id || '';
      pick.addEventListener('change', () => { setKey(n, findTile(pick.value)?.t); draw(); rows.querySelectorAll('select')[n - 1].focus(); });
      return h('div', { class: 'set-row key-row' }, h('kbd', {}, String(n)), pick);
    }));
  };
  draw();
  openDialog({ title: 'Number keys', body: h('div', {}, h('p', { class: 'muted' }, 'Choose the shortcut each number opens. Click the page once before pressing a number.'), rows), actions: [{ label: 'Done', primary: true }] });
}

const addTileEl = (cell) => h('button', { type: 'button', class: 'tile add', title: 'Add a shortcut', onclick: () => openTileDialog(null, { cell }) },
  h('div', { class: 'tile-box', icon: ICONS.plus }), h('div', { class: 'tile-title' }, 'Add'));

function cellEl(c, tiles) {
  const more = h('button', { type: 'button', class: 'icon-btn sm', title: 'Cell menu', 'aria-label': `Menu for ${c.name}`, icon: ICONS.more, onclick: () => { const r = more.getBoundingClientRect(); cellMenu(r.left, r.bottom + 4, c); } });
  const head = h('header', { class: 'cell-head', draggable: c.id && canDrag() ? 'true' : 'false' },
    h('span', { class: 'cell-dot' }), h('h2', { dir: 'auto', title: c.name, ondblclick: () => c.id && renameCell(c) }, c.name),
    h('button', { type: 'button', class: 'icon-btn sm', title: `Add a shortcut to ${c.name}`, icon: ICONS.plus, onclick: () => openTileDialog(null, { cell: c.id }) }),
    c.id ? more : null);
  const el = h('section', { class: 'cell', dataset: { cell: c.id || '' }, style: { '--cell': c.color || 'var(--muted)' }, 'aria-label': c.name },
    head, h('div', { class: 'cell-tiles' }, tiles.length ? tiles.map(tileEl) : h('div', { class: 'cell-empty' }, 'Drag shortcuts here')));
  if (!c.id) return el;
  head.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); cellMenu(e.clientX, e.clientY, c); });
  head.addEventListener('dragstart', (e) => { dragCellId = c.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-hb-cell', c.id); e.dataTransfer.setDragImage(el, 20, 16); requestAnimationFrame(() => el.classList.add('dragging')); });
  head.addEventListener('dragend', () => { dragCellId = null; el.classList.remove('dragging'); clearDropMarks(); });
  return el;
}

function renderDial() {
  const dial = $('#dial');
  const g = group();
  const folders = openFolders();
  folderPath = folders.map((f) => f.id);
  document.body.classList.toggle('no-dial', !!g.noDial);
  document.body.classList.toggle('cells', cellsOn());
  $('#crumbs').replaceChildren(...(folders.length ? [
    h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { folderPath = []; renderDial(); } }, h('span', { icon: ICONS.chevronLeft }), g.name),
    ...folders.map((f, i) => h('button', { type: 'button', class: 'btn sm ghost', disabled: i === folders.length - 1, onclick: () => { folderPath.length = i + 1; renderDial(); } }, f.title)),
  ] : []));
  if (cellsOn()) {
    const ids = new Set(g.cells.map((c) => c.id));
    const loose = g.tiles.filter((t) => !ids.has(t.cell));
    dial.replaceChildren(...g.cells.map((c) => cellEl(c, sortedTiles(g.tiles.filter((t) => t.cell === c.id)))),
      ...(loose.length ? [cellEl({ id: '', name: 'Not sorted yet' }, sortedTiles(loose))] : []));
  } else {
    const tiles = curTiles();
    dial.replaceChildren(...sortedTiles(tiles).map(tileEl), ...(S().showAdd ? [addTileEl()] : []),
      ...(tiles.length ? [] : [h('div', { class: 'dial-empty' }, folders.length ? 'This folder is empty.' : 'No shortcuts in this group yet. Add one, drag a link here, or import a bookmarks file in settings.')]));
  }
  if (S().numberKeys === 'show') numberKeys().forEach((t, n) => $(`#dial .tile[data-id="${t.id}"]`)?.append(h('span', { class: 'tile-num', 'aria-hidden': 'true' }, String(n))));
  renderOrganizeHint();
  updateColumns();
}

function clearDropMarks() { $$('.drop-before, .drop-into').forEach((x) => x.classList.remove('drop-before', 'drop-into')); $$('.drop-zone').forEach((x) => x.classList.remove('drop-zone')); }

// ---------------------------------------------------------------- speed dial: drag and drop
const dialEl = $('#dial');
dialEl.addEventListener('dragover', (e) => {
  const cell = e.target.closest('.cell');
  if (dragCellId) {
    if (cell?.dataset.cell && cell.dataset.cell !== dragCellId) { e.preventDefault(); clearDropMarks(); cell.classList.add('drop-before'); }
    return;
  }
  if (!dragTileId && (dragWidgetId || !e.dataTransfer.types.includes('text/uri-list'))) return;
  e.preventDefault();
  clearDropMarks();
  if (cell) cell.classList.add('drop-zone'); else if (!dragTileId) dialEl.classList.add('drop-zone');
});
dialEl.addEventListener('dragleave', (e) => { if (!dialEl.contains(e.relatedTarget)) clearDropMarks(); });
dialEl.addEventListener('drop', (e) => {
  e.preventDefault(); clearDropMarks();
  const cell = e.target.closest('.cell')?.dataset.cell;
  if (dragCellId) {
    const cells = group().cells;
    if (!cell || cell === dragCellId) return;
    checkpoint();
    const [m] = cells.splice(cells.findIndex((c) => c.id === dragCellId), 1);
    cells.splice(cells.findIndex((c) => c.id === cell), 0, m);
    persistGroups(); renderDial(); return;
  }
  if (dragTileId) { placeTile(dragTileId, { cell }); return; }
  const url = (e.dataTransfer.getData('text/uri-list') || '').split('\n').find((l) => l && !l.startsWith('#'))?.trim();
  if (!url) return;
  const text = e.dataTransfer.getData('text/plain');
  addShortcut(url, text && text !== url && !/^https?:/.test(text) ? text.trim() : '', cell);
});

function addShortcut(url, title = '', cell) {
  checkpoint();
  const t = { id: uid(), title: title || hostOf(url) || url, url, added: Date.now(), ...(cell && { cell }) };
  curTiles().push(t);
  persistGroups(); renderDial(); toastUndo(`Added ${t.title}`);
}

/** Move a shortcut: before another one, into a folder, or to the end of a cell or the open list. */
function placeTile(id, { before, into, cell } = {}) {
  const f = findTile(id); if (!f) return;
  if (isFolder(f.t) && [...walkTiles(f.t.tiles)].some((x) => x.id === into || x.id === before)) return;
  checkpoint();
  if (into) {
    f.list.splice(f.i, 1); delete f.t.cell;
    findTile(into).t.tiles.push(f.t);
  } else {
    f.list.splice(f.i, 1);
    const at = before && findTile(before);
    if (cell) f.t.cell = cell; else delete f.t.cell;
    if (at) at.list.splice(at.i, 0, f.t); else curTiles().push(f.t);
    if (before && (group().sort?.by || 'manual') !== 'manual') toast('This group is sorted automatically. Right-click the page to sort manually.');
  }
  persistGroups(); renderDial();
}
function moveTileToGroup(id, gid) {
  const f = findTile(id); if (!f) return;
  const to = state.groups.find((g) => g.id === gid);
  if (f.list === to.tiles) return;
  checkpoint();
  f.list.splice(f.i, 1); delete f.t.cell;
  to.tiles.push(f.t);
  persistGroups(); renderDial();
  toastUndo(`Moved to ${to.name}`);
}
function deleteTile(id) {
  const f = findTile(id); if (!f) return;
  checkpoint();
  f.list.splice(f.i, 1); persistGroups(); renderDial();
  toastUndo(`Deleted ${f.t.title}`);
}

// ---------------------------------------------------------------- speed dial: menus
function tileMenu(x, y, t) {
  const g = findTile(t.id)?.g || group();
  const others = state.groups.filter((o) => o.id !== g.id);
  const inFolder = !g.tiles.includes(t);
  const move = [
    ...(cellsOn() ? g.cells.filter((c) => c.id !== t.cell).map((c) => ({ label: c.name, dot: c.color || 'var(--muted)', onClick: () => placeTile(t.id, { cell: c.id }) })) : []),
    ...(inFolder ? [{ label: `Out of this folder`, icon: ICONS.folderOpen, onClick: () => moveTileToGroup(t.id, g.id) }] : []),
    ...others.map((o) => ({ label: o.name, icon: ICONS.grid, onClick: () => moveTileToGroup(t.id, o.id) })),
  ];
  const links = isFolder(t) ? t.tiles.filter((k) => k.url) : [];
  showMenu(x, y, [
    ...(isFolder(t) ? [
      { label: `Open all (${links.length})`, icon: ICONS.external, disabled: !links.length, onClick: () => links.forEach((k) => chrome.tabs.create({ url: k.url, active: false })) },
    ] : [
      { label: 'Open in new tab', icon: ICONS.newTab, onClick: () => chrome.tabs.create({ url: t.url }) },
      { label: 'Open in background tab', icon: ICONS.newTab, onClick: () => chrome.tabs.create({ url: t.url, active: false }) },
      { label: 'Open in new window', icon: ICONS.window, onClick: () => chrome.windows.create({ url: t.url }) },
      { label: 'Open in private window', icon: ICONS.window, onClick: () => chrome.windows.create({ url: t.url, incognito: true }).catch((e) => toast(e.message)) },
      { label: 'Copy address', icon: ICONS.copy, onClick: () => navigator.clipboard.writeText(t.url).then(() => toast('Address copied')) },
    ]),
    'sep',
    { label: 'Edit…', icon: ICONS.edit, onClick: () => (isFolder(t) ? renameFolder(t) : openTileDialog(t)) },
    { label: t.key ? `Number key: ${t.key}…` : 'Number key…', icon: ICONS.grid, onClick: () => chooseKey(t) },
    { label: 'Choose picture…', icon: ICONS.image, onClick: () => pickThumb(t) },
    t.thumb ? { label: 'Clear picture', icon: ICONS.close, onClick: () => { checkpoint(); delete t.thumb; persistGroups(); renderDial(); } } : null,
    ...(move.length ? [{ header: 'Move to' }, ...move] : []),
    'sep',
    { label: 'Delete', icon: ICONS.trash, danger: true, onClick: () => deleteTile(t.id) },
  ]);
}
async function pickThumb(t) {
  const f = await pickFile('image/*'); if (!f) return;
  try { const thumb = await resizeImage(f, 440, 'image/jpeg', 0.82); checkpoint(); t.thumb = thumb; } catch { toast("Couldn't read that image"); return; }
  if (S().tileStyle !== 'thumb') toast('Switch to picture tiles to see it', { action: 'Switch', onAction: () => { S().tileStyle = 'thumb'; persistSettings(); applySettings(); renderDial(); } });
  persistGroups(); renderDial();
}
async function addFolder() {
  const name = await promptDialog('New folder', 'Name', '', { okLabel: 'Create' });
  if (!name) return;
  checkpoint();
  curTiles().push({ id: uid(), title: name, tiles: [], added: Date.now() });
  persistGroups(); renderDial();
}
async function renameFolder(t) {
  const name = await promptDialog('Rename folder', 'Name', t.title);
  if (name) { t.title = name; persistGroups(); renderDial(); }
}

async function addCell() {
  const name = await promptDialog('New cell', 'Name', '', { okLabel: 'Create', placeholder: 'e.g. Study, AI, Work' });
  if (!name) return;
  checkpoint();
  const g = group();
  g.cells ||= [];
  g.cells.push({ id: uid(), name, color: CELL_COLORS[g.cells.length % CELL_COLORS.length] });
  delete g.cellsOff;
  folderPath = [];
  persistGroups(); renderDial();
}
/** Switch between cells and one plain grid. Cells come back as they were. */
function setCellsShown(on) {
  const g = group();
  if (on && !g.cells?.length) { closeDrawer(); organizeDialog(); return; }
  checkpoint();
  if (on) delete g.cellsOff; else g.cellsOff = true;
  folderPath = [];
  persistGroups(); renderDial();
  toastUndo(on ? 'Showing cells' : 'Showing a plain grid');
}
/** The − and + in settings: add an empty cell, or fold the last one into the cell before it. */
function changeCellCount(d) {
  const g = group();
  checkpoint();
  g.cells ||= [];
  if (d > 0) {
    let n = g.cells.length + 1;
    while (g.cells.some((c) => c.name === `Cell ${n}`)) n++;
    g.cells.push({ id: uid(), name: `Cell ${n}`, color: CELL_COLORS[g.cells.length % CELL_COLORS.length] });
    delete g.cellsOff;
  } else {
    const gone = g.cells.pop(), to = g.cells.at(-1);
    const moved = g.tiles.filter((t) => t.cell === gone.id);
    moved.forEach((t) => { if (to) t.cell = to.id; else delete t.cell; });
    $$('.toast').forEach((x) => x.remove()); // several quick presses leave one message
    toastUndo(!to ? 'Showing a plain grid' : moved.length ? `Removed ${gone.name}. Its shortcuts are in ${to.name}.` : `Removed ${gone.name}`);
  }
  folderPath = [];
  persistGroups(); renderDial();
}
async function renameCell(c) {
  const name = await promptDialog('Rename cell', 'Name', c.name);
  if (name) { c.name = name; persistGroups(); renderDial(); }
}
function cellMenu(x, y, c) {
  const g = group(), i = g.cells.indexOf(c);
  const shift = (d) => { checkpoint(); g.cells.splice(i + d, 0, g.cells.splice(i, 1)[0]); persistGroups(); renderDial(); };
  showMenu(x, y, [
    { label: 'Rename…', icon: ICONS.edit, onClick: () => renameCell(c) },
    { label: 'Change color…', icon: ICONS.sparkle, onClick: () => cellColor(c) },
    { label: 'Open all in tabs', icon: ICONS.external, onClick: () => g.tiles.filter((t) => t.cell === c.id && t.url).forEach((t) => chrome.tabs.create({ url: t.url, active: false })) },
    'sep',
    { label: 'Move earlier', icon: ICONS.chevronLeft, disabled: i === 0, onClick: () => shift(-1) },
    { label: 'Move later', icon: ICONS.chevron, disabled: i === g.cells.length - 1, onClick: () => shift(1) },
    { label: 'New cell…', icon: ICONS.plus, onClick: addCell },
    { label: 'Show as plain grid', icon: ICONS.grid, onClick: () => setCellsShown(false) },
    'sep',
    { label: 'Remove cell, keep shortcuts', icon: ICONS.trash, danger: true, onClick: () => {
      checkpoint();
      g.cells.splice(i, 1);
      g.tiles.forEach((t) => { if (t.cell === c.id) delete t.cell; });
      persistGroups(); renderDial(); toastUndo(`Removed ${c.name}`);
    } },
  ]);
}
function cellColor(c) {
  const all = [...CELL_COLORS, ...MORE_COLORS];
  const own = all.includes(c.color) ? '' : c.color;
  let close;
  const apply = (col) => { c.color = col; persistGroups(); renderDial(); };
  const pick = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#5d8dfb', 'aria-label': 'Custom color' });
  // shown on the page while choosing, saved once chosen
  pick.addEventListener('input', () => { $(`.cell[data-cell="${c.id}"]`)?.style.setProperty('--cell', pick.value); custom.style.setProperty('--pick', pick.value); });
  pick.addEventListener('change', () => { apply(pick.value); close(); });
  const custom = h('label', { class: `custom-color${own ? ' on' : ''}`, style: { '--pick': own || 'transparent' } }, h('i'), h('span', {}, 'Custom color…'), pick);
  ({ close } = openDialog({
    title: `Color for ${c.name}`,
    body: h('div', {}, h('div', { class: 'swatches cell-colors' }, all.map((col) => h('button', { type: 'button', class: col === c.color ? 'on' : '', style: { background: col }, 'aria-label': col, onclick: () => { apply(col); close(); } }))), custom),
    actions: [{ label: 'Cancel' }],
    onClose: renderDial,
  }));
}

function pageMenu(x, y) {
  const g = group();
  const { by = 'manual', dir = 1 } = g.sort || {};
  const sortBy = (k, d = dir) => { g.sort = { by: k, dir: d }; persistGroups(); renderDial(); };
  showMenu(x, y, [
    { label: 'Add shortcut…', icon: ICONS.plus, onClick: () => openTileDialog() },
    { label: 'Add widget…', icon: ICONS.widgets, onClick: openWidgetPicker },
    { label: 'New folder…', icon: ICONS.folder, onClick: addFolder },
    { label: 'New cell…', icon: ICONS.grid, onClick: addCell },
    { label: 'Organize into cells…', icon: ICONS.sparkle, onClick: organizeDialog },
    g.cells?.length ? { label: 'Show cells', checked: !g.cellsOff, onClick: () => setCellsShown(!!g.cellsOff) } : null,
    { header: 'Sort shortcuts' },
    ...[['manual', 'Manually'], ['title', 'By title'], ['url', 'By address'], ['nick', 'By nickname'], ['added', 'By date added']].map(([k, label]) => ({ label, checked: by === k, onClick: () => sortBy(k) })),
    by !== 'manual' ? { label: 'Reverse order', checked: dir < 0, onClick: () => sortBy(by, -dir) } : null,
    'sep',
    { label: 'Paste address', icon: ICONS.copy, onClick: async () => pasteUrl(await navigator.clipboard.readText().catch(() => '')) },
    { label: 'Undo', icon: ICONS.history, disabled: !undoStack.length, onClick: undo },
    { label: 'Show navigation bar', checked: S().showNav, onClick: () => { S().showNav = !S().showNav; persistSettings(); applySettings(); } },
    ...(S().showNav ? [] : [{ header: 'Go to' }, ...state.groups.map((o) => ({ label: o.name, checked: o.id === g.id, onClick: () => switchGroup(o.id) }))]),
    { label: 'Full screen', icon: ICONS.external, onClick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) },
    { label: 'Customize…', icon: ICONS.settings, onClick: openSettingsDrawer },
  ]);
}
$('#page').addEventListener('contextmenu', (e) => {
  if (e.target.closest('input, textarea, a, .widget, dialog')) return;
  e.preventDefault(); pageMenu(e.clientX, e.clientY);
});
function pasteUrl(text) {
  const url = normalizeUrl(text);
  if (looksLikeUrl(text) && /^https?:/.test(url)) addShortcut(url); else toast('Copy a web address first, then paste it here');
}
document.addEventListener('paste', (e) => {
  if (openView || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector('dialog[open]')) return;
  pasteUrl(e.clipboardData.getData('text/plain'));
});

// ---------------------------------------------------------------- organize into cells
const isHome = (g) => g === state.groups[0];
function renderOrganizeHint() {
  const g = group();
  const wanted = isHome(g) && !g.cells?.length && !folderPath.length && g.tiles.length > 14 && !S().organizeHintDone;
  $('#hint').replaceChildren(...(wanted ? [h('div', { class: 'hint-bar' },
    h('span', {}, `Sort your ${g.tiles.length} shortcuts into category cells?`),
    h('button', { type: 'button', class: 'btn sm primary', onclick: organizeDialog }, 'Preview'),
    h('button', { type: 'button', class: 'icon-btn sm', title: 'Dismiss', icon: ICONS.close, onclick: () => { S().organizeHintDone = true; persistSettings(); renderDial(); } }))] : []));
}

function organizeDialog() {
  const g = group();

  const existing = g.cells?.length ? g.cells : null;
  let set = 6;
  let names;
  const preset = () => CELL_SETS[set].cells.map((c) => ({ ...c }));
  const colorOf = (n) => (existing || preset()).find((c) => c.name === n)?.color;
  const choice = new Map();
  const assign = () => {
    names = (existing || preset()).map((c) => c.name);
    for (const t of g.tiles) {
      const now = existing?.find((c) => c.id === t.cell)?.name;
      const kind = isFolder(t) ? '' : cellFor(t.url, set);
      choice.set(t, now || names.find((n) => n === kind) || names.at(-1));
    }
  };
  assign();
  const setSeg = h('div', { class: 'seg' }, [6, 4].map((n) => h('button', { type: 'button', class: n === set ? 'on' : '', onclick: (e) => {
    set = n; assign(); draw();
    [...setSeg.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget));
  } }, `${n} cells`)));

  const board = h('div', { class: 'org-board' });
  let moving = null;
  const draw = () => board.replaceChildren(...names.map((n) => {
    const items = [...choice].filter(([, c]) => c === n);
    const box = h('div', { class: 'org-cell', style: { '--cell': colorOf(n) } }, h('b', {}, h('span', { class: 'cell-dot' }), n, h('small', { class: 'muted' }, String(items.length))),
      h('div', { class: 'chips' }, items.map(([t]) => h('button', { type: 'button', class: 'chip', draggable: 'true', title: 'Drag to another cell, or click to choose one',
        ondragstart: (e) => { moving = t; e.dataTransfer.setData('text/plain', t.title); },
        onclick: () => pickCell(t) }, isFolder(t) ? h('span', { class: 'fav', icon: ICONS.folder }) : siteIcon(t.title, t.url), h('span', {}, t.title)))));
    box.addEventListener('dragover', (e) => { if (moving) e.preventDefault(); });
    box.addEventListener('drop', (e) => { if (!moving) return; e.preventDefault(); choice.set(moving, n); moving = null; draw(); });
    return box;
  }));
  const pickCell = (t) => {
    let close;
    ({ close } = openDialog({ title: `Move ${t.title} to`, body: h('div', { class: 'chips' }, names.map((n) => h('button', { type: 'button', class: 'chip' + (choice.get(t) === n ? ' on' : ''), onclick: () => { choice.set(t, n); draw(); close(); } }, n))), actions: [{ label: 'Cancel' }] }));
  };
  draw();

  const { dlg } = openDialog({
    title: `Organize ${g.name}`,
    wide: true,
    body: h('div', {}, h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '12px' } }, h('span', { class: 'muted' }, 'Drag a site to another cell, or click it to choose one. You can rename cells and add more afterwards.'), existing ? null : setSeg), board),
    actions: [{ label: 'Cancel' }, { label: 'Apply', primary: true, onClick: () => {
      checkpoint();
      if (!existing) g.cells = names.map((name) => ({ id: uid(), name, color: colorOf(name) }));
      const idOf = Object.fromEntries(g.cells.map((c) => [c.name, c.id]));
      for (const [t, n] of choice) t.cell = idOf[n];
      delete g.cellsOff;
      S().organizeHintDone = true; persistSettings();
      folderPath = [];
      persistGroups(); renderAll(); toastUndo('Shortcuts organized');
    } }],
  });
  dlg.classList.add('xwide');
}

// ---------- add / edit shortcut dialog ----------
async function resizeImage(file, max = 128, type = 'image/png', quality) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(type, quality);
  } finally { URL.revokeObjectURL(url); }
}

async function openTileDialog(tile = null, { cell } = {}) {
  const editing = !!tile;
  const t = tile ? { ...tile } : { title: '', url: '', icon: '' };
  const titleIn = h('input', { class: 'input', value: t.title, placeholder: 'Name' });
  const urlIn = h('input', { class: 'input', value: t.url, placeholder: 'https://example.com', type: 'text', spellcheck: 'false' });
  const nickIn = h('input', { class: 'input', value: t.nick || '', placeholder: 'e.g. gh', spellcheck: 'false' });
  const cells = (!group().cellsOff && group().cells) || [];
  const cellSel = cells.length ? select([['', 'Not sorted'], ...cells.map((c) => [c.id, c.name])], tile ? tile.cell || '' : cell || '') : null;
  const groupSel = select(state.groups.map((g) => [g.id, g.name]), editing ? findTile(tile.id)?.g.id : state.activeGroup);
  const preview = h('div', { class: 'icon-preview' });
  let iconMode = t.icon ? (t.icon.startsWith('data:') ? 'upload' : 'url') : 'auto';
  const iconUrlIn = h('input', { class: 'input', placeholder: 'https://…/icon.png', value: t.icon && !t.icon.startsWith('data:') ? t.icon : '' });
  const fileIn = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  const uploadBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => fileIn.click() }, h('span', { icon: ICONS.upload }), 'Choose image…');
  const seg = h('div', { class: 'seg' });
  const modeRow = h('div', { class: 'row' });

  const drawPreview = () => {
    const url = normalizeUrl(urlIn.value);
    const tmp = { title: titleIn.value || hostOf(url), url, icon: iconMode === 'auto' ? '' : t.icon };
    preview.replaceChildren(url || tmp.icon ? tileIcon(tmp) : h('span', { icon: ICONS.globe, style: { width: '30px', height: '30px', color: 'var(--muted)' } }));
  };
  const drawMode = () => {
    seg.replaceChildren(...[['auto', 'Automatic'], ['url', 'Image URL'], ['upload', 'Upload']].map(([m, l]) =>
      h('button', { type: 'button', class: m === iconMode ? 'on' : '', onclick: () => { iconMode = m; if (m === 'auto') t.icon = ''; if (m === 'url') t.icon = iconUrlIn.value.trim(); drawMode(); drawPreview(); } }, l)));
    modeRow.replaceChildren(iconMode === 'url' ? iconUrlIn : iconMode === 'upload' ? uploadBtn : h('small', { class: 'muted' }, 'Uses the site’s own icon.'));
  };
  iconUrlIn.addEventListener('input', debounce(() => { t.icon = iconUrlIn.value.trim(); drawPreview(); }, 300));
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0]; if (!f) return;
    try { t.icon = await resizeImage(f, 128); drawPreview(); } catch { toast("Couldn't read that image"); }
  });
  urlIn.addEventListener('input', debounce(drawPreview, 300));
  titleIn.addEventListener('input', debounce(drawPreview, 300));

  const suggest = h('div', { class: 'suggest' });
  if (!editing) {
    Promise.all([chrome.topSites.get().catch(() => []), chrome.tabs.query({ currentWindow: true }).catch(() => [])]).then(([top, tabs]) => {
      const seen = new Set(allTiles().map((x) => x.url));
      const items = [...tabs.filter((x) => /^https?:/.test(x.url)).map((x) => ({ url: x.url, title: x.title })), ...top]
        .filter((x) => x.url && !seen.has(x.url) && seen.add(x.url)).slice(0, 10);
      suggest.replaceChildren(...items.map((s) => h('button', {
        type: 'button', class: 'chip', title: s.url,
        onclick: () => { urlIn.value = s.url; titleIn.value = (s.title || hostOf(s.url)).slice(0, 60); drawPreview(); },
      }, imgWithFallback(faviconFor(s.url, 32), s.title, s.url), h('span', {}, s.title || hostOf(s.url)))));
    });
  }

  drawMode(); drawPreview();
  const body = h('div', {},
    field('Address', urlIn),
    !editing ? suggest : null,
    field('Name', titleIn),
    h('div', { class: 'row' }, field('Group', groupSel), cellSel ? field('Cell', cellSel) : null),
    field('Nickname', nickIn, 'Type it in the search field to open this site.'),
    h('div', { class: 'field' }, h('span', {}, 'Icon'), h('div', { class: 'row' }, preview, h('div', { class: 'grow', style: { display: 'grid', gap: '8px' } }, seg, modeRow)), fileIn),
  );
  openDialog({
    title: editing ? 'Edit shortcut' : 'Add shortcut',
    body,
    actions: [
      editing ? { label: 'Delete', left: true, onClick: () => deleteTile(tile.id) } : null,
      { label: 'Cancel' },
      { label: editing ? 'Save' : 'Add', primary: true, onClick: () => {
        const url = normalizeUrl(urlIn.value);
        if (!url) { urlIn.focus(); toast('Enter an address'); return false; }
        const data = { title: titleIn.value.trim() || hostOf(url) || url, url, icon: iconMode === 'auto' ? '' : (t.icon || ''), nick: nickIn.value.trim() };
        checkpoint();
        const target = state.groups.find((g) => g.id === groupSel.value) || group();
        if (editing) {
          const f = findTile(tile.id);
          if (f) {
            Object.assign(f.t, data);
            if (cellSel) { if (cellSel.value) f.t.cell = cellSel.value; else delete f.t.cell; }
            if (f.g.id !== target.id) { f.list.splice(f.i, 1); delete f.t.cell; target.tiles.push(f.t); }
          }
        } else {
          const list = target === group() ? curTiles() : target.tiles;
          list.push({ id: uid(), added: Date.now(), ...data, ...(cellSel?.value && target === group() && { cell: cellSel.value }) });
        }
        persistGroups(); renderDial();
      } },
    ].filter(Boolean),
  });
  setTimeout(() => (editing ? titleIn : urlIn).focus(), 30);
}

// ---------------------------------------------------------------- widgets
function findWidget(id) {
  for (const g of state.groups) {
    const i = g.widgets.findIndex((w) => w.id === id);
    if (i >= 0) return { g, i, w: g.widgets[i] };
  }
  return null;
}

function runCleanup(id) { try { cleanups.get(id)?.(); } catch { /* ignore */ } cleanups.delete(id); }

function renderWidgets() {
  for (const id of [...cleanups.keys()]) runCleanup(id);
  const wrap = $('#widgets');
  const g = group();
  wrap.replaceChildren(...g.widgets.map(widgetEl));
  $('#addWidget').replaceChildren(h('span', { icon: ICONS.plus }), 'Add widget');
}

function widgetEl(w) {
  const type = WIDGET_TYPES[w.type];
  const title = h('span', { class: 'w-title' }, w.config?.title || type?.name || w.type);
  const more = h('button', { class: 'icon-btn', title: 'Widget menu', icon: ICONS.more });
  const head = h('header', { class: 'w-head', draggable: 'true' }, title, more);
  const body = h('div', { class: 'w-body' });
  const el = h('article', { class: `widget ${w.size === 'wide' ? 'wide' : w.size === 'full' ? 'full' : ''} ${w.type === 'webpage' ? 'web' : ''}`, dataset: { id: w.id } }, head, body);
  more.addEventListener('click', () => { const r = more.getBoundingClientRect(); widgetMenu(r.right - 210, r.bottom + 4, w); });
  head.addEventListener('contextmenu', (e) => { e.preventDefault(); widgetMenu(e.clientX, e.clientY, w); });
  head.addEventListener('dragstart', (e) => {
    dragWidgetId = w.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-hb-widget', w.id);
    e.dataTransfer.setDragImage(el, 30, 16);
    requestAnimationFrame(() => el.classList.add('dragging'));
  });
  head.addEventListener('dragend', () => { dragWidgetId = null; el.classList.remove('dragging'); clearDropMarks(); });
  el.addEventListener('dragover', (e) => {
    if (!dragWidgetId || dragWidgetId === w.id) return;
    e.preventDefault(); clearDropMarks(); el.classList.add('drop-before');
  });
  el.addEventListener('drop', (e) => {
    if (!dragWidgetId) return;
    e.preventDefault();
    const f = findWidget(dragWidgetId); if (!f) return;
    const [moved] = f.g.widgets.splice(f.i, 1);
    const list = group().widgets;
    list.splice(Math.max(0, list.findIndex((x) => x.id === w.id)), 0, moved);
    persistGroups(); renderWidgets();
  });
  if (!type) { body.append(h('div', { class: 'w-error' }, `Unknown widget “${w.type}”.`)); return el; }
  renderWidgetBody(w, body, title);
  return el;
}

function widgetCtx(w, body, titleEl) {
  return {
    settings: S(),
    save: (patch) => { w.config = { ...(w.config || {}), ...patch }; persistGroupsSoon(); },
    rerender: () => renderWidgetBody(w, body, titleEl),
    openPanel,
    openSettings: () => openWidgetSettings(w),
    setTitle: (t) => { if (!w.config?.title) titleEl.textContent = t; },
  };
}

async function renderWidgetBody(w, body, titleEl) {
  runCleanup(w.id);
  const type = WIDGET_TYPES[w.type];
  w.config ||= {};
  try {
    const cleanup = await type.render(body, w, widgetCtx(w, body, titleEl));
    if (typeof cleanup === 'function') cleanups.set(w.id, cleanup);
  } catch (e) {
    console.error(e);
    body.replaceChildren(h('div', { class: 'w-error' }, `Something went wrong: ${e.message}`, h('button', { class: 'btn sm', onclick: () => renderWidgetBody(w, body, titleEl) }, 'Retry')));
  }
}

function rerenderWidgetsWatching(source) {
  for (const w of group().widgets) {
    if (!WIDGET_TYPES[w.type]?.watch?.includes(source)) continue;
    const el = $(`.widget[data-id="${w.id}"]`);
    if (el) renderWidgetBody(w, $('.w-body', el), $('.w-title', el));
  }
}

function moveWidgetToGroup(id, gid) {
  const f = findWidget(id); if (!f || f.g.id === gid) return;
  const [w] = f.g.widgets.splice(f.i, 1);
  state.groups.find((g) => g.id === gid).widgets.push(w);
  persistGroups(); renderWidgets();
  toast(`Moved to ${state.groups.find((g) => g.id === gid).name}`);
}

function widgetMenu(x, y, w) {
  const others = state.groups.filter((g) => g.id !== state.activeGroup);
  const setSize = (size) => { w.size = size; persistGroups(); renderWidgets(); };
  showMenu(x, y, [
    { label: 'Settings…', icon: ICONS.settings, onClick: () => openWidgetSettings(w) },
    { label: 'Refresh', icon: ICONS.refresh, onClick: async () => {
      const keys = Object.keys(await chrome.storage.local.get(null)).filter((k) => k.startsWith('cache:'));
      if (['weather', 'currency', 'feeds'].includes(w.type)) await chrome.storage.local.remove(keys.filter((k) => k.startsWith(`cache:${w.type === 'weather' ? 'wx' : w.type === 'currency' ? 'fx' : 'feed'}`)));
      renderWidgets();
    } },
    { header: 'Width' },
    { label: 'Normal', checked: !w.size || w.size === 'normal', onClick: () => setSize('normal') },
    { label: 'Wide', checked: w.size === 'wide', onClick: () => setSize('wide') },
    { label: 'Full row', checked: w.size === 'full', onClick: () => setSize('full') },
    ...(others.length ? [{ header: 'Move to' }, ...others.map((g) => ({ label: g.name, icon: ICONS.folder, onClick: () => moveWidgetToGroup(w.id, g.id) }))] : []),
    'sep',
    { label: 'Remove widget', icon: ICONS.trash, danger: true, onClick: () => {
      const f = findWidget(w.id); if (!f) return;
      runCleanup(w.id);
      checkpoint();
      f.g.widgets.splice(f.i, 1); persistGroups(); renderWidgets(); toastUndo('Widget removed');
    } },
  ]);
}

async function openWidgetSettings(w) {
  const type = WIDGET_TYPES[w.type];
  const cfg = { ...type.defaults(), ...(w.config || {}) };
  const controls = {};
  const titleIn = h('input', { class: 'input', value: w.config?.title || '', placeholder: type.name });
  const fields = [];
  for (const f of type.fields(cfg)) {
    let ctl;
    if (f.type === 'toggle') {
      ctl = toggle(cfg[f.key]);
      controls[f.key] = () => ctl.querySelector('input').checked;
      fields.push(h('div', { class: 'set-row' }, h('span', {}, f.label), ctl));
      continue;
    }
    if (f.type === 'select') {
      const opts = typeof f.options === 'function' ? await f.options() : f.options;
      ctl = select(opts, cfg[f.key]);
      controls[f.key] = () => (typeof opts[0]?.[0] === 'number' ? Number(ctl.value) : ctl.value);
    } else if (f.type === 'number') {
      ctl = h('input', { class: 'input', type: 'number', value: cfg[f.key], min: f.min, max: f.max });
      controls[f.key] = () => { const n = Number(ctl.value); return Number.isFinite(n) ? Math.min(f.max ?? n, Math.max(f.min ?? n, n)) : cfg[f.key]; };
    } else {
      ctl = h('input', { class: 'input', value: cfg[f.key] ?? '', placeholder: f.placeholder || '' });
      controls[f.key] = () => ctl.value.trim();
    }
    fields.push(field(f.label, ctl, f.hint));
  }
  const err = h('div', { class: 'w-error hidden', style: { color: 'var(--danger)' } });
  openDialog({
    title: `${type.name} settings`,
    body: h('div', {}, field('Title', titleIn), ...fields, err),
    actions: [
      { label: 'Cancel' },
      { label: 'Save', primary: true, onClick: async () => {
        let next = { ...cfg };
        for (const [k, get] of Object.entries(controls)) next[k] = get();
        next.title = titleIn.value.trim();
        try {
          if (type.beforeSave) next = await type.beforeSave(next, w.config || {});
        } catch (e) {
          err.textContent = e.message; err.classList.remove('hidden');
          return false;
        }
        w.config = next;
        await persistGroups();
        renderWidgets();
      } },
    ],
  });
}

function openWidgetPicker() {
  const g = group();
  const grid = h('div', { class: 'picker' });
  let close;
  for (const key of WIDGET_ORDER) {
    const t = WIDGET_TYPES[key];
    const exists = t.multi === false && g.widgets.some((w) => w.type === key);
    grid.append(h('button', {
      type: 'button', class: 'pick', disabled: exists, style: exists ? { opacity: .45 } : null,
      onclick: async () => {
        checkpoint();
        const w = { id: uid(), type: key, size: key === 'webpage' ? 'wide' : 'normal', config: {} };
        g.widgets.push(w);
        await persistGroups();
        renderWidgets();
        close();
        setTimeout(() => $(`.widget[data-id="${w.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
        if (key === 'feeds' || key === 'webpage') openWidgetSettings(w);
      },
    }, h('span', { class: 'pi', icon: ICONS[t.icon] }), h('b', {}, t.name), h('small', {}, exists ? 'Already on this group' : t.desc)));
  }
  ({ close } = openDialog({ title: `Add a widget to “${g.name}”`, body: grid, wide: true }));
}
$('#addWidget').addEventListener('click', openWidgetPicker);

// ---------------------------------------------------------------- settings drawer
function openSettingsDrawer() {
  const d = $('#drawer');
  if (!d.hidden) { d.hidden = true; return; }
  buildDrawer();
  d.hidden = false;
}
function closeDrawer() { $('#drawer').hidden = true; }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#drawer').hidden && !document.querySelector('dialog[open]')) closeDrawer(); });
document.addEventListener('mousedown', (e) => {
  const d = $('#drawer');
  if (!d.hidden && !d.contains(e.target) && !e.target.closest('#settingsBtn, .sp-rail, dialog, .ctx-menu')) closeDrawer();
});

function buildDrawer() {
  const s = S();
  const set = (k, v, rerender = true) => {
    s[k] = v; persistSettings(); applySettings();
    if (rerender) { renderDial(); renderWidgets(); }
  };
  const sw = (k, label) => {
    const t = toggle(s[k]);
    t.querySelector('input').addEventListener('change', (e) => set(k, e.target.checked));
    return h('div', { class: 'set-row' }, h('span', {}, label), t);
  };
  const sel = (k, label, opts, num = false) => {
    const el = select(opts, s[k]);
    el.addEventListener('change', () => set(k, num ? Number(el.value) : el.value));
    return h('div', { class: 'set-row' }, h('span', {}, label), el);
  };
  const range = (k, label, min, max, rerender = false) => {
    const el = h('input', { type: 'range', min, max, value: s[k] });
    el.addEventListener('input', () => set(k, Number(el.value), rerender));
    return h('div', { class: 'set-row' }, h('span', {}, label), el);
  };

  const colorIn = h('input', { class: 'input', type: 'color', value: s.bgColor });
  colorIn.addEventListener('input', () => set('bgColor', colorIn.value, false));
  const accentIn = h('input', { class: 'input', type: 'color', value: s.accent });
  accentIn.addEventListener('input', () => set('accent', accentIn.value, false));
  const bgFile = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  bgFile.addEventListener('change', async () => {
    const f = bgFile.files?.[0]; if (!f) return;
    try { set('bgImage', await resizeImage(f, 2560, 'image/jpeg', 0.86), false); set('bgType', 'image', false); buildDrawer(); } catch { toast("Couldn't read that image"); }
  });
  const bgUrl = h('input', { class: 'input', placeholder: 'or paste an image URL', value: s.bgImage && !s.bgImage.startsWith('data:') ? s.bgImage : '' });
  bgUrl.addEventListener('change', () => { set('bgImage', bgUrl.value.trim(), false); if (bgUrl.value.trim()) set('bgType', 'image', false); });

  const bgSeg = h('div', { class: 'seg full' }, [['default', 'Black'], ['color', 'Color'], ['preset', 'Scenes'], ['daily', 'Daily'], ['image', 'Photo']].map(([k, l]) =>
    h('button', { type: 'button', class: s.bgType === k ? 'on' : '', onclick: () => { set('bgType', k, false); buildDrawer(); } }, l)));

  const sizeSeg = h('div', { class: 'seg' }, [['xs', 'XS'], ['s', 'S'], ['m', 'M'], ['l', 'L'], ['xl', 'XL']].map(([k, l]) =>
    h('button', { type: 'button', class: s.tileSize === k ? 'on' : '', onclick: () => { set('tileSize', k); buildDrawer(); } }, l)));

  const panelBar = h('div');
  getBar().then((bar) => {
    const row = (k, label) => { const t = toggle(bar[k]); t.querySelector('input').addEventListener('change', async (e) => saveBar({ ...await getBar(), [k]: e.target.checked })); return h('div', { class: 'set-row' }, h('span', {}, label), t); };
    const side = select([['left', 'Left'], ['right', 'Right'], ['none', 'None']], s.showRail ? bar.side : 'none');
    side.addEventListener('change', async () => {
      const on = side.value !== 'none';
      if (on) await saveBar({ ...await getBar(), side: side.value }); else closePanel();
      set('showRail', on, false);
      buildDrawer();
    });
    panelBar.replaceChildren(h('div', { class: 'set-row' }, h('span', {}, 'Side panel'), side), ...(s.showRail ? [row('floating', 'Float over the page'), row('autoClose', 'Close floating panel when the pointer leaves'), row('folderBadge', 'Show counts on bookmark folders')] : []));
  });
  const titles = select([['true', 'Always'], ['hover', 'On hover'], ['false', 'Never']], String(s.showTitles));
  titles.addEventListener('change', () => set('showTitles', titles.value === 'hover' ? 'hover' : titles.value === 'true'));
  const swatches = h('div', { class: 'swatches scenes' }, Object.entries(BG_PRESETS).map(([k, [name, css]]) => h('button', { type: 'button', title: name, 'aria-label': name, class: s.bgPreset === k ? 'on' : '', style: { background: css }, onclick: () => { set('bgPreset', k, false); buildDrawer(); } })));

  const g = group();
  const hasCells = !!g.cells?.length && !g.cellsOff;
  const redo = (fn) => () => { fn(); if (!$('#drawer').hidden) buildDrawer(); };
  const layoutSeg = h('div', { class: 'seg' }, [[true, 'Cells'], [false, 'Plain grid']].map(([on, l]) =>
    h('button', { type: 'button', class: hasCells === on ? 'on' : '', 'aria-pressed': String(hasCells === on), onclick: redo(() => { if (hasCells !== on) setCellsShown(on); }) }, l)));
  const cellCount = h('div', { class: 'stepper' },
    h('button', { type: 'button', class: 'btn sm', 'aria-label': 'Remove a cell', onclick: redo(() => changeCellCount(-1)) }, '−'),
    h('b', { 'aria-live': 'polite' }, String(g.cells?.length || 0)),
    h('button', { type: 'button', class: 'btn sm', 'aria-label': 'Add a cell', onclick: redo(() => changeCellCount(1)) }, '+'));

  const d = $('#drawer');
  const scroll = d.querySelector('.drawer-body')?.scrollTop || 0;
  d.replaceChildren(
    h('header', { class: 'drawer-head' }, h('h2', {}, 'Start Page'), h('button', { class: 'icon-btn', title: 'Close', icon: ICONS.close, onclick: closeDrawer })),
    h('div', { class: 'drawer-body' },
      h('h3', {}, 'Search'),
      sw('showSearch', 'Show search field'),
      sw('quickFind', 'Suggest my shortcuts as I type'),
      h('div', { class: 'tip' }, `Searches use the search engine set in ${BROWSER}.`),

      h('h3', {}, 'Speed Dial'),
      h('div', { class: 'set-row' }, h('span', {}, 'Size'), sizeSeg),
      sel('maxColumns', 'Maximum columns', [[0, 'As many as fit'], ...[3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16].map((n) => [n, String(n)])], true),
      sel('tileStyle', 'Tiles show', [['icon', 'Site icon'], ['thumb', 'Picture']]),
      h('div', { class: 'set-row' }, h('span', {}, 'Titles'), titles),
      sw('showAdd', 'Show Add button'),
      sw('allowDrag', 'Rearrange by dragging'),
      sel('numberKeys', 'Number keys open shortcuts', [['show', 'On, show numbers'], ['on', 'On'], ['off', 'Off']]),
      h('button', { class: 'btn sm full-btn', onclick: keysDialog }, 'Choose number keys…'),
      sel('openIn', 'Open shortcuts in', [['current', 'Same tab'], ['new', 'New tab']]),
      sel('iconSource', 'Icons from', [['google', 'Google (sharp)'], ['duckduckgo', 'DuckDuckGo'], ['browser', `${BROWSER} only (private)`]]),
      sel('reopen', 'New tabs open', [['last', 'Last used group'], ['first', 'First group'], ['default', 'Default group']]),
      sw('showNav', 'Show navigation bar'),

      h('h3', {}, 'Cells'),
      h('div', { class: 'set-row' }, h('span', { dir: 'auto' }, `Show ${g.name} as`), layoutSeg),
      ...(hasCells ? [
        h('div', { class: 'set-row' }, h('span', {}, 'Number of cells'), cellCount),
        sel('cellColumns', 'Cells per row', [[0, 'Automatic'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], true),
        sel('cellStyle', 'Look', [['cards', 'Cards'], ['lines', 'Divider lines']]),
        sw('fitScreen', 'Fill the screen without scrolling'),
        h('div', { class: 'tip' }, 'Double-click a cell’s name to rename it. Drag the name to move the cell.'),
      ] : []),
      h('div', { class: 'set-stack' }, h('button', { class: 'btn', onclick: () => { closeDrawer(); organizeDialog(); } }, h('span', { icon: ICONS.sparkle }), 'Organize into cells…'),
        h('button', { class: 'btn', onclick: () => importFromChromeFolder('sort') }, h('span', { icon: ICONS.bookmark }), 'Fill cells from bookmarks…')),

      h('h3', {}, 'Widgets'),
      sw('showWidgets', 'Show widgets'),
      sel('widgetColumns', 'Columns', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], true),
      range('widgetOpacity', 'Background opacity', 20, 100),
      h('div', { class: 'set-stack' }, h('button', { class: 'btn', onclick: () => { closeDrawer(); openWidgetPicker(); } }, h('span', { icon: ICONS.plus }), 'Add widget')),

      h('h3', {}, 'Appearance'),
      h('div', { class: 'set-stack' }, h('span', {}, 'Background'), bgSeg),
      s.bgType === 'color' ? h('div', { class: 'set-row' }, h('span', {}, 'Color'), colorIn) : null,
      s.bgType === 'preset' ? h('div', { class: 'set-stack' }, swatches) : null,
      s.bgType === 'daily' ? h('div', { class: 'set-stack' }, h('div', { class: 'tip' }, 'A new Unsplash photo every day, loaded from picsum.photos.'), range('bgDim', 'Darken image', 0, 80)) : null,
      s.bgType === 'image' ? h('div', { class: 'set-stack' },
        h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => bgFile.click() }, h('span', { icon: ICONS.upload }), 'Upload image…'),
          s.bgImage ? h('button', { class: 'btn sm ghost', onclick: () => { set('bgImage', '', false); buildDrawer(); } }, 'Remove') : null),
        bgUrl, bgFile, range('bgDim', 'Darken image', 0, 80)) : null,
      s.bgType !== 'default' ? range('cellOpacity', 'Cell opacity', 0, 100) : null,
      h('div', { class: 'set-row' }, h('span', {}, 'Accent color'), accentIn),
      sel('pageWidth', 'Content width', [['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide'], ['full', 'Full width']]),

      h('h3', {}, 'Panel'),
      panelBar,
      h('div', { class: 'tip' }, 'Press ', h('kbd', {}, 'F4'), ' to show or hide the panel here. On other websites, open it from the HomeShelf toolbar icon or with ', h('kbd', {}, 'Alt'), '+', h('kbd', {}, 'Shift'), '+', h('kbd', {}, 'P'), '.'),
      h('div', { class: 'set-stack' }, h('div', { class: 'row' },
        FIREFOX ? null : h('button', { class: 'btn sm ghost', onclick: () => chrome.tabs.create({ url: 'chrome://settings/appearance' }) }, 'Browser panel side…'),
        h('button', { class: 'btn sm ghost', onclick: () => (FIREFOX ? chrome.commands.openShortcutSettings() : chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })) }, 'Shortcut…'))),

      h('h3', {}, 'Import & backup'),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn', onclick: importFromFile }, h('span', { icon: ICONS.importIcon }), 'Import a bookmarks file…'),
        h('button', { class: 'btn', onclick: () => importFromChromeFolder('groups') }, h('span', { icon: ICONS.bookmark }), `Import a ${BROWSER} bookmarks folder…`),
        h('button', { class: 'btn', onclick: exportBackup }, h('span', { icon: ICONS.download }), 'Export backup'),
        h('button', { class: 'btn', onclick: restoreBackup }, h('span', { icon: ICONS.upload }), 'Restore backup…'),
        h('button', { class: 'btn danger', onclick: resetAll }, h('span', { icon: ICONS.refresh }), 'Reset start page')),
    ),
  );
  d.querySelector('.drawer-body').scrollTop = scroll;
}

// ---------------------------------------------------------------- import / export
function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept: accept || null });
    inp.addEventListener('change', () => resolve(inp.files?.[0] || null), { once: true });
    inp.click();
  });
}

function parseChromiumJson(json) {
  const folders = [];
  const nested = (node) => (node.children || []).flatMap((c) => (c.type === 'url'
    ? (c.url && !/^javascript:/i.test(c.url) ? [{ title: c.name || hostOf(c.url), url: c.url }] : [])
    : c.meta_info?.Speeddial === 'true' ? [] : [{ title: c.name || 'Folder', links: nested(c) }]));
  const walk = (node, path, inSpeedDial) => {
    if (!node || node.type === 'url') return;
    if (node.meta_info?.Speeddial === 'true') {
      const links = nested(node);
      if (links.length) folders.push({ name: node.name || 'Untitled', path: path.join(' › '), speedDial: true, links });
      const inner = (n) => (n.children || []).forEach((c) => (c.meta_info?.Speeddial === 'true' ? walk(c, [...path, node.name], false) : inner(c)));
      inner(node);
      return;
    }
    const isSD = node.meta_info?.Speeddial === 'true' || /speed\s?dial/i.test(node.name || '');
    const links = (node.children || []).filter((c) => c.type === 'url' && c.url && !/^javascript:/i.test(c.url))
      .map((c) => ({ title: c.name || hostOf(c.url), url: c.url }));
    const name = node.name || 'Untitled';
    if (links.length) folders.push({ name, path: path.join(' › '), speedDial: isSD || inSpeedDial, links });
    for (const c of node.children || []) walk(c, [...path, name], isSD || inSpeedDial);
  };
  for (const [key, root] of Object.entries(json.roots || {})) {
    if (/trash/i.test(key)) continue;
    walk(root, [], false);
  }
  return folders;
}

function parseBookmarksHtml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const folders = [];
  for (const h3 of doc.querySelectorAll('h3')) {
    let dl = h3.nextElementSibling;
    while (dl && dl.tagName !== 'DL') dl = dl.nextElementSibling;
    if (!dl) continue;
    const links = [...dl.querySelectorAll('a[href]')].filter((a) => a.closest('dl') === dl && /^(https?|file|chrome):/i.test(a.href))
      .map((a) => ({ title: a.textContent.trim() || hostOf(a.href), url: a.getAttribute('href') }));
    if (!links.length) continue;
    const path = [];
    let p = h3.parentElement?.closest('dl');
    while (p) {
      let ph = p.previousElementSibling;
      while (ph && ph.tagName !== 'H3') ph = ph.previousElementSibling;
      if (ph) path.unshift(ph.textContent.trim());
      p = p.parentElement?.closest('dl');
    }
    const name = h3.textContent.trim() || 'Untitled';
    folders.push({ name, path: path.join(' › '), speedDial: /speed\s?dial/i.test(name) || path.some((x) => /speed\s?dial/i.test(x)), links });
  }
  return folders;
}

async function importFromFile() {
  const file = await pickFile();
  if (!file) return;
  const text = await file.text();
  let folders = [];
  try { folders = parseChromiumJson(JSON.parse(text)); } catch { folders = parseBookmarksHtml(text); }
  if (!folders.length) { toast('No bookmark folders found in that file'); return; }
  showImportDialog(folders, file.name);
}

/** Put imported folders into the cells of the open group: one cell per folder, or sorted by the kind of site. Returns how many were added. */
function importIntoCells(chosen, sort) {
  const g = group();
  const hadCells = !!g.cells?.length;
  g.cells ||= [];
  const cellNamed = (n) => g.cells.find((c) => c.name.toLowerCase() === n.toLowerCase());
  if (sort && !hadCells) {
    g.cells = CELL_SETS[6].cells.map((c) => ({ ...c, id: uid() }));
  }
  const kindCell = (url) => { const k = cellFor(url); return cellNamed(k) || cellNamed('Everyday') || g.cells.at(-1); };
  if (sort && !hadCells) g.tiles.forEach((t) => { t.cell = (isFolder(t) ? g.cells.at(-1) : kindCell(t.url)).id; });
  const have = new Set([...walkTiles(g.tiles)].map((t) => t.url));
  let added = 0;
  for (const f of chosen) {
    const links = f.links.flatMap(function flat(l) { return l.links ? l.links.flatMap(flat) : [l]; }).filter((l) => !have.has(l.url) && have.add(l.url));
    if (!links.length) continue;
    let cell = sort ? null : cellNamed(f.name);
    if (!sort && !cell) { cell = { id: uid(), name: f.name, color: CELL_COLORS[g.cells.length % CELL_COLORS.length] }; g.cells.push(cell); }
    for (const l of links) { g.tiles.push({ id: uid(), title: l.title, url: l.url, added: Date.now(), cell: (cell || kindCell(l.url)).id }); added++; }
  }
  if (g.cells.length) delete g.cellsOff; else delete g.cells;
  S().organizeHintDone = true; persistSettings();
  folderPath = [];
  return added;
}

function showImportDialog(folders, source, into = 'groups') {
  const anySD = folders.some((f) => f.speedDial);
  const checks = folders.map((f) => { const c = h('input', { type: 'checkbox' }); c.checked = anySD ? f.speedDial : false; return c; });
  const replace = toggle(true);
  const replaceRow = h('div', { class: 'set-row' }, h('span', {}, 'Replace groups that have the same name'), replace);
  const mode = select([['groups', 'New groups, one per folder'], ['cells', 'Cells in this group, one per folder'], ['sort', 'Cells in this group, sorted by type of site']], into);
  const showRow = () => { replaceRow.hidden = mode.value !== 'groups'; };
  mode.addEventListener('change', showRow); showRow();
  const all = h('button', { type: 'button', class: 'btn sm ghost', style: { margin: '8px 0 12px' }, onclick: () => { const on = checks.some((c) => !c.checked); checks.forEach((c) => { c.checked = on; }); } }, 'Select all');
  const list = h('div', { class: 'imp-list' }, folders.map((f, i) => h('label', { class: 'imp-item' }, checks[i],
    h('span', { class: 't' }, f.name, f.path ? h('small', { class: 'muted' }, `  ${f.path}`) : null),
    f.speedDial ? h('span', { class: 'tag' }, 'Speed Dial') : null,
    h('span', { class: 'c' }, `${f.links.length}`))));
  openDialog({
    title: 'Import bookmarks',
    wide: true,
    body: h('div', {},
      h('p', { class: 'muted', style: { marginTop: 0 } }, `Pick the folders from ${source} to bring in.`),
      list, all,
      field('Bring them in as', mode), replaceRow),
    actions: [
      { label: 'Cancel' },
      { label: 'Import', primary: true, onClick: async () => {
        const chosen = folders.filter((_, i) => checks[i].checked);
        if (!chosen.length) { toast('Pick at least one folder'); return false; }
        const doReplace = replace.querySelector('input').checked;
        checkpoint();
        if (mode.value !== 'groups') {
          const n = importIntoCells(chosen, mode.value === 'sort');
          if (!n) { undoStack.pop(); toast('Those sites are already in this group'); return false; }
          await persistGroups();
          closeDrawer(); renderAll();
          toastUndo(`Shortcuts added: ${n}`);
          return true;
        }
        let added = 0;
        for (const f of chosen) {
          const make = (l) => (l.links ? { id: uid(), title: l.title, tiles: l.links.map(make), added: Date.now() } : { id: uid(), title: l.title, url: l.url, added: Date.now() });
          const tiles = f.links.map(make);
          added += [...walkTiles(tiles)].filter((t) => t.url).length;
          const existing = doReplace && state.groups.find((g) => g.name.toLowerCase() === f.name.toLowerCase());
          if (existing) existing.tiles = tiles;
          else state.groups.push({ id: uid(), name: f.name, tiles, widgets: [] });
        }
        await persistGroups();
        renderNav(); renderDial(); renderWidgets();
        toast(`Imported ${added} shortcuts into ${chosen.length} group${chosen.length === 1 ? '' : 's'}`);
      } },
    ],
  });
}

async function importFromChromeFolder(into) {
  const tree = await chrome.bookmarks.getTree();
  const folders = [];
  const walk = (n, path) => {
    if (n.url) return;
    const links = noSeparators(n.children).filter((c) => c.url).map((c) => ({ title: c.title || hostOf(c.url), url: c.url }));
    if (links.length) folders.push({ name: n.title || 'Bookmarks', path: path.join(' › '), speedDial: false, links });
    (n.children || []).forEach((c) => walk(c, n.title ? [...path, n.title] : path));
  };
  walk(tree[0], []);
  if (!folders.length) { toast('No bookmark folders with links found'); return; }
  showImportDialog(folders, `your ${BROWSER} bookmarks`, into);
}

async function exportBackup() {
  const data = await chrome.storage.local.get(BACKUP_KEYS);
  // 'homebase' is the extension's first name; keeping it lets old and new backups work in every version.
  const blob = new Blob([JSON.stringify({ app: 'homebase', version: 2, exported: new Date().toISOString(), ...data }, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `HomeShelf-backup-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function restoreBackup() {
  const file = await pickFile('application/json,.json');
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('That file isn’t a HomeShelf backup'); return; }
  if (data.app !== 'homebase' || !Array.isArray(data.groups)) { toast('That file isn’t a HomeShelf backup'); return; }
  if (!(await confirmDialog('Restore backup?', 'This replaces your current shortcuts, widgets, settings, notes and panel data.', { okLabel: 'Restore' }))) return;
  await chrome.storage.local.set({ settings: {}, notes: [], activeGroup: data.groups[0]?.id, ...Object.fromEntries(BACKUP_KEYS.filter((k) => data[k] != null).map((k) => [k, data[k]])) });
  location.reload();
}

async function resetAll() {
  if (!(await confirmDialog('Reset the start page?', 'Groups, shortcuts, widgets and settings go back to the defaults. Notes are kept.', { okLabel: 'Reset' }))) return;
  const groups = defaultGroups();
  await chrome.storage.local.set({ groups, settings: { ...DEFAULT_SETTINGS }, activeGroup: groups[0].id });
  location.reload();
}

// ---------------------------------------------------------------- live updates
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local' || !state) return;
  if (ch.groups && ch.groups.newValue) {
    const json = stableJson(ch.groups.newValue);
    if (!isOwn('groups', json) && json !== stableJson(state.groups)) {
      state.groups = ch.groups.newValue;
      if (!state.groups.some((g) => g.id === state.activeGroup)) state.activeGroup = state.groups[0].id;
      renderAll();
    }
  }
  if (ch.settings && ch.settings.newValue) {
    const json = stableJson(ch.settings.newValue);
    if (!isOwn('settings', json) && json !== stableJson(state.settings)) {
      state.settings = { ...DEFAULT_SETTINGS, ...ch.settings.newValue };
      applySettings(); renderDial(); renderWidgets();
      if (!$('#drawer').hidden) buildDrawer();
    }
  }
  if (ch.notes) rerenderWidgetsWatching('notes');
  if (ch.events) rerenderWidgetsWatching('events');
});

const bmChanged = debounce(() => rerenderWidgetsWatching('bookmarks'), 300);
['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered'].forEach((ev) => chrome.bookmarks[ev]?.addListener(bmChanged));
if (readingList) {
  const rlChanged = debounce(() => rerenderWidgetsWatching('readingList'), 300);
  ['onEntryAdded', 'onEntryRemoved', 'onEntryUpdated'].forEach((ev) => readingList[ev]?.addListener(rlChanged));
}
const dlChanged = debounce(() => rerenderWidgetsWatching('downloads'), 500);
chrome.downloads.onCreated.addListener(dlChanged);
chrome.downloads.onChanged.addListener(dlChanged);
chrome.downloads.onErased.addListener(dlChanged);

// keyboard: a number opens that shortcut, and a letter starts typing in the search field
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing || e.defaultPrevented || !state || openView) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector('dialog[open], .ctx-menu') || !$('#drawer').hidden) return;
  const n = !e.shiftKey && /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
  if (n && !(e.code.startsWith('Numpad') && !/^\p{Nd}$/u.test(e.key))) {
    if (S().numberKeys === 'off') return;
    const t = numberKeys().get(Number(n));
    e.preventDefault();
    if (t) openKey(t); else toast(`No shortcut has the number ${n} yet. Right-click a shortcut and choose Number key.`);
  } else if (S().quickFind && S().showSearch && /^\p{L}$/u.test(e.key)) $('#q').focus(); // the letter lands in the field
});

// keyboard: "/" focuses search
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector('dialog[open]')) {
    e.preventDefault(); $('#q').focus();
  }
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); undo(); }
  if (e.key === 'Backspace' && folderPath.length && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { folderPath.pop(); renderDial(); }
});

// ---------------------------------------------------------------- boot
(async function init() {
  state = await loadState();
  $('#settingsBtn').replaceChildren(iconNode(ICONS.settings));
  $('#settingsBtn').addEventListener('click', openSettingsDrawer);
  applySettings();
  renderNav();
  $('#searchIcon').replaceChildren(iconNode(ICONS.search));
  renderDial();
  renderWidgets();
  await initPanel($('#panel'), {
    host: 'page',
    openSettings: openSettingsDrawer,
    onLayout: () => requestAnimationFrame(updateColumns),
    railExtras: (iconBtn) => [iconBtn('widgets', 'Add a widget', openWidgetPicker)],
  });
  const at = location.hash.slice(1);
  if (at === 'settings') openSettingsDrawer(); else if (NAV_VIEWS.some((v) => v[0] === at)) showView(at);
})();
