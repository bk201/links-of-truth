const test = require('node:test');
const assert = require('node:assert/strict');
const LOT = require('./load.js');

const rule = (pattern, urlTemplate) => ({ name: 'r', pattern, urlTemplate, domains: ['github.com'] });
const find = (text, ...rules) => LOT.findMatches(text, LOT.compileRules(rules));
const SURE = rule('\\bSURE-(\\d+)\\b', 'https://a.customize-link/SURE_{1}');

test('links the SURE example and keeps the matched text', () => {
  assert.deepEqual(find('Fixes SURE-1234.', SURE), [
    { start: 6, end: 15, text: 'SURE-1234', url: 'https://a.customize-link/SURE_1234' },
  ]);
});

test('finds multiple matches in one string', () => {
  const text = 'SURE-1, SURE-2 and SURE-3';
  const found = find(text, SURE);
  assert.deepEqual(found.map((m) => m.text), ['SURE-1', 'SURE-2', 'SURE-3']);
  for (const m of found) assert.equal(text.slice(m.start, m.end), m.text);
});

test('returns nothing when there is no match', () => {
  assert.deepEqual(find('SURELY-1 xSURE-1', SURE), []);
  assert.deepEqual(find('', SURE), []);
});

test('repeated calls do not share regex state', () => {
  const compiled = LOT.compileRules([SURE]);
  assert.equal(LOT.findMatches('SURE-1', compiled).length, 1);
  assert.equal(LOT.findMatches('SURE-1', compiled).length, 1);
});

test('fills {0}, several groups and repeated placeholders', () => {
  const r = rule('([A-Z]+)-(\\d+)', 'https://example.com/{1}/{2}?q={0}&again={2}');
  assert.equal(find('AB-12', r)[0].url, 'https://example.com/AB/12?q=AB-12&again=12');
});

test('handles ten or more groups', () => {
  const r = rule('(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)', 'https://example.com/{10}{1}');
  assert.equal(find('abcdefghij', r)[0].url, 'https://example.com/ja');
});

test('optional groups that did not match become empty', () => {
  const r = rule('T(\\d+)(-x)?', 'https://example.com/{1}{2}');
  assert.equal(find('T5', r)[0].url, 'https://example.com/5');
});

test('URL-encodes inserted values', () => {
  const r = rule('<(.+?)>', 'https://example.com/{1}');
  assert.equal(find('<a/b?c=d&e#f g>', r)[0].url, 'https://example.com/a%2Fb%3Fc%3Dd%26e%23f%20g');
});

test('inserted values are not expanded again', () => {
  const r = rule('<(.+?)><(.+?)>', 'https://example.com/{1}');
  assert.equal(find('<{2}><z>', r)[0].url, 'https://example.com/%7B2%7D');
});

test('text that cannot be encoded is not linked', () => {
  assert.deepEqual(find('<\ud800>', rule('<(.+?)>', 'https://example.com/{1}')), []);
});

test('the first rule wins when matches overlap', () => {
  const short = rule('SURE-\\d', 'https://example.com/short/{0}');
  const long = rule('X-SURE-\\d+', 'https://example.com/long/{0}');
  const text = 'X-SURE-12 SURE-3';
  assert.deepEqual(find(text, short, long).map((m) => m.text), ['SURE-1', 'SURE-3']);
  assert.deepEqual(find(text, long, short).map((m) => m.text), ['X-SURE-12', 'SURE-3']);
});

test('a long match overlapping several earlier ones is dropped', () => {
  const digits = rule('\\d', 'https://example.com/{0}');
  const all = rule('a.*z', 'https://example.com/{0}');
  assert.deepEqual(find('a1b2z', digits, all).map((m) => m.text), ['1', '2']);
});

test('adjacent matches from different rules are both kept, in order', () => {
  const a = rule('A\\d', 'https://example.com/a');
  const b = rule('B\\d', 'https://example.com/b');
  assert.deepEqual(find('B1A1B2', a, b).map((m) => m.text), ['B1', 'A1', 'B2']);
});

test('isSafeUrl allows only http and https', () => {
  assert.ok(LOT.isSafeUrl('http://example.com'));
  assert.ok(LOT.isSafeUrl('HTTPS://example.com'));
  for (const url of [
    'javascript:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x',
    'file:///etc/passwd', 'ftp://example.com', 'chrome://settings', '//example.com', 'x', '',
  ]) {
    assert.ok(!LOT.isSafeUrl(url), JSON.stringify(url));
  }
});

test('buildUrl re-checks the scheme', () => {
  assert.equal(LOT.buildUrl('javascript:alert({0})', ['1']), null);
  assert.equal(LOT.buildUrl('{0}', ['javascript:alert(1)']), null);
});

test('compileRules drops invalid stored rules', () => {
  const bad = [rule('(', 'https://example.com/'), rule('a', 'javascript:alert(1)'), rule('a*', 'https://example.com/')];
  assert.equal(LOT.compileRules([...bad, SURE]).length, 1);
});
