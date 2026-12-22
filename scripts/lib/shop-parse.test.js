const { test } = require('node:test');
const assert = require('node:assert');
const { parsePrice, parsePct, parseDateRange, classifyItem, slugify, parseAllStartDates, reconcileYears, nextPatchVersion, uniqueIds, pageCount } = require('./shop-parse.js');

test('parsePrice reads USD', () => {
  assert.deepStrictEqual(parsePrice('$4.99'), { kind: 'usd', amount: 4.99 });
  assert.deepStrictEqual(parsePrice('$99.99'), { kind: 'usd', amount: 99.99 });
});

test('parsePrice reads gold, including thousands separators', () => {
  assert.deepStrictEqual(parsePrice('600 Gold'), { kind: 'gold', amount: 600 });
  assert.deepStrictEqual(parsePrice('1,500 Gold'), { kind: 'gold', amount: 1500 });
});

test('parsePrice throws rather than guessing', () => {
  assert.throws(() => parsePrice('Bundle Value'), /unparseable price/i);
  assert.throws(() => parsePrice(''), /unparseable price/i);
});

test('parsePct reads a percentage', () => {
  assert.strictEqual(parsePct('1334%'), 1334);
  assert.strictEqual(parsePct('0%'), 0);
});

test('parsePct throws on non-percentages', () => {
  assert.throws(() => parsePct('Currency Value'), /unparseable percent/i);
});

test('parseDateRange resolves a same-month range against the snapshot year', () => {
  assert.deepStrictEqual(
    parseDateRange('Sep 1 - Sep 5', '2026-09-02'),
    { from: '2026-09-01', to: '2026-09-05' });
});

test('parseDateRange handles a cross-month range', () => {
  assert.deepStrictEqual(
    parseDateRange('Aug 31 - Sep 2', '2026-09-02'),
    { from: '2026-08-31', to: '2026-09-02' });
});

test('parseDateRange rolls the end date into the next year when it wraps', () => {
  assert.deepStrictEqual(
    parseDateRange('Dec 28 - Jan 3', '2026-12-30'),
    { from: '2026-12-28', to: '2027-01-03' });
});

test('parseDateRange pulls a far-past start forward to next year', () => {
  // Scraped in December, a "Jan 5 - Jan 9" window is next January, not last.
  assert.deepStrictEqual(
    parseDateRange('Jan 5 - Jan 9', '2026-12-30'),
    { from: '2027-01-05', to: '2027-01-09' });
});

test('parseDateRange throws on malformed input', () => {
  assert.throws(() => parseDateRange('sometime soon', '2026-09-02'), /unparseable date range/i);
});

test('classifyItem recognises a variant id', () => {
  assert.deepStrictEqual(classifyItem('LukeCage_10'),
    { kind: 'variant', card: 'Luke Cage', variantId: 'LukeCage_10', label: 'LukeCage_10' });
});

test('classifyItem recognises currencies', () => {
  assert.deepStrictEqual(classifyItem("500 Collector's Tokens"),
    { kind: 'tokens', qty: 500, label: "500 Collector's Tokens" });
  assert.deepStrictEqual(classifyItem('1000 Credits'),
    { kind: 'credits', qty: 1000, label: '1000 Credits' });
  assert.deepStrictEqual(classifyItem('65 Random Boosters'),
    { kind: 'boosters', qty: 65, label: '65 Random Boosters' });
});

test('classifyItem keeps unknown rewards instead of dropping them', () => {
  assert.deepStrictEqual(classifyItem('Mystery Border'),
    { kind: 'other', label: 'Mystery Border' });
});

test('slugify makes a stable id', () => {
  assert.strictEqual(slugify('Sep 26 Cage'), 'sep-26-cage');
  assert.strictEqual(slugify("Aug 26 B P 04"), 'aug-26-b-p-04');
});

test('parseAllStartDates maps each name to its ISO start dates', () => {
  const lines = ['Cosmetics', 'Apple Promo Code Test', '2099-03-30', '$4.99', 'Bargain Deal', '2026-11-30', '$49.99',
    'Bargain Deal', '2026-11-29', '$9.99', 'Thanksgiving', '2026-11-26'];
  const m = parseAllStartDates(lines);
  assert.deepStrictEqual(m.get('Apple Promo Code Test'), ['2099-03-30']);
  assert.deepStrictEqual(m.get('Bargain Deal'), ['2026-11-30', '2026-11-29']);
  assert.deepStrictEqual(m.get('Thanksgiving'), ['2026-11-26']);
});

const B = (name, from, to) => ({ id: slugify(name), name, from, to });

test('reconcileYears drops bundles whose real start is a placeholder year', () => {
  const all = new Map([['Apple Promo Code Test', ['2099-03-30']], ['Thanksgiving', ['2026-11-26']]]);
  const r = reconcileYears([B('Apple Promo Code Test', '2027-03-30', '2027-04-03'), B('Thanksgiving', '2026-11-26', '2026-12-03')], all, '2026-12-03');
  assert.deepStrictEqual(r.kept.map(b => b.name), ['Thanksgiving']);
  assert.deepStrictEqual(r.dropped, [{ name: 'Apple Promo Code Test', reason: 'start 2099-03-30 is a placeholder date' }]);
});

test('reconcileYears keeps bundles that /bundles/all/ does not list', () => {
  const r = reconcileYears([B('Webshop Conversion 01', '2026-10-18', '2026-12-31')], new Map(), '2026-12-03');
  assert.deepStrictEqual(r.kept.map(b => b.name), ['Webshop Conversion 01']);
  assert.deepStrictEqual(r.dropped, []);
});

test('reconcileYears matches repeated names by month and day', () => {
  const all = new Map([['Bargain Deal', ['2026-11-30', '2026-11-29']]]);
  const r = reconcileYears([B('Bargain Deal', '2026-11-29', '2026-12-02')], all, '2026-12-03');
  assert.strictEqual(r.kept.length, 1);
});

test('reconcileYears throws when the inferred year disagrees with a real one', () => {
  const all = new Map([['Old Deal', ['2025-12-01']]]);
  assert.throws(() => reconcileYears([B('Old Deal', '2026-12-01', '2026-12-05')], all, '2026-12-03'), /Old Deal.*2026-12-01.*2025-12-01/);
});

test('nextPatchVersion increments the latest version, keeping its prefix', () => {
  assert.deepStrictEqual(nextPatchVersion({ latestVersion: '2026.08.16.017' }),
    { version: '2026.08.16.018', fromVersion: '2026.08.16.017' });
  assert.throws(() => nextPatchVersion({}), /latestVersion/);
});

test('uniqueIds: same-named bundles get stable distinct ids, unique names keep theirs', () => {
  const b = (id, from, amount) => ({ id, from, price: { kind: 'usd', amount } });
  const out = uniqueIds([b('doom', '2026-12-18', 1), b('sig', '2026-12-22', 9), b('sig', '2026-12-23', 9), b('deal', '2026-12-20', 5), b('deal', '2026-12-20', 5)]);
  assert.deepStrictEqual(out.map(x => x.id), ['doom', 'sig-2026-12-22', 'sig-2026-12-23', 'deal-2026-12-20', 'deal-2026-12-20-2']);
});

test('pageCount: reads "Page 1 of N", defaults to 1', () => {
  assert.strictEqual(pageCount(['Bundles', 'Page 1 of 2 · 45 bundles']), 2);
  assert.strictEqual(pageCount(['Bundles']), 1);
});
