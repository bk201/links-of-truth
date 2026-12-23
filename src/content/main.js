(async () => {
  'use strict';
  const LOT = globalThis.LinksOfTruth;
  const { rules, pausedHosts, skippedPages } = await LOT.loadState();
  const host = location.hostname;
  if (pausedHosts.includes(host)) return;

  const compiled = LOT.compileRules(LOT.rulesForHost(rules, host));
  if (!compiled.length) return;
  const isSkipped = (url) => LOT.isSkippedPage(url, skippedPages);
  const linker = new LOT.Linker(compiled, isSkipped);
  linker.start(document.documentElement);

  // Only this extension's own pages, such as the popup, can send this.
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === 'list-links') sendResponse(linker.listLinks());
  });
})();
