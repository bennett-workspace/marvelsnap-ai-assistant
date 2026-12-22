'use strict';
/*
 * Scrapes snap.fan/bundles and emits the SHOP patch.
 *
 * Fails loudly. A bundle whose date range or price will not parse aborts the
 * whole run and names the offender, because a silently half-populated shop is
 * worse than no shop: the user cannot tell absence of data from absence of
 * bundles.
 *
 * Usage: node scripts/build-shop-patch.js [saved-bundles.html saved-all.html [saved-page-2.html …]]
 *   With no arguments it fetches every list page and the full index live.
 *   The list is paged; missing any page aborts the run. The patch version is the
 *   manifest's latestVersion + 1; an existing patch file is never overwritten.
 *   Add the printed sha256 to manifest.json per docs/PATCH_UPDATE_PLAYBOOK.md.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const { parsePrice, parsePct, parseDateRange, classifyItem, slugify, parseAllStartDates, reconcileYears, nextPatchVersion, uniqueIds, pageCount } = require('./lib/shop-parse.js');
const { loadCurrent } = require('./patch-tools/current-state.js');

const REPO = path.resolve(__dirname, '..');
const SOURCE_URL = 'https://snap.fan/bundles/';
const ALL_URL = 'https://snap.fan/bundles/all/';

function fetchText(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, res => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      let d = ''; res.setEncoding('utf8');
      res.on('data', c => d += c); res.on('end', () => resolve(d));
    }).on('error', reject);
  });
}

function toLines(html) {
  let h = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  h = h.replace(/<[^>]+>/g, '\n');
  const decode = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
                       .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
                       .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ');
  return decode(h).split('\n').map(s => s.trim()).filter(Boolean);
}

const RANGE_RE = /^[A-Z][a-z]{2}\s+\d{1,2}\s*-\s*(?:[A-Z][a-z]{2}\s+)?\d{1,2}$/;

function parseBundles(lines, snapshotAt, skipped) {
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    if (!RANGE_RE.test(lines[i])) continue;
    const name = lines[i - 1];
    const rangeText = lines[i];
    // Fields follow a fixed order: price, "Bundle Value", pct, "Currency Value", pct
    const priceText = lines[i + 1];
    if (priceText === 'Bundle Value') {
      // snap.fan really does list some entries with no published price. Skip
      // them, but count and report — a dropped bundle must never be silent.
      skipped.push(name);
      continue;
    }

    let price, dates;
    try { dates = parseDateRange(rangeText, snapshotAt); }
    catch (e) { throw new Error('bundle "' + name + '": ' + e.message); }
    try { price = parsePrice(priceText); }
    catch (e) { throw new Error('bundle "' + name + '": ' + e.message); }

    let valuePct = null, currencyPct = null;
    if (lines[i + 2] === 'Bundle Value') valuePct = parsePct(lines[i + 3]);
    if (lines[i + 4] === 'Currency Value') currencyPct = parsePct(lines[i + 5]);

    // Nothing past the next bundle's own name line belongs to this bundle.
    // That line L is identified by lines[L+1] matching RANGE_RE (the next
    // bundle's date range) — a bundle that publishes no rewards has no
    // "View Breakdown" token to stop on, so without this boundary the
    // reward loop and the Total Gold Value lookup below both walk straight
    // into the next bundle's block and fabricate data for this one.
    let boundary = lines.length;
    for (let n = i + 1; n < lines.length; n++) {
      if (RANGE_RE.test(lines[n])) { boundary = n - 1; break; }
    }

    // Rewards run from after the percentages to "View Breakdown", but never
    // past the boundary.
    let j = i + 6;
    const rewardLabels = [];
    while (j < boundary && lines[j] !== 'View Breakdown') {
      rewardLabels.push(lines[j]); j++;
    }

    // The breakdown repeats each reward followed by its gold value
    const goldByLabel = {};
    if (lines[j] === 'View Breakdown') {
      let k = j;
      while (k < boundary && lines[k] !== 'Total Gold Value') k++;
      const seg = lines.slice(j, k);
      for (let p = 0; p < seg.length - 1; p++) {
        if (rewardLabels.includes(seg[p]) && /^[\d,]+$/.test(seg[p + 1])) {
          goldByLabel[seg[p]] = Number(seg[p + 1].replace(/,/g, ''));
        }
      }
    }

    let goldValue = null;
    const tot = lines.indexOf('Total Gold Value', i);
    if (tot > -1 && tot < boundary && /^[\d,]+$/.test(lines[tot + 1] || '')) {
      goldValue = Number(lines[tot + 1].replace(/,/g, ''));
    }

    // snap.fan prints a literal 0 in the per-item Gold Value column for rows
    // it doesn't itemise (e.g. OldSeries4/OldSeries5), while its own Total
    // Gold Value clearly assigns them value. That 0 means "not priced," not
    // "worth nothing" — but only for unquantified 'other' rows. Quantity
    // kinds (tokens/credits/boosters/gold) keep a genuine 0 if one appears.
    const items = rewardLabels.map(l => {
      const it = classifyItem(l);
      it.goldValue = Object.prototype.hasOwnProperty.call(goldByLabel, l) ? goldByLabel[l] : null;
      if (it.goldValue === 0 && it.kind === 'other') it.goldValue = null;
      return it;
    });

    // A bundle's item list can never be trusted to explain its total unless
    // every item is priced and those prices sum to exactly that total. An
    // unpriced item makes the breakdown incomplete regardless of what the
    // arithmetic happens to say.
    const allItemsPriced = items.every(it => it.goldValue != null);
    const itemGoldSum = items.reduce((s, it) => s + (it.goldValue == null ? 0 : it.goldValue), 0);
    const breakdownComplete = goldValue != null && allItemsPriced && itemGoldSum === goldValue;
    // A published total of 0 over an unpriced breakdown means snap.fan did not
    // price the bundle (Season Passes), not that it is worthless.
    if (goldValue === 0 && !breakdownComplete) goldValue = null;

    out.push({
      id: slugify(name),
      name: name.replace(/^[A-Z][a-z]{2}\s+\d{2}\s+/, ''),
      from: dates.from,
      to: dates.to,
      price, valuePct, currencyPct, goldValue,
      breakdownComplete,
      items
    });
  }
  return out;
}

module.exports = { parseBundles, toLines };

if (require.main === module) (async function main() {
  const snapshotAt = new Date().toISOString().slice(0, 10);
  const { version: VERSION, fromVersion: FROM_VERSION } = nextPatchVersion(JSON.parse(fs.readFileSync(path.join(REPO, 'manifest.json'), 'utf8')));
  const outFile = path.join(REPO, 'patches', VERSION + '.json');
  if (fs.existsSync(outFile)) throw new Error('patches/' + VERSION + '.json already exists — refusing to overwrite');
  const html = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : await fetchText(SOURCE_URL);
  const allHtml = process.argv[3] ? fs.readFileSync(process.argv[3], 'utf8') : await fetchText(ALL_URL);
  const skipped = [];
  const first = toLines(html), pages = pageCount(first), listings = [first];
  for (let n = 2; n <= pages; n++) {
    const saved = process.argv[n + 2];
    if (process.argv[2] && !saved) throw new Error('page ' + n + ' of ' + pages + ' was not given — refusing to ship a partial shop');
    listings.push(toLines(saved ? fs.readFileSync(saved, 'utf8') : await fetchText(SOURCE_URL + 'page/' + n + '/')));
  }
  const parsed = listings.flatMap(lines => parseBundles(lines, snapshotAt, skipped));
  const total = first.map(l => /(\d+) bundles/.exec(l)).find(Boolean);
  if (total && parsed.length + skipped.length !== Number(total[1])) {
    throw new Error('page says ' + total[1] + ' bundles but ' + (parsed.length + skipped.length) + ' were read');
  }
  const { kept, dropped } = reconcileYears(parsed, parseAllStartDates(toLines(allHtml)), snapshotAt);
  const bundles = uniqueIds(kept);
  if (dropped.length) console.warn('dropped (not a real scheduled bundle): ' + dropped.map(d => d.name + ' — ' + d.reason).join('; '));

  if (!bundles.length) throw new Error('no bundles parsed — page layout probably changed; refusing to emit an empty shop');
  if (skipped.length) console.warn('skipped (no published price): ' + skipped.length + ' — ' + skipped.join(', '));

  // A bundle can genuinely publish zero rewards (e.g. a Battle Pass upgrade
  // that's just a price with no items). That is not a parser failure, but it
  // must stay visible rather than pass silently.
  const zeroReward = bundles.filter(b => b.items.length === 0);
  if (zeroReward.length) {
    console.log('bundles with zero rewards: ' + zeroReward.length + ' — ' + zeroReward.map(b => b.id).join(', '));
  }
  if (skipped.length > bundles.length) {
    throw new Error('skipped more listings (' + skipped.length + ') than parsed (' + bundles.length +
      ') — the price column probably moved; refusing to ship a half-populated shop');
  }

  const seen = new Set();
  for (const b of bundles) {
    if (seen.has(b.id)) throw new Error('duplicate bundle id: ' + b.id);
    seen.add(b.id);
  }

  const hasShop = !!loadCurrent().D.SHOP;
  const patch = {
    version: VERSION,
    fromVersion: FROM_VERSION,
    schemaVersion: 1,
    releasedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    source: 'snap.fan/bundles snapshot ' + snapshotAt,
    summary: (hasShop ? 'อัปเดตร้านค้า' : 'เพิ่มหน้าร้านค้า') + ' — bundle ที่ขายอยู่และที่กำลังจะเข้า ' + bundles.length +
             ' รายการ (ข้อมูล ณ ' + snapshotAt + ') พร้อมราคา ช่วงวันที่ ความคุ้ม และของที่ได้',
    operations: [
      { op: hasShop ? 'replace' : 'add', path: '/SHOP', value: { snapshotAt, source: 'snap.fan/bundles', bundles } },
      { op: 'replace', path: '/PATCH/dataVersion', value: VERSION }
    ]
  };

  const json = JSON.stringify(patch, null, 2);
  fs.writeFileSync(outFile, json, 'utf8');
  console.log('wrote patches/' + VERSION + '.json');
  console.log('bundles:', bundles.length);

  // The check that would have caught the "0 gold means worthless" bug at
  // build time: a bundle whose itemised rewards don't reconcile to its
  // published total is not a fully explained bundle, and that should be
  // loud here, not discovered later by a user doing the arithmetic.
  const reconciled = bundles.filter(b => b.breakdownComplete).length;
  console.log('breakdown reconciliation: ' + reconciled + '/' + bundles.length +
    ' bundles have an itemised list that sums to the published total; ' +
    (bundles.length - reconciled) + ' do not (partial or unpriced breakdown)');

  console.log('sha256:', crypto.createHash('sha256').update(json, 'utf8').digest('hex'));
})().catch(e => { console.error('BUILD FAILED:', e.message); process.exit(1); });
