// Web panels: any site docked in the panel, with its own controls.
import { BROWSER } from '../shared/browser.js';
import { h, $, ICONS, faviconFor, imgWithFallback, siteIcon, hostOf, normalizeUrl, showMenu, openDialog, promptDialog, field, toast, uid } from '../shared/ui.js';
import { allowFraming, canFrame } from '../shared/store.js';
import { syncMobileRules } from '../shared/frames.js';

const RELOAD_MINUTES = [1, 2, 5, 10, 15, 30];
const SUGGESTED = [
  ['WhatsApp', 'https://web.whatsapp.com/'], ['Telegram', 'https://web.telegram.org/'], ['Google Calendar', 'https://calendar.google.com/'],
  ['Google Keep', 'https://keep.google.com/'], ['YouTube Music', 'https://music.youtube.com/'], ['Wikipedia', 'https://en.m.wikipedia.org/'],
];
const unread = (title) => Number((title || '').match(/^\s*[([](\d+)\+?[)\]]|\((\d+)\+?\)/)?.slice(1).find(Boolean) || 0);

export function createWebPanels({ view, iconBtn, getBar, editBar, setBadge, activeTab, show, currentId, closeSection, hiddenPanels }) {
  const frames = new Map(); // id -> { el, state, timer }
  const get = (id) => getBar().web.find((w) => w.id === id);
  const patch = (id, data) => editBar(() => Object.assign(get(id) || {}, data));
  const syncMobile = () => syncMobileRules(getBar().web).catch((e) => console.warn('HomeShelf: mobile rules', e.message));

  addEventListener('message', (e) => {
    if (e.data?.homebase !== 'state') return;
    for (const [id, f] of frames) {
      if (f.el.contentWindow !== e.source) continue;
      f.state = { url: String(e.data.url || ''), title: String(e.data.title || ''), canBack: !!e.data.canBack, canForward: !!e.data.canForward };
      if (get(id)?.muted) tell(id, 'mute', true);
      setBadge(id, unread(f.state.title));
      if (currentId() === id) drawControls(id);
    }
  });
  const tell = (id, homebase, value) => frames.get(id)?.el.contentWindow?.postMessage({ homebase, value }, '*');

  function drop(id) {
    const f = frames.get(id);
    if (!f) return;
    clearInterval(f.timer); f.el.remove(); frames.delete(id); setBadge(id, 0);
  }
  function setTimer(id) {
    const f = frames.get(id), w = get(id);
    if (!f) return;
    clearInterval(f.timer);
    if (w?.reload) f.timer = setInterval(() => reload(id), w.reload * 60e3);
  }
  function reload(id) {
    const f = frames.get(id);
    if (!f) return;
    if (f.state.url) tell(id, 'reload'); else f.el.src = get(id).url;
  }
  const goHome = (id) => { const f = frames.get(id); if (f) f.el.src = get(id).url; };
  const urlNow = (w) => (/^https?:/.test(frames.get(w.id)?.state.url || '') ? frames.get(w.id).state.url : w.url);

  function applyZoom(id) {
    const f = frames.get(id), z = (get(id)?.zoom || 100) / 100;
    if (f) Object.assign(f.el.style, { width: `${100 / z}%`, height: `${100 / z}%`, transform: z === 1 ? '' : `scale(${z})` });
  }
  const zoomBy = (id, d) => { const z = d ? Math.max(30, Math.min(200, (get(id).zoom || 100) + d)) : 100; patch(id, { zoom: z }); applyZoom(id); drawControls(id); };

  function setMobile(w, mobile) {
    patch(w.id, { mobile });
    syncMobile().then(() => { if (frames.has(w.id)) goHome(w.id); if (currentId() === w.id) drawControls(w.id); });
  }

  function drawControls(id) {
    const w = get(id);
    if (!w) return;
    const st = frames.get(id)?.state || {};
    const bar = getBar();
    view.actions(
      w.muted ? iconBtn('mute', 'Unmute', () => { patch(id, { muted: false }); tell(id, 'mute', false); drawControls(id); }) : null,
      iconBtn(w.mobile ? 'desktop' : 'phone', w.mobile ? 'Switch to desktop view' : 'Switch to mobile view', () => setMobile(w, !w.mobile)),
      iconBtn('more', 'Web panel menu', (e) => { const r = e.currentTarget.getBoundingClientRect(); showMenu(r.left, r.bottom + 4, [...menuItems(w), 'sep', { label: 'Remove site', icon: ICONS.trash, danger: true, onClick: () => remove(id) }]); }),
    );
    view.toolbar(bar.navControls || bar.zoomControls ? h('div', { class: 'web-controls' },
      bar.navControls ? [
        iconBtn('chevronLeft', 'Back', () => tell(id, 'back'), { disabled: !st.canBack }),
        iconBtn('chevron', 'Forward', () => tell(id, 'forward'), { disabled: !st.canForward }),
        iconBtn('refresh', 'Reload', () => reload(id)),
        iconBtn('home', 'Go to panel home page', () => goHome(id)),
        iconBtn('newTab', 'Open in new tab', () => chrome.tabs.create({ url: urlNow(w) })),
      ] : null,
      h('span', { class: 'grow' }),
      bar.zoomControls ? [
        iconBtn('minus', 'Zoom out', () => zoomBy(id, -10)),
        h('button', { type: 'button', class: 'btn sm ghost', title: 'Reset zoom', onclick: () => zoomBy(id, 0) }, `${w.zoom || 100}%`),
        iconBtn('plus', 'Zoom in', () => zoomBy(id, 10)),
      ] : null) : null);
  }

  function hide() {
    const wh = $('#webhost');
    wh.hidden = true;
    for (const f of frames.values()) f.el.hidden = true;
    wh.querySelector('.web-ask')?.remove();
  }

  function showPanel(id) {
    const wh = $('#webhost');
    wh.hidden = false;
    drawControls(id);
    if (frames.has(id)) { frames.get(id).el.hidden = false; return null; }
    const w = get(id);
    canFrame(w.url).then((ok) => {
      if (currentId() !== id || frames.has(id)) return;
      if (!ok) {
        wh.append(h('div', { class: 'web-ask empty' }, h('p', {}, `HomeShelf needs access to ${hostOf(w.url)} to show it here.`),
          h('button', { type: 'button', class: 'btn primary', onclick: async () => { if (await allowFraming(w.url)) show(id); } }, 'Allow access')));
        return;
      }
      const el = h('iframe', { class: 'web-panel-frame', title: w.title, allow: 'clipboard-read; clipboard-write; fullscreen; microphone; camera; autoplay', src: w.url });
      frames.set(id, { el, state: {}, timer: null });
      wh.append(el);
      applyZoom(id); setTimer(id);
    });
    return null;
  }

  function menuItems(w) {
    const url = urlNow(w);
    return [
      { header: 'Open in' },
      { label: 'New tab', icon: ICONS.newTab, onClick: () => chrome.tabs.create({ url }) },
      { label: 'New background tab', icon: ICONS.newTab, onClick: () => chrome.tabs.create({ url, active: false }) },
      { label: 'New window', icon: ICONS.window, onClick: () => chrome.windows.create({ url }) },
      { label: 'Private window', icon: ICONS.window, onClick: () => chrome.windows.create({ url, incognito: true }).catch((e) => toast(e.message)) },
      { label: 'Copy address', icon: ICONS.copy, onClick: () => navigator.clipboard.writeText(url).then(() => toast('Address copied')) },
      'sep',
      { label: 'Reload', icon: ICONS.refresh, disabled: !frames.has(w.id), onClick: () => reload(w.id) },
      { label: w.reload ? `Periodic reload: every ${w.reload} min…` : 'Periodic reload…', icon: ICONS.clock, onClick: () => reloadDialog(w) },
      { label: 'Mobile version', checked: !!w.mobile, onClick: () => setMobile(w, !w.mobile) },
      { label: 'Mute panel', checked: !!w.muted, onClick: () => { patch(w.id, { muted: !w.muted }); tell(w.id, 'mute', get(w.id).muted); if (currentId() === w.id) drawControls(w.id); } },
      { label: 'Show navigation controls', checked: getBar().navControls, onClick: () => { editBar((b) => { b.navControls = !b.navControls; }); if (currentId() === w.id) drawControls(w.id); } },
      { label: 'Show zoom controls', checked: getBar().zoomControls, onClick: () => { editBar((b) => { b.zoomControls = !b.zoomControls; }); if (currentId() === w.id) drawControls(w.id); } },
      { label: 'Rename…', icon: ICONS.edit, onClick: async () => { const t = await promptDialog('Rename web panel', 'Name', w.title); if (t) { patch(w.id, { title: t }); if (currentId() === w.id) view.title(t); } } },
    ];
  }

  function reloadDialog(w) {
    let close;
    const set = (m) => { patch(w.id, { reload: m }); setTimer(w.id); close(); };
    ({ close } = openDialog({
      title: 'Periodic reload',
      body: h('div', { class: 'chips' }, [0, ...RELOAD_MINUTES].map((m) => h('button', { type: 'button', class: `chip${(w.reload || 0) === m ? ' on' : ''}`, onclick: () => set(m) }, m ? `${m} min` : 'Off'))),
      actions: [{ label: 'Cancel' }],
    }));
  }

  /** Add any number of sites at once, and put back built-in panels that were removed. */
  async function addDialog(preset = '') {
    const urlIn = h('input', { class: 'input', value: preset, placeholder: 'example.com', spellcheck: 'false', 'aria-label': 'Address' });
    const nameIn = h('input', { class: 'input', placeholder: 'Uses the site name' });
    const removed = getBar().removed;
    const [tab, top, { groups = [] }] = await Promise.all([activeTab(), chrome.topSites.get().catch(() => []), chrome.storage.local.get('groups')]);
    const sites = new Map(); // url -> title, picked below
    const panels = new Set();
    const seen = new Set(getBar().web.map((w) => w.url));
    const fresh = (list) => list.filter((s) => /^https?:/.test(s.url || '') && !seen.has(s.url) && seen.add(s.url));
    const flat = (tiles) => tiles.flatMap((t) => (Array.isArray(t.tiles) ? flat(t.tiles) : [t]));
    let addBtn;
    const count = () => { const n = sites.size + panels.size + typed().length; if (addBtn) addBtn.textContent = n > 1 ? `Add ${n}` : 'Add'; };
    const typed = () => urlIn.value.split(/\s+/).map((x) => x.replace(/,+$/, '')).filter(Boolean);
    const chip = (icon, label, title, flip) => h('button', { type: 'button', class: 'chip', title, 'aria-pressed': 'false', onclick: (e) => {
      const on = e.currentTarget.classList.toggle('on');
      e.currentTarget.setAttribute('aria-pressed', String(on)); flip(on); count();
    } }, icon, h('span', {}, label));
    const siteChip = (s) => chip(siteIcon(s.title, s.url), s.title || hostOf(s.url), s.url,
      (on) => (on ? sites.set(s.url, s.title) : sites.delete(s.url)));
    const block = (label, chips) => (chips.length ? [h('div', { class: 'section-label' }, label), h('div', { class: 'chips' }, chips)] : []);
    const lists = h('div', { class: 'add-lists' },
      ...block('Removed buttons', hiddenPanels().map((p) => chip(h('span', { class: 'ico', icon: p.icon }), p.name, p.name, (on) => (on ? panels.add(p.id) : panels.delete(p.id))))),
      ...block('This page', fresh(tab ? [{ title: tab.title, url: tab.url }] : []).map(siteChip)),
      ...groups.flatMap((g) => block(`From ${g.name}`, fresh(flat(g.tiles || [])).map(siteChip))),
      ...block('Suggestions', fresh([...SUGGESTED.map(([title, url]) => ({ title, url })), ...top]).slice(0, 14).map(siteChip)));
    const { dlg } = openDialog({
      title: 'Add to sidebar',
      body: h('div', {}, field('Address', urlIn), field('Name', nameIn),
        h('p', { class: 'muted', style: { margin: '0 0 4px' } }, 'Or pick as many as you like:'), lists,
        h('p', { class: 'muted', style: { fontSize: '12.5px' } }, `${BROWSER} will ask you to let HomeShelf access the sites. Some sites, and most sign-in pages, refuse to work inside a panel. Sign in to them in a normal tab first.`)),
      actions: [
        removed.length ? { label: 'Removed sites…', left: true, onClick: () => { removedDialog(); } } : null,
        { label: 'Cancel' },
        { label: 'Add', primary: true, onClick: async () => {
          const urls = typed().map(normalizeUrl);
          if (urls.some((u) => !/^https?:\/\/[^/]/.test(u) || !URL.canParse(u))) { toast('Enter a web address'); return false; }
          const name = nameIn.value.trim();
          const picked = [...new Map([...urls.map((u) => [u, (urls.length === 1 && name) || hostOf(u)]), ...sites])];
          if (!picked.length && !panels.size) { toast('Enter an address or pick a site'); return false; }
          if (picked.length && !(await allowFraming(...picked.map(([u]) => u)))) { toast('HomeShelf needs access to show sites in the sidebar'); return false; }
          const added = picked.map(([url, title]) => ({ id: `web:${uid()}`, url, title: (title || hostOf(url)).slice(0, 40), mobile: true, zoom: 100, reload: 0, muted: false }));
          editBar((b) => { b.web.push(...added); b.hidden = b.hidden.filter((id) => !panels.has(id)); });
          await syncMobile();
          if (added.length === 1 && !panels.size) show(added[0].id);
          else toast(`${added.length + panels.size} added to the sidebar`);
        } },
      ].filter(Boolean),
    });
    addBtn = dlg.querySelector('.dlg-foot .btn.primary');
    urlIn.addEventListener('input', count);
    count();
    setTimeout(() => urlIn.focus(), 30);
  }

  function remove(id) {
    const w = get(id);
    if (!w) return;
    const at = getBar().web.indexOf(w);
    if (currentId() === id) closeSection();
    drop(id);
    const { dividers } = getBar();
    const next = getBar().web[at + 1]?.id;
    editBar((b) => {
      // a line above the removed site stays, above the next one
      if (dividers.includes(id)) b.dividers = [...new Set(dividers.map((x) => (x === id ? next : x)).filter(Boolean))];
      b.web = b.web.filter((x) => x.id !== id); b.removed = [w, ...b.removed.filter((x) => x.url !== w.url)].slice(0, 20);
    });
    syncMobile();
    toast(`${w.title} removed`, { action: 'Undo', onAction: () => { editBar((b) => { b.web.splice(at, 0, w); b.dividers = dividers; b.removed = b.removed.filter((x) => x.id !== id); }); syncMobile(); } });
  }

  function removedDialog() {
    let close;
    const rows = getBar().removed.map((w) => h('button', { type: 'button', class: 'cust-row', onclick: () => {
      editBar((b) => { b.removed = b.removed.filter((x) => x.id !== w.id); b.web.push(w); }); syncMobile(); close();
    } }, imgWithFallback(faviconFor(w.url, 32), w.title, w.url), h('span', { class: 't' }, w.title), h('span', { class: 'muted' }, 'Restore')));
    ({ close } = openDialog({ title: 'Removed sites', body: h('div', { class: 'cust-list' }, rows), actions: [{ label: 'Clear all', left: true, onClick: () => editBar((b) => { b.removed = []; }) }, { label: 'Close' }] }));
  }

  return { show: showPanel, hide, addDialog, remove, removedDialog, menuItems };
}
