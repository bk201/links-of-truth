'use strict';
importScripts('core/domains.js', 'store.js');

const LOT = globalThis.LinksOfTruth;
const SCRIPT_ID = 'links-of-truth';
const CONTENT_FILES = [
  'src/core/domains.js',
  'src/core/pages.js',
  'src/core/matcher.js',
  'src/core/rules.js',
  'src/store.js',
  'src/content/linker.js',
  'src/content/main.js',
];

/** Registers the content script for enabled rules' domains that are granted. */
async function syncRegistration() {
  const { rules } = await LOT.loadState();
  const matches = [];
  for (const origin of LOT.originsForRules(rules.filter((rule) => rule.enabled))) {
    if (await chrome.permissions.contains({ origins: [origin] })) matches.push(origin);
  }

  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (!matches.length) {
    if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    return;
  }
  const script = { id: SCRIPT_ID, matches, js: CONTENT_FILES, runAt: 'document_idle' };
  if (existing.length) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
}

/** Gives up host access that no rule uses. Disabled rules keep their access. */
async function removeUnusedAccess() {
  const { rules } = await LOT.loadState();
  const used = new Set(LOT.originsForRules(rules));
  const { origins = [] } = await chrome.permissions.getAll();
  for (const origin of origins) {
    if (used.has(origin)) continue;
    try {
      await chrome.permissions.remove({ origins: [origin] });
    } catch (e) {
      console.warn('Could not remove access to', origin, e);
    }
  }
}

// Run one sync at a time so that quick successive changes cannot interleave.
let queue = Promise.resolve();
function sync({ prune }) {
  queue = queue
    .then(() => (prune ? removeUnusedAccess() : undefined))
    .then(syncRegistration)
    .catch((e) => console.error('Sync failed', e));
}

// Chrome clears registrations when the extension updates.
chrome.runtime.onInstalled.addListener(() => sync({ prune: true }));
chrome.runtime.onStartup.addListener(() => sync({ prune: true }));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.rules) sync({ prune: true });
});
// No pruning here: a grant can arrive just before its rule is stored.
chrome.permissions.onAdded.addListener(() => sync({ prune: false }));
chrome.permissions.onRemoved.addListener(() => sync({ prune: false }));
