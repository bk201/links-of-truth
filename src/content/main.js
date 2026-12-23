(async () => {
  'use strict';
  const LOT = globalThis.LinksOfTruth;
  const { rules, pausedHosts } = await LOT.loadState();
  const host = location.hostname;
  if (pausedHosts.includes(host)) return;

  const compiled = LOT.compileRules(LOT.rulesForHost(rules, host));
  if (compiled.length) new LOT.Linker(compiled).start(document.documentElement);
})();
