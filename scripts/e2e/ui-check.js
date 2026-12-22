#!/usr/bin/env node
/* Browser checks for the app (user journeys, data safety, themes, layout).
 *
 *   node scripts/e2e/ui-check.js [group …]     groups: journeys data themes layout upcoming
 *
 * Needs Playwright with Chromium. Not named *.test.js on purpose, so plain
 * `node --test` keeps working on machines without a browser.
 * Serves this checkout locally and points the patch system at the local
 * manifest.json, so it tests the working tree and never touches real users' data.
 */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const { D } = require('../patch-tools/current-state.js').loadCurrent();
const APP = 'marvel-snap-deck-builder.html';
const K = { col: 'snapdb.collection.v1', decks: 'snapdb.decks.v1', set: 'snapdb.settings.v1' };
const ROUTES = ['dashboard', 'builder', 'collection', 'meta', 'advisor', 'recommend', 'decklib', 'analyze', 'matchups',
  'database', 'upcoming', 'locations', 'shop', 'series', 'variants', 'artists', 'settings'];
const TOTAL = D.CARDS.length;
const OWNED = D.CARDS.filter((c, i) => i % 5 < 3).map(c => c.id);
const DECK = { name: 'เด็คเดิมของฉัน', arch: 'ongoing', ids: D.CARDS.slice(100, 112).map(c => c.id) };
const SEED = { [K.col]: OWNED, [K.decks]: [DECK], [K.set]: { images: true, onlyOwned: false } };

let failed = 0, passed = 0;
const ok = (group, name, cond, extra) => { if (cond) passed++; else failed++; console.log(`${cond ? 'ok  ' : 'FAIL'} [${group}] ${name}${cond || extra === undefined ? '' : ' → ' + JSON.stringify(extra)}`); };

function serve() {
  const types = { '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      let b = fs.readFileSync(f);
      if (f.endsWith(APP)) b = b.toString().split("'https://raw.githubusercontent.com/'+PATCH_REPO+'/'+PATCH_BRANCH+'/").join("'/");
      r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(b);
    }).listen(0, () => res(srv));
  });
}

