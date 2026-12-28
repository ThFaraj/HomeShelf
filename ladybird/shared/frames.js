// Rules that let chosen sites load inside HomeShelf (webpage widget, web panels).
// No DOM access here: the background script imports this file too.
import { FIREFOX } from './browser.js';

const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const FIREFOX_VERSION = /Firefox\/([\d.]+)/.exec(navigator.userAgent)?.[1] || '148.0'; // Ladybird's own name has no Firefox version
const MOBILE_HEADERS = FIREFOX
  ? { 'user-agent': `Mozilla/5.0 (Android 14; Mobile; rv:${FIREFOX_VERSION}) Gecko/${FIREFOX_VERSION} Firefox/${FIREFOX_VERSION}` }
  : { 'user-agent': MOBILE_UA, 'sec-ch-ua-mobile': '?1', 'sec-ch-ua-platform': '"Android"' };
const MOBILE_BASE = 100000;

export const baseHost = (url) => new URL(url).hostname.replace(/^www\./, '');
export function originPatterns(url) {
  const u = new URL(url);
  const host = baseHost(url);
  const isName = /[a-z]/i.test(host) && host.includes('.');
  return [`${u.protocol}//${isName ? '*.' : ''}${host}/*`];
}

const frameRule = (id, hosts, scoped) => ({
  id,
  priority: 1,
  action: {
    type: 'modifyHeaders',
    responseHeaders: [
      { header: 'x-frame-options', operation: 'remove' },
      { header: 'content-security-policy', operation: 'remove' },
    ],
  },
  condition: { requestDomains: hosts, resourceTypes: ['sub_frame'], ...scoped },
});
const mobileRule = (id, hosts, scoped) => ({
  id,
  priority: 1,
  action: { type: 'modifyHeaders', requestHeaders: Object.entries(MOBILE_HEADERS).map(([header, value]) => ({ header, operation: 'set', value })) },
  condition: { requestDomains: hosts, resourceTypes: ['sub_frame'], ...scoped },
});

// topDomains keeps the rule limited to frames inside HomeShelf, also after a link is followed in the frame.
// Older Chrome versions don't know it, so they get the initiator form (first load only).
// Firefox doesn't know it either; syncTabRules covers the links there.
async function addRules(make) {
  const id = new URL(chrome.runtime.getURL('')).hostname;
  if (FIREFOX) {
    await chrome.declarativeNetRequest.updateDynamicRules(make({ initiatorDomains: [id] }));
    await syncTabRules();
    return;
  }
  try {
    await chrome.declarativeNetRequest.updateDynamicRules(make({ topDomains: [id] }));
  } catch {
    await chrome.declarativeNetRequest.updateDynamicRules(make({ initiatorDomains: [id] }));
  }
}

/**
 * Firefox: let the allowed sites open each other's pages (and their own) in frames of the tabs that show HomeShelf.
 * Tab -1 stands for the sidebar. Lasts until the browser closes, so each HomeShelf page calls this when it opens.
 */
export async function syncTabRules() {
  if (!FIREFOX) return;
  const home = chrome.runtime.getURL('');
  const [tabs, rules] = await Promise.all([chrome.tabs.query({}), chrome.declarativeNetRequest.getDynamicRules()]);
  const hosts = (list) => [...new Set(list.flatMap((r) => r.condition.requestDomains))];
  const allowed = hosts(rules.filter((r) => r.id < MOBILE_BASE));
  const mobile = rules.filter((r) => r.id >= MOBILE_BASE);
  const scope = { initiatorDomains: allowed, tabIds: [-1, ...tabs.filter((t) => t.url?.startsWith(home)).map((t) => t.id)] };
  const add = [];
  if (allowed.length) add.push(frameRule(1, allowed, scope));
  if (allowed.length && mobile.length) add.push(mobileRule(2, hosts(mobile), scope));
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [1, 2], addRules: add });
}
/** Firefox: stop as soon as a tab leaves HomeShelf. */
export async function tabLeft(tabId, url) {
  if (url?.startsWith(chrome.runtime.getURL(''))) return;
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  if (rules.some((r) => r.condition.tabIds?.includes(tabId))) await syncTabRules();
}

export async function addFrameRule(url) {
  const host = baseHost(url);
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const mine = rules.filter((r) => r.id < MOBILE_BASE);
  if (mine.some((r) => r.condition.requestDomains?.includes(host) && (FIREFOX || r.condition.topDomains))) return;
  const old = mine.filter((r) => r.condition.requestDomains?.includes(host)).map((r) => r.id);
  const id = Math.max(0, ...mine.map((r) => r.id)) + 1;
  await addRules((scope) => ({ removeRuleIds: old, addRules: [frameRule(id, [host], scope)] }));
}

/** Bring rules written by Homebase 1.0 up to the current form. */
export async function upgradeFrameRules() {
  if (FIREFOX) return;
  const rules = (await chrome.declarativeNetRequest.getDynamicRules()).filter((r) => r.id < MOBILE_BASE && !r.condition.topDomains);
  if (!rules.length) return;
  await addRules((scope) => ({
    removeRuleIds: rules.map((r) => r.id),
    addRules: rules.map((r) => frameRule(r.id, [r.condition.requestDomains[0].replace(/^www\./, '')], scope)),
  }));
}

/** Ask mobile sites for their mobile version, for web panels set to "mobile". */
export async function syncMobileRules(webPanels) {
  const hosts = [...new Set(webPanels.filter((w) => w.mobile).map((w) => baseHost(w.url)))];
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const old = rules.filter((r) => r.id >= MOBILE_BASE);
  if (old.map((r) => r.condition.requestDomains[0]).sort().join() === [...hosts].sort().join()) return;
  await addRules((scope) => ({
    removeRuleIds: old.map((r) => r.id),
    addRules: hosts.map((host, i) => mobileRule(MOBILE_BASE + i, [host], scope)),
  }));
}

/** Helper script for framed pages: reports title/address and handles back, forward, reload and mute. */
export async function registerFrameScript() {
  const script = {
    id: 'hb-frame', js: ['panel/frame.js'], matches: ['https://*/*', 'http://*/*'],
    allFrames: true, runAt: 'document_start', persistAcrossSessions: true,
  };
  const have = await chrome.scripting.getRegisteredContentScripts({ ids: ['hb-frame'] }).catch(() => []);
  if (have.length) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
}
