const { test } = require('node:test');
const assert = require('node:assert');
const { parseBundles } = require('./build-shop-patch.js');

// The line shape snap.fan/bundles produces once tags are stripped.
const lines = [
  'Current & Upcoming Marvel Snap Bundles',
  'Season Pass Premium', 'Dec 1 - Jan 5', '$9.99', 'Bundle Value', '0%', 'Currency Value', '0%',
  'Season Pass', 'View Breakdown', 'Season Pass', '0', 'Total Gold Value', '0',
  'Priced Deal', 'Dec 1 - Dec 3', '$4.99', 'Bundle Value', '100%', 'Currency Value', '100%',
  '1000 Gold', 'View Breakdown', '1000 Gold', '1000', 'Total Gold Value', '1000',
];

test('an unpriced bundle reported as 0 gold total becomes null, not worthless', () => {
  const b = parseBundles(lines, '2026-12-03', []).find(x => x.name === 'Season Pass Premium');
  assert.strictEqual(b.goldValue, null);
  assert.strictEqual(b.breakdownComplete, false);
});

test('a fully priced bundle keeps its total', () => {
  const b = parseBundles(lines, '2026-12-03', []).find(x => x.name === 'Priced Deal');
  assert.strictEqual(b.goldValue, 1000);
  assert.strictEqual(b.breakdownComplete, true);
});
