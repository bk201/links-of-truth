// Domain validation and matching. Pure functions: no DOM, no chrome.*.
(() => {
  'use strict';
  const LOT = (globalThis.LinksOfTruth ??= {});

  const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;
  const LABEL = /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?$/;

  const fail = (error) => ({ ok: false, error });

  /** Returns { ok: true, domain } with a normalized domain, or { ok: false, error }. */
  function parseDomain(input) {
    if (typeof input !== 'string' || !input.trim()) return fail('Domain is empty.');
    const text = input.trim().toLowerCase();
    if (text.includes('://') || /[/?#\\@\s]/.test(text)) {
      return fail(`"${input}": enter only a domain such as github.com, without a scheme or path.`);
    }
    if (text.includes(':')) {
      return fail(`"${input}": ports and IPv6 addresses are not supported. A domain covers all of its ports.`);
    }

    const wildcard = text.startsWith('*.');
    const host = wildcard ? text.slice(2) : text;
    if (host.includes('*') || !host) {
      return fail(`"${input}": "*" is allowed only as a leading "*.", as in *.example.com.`);
    }

    // The URL parser converts international names to the punycode form that
    // location.hostname and match patterns use.
    let hostname;
    try {
      hostname = new URL(`http://${host}`).hostname;
    } catch {
      return fail(`"${input}" is not a valid domain.`);
    }

    if (IPV4.test(hostname)) {
      // The parser also accepts shorthand such as "1.2"; require the full form.
      if (hostname !== host) return fail(`"${input}" is not a valid domain.`);
      if (wildcard) return fail(`"${input}": wildcards cannot be used with IP addresses.`);
      return { ok: true, domain: hostname };
    }

    const labels = hostname.split('.');
    if (hostname.length > 253 || !labels.every((l) => l.length <= 63 && LABEL.test(l))) {
      return fail(`"${input}" is not a valid domain.`);
    }
    if (labels.length < 2) {
      if (wildcard) return fail(`"${input}" is too broad. Use something like *.example.com.`);
      if (hostname !== 'localhost') {
        return fail(`"${input}" is not a full domain. Use something like example.com.`);
      }
    }
    return { ok: true, domain: (wildcard ? '*.' : '') + hostname };
  }

  /** "*.example.com" matches example.com and every subdomain, as in Chrome. */
  function matchesDomain(hostname, domain) {
    const host = hostname.toLowerCase();
    if (!domain.startsWith('*.')) return host === domain;
    const base = domain.slice(2);
    return host === base || host.endsWith(`.${base}`);
  }

  function toMatchPattern(domain) {
    return `*://${domain}/*`;
  }

  /** The distinct match patterns used by a list of rules. */
  function originsForRules(rules) {
    return [...new Set(rules.flatMap((rule) => rule.domains.map(toMatchPattern)))];
  }

  function rulesForHost(rules, hostname) {
    return rules.filter(
      (rule) => rule.enabled && rule.domains.some((d) => matchesDomain(hostname, d))
    );
  }

  Object.assign(LOT, { parseDomain, matchesDomain, toMatchPattern, originsForRules, rulesForHost });
})();
