(async () => {
  'use strict';
  const LOT = globalThis.LinksOfTruth;
  const { rules, pausedHosts, skippedPages } = await LOT.loadState();
  const host = location.hostname;
  if (pausedHosts.includes(host)) return;

  const compiled = LOT.compileRules(LOT.rulesForHost(rules, host));
  if (!compiled.length) return;
  const isSkipped = (url) => LOT.isSkippedPage(url, skippedPages);
  new LOT.Linker(compiled, isSkipped).start(document.documentElement);
})();
