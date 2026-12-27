// Events shared by the Calendar panel and widget.
import { h, uid, openDialog, field, select, toast } from './ui.js';
import { getList, setList } from './store.js';

export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };

export function occursOn(ev, date) {
  const key = dayKey(date);
  if (key === ev.date) return true;
  if (key < ev.date || !ev.repeat || ev.repeat === 'none') return false;
  const s = parse(ev.date);
  if (ev.repeat === 'daily') return true;
  if (ev.repeat === 'weekly') return s.getDay() === date.getDay();
  // the 31st falls on the last day of shorter months
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const dayFits = date.getDate() === Math.min(s.getDate(), last);
  if (ev.repeat === 'monthly') return dayFits;
  return ev.repeat === 'yearly' && s.getMonth() === date.getMonth() && dayFits;
}
export const eventsOn = (events, date) => events.filter((e) => occursOn(e, date)).sort((a, b) => (a.time || '').localeCompare(b.time || ''));

export function eventDialog({ event = null, date = dayKey(new Date()) } = {}) {
  const e = event || { title: '', date, time: '', repeat: 'none', notes: '' };
  const title = h('input', { class: 'input', value: e.title, placeholder: 'What is happening?', dir: 'auto' });
  const day = h('input', { class: 'input', type: 'date', value: e.date });
  const time = h('input', { class: 'input', type: 'time', value: e.time || '' });
  const repeat = select([['none', 'Never'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']], e.repeat || 'none');
  const notes = h('textarea', { class: 'input', dir: 'auto', style: { minHeight: '60px' } });
  notes.value = e.notes || '';
  openDialog({
    title: event ? 'Edit event' : 'New event',
    body: h('div', {}, field('Title', title), h('div', { class: 'row' }, field('Date', day), field('Time (optional)', time)), field('Repeats', repeat), field('Notes', notes)),
    actions: [
      event ? { label: 'Delete', left: true, onClick: async () => {
        await setList('events', (await getList('events')).filter((x) => x.id !== event.id));
        toast('Event deleted', { action: 'Undo', onAction: async () => setList('events', [...await getList('events'), event]) });
      } } : null,
      { label: 'Cancel' },
      { label: 'Save', primary: true, onClick: async () => {
        if (!title.value.trim() || !day.value) { toast('Add a title and a date'); return false; }
        const next = { id: event?.id || uid(), title: title.value.trim(), date: day.value, time: time.value, repeat: repeat.value, notes: notes.value.trim() };
        await setList('events', [...(await getList('events')).filter((x) => x.id !== next.id), next]);
      } },
    ].filter(Boolean),
  });
  setTimeout(() => title.focus(), 30);
}
