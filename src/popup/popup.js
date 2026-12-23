'use strict';
const LOT = globalThis.LinksOfTruth;
const $ = (id) => document.getElementById(id);

$('options').addEventListener('click', async () => {
  await chrome.runtime.openOptionsPage();
  window.close();
});

const MAX_SHOWN = 200;

/** Returns the links in a tab, or null if the linking script isn't running there. */
async function getLinks(tabId) {
  try {
    return (await chrome.tabs.sendMessage(tabId, { type: 'list-links' })) ?? null;
  } catch {
    return null; // nothing is listening in the tab
  }
}

function showLinks(links) {
  $('found-heading').textContent = links.length
    ? `Links on this page (${links.length})`
    : 'No links on this page';
  $('links').replaceChildren(...links.slice(0, MAX_SHOWN).map(linkRow));
  $('links').hidden = !links.length;
  $('more').textContent = `…and ${links.length - MAX_SHOWN} more.`;
  $('more').hidden = links.length <= MAX_SHOWN;
  $('found').hidden = false;
}

function linkRow({ text, url, count }) {
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.textContent = text;
  if (LOT.isSafeUrl(url)) {
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  row.append(link);
  if (count > 1) {
    const times = document.createElement('span');
    times.className = 'count';
    times.textContent = `×${count}`;
    times.title = `Appears ${count} times`;
    row.append(times);
  }
  const address = document.createElement('div');
  address.className = 'url';
  address.textContent = url;
  address.title = url;
  row.append(address);
  return row;
}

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
  } else if (granted && !pausedHosts.includes(host)) {
    const links = await getLinks(tab.id);
    if (links) showLinks(links);
    else $('note').textContent = 'Refresh this page to start adding links.';
  }
  $('toggle').checked = !pausedHosts.includes(host);
  $('toggle-row').hidden = false;
  $('toggle').addEventListener('change', async () => {
    await LOT.setPaused(host, !$('toggle').checked);
    $('note').textContent = 'Refresh this page to apply the change.';
  });
})();
