// Rules that let chosen sites load inside Home Cove (webpage widget, web panels).
// No DOM access here: the service worker imports this file too.
export const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const MOBILE_BASE = 100000;

export const baseHost = (url) => new URL(url).hostname.replace(/^www\./, '');
export function originPatterns(url) {
  const u = new URL(url);
  const host = baseHost(url);
  const isName = /[a-z]/i.test(host) && host.includes('.');
  return [`${u.protocol}//${isName ? '*.' : ''}${host}/*`];
}

const frameRule = (id, host, scoped) => ({
  id,
  priority: 1,
  action: {
    type: 'modifyHeaders',
    responseHeaders: [
      { header: 'x-frame-options', operation: 'remove' },
      { header: 'content-security-policy', operation: 'remove' },
    ],
  },
  condition: { requestDomains: [host], resourceTypes: ['sub_frame'], ...scoped },
});

// topDomains keeps the rule limited to frames inside Home Cove, also after a link is followed in the frame.
// Older Chrome versions don't know it, so they get the initiator form (first load only).
async function addRules(make) {
  const id = chrome.runtime.id;
  try {
    await chrome.declarativeNetRequest.updateDynamicRules(make({ topDomains: [id] }));
  } catch {
    await chrome.declarativeNetRequest.updateDynamicRules(make({ initiatorDomains: [id] }));
  }
}

export async function addFrameRule(url) {
  const host = baseHost(url);
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const mine = rules.filter((r) => r.id < MOBILE_BASE);
  if (mine.some((r) => r.condition.requestDomains?.includes(host) && r.condition.topDomains)) return;
  const old = mine.filter((r) => r.condition.requestDomains?.includes(host)).map((r) => r.id);
  const id = Math.max(0, ...mine.map((r) => r.id)) + 1;
  await addRules((scope) => ({ removeRuleIds: old, addRules: [frameRule(id, host, scope)] }));
}

/** Bring rules written by Homebase 1.0 up to the current form. */
export async function upgradeFrameRules() {
  const rules = (await chrome.declarativeNetRequest.getDynamicRules()).filter((r) => r.id < MOBILE_BASE && !r.condition.topDomains);
  if (!rules.length) return;
  await addRules((scope) => ({
    removeRuleIds: rules.map((r) => r.id),
    addRules: rules.map((r) => frameRule(r.id, r.condition.requestDomains[0].replace(/^www\./, ''), scope)),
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
    addRules: hosts.map((host, i) => ({
      id: MOBILE_BASE + i,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'user-agent', operation: 'set', value: MOBILE_UA },
          { header: 'sec-ch-ua-mobile', operation: 'set', value: '?1' },
          { header: 'sec-ch-ua-platform', operation: 'set', value: '"Android"' },
        ],
      },
      condition: { requestDomains: [host], resourceTypes: ['sub_frame'], ...scope },
    })),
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
