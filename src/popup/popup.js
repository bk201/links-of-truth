'use strict';
const LOT = globalThis.LinksOfTruth;
const $ = (id) => document.getElementById(id);

$('options').addEventListener('click', async () => {
  await chrome.runtime.openOptionsPage();
  window.close();
});

(async () => {
  // Opening the popup grants activeTab, which makes the tab's URL readable.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url = null;
  try {
    url = new URL(tab.url);
  } catch {
    // Pages the extension may not access have no readable URL.
  }
  if (!url || !/^https?:$/.test(url.protocol)) {
    $('host').textContent = 'Not available on this page';
    return;
  }

  const host = url.hostname;
  const { rules, pausedHosts, skippedPages } = await LOT.loadState();
  const active = LOT.rulesForHost(rules, host);
  $('host').textContent = host;
  if (!active.length) {
    $('note').textContent = 'No enabled rules for this site.';
    return;
  }

  const granted = await chrome.permissions.contains({ origins: [LOT.toMatchPattern(host)] });
  $('note').textContent = granted
    ? `${active.length} rule${active.length === 1 ? '' : 's'} for this site.`
    : 'Rules for this site need permission. Grant it in Manage rules.';
  if (granted && LOT.isSkippedPage(url.href, skippedPages)) {
    $('note').textContent = 'This page is in your skipped pages, so it has no links.';
  }
  $('toggle').checked = !pausedHosts.includes(host);
  $('toggle-row').hidden = false;
  $('toggle').addEventListener('change', async () => {
    await LOT.setPaused(host, !$('toggle').checked);
    $('note').textContent = 'Refresh this page to apply the change.';
  });
})();
