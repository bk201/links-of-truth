const test = require('node:test');
const assert = require('node:assert/strict');
const LOT = require('./load.js');

const base = {
  name: 'SURE',
  pattern: '\\bSURE-(\\d+)\\b',
  urlTemplate: 'https://a.customize-link/SURE_{1}',
  domains: ['github.com'],
  enabled: true,
};
const errorsFor = (change) => LOT.validateRule({ ...base, ...change }).errors ?? {};

test('accepts and normalizes a valid rule', () => {
  const result = LOT.validateRule({
    ...base, id: 'x', name: ' SURE ', domains: ['GitHub.com', 'github.com'], enabled: undefined,
  });
  assert.deepEqual(result, { ok: true, rule: base });
});

test('rejects missing fields', () => {
  assert.deepEqual(Object.keys(LOT.validateRule({}).errors), ['name', 'pattern', 'urlTemplate', 'domains']);
  assert.equal(LOT.validateRule(null).ok, false);
  assert.equal(LOT.validateRule([]).ok, false);
  assert.ok(errorsFor({ enabled: 'yes' }).enabled);
});

test('rejects invalid regexes', () => {
  assert.match(errorsFor({ pattern: '(' }).pattern, /Invalid regex/);
  assert.match(errorsFor({ pattern: '[z-a]' }).pattern, /Invalid regex/);
});

test('rejects patterns that match empty text', () => {
  for (const pattern of ['a*', '', '(?:)', 'x|', '\\b', '^', '$', '(?=a)', '\\d*']) {
    assert.ok(errorsFor({ pattern, urlTemplate: 'https://example.com/' }).pattern, pattern);
  }
});

test('rejects unsafe or malformed URLs', () => {
  for (const urlTemplate of [
    'javascript:alert({1})', 'data:text/html,{1}', 'file:///{1}', 'ftp://example.com/{1}',
    '//example.com/{1}', 'example.com/{1}', '{0}', 'https://', 'https://a b/{1}', '',
  ]) {
    assert.ok(errorsFor({ urlTemplate }).urlTemplate, urlTemplate);
  }
});

test('rejects placeholders in the host', () => {
  for (const urlTemplate of ['https://{1}/', 'https://{1}.example.com/', 'https://example.com{1}', 'https://{1}@example.com/']) {
    assert.match(errorsFor({ urlTemplate }).urlTemplate, /after the host/, urlTemplate);
  }
});

test('rejects placeholders without a capture group', () => {
  assert.match(errorsFor({ urlTemplate: 'https://example.com/{2}' }).urlTemplate, /1 capture group\./);
  assert.match(errorsFor({ pattern: 'a', urlTemplate: 'https://example.com/{1}' }).urlTemplate, /0 capture groups/);
  assert.deepEqual(errorsFor({ pattern: 'a|(b)', urlTemplate: 'https://example.com/{0}{1}' }), {});
});

test('rejects invalid domains, naming each one', () => {
  const { domains } = errorsFor({ domains: ['github.com', '*', 'https://x.example'] });
  assert.match(domains, /"\*"/);
  assert.match(domains, /https:\/\/x\.example/);
  assert.ok(errorsFor({ domains: [] }).domains);
  assert.ok(errorsFor({ domains: 'github.com' }).domains);
});

test('exported rules can be imported, without ids', () => {
  const text = LOT.exportRules([{ id: '1', ...base }]);
  assert.ok(!('id' in JSON.parse(text).rules[0]));
  assert.deepEqual(LOT.parseImport(text, []), { ok: true, rules: [base], skipped: 0 });
});

test('import skips duplicates', () => {
  const text = JSON.stringify({ version: 1, rules: [base, base, { ...base, name: 'Other' }] });
  const result = LOT.parseImport(text, [{ ...base, enabled: false }]);
  assert.deepEqual(result.rules.map((r) => r.name), ['Other']);
  assert.equal(result.skipped, 2);
});

test('one invalid rule rejects the whole import', () => {
  const rules = [base, { ...base, name: 'Bad', urlTemplate: 'javascript:alert(1)' }];
  const result = LOT.parseImport(JSON.stringify({ version: 1, rules }), []);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /Rule 2 \(Bad\)/);
});

test('import rejects files in the wrong format', () => {
  for (const text of ['nope', 'null', '[]', '{}', '{"rules":{}}', '{"version":2,"rules":[]}', '{"version":1,"rules":[null]}']) {
    assert.equal(LOT.parseImport(text, []).ok, false, text);
  }
});
