// Rule validation, import and export. Pure functions: no DOM, no chrome.*.
(() => {
  'use strict';
  const LOT = (globalThis.LinksOfTruth ??= {});

  const EXPORT_VERSION = 1;

  // Text used to detect patterns that can match nothing, such as "a*" or "\b".
  const EMPTY_MATCH_PROBES = ['', 'a', 'Ab 12-x_Y. /#z'];

  function checkPattern(pattern) {
    if (typeof pattern !== 'string' || !pattern) return 'Enter a regex pattern.';
    let regex;
    try {
      regex = new RegExp(pattern, 'g');
    } catch (e) {
      return `Invalid regex: ${e.message}`;
    }
    for (const probe of EMPTY_MATCH_PROBES) {
      for (const match of probe.matchAll(regex)) {
        if (!match[0]) return 'The pattern can match empty text. Make it require at least one character.';
      }
    }
    return null;
  }

  function countGroups(pattern) {
    // The added empty alternative always matches, exposing the group count.
    return new RegExp(`${pattern}|`).exec('').length - 1;
  }

  /** pattern must already be valid, or null to skip the capture group check. */
  function checkUrlTemplate(template, pattern) {
    if (typeof template !== 'string' || !template.trim()) return 'Enter a URL template.';
    const text = template.trim();
    const parts = /^https?:\/\/([^/?#\\]*)/i.exec(text);
    if (!parts) return 'The URL must start with http:// or https://.';
    if (/[{}]/.test(parts[1])) {
      return 'Placeholders are allowed only after the host, e.g. https://example.com/{1}.';
    }
    if (!LOT.isSafeUrl(text.replace(/\{\d+\}/g, 'x'))) return 'This is not a valid URL.';
    if (pattern !== null) {
      const groups = countGroups(pattern);
      for (const [placeholder, n] of text.matchAll(/\{(\d+)\}/g)) {
        if (Number(n) > groups) {
          return `${placeholder} is used, but the pattern has ${groups} capture group${groups === 1 ? '' : 's'}.`;
        }
      }
    }
    return null;
  }

  /**
   * Returns { ok: true, rule } with a normalized rule (without id), or
   * { ok: false, errors } keyed by field name.
   */
  function validateRule(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return { ok: false, errors: { rule: 'A rule must be an object.' } };
    }
    const errors = {};

    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) errors.name = 'Enter a name.';

    const patternError = checkPattern(input.pattern);
    if (patternError) errors.pattern = patternError;

    const urlError = checkUrlTemplate(input.urlTemplate, patternError ? null : input.pattern);
    if (urlError) errors.urlTemplate = urlError;

    const domains = [];
    if (!Array.isArray(input.domains) || !input.domains.length) {
      errors.domains = 'Enter at least one domain.';
    } else {
      const parsed = input.domains.map(LOT.parseDomain);
      const bad = parsed.filter((p) => !p.ok);
      if (bad.length) errors.domains = bad.map((p) => p.error).join(' ');
      else domains.push(...new Set(parsed.map((p) => p.domain)));
    }

    const enabled = input.enabled ?? true;
    if (typeof enabled !== 'boolean') errors.enabled = '"enabled" must be true or false.';

    if (Object.keys(errors).length) return { ok: false, errors };
    return {
      ok: true,
      rule: { name, pattern: input.pattern, urlTemplate: input.urlTemplate.trim(), domains, enabled },
    };
  }

  function exportRules(rules) {
    const plain = rules.map(({ name, pattern, urlTemplate, domains, enabled }) => ({
      name, pattern, urlTemplate, domains, enabled,
    }));
    return JSON.stringify({ version: EXPORT_VERSION, rules: plain }, null, 2);
  }

  // Two rules that differ only in id or enabled state count as duplicates.
  function ruleKey(rule) {
    return JSON.stringify([rule.name, rule.pattern, rule.urlTemplate, [...rule.domains].sort()]);
  }

  /**
   * Parses an export file. Any invalid rule rejects the whole file.
   * Returns { ok: true, rules, skipped } or { ok: false, errors: string[] }.
   */
  function parseImport(text, existing) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return { ok: false, errors: ['The file is not valid JSON.'] };
    }
    if (!Array.isArray(data?.rules)) {
      return { ok: false, errors: ['The file has no "rules" list.'] };
    }
    if (data.version !== EXPORT_VERSION) {
      return { ok: false, errors: [`Unsupported file version. Expected ${EXPORT_VERSION}.`] };
    }

    const errors = [];
    const rules = [];
    const seen = new Set(existing.map(ruleKey));
    data.rules.forEach((input, i) => {
      const result = validateRule(input);
      if (!result.ok) {
        const label = typeof input?.name === 'string' && input.name ? ` (${input.name})` : '';
        errors.push(`Rule ${i + 1}${label}: ${Object.values(result.errors).join(' ')}`);
        return;
      }
      const key = ruleKey(result.rule);
      if (seen.has(key)) return;
      seen.add(key);
      rules.push(result.rule);
    });
    if (errors.length) return { ok: false, errors };
    return { ok: true, rules, skipped: data.rules.length - rules.length };
  }

  Object.assign(LOT, { validateRule, exportRules, parseImport });
})();
