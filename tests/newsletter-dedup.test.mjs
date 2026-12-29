import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeArticleUrl, selectUnseen, snapshotArticles, recipientKey, previousDates } from '../src/lib/newsletter-dedup.ts';

const now = Date.parse('2026-12-28T01:00:00Z');
const article = (id, url = 'https://example.test/' + id, publication_date = new Date(now).toISOString()) => ({id, url, publication_date});

test('canonical URL strips tracking, fragments and slash but keeps meaningful query', () => {
  assert.equal(normalizeArticleUrl('https://www.example.test/a/?id=42&utm_source=test#x'), 'example.test/a?id=42');
  assert.notEqual(normalizeArticleUrl('https://example.test/a?id=42'), normalizeArticleUrl('https://example.test/a?id=43'));
  assert.equal(normalizeArticleUrl('javascript:alert(1)'), null);
});
test('same-day variants and prior IDs and URLs are excluded', () => {
  const prior = snapshotArticles([article('1'), article('2', 'https://example.test/item/')]);
  const pool = [article('1', 'https://example.test/changed'), article('8', 'http://www.example.test/item?utm_campaign=x'), article('3'), article('4', 'https://example.test/3#x'), article('5')];
  assert.deepEqual(selectUnseen(pool,[prior],12,now).map(a=>a.id), ['3','5']);
});
test('canonical aliases, distinct meaningful parameters, no padding', () => {
  const pool = [{...article('1'),canonical_url:'https://example.test/same'},article('2','https://example.test/same?utm_source=x'),article('3','https://example.test/same?version=2')];
  assert.deepEqual(selectUnseen(pool,[],12,now).map(a=>a.id),['1','3']);
  assert.deepEqual(selectUnseen(pool,[snapshotArticles(pool)],12,now),[]);
});
test('fresh articles favored over old, editorial order kept within groups', () => {
  const pool = [article('old','https://example.test/old', '2026-12-24T00:00:00Z'),article('a'),article('b')];
  assert.deepEqual(selectUnseen(pool,[],2,now).map(a=>a.id),['a','b']);
});
test('history spans exact prior 14 UTC dates, excluding today; normalized recipient keys', () => {
  const days=previousDates('2027-01-03');
  assert.equal(days.length,14); assert.equal(days[0],'2027-01-02'); assert.equal(days.at(-1),'2026-12-20');
  assert.equal(recipientKey(' A@example.test '),recipientKey('a@example.test'));
  assert.notEqual(recipientKey('a@example.test'),recipientKey('b@example.test'));
});
