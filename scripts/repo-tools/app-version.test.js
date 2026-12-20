// The app's APP_BUILD constant and app-version.json must always match:
// the page compares the two to tell a home-screen app it is running a stale copy.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

test('APP_BUILD in the HTML matches app-version.json', () => {
  const html = fs.readFileSync(path.join(ROOT, 'marvel-snap-deck-builder.html'), 'utf8');
  const m = html.match(/var APP_BUILD='([^']+)';/);
  assert.ok(m, 'APP_BUILD constant not found in marvel-snap-deck-builder.html');
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'app-version.json'), 'utf8'));
  assert.strictEqual(json.build, m[1], 'bump APP_BUILD and app-version.json together');
  assert.match(m[1], /^\d{4}\.\d{2}\.\d{2}\.\d+$/, 'build format is YYYY.MM.DD.N');
});
