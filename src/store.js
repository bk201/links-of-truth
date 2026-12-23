// Access to chrome.storage.local, shared by every part of the extension.
(() => {
  'use strict';
  const LOT = (globalThis.LinksOfTruth ??= {});

  // Used until the user saves their own list, which may be empty. This project's
  // own pages show example IDs that are not meant to be links.
  const DEFAULT_SKIPPED_PAGES = ['https://github.com/bk201/links-of-truth'];

  /**
   * rules: ordered list of rules. pausedHosts: hostnames switched off in the
   * popup. skippedPages: addresses where no links are added.
   */
  async function loadState() {
    return chrome.storage.local.get({
      rules: [],
      pausedHosts: [],
      skippedPages: DEFAULT_SKIPPED_PAGES,
    });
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

  async function setSkippedPages(skippedPages) {
    await chrome.storage.local.set({ skippedPages });
  }

  Object.assign(LOT, { loadState, updateRules, setPaused, setSkippedPages });
})();
