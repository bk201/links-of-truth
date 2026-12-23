// Pattern matching and URL building. Pure functions: no DOM, no chrome.*.
(() => {
  'use strict';
  const LOT = (globalThis.LinksOfTruth ??= {});

  function isSafeUrl(url) {
    try {
      const { protocol } = new URL(url);
      return protocol === 'http:' || protocol === 'https:';
    } catch {
      return false;
    }
  }

  /**
   * Fills {0}, {1}... with URL-encoded values from a regex match.
   * Returns null if the result is not a valid http(s) URL.
   */
  function buildUrl(template, match) {
    try {
      const url = template.replace(/\{(\d+)\}/g, (_, n) => encodeURIComponent(match[n] ?? ''));
      return isSafeUrl(url) ? new URL(url).href : null;
    } catch {
      return null; // encodeURIComponent throws on lone surrogates
    }
  }

  /** Compiles rules in priority order, dropping any that are not valid. */
  function compileRules(rules) {
    return rules.flatMap((rule) => {
      const result = LOT.validateRule(rule);
      if (!result.ok) return [];
      return [{ regex: new RegExp(result.rule.pattern, 'g'), urlTemplate: result.rule.urlTemplate }];
    });
  }

  /**
   * Returns non-overlapping matches sorted by position: { start, end, text, url }.
   * When matches overlap, the earliest rule in the list wins.
   */
  function findMatches(text, compiled) {
    let accepted = [];
    for (const { regex, urlTemplate } of compiled) {
      const merged = [];
      let next = 0; // first accepted match not yet copied to merged
      for (const match of text.matchAll(regex)) {
        if (!match[0]) continue;
        const start = match.index;
        const end = start + match[0].length;
        while (next < accepted.length && accepted[next].end <= start) merged.push(accepted[next++]);
        if (next < accepted.length && accepted[next].start < end) continue;
        const url = buildUrl(urlTemplate, match);
        if (url) merged.push({ start, end, text: match[0], url });
      }
      while (next < accepted.length) merged.push(accepted[next++]);
      accepted = merged;
    }
    return accepted;
  }

  Object.assign(LOT, { isSafeUrl, buildUrl, compileRules, findMatches });
})();
