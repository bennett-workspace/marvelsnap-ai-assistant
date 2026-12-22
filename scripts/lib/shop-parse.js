'use strict';

const MONTHS = { Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5, Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11 };
const DAY = 86400000;

function parsePrice(text) {
  const s = String(text == null ? '' : text).trim();
  let m = s.match(/^\$\s*([\d,]+(?:\.\d+)?)$/);
  if (m) return { kind: 'usd', amount: Number(m[1].replace(/,/g, '')) };
  m = s.match(/^([\d,]+)\s*Gold$/i);
  if (m) return { kind: 'gold', amount: Number(m[1].replace(/,/g, '')) };
  throw new Error('unparseable price: ' + JSON.stringify(s));
}

function parsePct(text) {
  const s = String(text == null ? '' : text).trim();
  const m = s.match(/^([\d,]+(?:\.\d+)?)\s*%$/);
  if (!m) throw new Error('unparseable percent: ' + JSON.stringify(s));
  return Number(m[1].replace(/,/g, ''));
}

function iso(d) {
  return d.getUTCFullYear() + '-' +
    String(d.getUTCMonth() + 1).padStart(2, '0') + '-' +
    String(d.getUTCDate()).padStart(2, '0');
}

function parseDateRange(text, snapshotISO) {
  const s = String(text == null ? '' : text).trim();
  const m = s.match(/^([A-Z][a-z]{2})\s+(\d{1,2})\s*-\s*(?:([A-Z][a-z]{2})\s+)?(\d{1,2})$/);
  if (!m || !(m[1] in MONTHS)) throw new Error('unparseable date range: ' + JSON.stringify(s));
  const endMon = m[3] === undefined ? m[1] : m[3];
  if (!(endMon in MONTHS)) throw new Error('unparseable date range: ' + JSON.stringify(s));

  const snap = new Date(snapshotISO + 'T00:00:00Z');
  let year = snap.getUTCFullYear();
  let from = new Date(Date.UTC(year, MONTHS[m[1]], Number(m[2])));

  // A window scraped near a year boundary can land in the wrong year. Pull it
  // to whichever side of the snapshot it is actually near.
  if (from.getTime() - snap.getTime() > 180 * DAY) {
    from = new Date(Date.UTC(--year, MONTHS[m[1]], Number(m[2])));
  } else if (snap.getTime() - from.getTime() > 180 * DAY) {
    from = new Date(Date.UTC(++year, MONTHS[m[1]], Number(m[2])));
  }

  let to = new Date(Date.UTC(year, MONTHS[endMon], Number(m[4])));
  if (to.getTime() < from.getTime()) to = new Date(Date.UTC(year + 1, MONTHS[endMon], Number(m[4])));

  return { from: iso(from), to: iso(to) };
}

function classifyItem(label) {
  const s = String(label == null ? '' : label).trim();
  let m = s.match(/^([A-Za-z0-9.'-]+)_(\d+)$/);
  if (m) {
    // "LukeCage" -> "Luke Cage"; leaves already-spaced or lowercase ids alone.
    const card = m[1].replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
    return { kind: 'variant', card, variantId: s, label: s };
  }
  const qty = (t) => Number(t.replace(/,/g, ''));
  if ((m = s.match(/^([\d,]+)\s+Collector'?s?\s+Tokens$/i))) return { kind: 'tokens',   qty: qty(m[1]), label: s };
  if ((m = s.match(/^([\d,]+)\s+Credits$/i)))                 return { kind: 'credits',  qty: qty(m[1]), label: s };
  if ((m = s.match(/^([\d,]+)\s+(?:Random\s+)?Boosters$/i)))  return { kind: 'boosters', qty: qty(m[1]), label: s };
  if ((m = s.match(/^([\d,]+)\s+Gold$/i)))                    return { kind: 'gold',     qty: qty(m[1]), label: s };
  return { kind: 'other', label: s };
}

function slugify(name) {
  return String(name == null ? '' : name)
    .trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// snap.fan/bundles/all/ lists every bundle as "<name>" then its ISO start
// date — the only place the real year appears. The main page prints
// "Mar 30 - Apr 3" with no year, so a never-scheduled test bundle dated
// 2099 there looks like a real bundle next spring.
function parseAllStartDates(lines) {
  const starts = new Map();
  for (let i = 1; i < lines.length; i++) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lines[i])) continue;
    const name = lines[i - 1];
    if (!starts.has(name)) starts.set(name, []);
    starts.get(name).push(lines[i]);
  }
  return starts;
}

// Check each bundle's inferred start year against /bundles/all/. A start
// more than a year past the snapshot is a placeholder: drop it, and say so.
// A real year that disagrees with the inferred one means the dates are
// wrong, which must stop the build rather than ship.
function reconcileYears(bundles, allStarts, snapshotISO) {
  const maxYear = Number(snapshotISO.slice(0, 4)) + 1;
  const kept = [], dropped = [];
  for (const b of bundles) {
    const real = (allStarts.get(b.name) || []).find(d => d.slice(5) === b.from.slice(5));
    if (!real) { kept.push(b); continue; }
    if (Number(real.slice(0, 4)) > maxYear) { dropped.push({ name: b.name, reason: 'start ' + real + ' is a placeholder date' }); continue; }
    if (real !== b.from) throw new Error('bundle "' + b.name + '": inferred start ' + b.from + ' but /bundles/all/ says ' + real);
    kept.push(b);
  }
  return { kept, dropped };
}

function nextPatchVersion(manifest) {
  const latest = manifest && manifest.latestVersion;
  if (!/^\d{4}\.\d{2}\.\d{2}\.\d{3}$/.test(latest || '')) throw new Error('manifest has no valid latestVersion: ' + latest);
  const n = String(Number(latest.slice(-3)) + 1).padStart(3, '0');
  return { version: latest.slice(0, -3) + n, fromVersion: latest };
}

// snap.fan sells several bundles under one name ("Signature Bundle"), so a
// name alone is not an id. Repeats get their start date, then a counter.
function uniqueIds(bundles) {
  const count = new Map(), used = new Map();
  for (const b of bundles) count.set(b.id, (count.get(b.id) || 0) + 1);
  return bundles.map(b => {
    if (count.get(b.id) === 1) return b;
    const base = b.id + '-' + b.from, n = (used.get(base) || 0) + 1;
    used.set(base, n);
    return { ...b, id: n === 1 ? base : base + '-' + n };
  });
}

function pageCount(lines) {
  const m = lines.map(l => /Page \d+ of (\d+)/.exec(l)).find(Boolean);
  return m ? Number(m[1]) : 1;
}

module.exports = { parsePrice, parsePct, parseDateRange, classifyItem, slugify, parseAllStartDates, reconcileYears, nextPatchVersion, uniqueIds, pageCount };
