// Unread Gmail through Google's own inbox feed, using the sign-in already in the browser.

const FEED = 'https://mail.google.com/mail/u/0/feed/atom';
const ORIGINS = { origins: ['https://mail.google.com/*'] };
export const MAIL_SITES = [['Gmail', 'https://mail.google.com/'], ['Outlook', 'https://outlook.live.com/mail/'], ['Office 365', 'https://outlook.office.com/mail/'], ['Proton Mail', 'https://mail.proton.me/'], ['Tuta', 'https://app.tuta.com/']];

export const mailAllowed = () => chrome.permissions.contains(ORIGINS).catch(() => false);
export const allowMail = () => chrome.permissions.request(ORIGINS).catch(() => false);

export async function unreadMail({ fresh = false } = {}) {
  const { 'cache:mail': c } = await chrome.storage.local.get('cache:mail');
  if (c && !fresh && Date.now() - c.t < 4 * 60e3) return c.d;
  const r = await fetch(FEED, { credentials: 'include', cache: 'no-store' });
  if (r.status === 401 || r.status === 403 || !/mail\.google\.com/.test(r.url)) throw new Error('signin');
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const doc = new DOMParser().parseFromString(await r.text(), 'text/xml');
  const count = doc.querySelector('fullcount');
  if (!count) throw new Error('signin');
  const text = (el, s) => el.querySelector(s)?.textContent?.trim() || '';
  const d = {
    count: Number(count.textContent) || 0,
    items: [...doc.querySelectorAll('entry')].map((e) => ({
      title: text(e, 'title') || '(no subject)', summary: text(e, 'summary'), from: text(e, 'author > name') || text(e, 'author > email'),
      time: Date.parse(text(e, 'issued')), url: e.querySelector('link')?.getAttribute('href') || 'https://mail.google.com/',
    })),
  };
  await chrome.storage.local.set({ 'cache:mail': { t: Date.now(), d } });
  return d;
}