(async () => {
  const srv = await serve(), URL = `http://localhost:${srv.address().port}/${APP}`;
  const browser = await chromium.launch();
  const errors = [];
  async function open(opts = {}, seed = SEED) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, ...opts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    p.dialogs = []; p.answer = true;
    p.on('dialog', d => { p.dialogs.push(d.message()); return p.answer || d.type() === 'beforeunload' ? d.accept() : d.dismiss(); });
    await p.addInitScript(s => { if (localStorage.__seeded) return; localStorage.__seeded = 1; for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); }, seed);
    await p.goto(URL);
    await ready(p);
    /* first open applies the patches, then redraws the page once: wait for that toast before touching anything */
    await p.waitForFunction(() => /เวอร์ชัน/.test(document.querySelector('#toast').textContent), null, { timeout: 40000 });
    p.go = async r => { await p.evaluate(r => document.querySelector(`#nav [data-go="${r}"]`).click(), r); await p.waitForTimeout(120); };
    p.text = () => p.$eval('#view', e => e.innerText);
    p.store = k => p.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
    return p;
  }
  const ready = p => p.waitForFunction(n => document.querySelector('#ownpill').textContent.includes('/' + n), TOTAL, { timeout: 40000 });
  const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

  const groups = {
    async journeys() {
      const g = 'journeys', p = await open();
      // A
      ok(g, 'A dashboard shows real counts', await p.waitForFunction(([a, b]) => { const v = [...document.querySelectorAll('.statnum')].map(e => +e.textContent); return v[0] === a && v[1] === b; }, [OWNED.length, TOTAL - OWNED.length], { timeout: 5000 }).then(() => true, () => false));
      ok(g, 'A featured deck is from the newest meta block, not a beginner deck', !/Pool 3/.test(await p.$eval('.feat', e => e.innerText)));
      await p.click('#view [data-go="collection"]');
      ok(g, 'A dashboard → collection', (await p.$eval('h1', e => e.textContent)) === 'การ์ดของฉัน');
      ok(g, 'collection: cost filter default is "all", not "0"', (await p.$eval('#fcost', e => e.selectedOptions[0].text)) === 'ทุกค่าใช้จ่าย');
      await p.selectOption('#fcost', '3'); await p.selectOption('#fpower', '10-99'); await p.selectOption('#fown', 'n');
      const want = D.CARDS.filter(c => c.c === 3 && c.p >= 10 && !OWNED.includes(c.id)).length;
      const got = async () => (await p.$eval('#cards', e => e.innerText)).match(/แสดง (\d+)|ไม่พบ/);
      ok(g, `collection: cost+power+missing filters = ${want}`, want ? +(await got())[1] === want : /ไม่พบ/.test((await got())[0]), await got());
      await p.click('[data-ui="fclear"]'); ok(g, 'clear filters shows all cards', +(await got())[1] === TOTAL);
      const first = await p.$eval('#cards [data-card]', e => ({ id: e.dataset.card, own: e.classList.contains('own') }));
      await p.click('#cards [data-card]');
      const col = await p.store(K.col); ok(g, 'collection: tap toggles ownership and saves', col.includes(first.id) !== first.own);
      await p.click('#cards [data-card]');
      await p.click('#cards .cinfo'); ok(g, 'collection: detail dialog opens, focus moves in', await p.$eval('#ov', e => e.classList.contains('on') && e.contains(document.activeElement)));
      await p.keyboard.press('Shift+Tab'); ok(g, 'dialog keeps keyboard focus inside', await p.$eval('#ov', e => e.contains(document.activeElement)));
      await p.keyboard.press('Escape'); ok(g, 'Esc closes the dialog and returns focus', await p.evaluate(() => !document.querySelector('#ov').classList.contains('on') && document.activeElement.className === 'cinfo'));
      // B
      await p.go('builder');
      const n = D.CARDS.find(c => c.n === 'Iron Man').n;
      await p.fill('#fq', n); await p.waitForTimeout(400);
      await p.click('#cards [data-card="IronMan"]');
      ok(g, 'B search → add to deck', await p.$('#bdeck [data-card="IronMan"]') && (await p.$eval('.dnum', e => e.innerText)).startsWith('1'));
      ok(g, 'B search text survives adding a card', (await p.inputValue('#fq')) === n);
      await p.click('#bdeck [data-card="IronMan"]');
      ok(g, 'B remove from deck', !(await p.$('#bdeck [data-card="IronMan"]')));
      await p.fill('#fq', ''); await p.waitForTimeout(400);
      const ids = await p.$$eval('#cards [data-card]', a => a.slice(0, 13).map(e => e.dataset.card));
      for (const id of ids) await p.evaluate(id => document.querySelector(`#cards [data-card="${id}"]`).click(), id);
      ok(g, 'deck is capped at 12, no duplicates', (await p.$$eval('#bdeck [data-card]', a => new Set(a.map(e => e.dataset.card)).size)) === 12 && (await p.$$('#bdeck [data-card]')).length === 12);
      ok(g, 'curve bars are proportional', await p.$$eval('.curve div', a => { const x = a.map(d => ({ h: d.querySelector('b').offsetHeight, v: +d.lastElementChild.textContent })), m = x.reduce((s, y) => y.v > s.v ? y : s); return x.every(y => Math.abs(y.h - (y.v / m.v * 84 + 3)) <= 2); }));
      // C
      await p.fill('#dname', 'ทดสอบเปลี่ยนชื่อ'); ok(g, 'C unsaved state is shown', /ยังไม่บันทึก/.test(await p.$eval('#dstate', e => e.textContent)));
      p.answer = false; await p.evaluate(() => document.querySelector('[data-loaddeck="0"]').click());
      ok(g, 'C opening another deck over unsaved work asks first', p.dialogs.some(d => /ยังไม่ได้บันทึก/.test(d)) && (await p.inputValue('#dname')) === 'ทดสอบเปลี่ยนชื่อ'); p.answer = true;
      await p.click('[data-savedeck]'); await p.reload(); await ready(p); await p.go('builder');
      let decks = await p.store(K.decks);
      ok(g, 'C save → reload keeps the deck, old deck untouched', decks.length === 2 && decks[1].name === 'ทดสอบเปลี่ยนชื่อ' && decks[1].ids.length === 12 && JSON.stringify(decks[0]) === JSON.stringify(DECK));
      await p.click('[data-loaddeck="1"]'); await p.fill('#dname', 'ชื่อใหม่'); await p.click('[data-ui="updatedeck"]');
      decks = await p.store(K.decks); ok(g, 'C edit a saved deck updates it instead of adding a copy', decks.length === 2 && decks[1].name === 'ชื่อใหม่');
      await p.click('[data-deldeck="1"]'); ok(g, 'delete asks for confirmation, removes only that deck', p.dialogs.some(d => /ลบเด็ค/.test(d)) && JSON.stringify(await p.store(K.decks)) === JSON.stringify([DECK]));
      // decks without an archetype used to crash the builder and analyze pages
      await p.go('decklib'); const noArch = D.META.find(m => !D.ARCHETYPES.some(a => a.id === m.arch));
      await p.fill('#dfq', noArch.name); await p.waitForTimeout(400); await p.click(`[data-loadmeta="${noArch.id}"]`);
      const t1 = await p.text(); await p.go('analyze'); const t2 = await p.text();
      ok(g, 'meta deck with no archetype opens in builder and analyze', !/เกิดข้อผิดพลาด/.test(t1 + t2) && t2.includes(noArch.name));
      // E
      await p.go('advisor'); await p.fill('#advq', 'เด็คแรงที่สุดตอนนี้'); await p.press('#advq', 'Enter'); await p.waitForTimeout(150);
      ok(g, 'E question → answer in thread', (await p.$$('.msg')).length === 1 && /Win Rate/.test(await p.$eval('.msg .a', e => e.innerText)));
      ok(g, 'E "strongest now" answers from the current week', !/\(\d+ [ก-๙.]+\)/.test(await p.$eval('.msg .a', e => e.innerText)));
      await p.fill('#advq', '<img src=x onerror=alert(1)>'); await p.press('#advq', 'Enter'); await p.waitForTimeout(150);
      ok(g, 'E question text is escaped', (await p.$$('.msg .u img')).length === 0);
      // global search, export
      await p.fill('#gs', 'Hulk'); await p.waitForTimeout(500); ok(g, 'global search finds cards', /ผลการค้นหา/.test(await p.text()) && (await p.$$('#view [data-card]')).length > 0);
      await p.go('decklib'); await p.click('[data-exportmeta]'); const code = await p.$eval('#dcode', e => e.textContent);
      ok(g, 'export gives a 12-card in-game code', JSON.parse(Buffer.from(code, 'base64').toString()).Cards.length === 12); await p.keyboard.press('Escape');
      await p.go('settings'); await p.fill('#impdeck', code); await p.click('[data-importdeck]'); ok(g, 'import deck code opens it in the builder', (await p.$$('#bdeck [data-card]')).length === 12);
      await p.go('shop'); const cards = await p.$$eval('#view .card', a => a.map(e => e.innerText)); ok(g, 'shop: same-named bundles can be told apart', cards.length > 0 && new Set(cards).size === cards.length && !cards.some(t => /undefined|NaN/.test(t)));
      // F
      const m = await open(PHONE);
      await m.tap('#bnav [data-go="builder"]'); await m.tap('#cards [data-card]');
      ok(g, 'F phone: bottom nav → builder → add card', (await m.$eval('#btabs', e => e.innerText)).includes('1/12'));
      await m.tap('[data-ui="btab"][data-v="deck"]'); ok(g, 'F phone: deck tab shows the card', await m.$eval('#bdeck [data-card]', e => !!e.offsetParent));
      await m.tap('[data-ui="btab"][data-v="stat"]'); ok(g, 'F phone: analysis tab', await m.$eval('#bstat', e => !!e.offsetParent));
      await m.tap('#burger'); await m.waitForTimeout(300); ok(g, 'F phone: menu opens', await m.$eval('#sb', e => e.classList.contains('on')));
      await m.touchscreen.tap(380, 400); await m.waitForTimeout(300); ok(g, 'F phone: tap outside closes menu', !(await m.$eval('#sb', e => e.classList.contains('on'))));
      await m.go('collection'); await m.tap('[data-ui="ftoggle"]'); ok(g, 'F phone: filters open on demand', await m.$eval('.fpanel', e => !!e.offsetParent));
    },
    async data() {
      const g = 'data', p = await open(), before = await p.store(K.decks);
      for (const r of ROUTES) await p.go(r);
      ok(g, 'visiting every page leaves collection, decks and settings unchanged',
        JSON.stringify([...await p.store(K.col)].sort()) === JSON.stringify([...OWNED].sort()) && JSON.stringify(await p.store(K.decks)) === JSON.stringify(before) && JSON.stringify(await p.store(K.set)) === JSON.stringify(SEED[K.set]));
      const keys = await p.evaluate(() => Object.keys(localStorage).filter(k => k !== '__seeded').sort());
      ok(g, 'no new or renamed storage keys', keys.every(k => k.startsWith('snapdb.')) && Object.values(K).every(k => keys.includes(k)) && keys.length === 3, keys);
      /* cards newer than the HTML's embedded data used to be dropped on load, then erased by the next save */
      await p.reload(); await ready(p); await p.go('collection'); await p.click('#cards [data-card]'); await p.click('#cards [data-card]');
      ok(g, 'reload + toggling a card keeps every owned card, including ones newer than the baseline', JSON.stringify([...await p.store(K.col)].sort()) === JSON.stringify([...OWNED].sort()), (await p.store(K.col)).length);
      ok(g, 'patches auto-applied on first open', (await p.evaluate(() => { document.querySelector('#nav [data-go="settings"]').click(); return document.querySelector('#view').innerText; })).includes(D.PATCH.dataVersion));
      await p.click('[data-xfer="make"]'); await p.waitForSelector('#xfercode'); const code = await p.inputValue('#xfercode');
      const q = await open(PHONE, {}); await q.go('settings'); await q.fill('#xferin', code); await q.tap('[data-xfer="read"]'); await q.waitForSelector('[data-xfer="replace"]'); await q.tap('[data-xfer="replace"]');
      ok(g, 'transfer code moves collection and decks to another device', (await q.store(K.col)).length === OWNED.length && JSON.stringify(await q.store(K.decks)) === JSON.stringify([DECK]));
      await q.go('dashboard'); ok(g, 'empty collection dashboard renders for a new user', !/เกิดข้อผิดพลาด/.test(await (await open({}, {})).text()));
      await p.evaluate(() => { document.querySelector('[data-rollbackpatch]').click(); }); await p.waitForTimeout(900);
      ok(g, 'patch rollback still works', /ย้อนกลับสำเร็จ/.test(await p.text()));
      ok(g, 'rollback keeps the stored collection complete', (await p.store(K.col)).length === OWNED.length);
    },
    async themes() {
      const g = 'themes';
      const theme = p => p.evaluate(() => document.documentElement.dataset.theme);
      const d = await open({ colorScheme: 'dark' }); ok(g, 'no preference + dark system → dark', (await theme(d)) === 'dark');
      const l = await open({ colorScheme: 'light' }); ok(g, 'no preference + light system → light', (await theme(l)) === 'light');
      await l.click('#themebtn'); ok(g, 'D switch light → dark', (await theme(l)) === 'dark');
      await l.addInitScript(() => { new MutationObserver((_, o) => { if (document.body) { window.__first = document.documentElement.dataset.theme; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
      await l.reload(); await ready(l);
      ok(g, 'D dark survives reload, set before first paint', (await theme(l)) === 'dark' && (await l.evaluate(() => window.__first)) === 'dark');
      ok(g, 'theme stored inside the existing settings key', (s => s.theme === 'dark' && s.images === true)(await l.store(K.set)));
      await l.go('settings'); await l.click('[data-ui="settheme"][data-v="system"]'); ok(g, 'settings: back to system', (await theme(l)) === 'light' && !('theme' in await l.store(K.set)));
      // contrast of every visible text node against its real background, both themes
      await Promise.all(['light', 'dark'].map(async cs => {
        const p = await open({ colorScheme: cs, reducedMotion: 'reduce' }); let bad = [];
        await p.go('decklib'); await p.evaluate(() => document.querySelector('[data-loadmeta]').click());
        for (const r of ROUTES) { await p.go(r); if (r === 'advisor') { await p.fill('#advq', 'Destroy'); await p.press('#advq', 'Enter'); await p.waitForTimeout(100); }
          bad.push(...await p.evaluate(r => {
            const P = s => { const m = s.match(/[\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; }, L = c => { const v = c.slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
            const out = {};
            for (const e of document.querySelectorAll('body *')) {
              if (!e.offsetParent || e.closest('.art,[hidden],.toast,option') || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
              const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || e.closest('[disabled]')) continue;
              let b = e, bg = [0, 0, 0, 0]; while (b && bg[3] < .9) { bg = P(getComputedStyle(b).backgroundColor); b = b.parentElement; }
              const a = L(P(cs.color)), z = L(bg), c = (Math.max(a, z) + .05) / (Math.min(a, z) + .05), fs = parseFloat(cs.fontSize);
              if (c < 4.5) out[`${r} ${e.className || e.tagName} ${c.toFixed(2)}`] = 1; if (fs < 12) out[`${r} ${e.className || e.tagName} ${fs}px`] = 1;
            } return Object.keys(out).slice(0, 6); }, r)); }
        ok(g, `${cs}: all text ≥ 4.5:1 contrast and ≥ 12px on ${ROUTES.length} pages`, !bad.length, bad.slice(0, 12));
      }));
    },
    async layout() {
      const g = 'layout';
      await Promise.all([[360, 740], [390, 844], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]].map(async ([width, height]) => {
        const p = await open({ viewport: { width, height }, isMobile: width < 800, hasTouch: width < 800, reducedMotion: 'reduce' }), bad = [];
        await p.go('decklib'); await p.evaluate(() => document.querySelector('[data-loadmeta]').click());
        for (const r of [...ROUTES, 'arch', 'dialog']) {
          if (r === 'arch') { await p.go('matchups'); await p.evaluate(() => document.querySelector('#view [data-arch]').click()); }
          else if (r === 'dialog') { await p.go('collection'); await p.evaluate(() => document.querySelector('#cards .cinfo').click()); }
          else await p.go(r);
          await p.waitForTimeout(60);
          bad.push(...await p.evaluate(([r, touch]) => {
            const o = [], w = document.documentElement.clientWidth; if (document.documentElement.scrollWidth > w) o.push(r + ' page overflows ' + (document.documentElement.scrollWidth - w));
            if (/เกิดข้อผิดพลาด/.test(document.querySelector('#view').innerText)) o.push(r + ' render error');
            if (r === 'dialog') { const b = document.querySelector('#md').getBoundingClientRect(); if (b.left < 0 || b.right > w || b.bottom > innerHeight + 1 || b.top < 0) o.push('dialog clipped'); }
            if (touch) for (const e of document.querySelectorAll('.btn,.chip,.iconbtn,select,.nav button,.bnav button,.cinfo')) if (e.offsetParent) { const h = e.getBoundingClientRect(); if (h.height < 39.5 || h.width < 39.5) { o.push(`${r} small target ${e.className} ${Math.round(h.width)}x${Math.round(h.height)}`); break; } }
            return o; }, [r, width < 800]));
        }
        ok(g, `${width}px: no overflow, render error, clipped dialog or small touch target on ${ROUTES.length + 2} views`, !bad.length, bad.slice(0, 8));
        if (width === 390) { await p.keyboard.press('Escape'); await p.go('decklib'); const n = await p.$$eval('[data-exportmeta]', a => a.length); await p.click('[data-ui="more"]'); ok(g, 'deck library loads 20 at a time', n === 20 && (await p.$$('[data-exportmeta]')).length === 40);
          await p.go('locations'); ok(g, 'locations load 24 at a time', (await p.$$('#view [data-loc]')).length === 24); }
      }));
      const k = await open(); await k.keyboard.press('Tab'); ok(g, 'keyboard focus is visible', await k.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
    },
    async upcoming() {
      const g = 'upcoming', it = D.PATCH.upcoming.find(u => u[3] && u[3].date && u[3].src === 's5'), iso = it[3].date;
      const at = async (when, tz) => { const p = await open({ timezoneId: tz }); await p.clock.setFixedTime(new Date(when)); await p.go('upcoming');
        return p.evaluate(n => document.querySelector(`[data-upc="${CSS.escape(n)}"]`).closest('[data-upgroup]').querySelector('h2').innerText, it[0]); };
      const day = new Date(iso + 'T00:00:00Z'), next = new Date(+day + 864e5).getUTCDate();
      /* the game resets at 19:00 UTC, so a Thai player gets the card at 02:00 the next day */
      const [a, b, c, d] = await Promise.all([at(iso + 'T06:00:00Z', 'Asia/Bangkok'), at(iso + 'T18:00:00Z', 'Asia/Bangkok'), at(iso + 'T19:01:00Z', 'Asia/Bangkok'), at(iso + 'T06:00:00Z', 'UTC')]);
      ok(g, 'Thai time: shown on the next calendar day at 02:00, tomorrow while still the release date', a.includes(` ${next} `) && a.includes('02:00') && a.includes('อีก 1 วัน'), a);
      ok(g, 'Thai time after midnight: today', b.includes('วันนี้'), b);
      ok(g, 'after 19:00 UTC: due', c.includes('ถึงกำหนดแล้ว'), c);
      ok(g, 'UTC device: same day 19:00', d.includes('19:00') && d.includes('วันนี้'), d);
      const p = await open(PHONE); await p.go('upcoming');
      const s5 = D.PATCH.upcoming.filter(u => u[3] && u[3].src === 's5').slice(0, 2).map(u => u[0]), season = D.PATCH.upcoming.find(u => u[3] && u[3].src === 'season')[0];
      for (const n of [...s5, season]) await p.evaluate(n => document.querySelector(`[data-ui="wish"][data-v="${CSS.escape(n)}"]`).click(), n);
      const plan = () => p.$eval('#wishplan', e => e.innerText);
      ok(g, 'plan adds up tokens and gold', /10,000/.test(await plan()) && /900/.test(await plan()), await plan());
      await p.fill('#wtokens', '6000'); await p.press('#wtokens', 'Enter'); await p.waitForTimeout(100);
      ok(g, 'plan shows the shortfall for the second card only', /พอแล้ว/.test(await plan()) && /ขาดอีก 4,000/.test(await plan()), await plan());
      await p.reload(); await ready(p); await p.evaluate(() => document.querySelector('#nav [data-go="upcoming"]').click());
      ok(g, 'plan survives reload', /10,000/.test(await plan()) && (await p.inputValue('#wtokens')) === '6000');
      await p.evaluate(n => document.querySelector(`[data-ui="wish"][data-v="${CSS.escape(n)}"]`).click(), s5[0]); ok(g, 'tapping the star again removes the card', /5,000/.test(await plan()) && !/10,000/.test(await plan()));
    },
  };
  const pick = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(groups);
  await Promise.all(pick.map(n => groups[n]().catch(e => ok(n, 'group crashed', false, e.message.split('\n').slice(0, 3).join(' ')))));
  ok('all', 'no page or console errors', !errors.length, [...new Set(errors)].slice(0, 5));
  await browser.close(); srv.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
