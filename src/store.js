// Access to chrome.storage.local, shared by every part of the extension.
(() => {
  'use strict';
  const LOT = (globalThis.LinksOfTruth ??= {});

  /** rules: ordered list of rules. pausedHosts: hostnames switched off in the popup. */
  async function loadState() {
    const { rules = [], pausedHosts = [] } = await chrome.storage.local.get(['rules', 'pausedHosts']);
    return { rules, pausedHosts };
  }

  /** Applies change(rules) => newRules to the latest stored rules. */
  async function updateRules(change) {
    const { rules } = await loadState();
    await chrome.storage.local.set({ rules: change(rules) });
  }

  async function setPaused(hostname, paused) {
    const { pausedHosts } = await loadState();
    const others = pausedHosts.filter((h) => h !== hostname);
    await chrome.storage.local.set({ pausedHosts: paused ? [...others, hostname] : others });
  }

  Object.assign(LOT, { loadState, updateRules, setPaused });
})();
