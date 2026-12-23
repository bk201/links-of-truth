const test = require('node:test');
const assert = require('node:assert/strict');
const LOT = require('./load.js');

test('accepts and normalizes valid domains', () => {
  const cases = {
    'github.com': 'github.com',
    ' GitHub.COM ': 'github.com',
    '*.example.com': '*.example.com',
    localhost: 'localhost',
    '192.0.2.10': '192.0.2.10',
    'bücher.example': 'xn--bcher-kva.example',
  };
  for (const [input, domain] of Object.entries(cases)) {
    assert.deepEqual(LOT.parseDomain(input), { ok: true, domain }, input);
  }
});

test('rejects invalid domains with a message', () => {
  const bad = [
    '', '  ', undefined, '*', '*.', '*.com', '*.localhost', 'github', 'foo.*.com', '*github.com',
    'https://github.com', 'github.com/path', 'example.com:8080', '[::1]', 'user@example.com',
    'a b.com', '-a.com', 'a..com', 'example.com.', '1.2', '999.1.1.1', '*.192.0.2.10',
  ];
  for (const input of bad) {
    const result = LOT.parseDomain(input);
    assert.equal(result.ok, false, String(input));
    assert.ok(result.error, String(input));
  }
});

test('exact domains match only that host', () => {
  assert.ok(LOT.matchesDomain('github.com', 'github.com'));
  assert.ok(LOT.matchesDomain('GitHub.com', 'github.com'));
  assert.ok(!LOT.matchesDomain('gist.github.com', 'github.com'));
  assert.ok(!LOT.matchesDomain('github.com.evil.example', 'github.com'));
});

test('wildcards match the base domain and subdomains only', () => {
  for (const host of ['example.com', 'a.example.com', 'a.b.example.com']) {
    assert.ok(LOT.matchesDomain(host, '*.example.com'), host);
  }
  for (const host of ['notexample.com', 'example.com.evil.test', 'com']) {
    assert.ok(!LOT.matchesDomain(host, '*.example.com'), host);
  }
});

test('originsForRules returns distinct match patterns', () => {
  const rules = [{ domains: ['github.com', '*.example.com'] }, { domains: ['github.com'] }];
  assert.deepEqual(LOT.originsForRules(rules), ['*://github.com/*', '*://*.example.com/*']);
});

test('rulesForHost keeps order and skips disabled rules', () => {
  const rules = [
    { name: 'a', enabled: true, domains: ['github.com'] },
    { name: 'b', enabled: false, domains: ['github.com'] },
    { name: 'c', enabled: true, domains: ['example.com'] },
    { name: 'd', enabled: true, domains: ['*.github.com'] },
  ];
  assert.deepEqual(LOT.rulesForHost(rules, 'github.com').map((r) => r.name), ['a', 'd']);
});
