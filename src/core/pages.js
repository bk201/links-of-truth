// Skipped pages: addresses where no links are added. Pure functions.
(() => {
  'use strict';
  const LOT = (globalThis.LinksOfTruth ??= {});

  /**
   * Returns { ok: true, page } with a normalized address such as
   * "https://github.com/owner/repo", or { ok: false, error }.
   */
  function parsePage(input) {
    const text = String(input).trim();
    let url;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      return { ok: false, error: `"${text}" is not a valid page address.` };
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false, error: `"${text}": only http and https pages can be skipped.` };
    }
    const domain = LOT.parseDomain(url.hostname);
    if (!domain.ok || url.hostname.includes('*')) {
      return { ok: false, error: `"${text}" is not a valid page address.` };
    }
    return { ok: true, page: `${url.protocol}//${url.hostname}${url.pathname.replace(/\/+$/, '')}` };
  }

  /**
   * True if url is one of the pages or is below one of them. Ignores scheme,
   * port, query, fragment and letter case.
   */
  function isSkippedPage(url, pages) {
    const key = (address) => {
      const { hostname, pathname } = new URL(address);
      return `${hostname}${pathname.replace(/\/+$/, '')}/`.toLowerCase();
    };
    const current = key(url);
    return pages.some((page) => current.startsWith(key(page)));
  }

  Object.assign(LOT, { parsePage, isSkippedPage });
})();
