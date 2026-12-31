// More panels: Mail, Contacts, Calendar, Tasks, Feeds and Sessions.
import { BROWSER } from '../shared/browser.js';
import { h, ICONS, uid, hostOf, timeAgo, letterIcon, faviconFor, imgWithFallback, showMenu, openDialog, confirmDialog, promptDialog, field, toast, openUrl, normalizeUrl, debounce } from '../shared/ui.js';
import { getList, setList, requestOrigin } from '../shared/store.js';
import { dayKey, eventsOn, eventDialog } from '../shared/calendar.js';
import { MAIL_SITES, mailAllowed, allowMail, unreadMail } from '../shared/mail.js';
import { WIDGET_TYPES, loadFeed } from '../newtab/widgets.js';

const onStore = (key, fn) => {
  const f = (ch, area) => { if (area === 'local' && ch[key]) fn(); };
  chrome.storage.onChanged.addListener(f);
  return () => chrome.storage.onChanged.removeListener(f);
};
const go = (el, fn) => { el.addEventListener('click', fn); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) fn(e); }); return el; };

export function registerExtraPanels(PANELS, { view, iconBtn, ico, searchBox, activeTab, middleClickOpen, setBadge }) {
  const linkRow = (url, ...kids) => { const r = go(h('div', { class: 'row-item', tabindex: '0', title: url }, ...kids), (e) => openUrl(url, e)); middleClickOpen(r, url); return r; };

  // ------------------------------------------------------------ Mail
  const mailBadge = async (opts) => { const d = await unreadMail(opts); setBadge('mail', d.count); return d; };
  mailAllowed().then((ok) => ok && mailBadge().catch(() => {}));
  PANELS.mail = async () => {
    const box = h('div');
    const sites = h('div', {}, h('div', { class: 'section-label' }, 'Open mailbox'), MAIL_SITES.map(([name, url]) => linkRow(url, imgWithFallback(faviconFor(url, 32), name, url), h('span', { class: 't' }, name))));
    view.content().replaceChildren(box, sites);
    const ask = (msg, label, fn) => box.replaceChildren(h('div', { class: 'empty' }, h('p', {}, msg), h('button', { type: 'button', class: 'btn primary', onclick: fn }, label)));
    async function draw(fresh = false) {
      if (!(await mailAllowed())) { ask(`See unread Gmail here. It uses the Google account you’re signed in to in ${BROWSER}.`, 'Connect Gmail', async () => { if (await allowMail()) draw(true); }); return; }
      if (!box.childElementCount) box.replaceChildren(h('div', { class: 'spinner' }));
      try {
        const d = await mailBadge({ fresh });
        box.replaceChildren(h('div', { class: 'section-label' }, `Gmail · ${d.count} unread`), ...(d.items.length ? d.items.map((m) => {
          const r = linkRow(m.url, letterIcon(m.from, ''), h('span', { class: 't' }, h('b', {}, m.from), h('small', { class: 'sub' }, m.title), h('small', {}, m.summary)), h('span', { class: 'm' }, timeAgo(m.time)));
          r.classList.add('tall'); r.title = m.title; return r;
        }) : [h('div', { class: 'empty' }, 'No unread mail.')]));
      } catch (e) {
        if (e.message === 'signin') ask('Sign in to Gmail in a tab, then try again.', 'Open Gmail', () => chrome.tabs.create({ url: 'https://mail.google.com/' }));
        else ask(`Couldn’t load Gmail (${e.message}).`, 'Retry', () => draw(true));
      }
    }
    view.actions(iconBtn('edit', 'Compose in Gmail', () => chrome.tabs.create({ url: 'https://mail.google.com/mail/?view=cm&fs=1' })), iconBtn('refresh', 'Refresh', () => draw(true)));
    draw();
    const t = setInterval(() => draw(), 5 * 60e3);
    return () => clearInterval(t);
  };

  // ------------------------------------------------------------ Contacts
  function contactDialog(c = null) {
    const f = Object.fromEntries([['name', 'Name'], ['email', 'Email'], ['phone', 'Phone'], ['company', 'Company']].map(([k, label]) => [k, [label, h('input', { class: 'input', value: c?.[k] || '', dir: 'auto' })]]));
    const notes = h('textarea', { class: 'input', dir: 'auto', style: { minHeight: '60px' } }); notes.value = c?.notes || '';
    openDialog({
      title: c ? 'Edit contact' : 'New contact',
      body: h('div', {}, Object.values(f).map(([l, i]) => field(l, i)), field('Notes', notes)),
      actions: [{ label: 'Cancel' }, { label: 'Save', primary: true, onClick: async () => {
        const next = { id: c?.id || uid(), notes: notes.value.trim(), ...Object.fromEntries(Object.entries(f).map(([k, [, i]]) => [k, i.value.trim()])) };
        if (!next.name && !next.email) { toast('Add a name or an email'); return false; }
        await setList('contacts', [...(await getList('contacts')).filter((x) => x.id !== next.id), next]);
      } }],
    });
  }
  function parseVcf(text) {
    return text.replace(/\r?\n[ \t]/g, '').split(/END:VCARD/i).map((card) => {
      const val = (k) => card.match(new RegExp(`^(?:item\\d+\\.)?${k}(?:;[^:\\n]*)?:(.*)$`, 'im'))?.[1].trim().replace(/\\([,;])/g, '$1') || '';
      return { id: uid(), name: val('FN') || val('N').split(';').reverse().join(' ').trim(), email: val('EMAIL'), phone: val('TEL'), company: val('ORG').replace(/;+$/, ''), notes: '' };
    }).filter((c) => c.name || c.email);
  }
  PANELS.contacts = async () => {
    let q = '';
    view.toolbar(searchBox('Search contacts', (v) => { q = v.toLowerCase(); draw(); }));
    const file = h('input', { type: 'file', accept: '.vcf,text/vcard' });
    file.addEventListener('change', async () => {
      const f = file.files?.[0]; if (!f) return;
      const add = parseVcf(await f.text()); file.value = '';
      await setList('contacts', [...await getList('contacts'), ...add]);
      toast(`Imported ${add.length} contact${add.length === 1 ? '' : 's'}`);
    });
    view.actions(iconBtn('plus', 'New contact', () => contactDialog()), iconBtn('importIcon', 'Import contacts (.vcf)', () => file.click()));
    async function draw() {
      const list = (await getList('contacts')).filter((c) => !q || `${c.name} ${c.email} ${c.phone} ${c.company}`.toLowerCase().includes(q)).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
      view.content().replaceChildren(...(list.length ? list.map((c) => {
        const menu = (x, y) => showMenu(x, y, [
          { label: 'Write email', icon: ICONS.mail, disabled: !c.email, onClick: () => chrome.tabs.create({ url: `mailto:${encodeURIComponent(c.email).replace('%40', '@')}` }) },
          { label: 'Copy email', icon: ICONS.copy, disabled: !c.email, onClick: () => navigator.clipboard.writeText(c.email).then(() => toast('Copied')) },
          { label: 'Copy phone', icon: ICONS.copy, disabled: !c.phone, onClick: () => navigator.clipboard.writeText(c.phone).then(() => toast('Copied')) },
          'sep', { label: 'Edit…', icon: ICONS.edit, onClick: () => contactDialog(c) },
          { label: 'Delete', icon: ICONS.trash, danger: true, onClick: async () => { await setList('contacts', (await getList('contacts')).filter((x) => x.id !== c.id)); toast('Contact deleted', { action: 'Undo', onAction: async () => setList('contacts', [...await getList('contacts'), c]) }); } },
        ]);
        const r = go(h('div', { class: 'row-item tall', tabindex: '0' }, letterIcon(c.name || c.email, ''), h('span', { class: 't' }, c.name || c.email, h('small', {}, [c.email, c.phone, c.company].filter(Boolean).join(' · ')))), () => contactDialog(c));
        r.addEventListener('contextmenu', (e) => { e.preventDefault(); menu(e.clientX, e.clientY); });
        return r;
      }) : [h('div', { class: 'empty' }, q ? 'No contacts match.' : 'No contacts yet. Add one, or import a .vcf file from your phone or Google Contacts.')]));
    }
    await draw();
    return onStore('contacts', draw);
  };

  // ------------------------------------------------------------ Calendar
  PANELS.calendar = async () => {
    const month = h('div', { class: 'pad' }), agenda = h('div');
    view.actions(iconBtn('plus', 'New event', () => eventDialog()), iconBtn('external', 'Open Google Calendar', () => chrome.tabs.create({ url: 'https://calendar.google.com/' })));
    view.content().replaceChildren(month, agenda);
    async function draw() {
      const events = await getList('events');
      const parts = [];
      for (let i = 0; i < 60 && parts.length < 40; i++) {
        const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
        const todays = eventsOn(events, d);
        if (!todays.length) continue;
        parts.push(h('div', { class: 'section-label' }, i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })),
          ...todays.map((ev) => go(h('div', { class: 'row-item', tabindex: '0', title: ev.notes || ev.title }, h('span', { class: 'ev-dot' }), h('span', { class: 't', dir: 'auto' }, ev.title), h('span', { class: 'm' }, ev.time || 'All day')), () => eventDialog({ event: ev }))));
      }
      agenda.replaceChildren(...(parts.length ? parts : [h('div', { class: 'empty' }, 'Nothing coming up. Click a day to add an event.')]));
    }
    await WIDGET_TYPES.calendar.render(month, { config: {} }, {});
    await draw();
    const offs = [onStore('events', draw), onStore('events', () => WIDGET_TYPES.calendar.render(month, { config: {} }, {}))];
    return () => offs.forEach((f) => f());
  };

  // ------------------------------------------------------------ Tasks
  PANELS.tasks = async () => {
    const wrap = h('div', { class: 'pad' });
    let list = localStorage.getItem('task-list') || 'Tasks';
    const pick = (n) => { list = n; localStorage.setItem('task-list', n); draw(); };
    let off = null;
    const lists = async () => [...new Set(['Tasks', list, ...(await getList('tasks')).map((t) => t.list || 'Tasks')])];
    async function draw() {
      const names = await lists();
      view.toolbar(names.length > 1 ? h('div', { class: 'chips' }, names.map((n) => h('button', { type: 'button', class: `chip${n === list ? ' on' : ''}`, onclick: () => pick(n) }, n))) : null);
      off?.();
      off = await WIDGET_TYPES.tasks.render(wrap, { config: { list } }, {});
    }
    view.actions(iconBtn('plus', 'New list', async () => { const n = await promptDialog('New task list', 'Name', '', { okLabel: 'Create' }); if (n) pick(n); }),
      iconBtn('trash', 'Delete this list', async () => {
        if (!(await confirmDialog(`Delete “${list}”?`, 'All tasks in this list will be deleted.'))) return;
        await setList('tasks', (await getList('tasks')).filter((t) => (t.list || 'Tasks') !== list)); pick('Tasks');
      }));
    view.content().replaceChildren(wrap);
    await draw();
    return () => off?.();
  };

  // ------------------------------------------------------------ Feeds
  PANELS.feeds = async () => {
    let only = '';
    const content = view.content();
    async function addFeed(preset = '') {
      const input = h('input', { class: 'input', value: preset, placeholder: 'https://example.com/feed.xml', spellcheck: 'false' });
      openDialog({
        title: 'Add feed', body: field('Feed address', input, `An RSS or Atom link. ${BROWSER} will ask you to allow access to the site.`),
        actions: [{ label: 'Cancel' }, { label: 'Add', primary: true, onClick: async () => {
          const url = normalizeUrl(input.value);
          if (!/^https?:\/\/[^/]/.test(url)) { toast('Enter a feed address'); return false; }
          if (!(await requestOrigin(url))) { toast('Access to that site is needed to read its feed'); return false; }
          try {
            const d = await loadFeed(url);
            await setList('feeds', [...(await getList('feeds')).filter((f) => f.url !== url), { id: uid(), url, title: d.title || hostOf(url) }]);
          } catch (e) { toast(`Couldn’t read that feed: ${e.message}`); return false; }
        } }],
      });
      setTimeout(() => input.focus(), 30);
    }
    async function addAsWidget(f) {
      const { groups = [], activeGroup } = await chrome.storage.local.get(['groups', 'activeGroup']);
      const g = groups.find((x) => x.id === activeGroup) || groups[0];
      if (!g) return;
      g.widgets.push({ id: uid(), type: 'feeds', size: 'normal', config: { url: f.url, title: f.title } });
      await chrome.storage.local.set({ groups });
      toast(`Added to ${g.name}`);
    }
    async function draw() {
      const feeds = await getList('feeds');
      const read = new Set(await getList('feedRead'));
      if (!feeds.length) { content.replaceChildren(h('div', { class: 'empty' }, h('p', {}, 'Follow sites through their RSS or Atom feeds.'), h('button', { type: 'button', class: 'btn primary', onclick: () => addFeed() }, 'Add a feed'))); setBadge('feeds', 0); return; }
      const loaded = await Promise.all(feeds.map((f) => loadFeed(f.url).then((d) => ({ f, items: d.items }), () => ({ f, items: [], failed: true }))));
      const count = (l) => l.items.filter((i) => i.link && !read.has(i.link)).length;
      setBadge('feeds', loaded.reduce((n, l) => n + count(l), 0));
      const markRead = async (links) => setList('feedRead', [...new Set([...links, ...await getList('feedRead')])].slice(0, 3000));
      const items = loaded.filter((l) => !only || l.f.id === only).flatMap((l) => l.items.map((i) => ({ ...i, from: l.f.title }))).sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, 120);
      view.actions(iconBtn('plus', 'Add feed', () => addFeed()), iconBtn('check', 'Mark all as read', () => markRead(items.map((i) => i.link))),
        iconBtn('refresh', 'Refresh', async () => { await chrome.storage.local.remove(feeds.map((f) => `cache:feed:${f.url}`)); draw(); }));
      content.replaceChildren(
        ...loaded.map((l) => {
          const r = go(h('div', { class: `row-item${only === l.f.id ? ' active' : ''}`, tabindex: '0', title: l.f.url }, imgWithFallback(faviconFor(l.f.url, 32), l.f.title, l.f.url), h('span', { class: 't' }, l.f.title), h('span', { class: 'm' }, l.failed ? 'Unavailable' : String(count(l) || ''))),
            () => { only = only === l.f.id ? '' : l.f.id; draw(); });
          r.addEventListener('contextmenu', (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, [
            { label: 'Add as widget', icon: ICONS.widgets, onClick: () => addAsWidget(l.f) },
            { label: 'Rename…', icon: ICONS.edit, onClick: async () => { const t = await promptDialog('Rename feed', 'Name', l.f.title); if (t) setList('feeds', (await getList('feeds')).map((x) => (x.id === l.f.id ? { ...x, title: t } : x))); } },
            { label: 'Mark as read', icon: ICONS.check, onClick: () => markRead(l.items.map((i) => i.link)) },
            'sep', { label: 'Unfollow', icon: ICONS.trash, danger: true, onClick: async () => setList('feeds', (await getList('feeds')).filter((x) => x.id !== l.f.id)) },
          ]); });
          return r;
        }),
        h('div', { class: 'section-label' }, only ? 'Articles from this feed' : 'All articles'),
        ...items.map((i) => { const r = linkRow(i.link, h('span', { class: `ev-dot${read.has(i.link) ? ' off' : ''}` }), h('span', { class: 't wrap', dir: 'auto' }, i.title, h('small', {}, [i.from, Number.isFinite(i.time) ? timeAgo(i.time) : ''].filter(Boolean).join(' · ')))); r.classList.toggle('dim', read.has(i.link)); r.addEventListener('click', () => markRead([i.link])); return r; }));
    }
    view.actions(iconBtn('plus', 'Add feed', () => addFeed()));
    const redraw = debounce(draw, 80);
    draw();
    const offs = [onStore('feeds', redraw), onStore('feedRead', redraw)];
    return () => offs.forEach((f) => f());
  };

  // ------------------------------------------------------------ Sessions
  PANELS.sessions = async () => {
    const open = new Set();
    const content = view.content();
    async function snapshot(windows) {
      return windows.filter((w) => !w.incognito).map((w) => ({ tabs: w.tabs.filter((t) => /^(https?|file|ftp):/.test(t.url || '')).map((t) => ({ url: t.url, title: t.title || t.url, pinned: t.pinned })) })).filter((w) => w.tabs.length);
    }
    const all = () => chrome.windows.getAll({ populate: true, windowTypes: ['normal'] }).then(snapshot);
    async function save(which) {
      const windows = which === 'all' ? await all() : await snapshot([await chrome.windows.getLastFocused({ populate: true, windowTypes: ['normal'] })]);
      if (!windows.length) { toast('No web pages are open to save'); return; }
      const name = await promptDialog('Save session', 'Name', new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }));
      if (name) await setList('savedSessions', [{ id: uid(), name, created: Date.now(), windows }, ...await getList('savedSessions')]);
    }
    const count = (s) => s.windows.reduce((n, w) => n + w.tabs.length, 0);
    async function restore(s, here) {
      if (count(s) > 25 && !(await confirmDialog('Open this session?', `This opens ${count(s)} tabs.`, { okLabel: 'Open', danger: false }))) return;
      for (const w of s.windows) {
        if (here) { for (const t of w.tabs) await chrome.tabs.create({ url: t.url, pinned: t.pinned, active: false }); continue; }
        const win = await chrome.windows.create({ url: w.tabs.map((t) => t.url) });
        await Promise.all((win.tabs || []).map((t, i) => w.tabs[i]?.pinned && chrome.tabs.update(t.id, { pinned: true })));
      }
    }
    const update = async (id, fn) => setList('savedSessions', (await getList('savedSessions')).map((s) => (s.id === id ? fn(s) : s)));
    async function draw() {
      const list = await getList('savedSessions');
      content.replaceChildren(h('div', { class: 'pad row' }, h('button', { type: 'button', class: 'btn sm primary', onclick: () => save('all') }, 'Save all windows'), h('button', { type: 'button', class: 'btn sm', onclick: () => save('one') }, 'Save this window')),
        ...(list.length ? list.flatMap((s) => {
          const isOpen = open.has(s.id);
          const menu = (x, y) => showMenu(x, y, [
            { label: 'Open in new window', icon: ICONS.window, onClick: () => restore(s) },
            { label: 'Open in this window', icon: ICONS.newTab, onClick: () => restore(s, true) },
            'sep',
            { label: 'Rename…', icon: ICONS.edit, onClick: async () => { const n = await promptDialog('Rename session', 'Name', s.name); if (n) update(s.id, (x) => ({ ...x, name: n })); } },
            { label: 'Replace with open tabs', icon: ICONS.refresh, onClick: async () => { const windows = await all(); if (!windows.length) { toast('No web pages are open to save'); return; } if (await confirmDialog(`Replace “${s.name}”?`, 'Its saved tabs are swapped for the ones open now.', { okLabel: 'Replace' })) update(s.id, (x) => ({ ...x, windows, created: Date.now() })); } },
            { label: 'Delete', icon: ICONS.trash, danger: true, onClick: async () => { await setList('savedSessions', (await getList('savedSessions')).filter((x) => x.id !== s.id)); toast('Session deleted', { action: 'Undo', onAction: async () => setList('savedSessions', [s, ...await getList('savedSessions')]) }); } },
          ]);
          const r = go(h('div', { class: 'row-item tall', tabindex: '0' }, h('span', { class: `chev${isOpen ? ' open' : ''}`, icon: ICONS.chevron }), ico('sessions'), h('span', { class: 't' }, s.name, h('small', {}, `${s.windows.length} window${s.windows.length === 1 ? '' : 's'} · ${count(s)} tabs · ${timeAgo(s.created)}`)),
            h('span', { class: 'acts' }, iconBtn('external', 'Open in new window', (e) => { e.stopPropagation(); restore(s); }), iconBtn('more', 'More', (e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); menu(b.left, b.bottom); }))),
          () => { if (isOpen) open.delete(s.id); else open.add(s.id); draw(); });
          r.addEventListener('contextmenu', (e) => { e.preventDefault(); menu(e.clientX, e.clientY); });
          return [r, ...(isOpen ? s.windows.flatMap((w) => w.tabs.map((t) => { const x = linkRow(t.url, imgWithFallback(faviconFor(t.url, 32), t.title, t.url), h('span', { class: 't' }, t.title)); x.style.paddingInlineStart = '34px'; return x; })) : [])];
        }) : [h('div', { class: 'empty' }, 'Save the tabs you have open and bring them all back later.')]));
    }
    await draw();
    return onStore('savedSessions', draw);
  };
}
