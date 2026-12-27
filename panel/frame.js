// Runs in sites the user added as a web panel or webpage widget. It does nothing unless the
// page is framed directly by Home Cove.
(() => {
  const home = chrome.runtime.getURL('').replace(/\/$/, '');
  if (window === window.top || window.parent !== window.top || location.ancestorOrigins?.[0] !== home) return;
  let muted = false;
  const report = () => window.parent.postMessage({
    homebase: 'state', url: location.href, title: document.title,
    canBack: !!self.navigation?.canGoBack, canForward: !!self.navigation?.canGoForward,
  }, home);
  const silence = () => document.querySelectorAll('video, audio').forEach((m) => { m.muted = muted; });
  addEventListener('message', (e) => {
    if (e.origin !== home || e.source !== window.parent) return;
    const { homebase: cmd, value } = e.data || {};
    if (cmd === 'back' && self.navigation?.canGoBack) self.navigation.back();
    else if (cmd === 'forward' && self.navigation?.canGoForward) self.navigation.forward();
    else if (cmd === 'reload') location.reload();
    else if (cmd === 'mute') { muted = !!value; silence(); }
  });
  document.addEventListener('play', (e) => { if (muted && 'muted' in e.target) e.target.muted = true; }, true);
  let timer;
  const watch = () => {
    report();
    new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(report, 150); })
      .observe(document.head || document.documentElement, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  addEventListener('load', report);
  self.navigation?.addEventListener('navigatesuccess', report);
})();
