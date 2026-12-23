const test = require('node:test');
const assert = require('node:assert/strict');
const LOT = require('./load.js');

const REPO = 'https://github.com/owner/repo';

test('parsePage normalizes addresses', () => {
  for (const input of [
    REPO, `${REPO}/`, ' github.com/owner/repo ', `${REPO}?tab=readme#install`, 'https://GitHub.com/owner/repo',
  ]) {
    assert.deepEqual(LOT.parsePage(input), { ok: true, page: REPO }, input);
  }
  assert.equal(LOT.parsePage('github.com').page, 'https://github.com');
  assert.equal(LOT.parsePage('http://localhost:3000/a').page, 'http://localhost/a');
});

test('parsePage rejects invalid addresses', () => {
  for (const input of ['', 'https://', 'a b', 'owner/repo', '*.example.com/a', 'file:///a', 'chrome://settings', 'javascript:alert(1)']) {
    const result = LOT.parsePage(input);
    assert.equal(result.ok, false, input);
    assert.ok(result.error, input);
  }
});

test('isSkippedPage matches the page and everything below it', () => {
  for (const url of [
    REPO, `${REPO}/`, `${REPO}/issues/1`, `${REPO}?x=1`, `${REPO}#readme`, 'https://github.com/Owner/Repo/pulls',
  ]) {
    assert.ok(LOT.isSkippedPage(url, [REPO]), url);
  }
});

test('isSkippedPage leaves other pages alone', () => {
  for (const url of [
    'https://github.com/', 'https://github.com/owner', `${REPO}-two`, 'https://gist.github.com/owner/repo',
    `https://example.com/?u=${REPO}`,
  ]) {
    assert.ok(!LOT.isSkippedPage(url, [REPO]), url);
  }
  assert.ok(!LOT.isSkippedPage(REPO, []));
});

test('an address without a path covers the whole site', () => {
  assert.ok(LOT.isSkippedPage('https://github.com/any/page', ['https://github.com']));
});
