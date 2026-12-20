# Upcoming Cards Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 📅 การ์ดที่กำลังจะมา page that lists every upcoming card by
release date, with its source and how to get it, backed by a v020 data
patch.

**Architecture:**
- Patch v020 restructures `PATCH.upcoming`: every entry gets a 4th element,
  `{date, src, note?}`.
- It also adds `PATCH.acquire` (how-to-get text per source) and
  `PATCH.upcomingNames` (the cards known by name only).
- The single-file app gains route `upcoming` and a view `V.upcoming`. The
  view reads the structured fields, and falls back to parsing `u[1]` when
  they are missing.

**Tech Stack:** Vanilla JS in `marvel-snap-deck-builder.html`, Node scripts
for the patch, Playwright for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-20-upcoming-cards-page-design.md`

## Global Constraints

- `upcoming[i][1]` stays in the form `"c/p · <Source> — D <Thai month> YYYY"`.
  `freshness.js` and older app copies parse it.
- Never invent how a card is obtained. Where `note` is missing on an Event
  Pass entry, show "ยังไม่ยืนยันเลเวล".
- Acquisition values are as checked on 2026-12-20 on marvelsnapzone /packs/
  and /season-passes/:
  - New Series 5: 5,000 Tokens. After rotation: 4,000.
  - New Series 4: 2,500 Tokens. After rotation: 2,000.
  - The slot rotates Tuesday 19:00 UTC.
  - Premium Season Pass: 900 Gold, 50 levels.
- Patch rules follow `docs/PATCH_UPDATE_PLAYBOOK.md`:
  - number the patch from the manifest and never overwrite one
  - use the exact SHA-256 the build printed
  - `node verify-manifest.js` must print ALL CHECKS PASSED
- Nav order: the new item goes right after `meta`.

## Review Focus

1. **A user on v019 data** (patch not yet applied). The page must still
   render from `u[1]` alone, with no 4th element and no `PATCH.acquire`.
   Test: the Task 2 browser check, before the update.
2. **An entry dated today.** It shows "วันนี้", not "อีก 0 วัน" or a
   negative number. Test: a Task 2 unit of `daysUntil`.
3. **An entry whose date has passed but that is still listed.** It shows
   "ถึงกำหนดแล้ว — รอยืนยัน", not a negative count. Test: `daysUntil`.
4. **Names with `&`, apostrophes and commas** (`M'Baku & The Thing`,
   `Laufey, Frost Giant`). Everything goes through `esc()`. Test: the
   browser check finds `M'Baku & The Thing Doomsday` in the rendered text.
5. **Old baseline data** (no `upcoming` at all). The page shows an empty
   state, not an error. Test: the browser check on a fresh boot, before
   the update. Baseline `P.upcoming` is checked first.

---

### Task 1: Data patch v020

**Files:**
- Create: `patches/2026.08.16.020.json`, produced by the scratch build
  script `build_v020.js`
- Modify: `manifest.json`

**Interfaces:**
- Produces:
  - `PATCH.upcoming[i] = [name, info, text, {date: 'YYYY-MM-DD'|null, src: 's5'|'s4'|'season'|'event', note?: string}]`
  - `PATCH.acquire = {s5:{label,how}, s4:{label,how}, season:{label,how}, event:{label,how}, checkedAt:'2026-12-20', source:[url,…]}`
  - `PATCH.upcomingNames = [[name, src], …]`
- The 19 dated entries keep their order, sorted by date. Series 5
  entries' `u[1]` gains `· Series 5` (for example
  `"2/3 · Series 5 — 22 ธ.ค. 2026"`).
- 4 undated entries go last: Lady Sif Mech of Asgard 5/13 s4, Brand of
  Shou-Lao 1/0 s4, Dragon Breath 4/0 s4, Dragon Man 4/6 s4, each with
  `date:null` and `u[1]` of the form `"5/13 · Series 4 — ยังไม่ประกาศวัน"`.
- 22 names go in `upcomingNames`, with src as listed on the marvelsnapzone
  upcoming page:
  - s5: Clint Barton Ronin, Elektra the Shadow, Kwannon, Ogun, Scarlet
    Samurai, Shin Harada Silver Samurai, Spiral, Azazel, Chthon, Daimon
    Hellstrom, Dark Bargain, Lilith, Marduk Kurios, Satana, Satannish
  - s4: Bug, Celestial Empowerment, Dance of Shadows, Foggy Nelson,
    Garrison Kane, Kirigi the Undying, Lady Samurai

- [ ] **Step 1: Write the assertions** in scratch `verify_v020.js`, using
  `loadAt('020')`:
  - 23 upcoming entries
  - every entry has a 4th element whose `src` is in the allowed set
  - every dated `date` equals `parseThaiDate(u[1])`
  - the dates are non-decreasing, with the nulls last
  - `upcomingNames.length === 22`
  - `acquire.s5.how` contains `5,000`, and `acquire.season.how`
    contains `900`
  - no `upcoming` or `upcomingNames` name exists in `CARDS`
  - `CARDS`, `META`, `LOCATIONS` and `SHOP` are deep-equal to v019
- [ ] **Step 2: Run it.** Expected: it fails with "unknown version 020".
- [ ] **Step 3: Build the patch.**
  - Use one `replace /PATCH/upcoming`, `add /PATCH/acquire`,
    `add /PATCH/upcomingNames` and `replace /PATCH/dataVersion`.
  - The build prints the sha256.
  - Add the manifest entry with that sha.
- [ ] **Step 4: Run the checks.** `git add -A && node verify-manifest.js`,
  then `node verify_v020.js`, then `node --test`. Expected: ALL CHECKS
  PASSED, all OK, and 85+/85+.
- [ ] **Step 5: Commit** the patch and the manifest.

### Task 2: The upcoming page in the app

**Files:**
- Modify: `marvel-snap-deck-builder.html`:
  - `NAV`
  - a new `V.upcoming`
  - helper functions
  - the dashboard chip `go:'meta'`, which becomes `go:'upcoming'`
  - the upcoming section of `V.meta`, which shrinks to a link card
- Modify: `.claude/skills/repository-knowledge/repo-map.md`: the routes
  table, the Facts block (`--facts`) and the line references if line 337
  moves.

**Interfaces:**
- Consumes: Task 1's fields.
- Produces: route `upcoming`, plus these helpers:
  - `upcomingItems()`, which returns `[{name, cp, src, date, note, text}]`
    sorted with the nulls last. It reads `u[3]` and falls back to
    `parseUpcomingInfo(u[1])`.
  - `parseUpcomingInfo(info)`, which returns `{cp, src, date}`. `src`
    comes from the words Series 5, Series 4, Season Pass and Event Pass;
    it is `null` when unknown. `date` is an ISO string or `null`.
  - `daysUntil(iso)`, which returns an integer from the device's local
    date.
  - `acquireText(src, note)`, which uses `P.acquire` and falls back to
    built-in generic Thai text with the same values as Global Constraints.

- [ ] **Step 1: Write the browser check** in scratch `upcoming_test.js`.
  - Serve the repo under `/marvelsnap-ai-assistant/` with a test copy that
    points the patch base at localhost.
  - Fresh boot: the page renders, with no errors and no
    "เกิดข้อผิดพลาด", and shows its empty state or baseline items.
  - Update to 020, open 📅. Expect:
    - 19 dated cards plus 4 under "ยังไม่ประกาศวัน"
    - 22 names
    - the text `M'Baku & The Thing Doomsday`
    - Thor Doomsday shows the Season Pass badge and `900`
    - Ant Man Doomsday shows "ยังไม่ยืนยันเลเวล"
    - the dashboard chip leads to `upcoming`
    - all routes render
  - Also evaluate these in the page:
    - `daysUntil(today)` is 0, and it renders as "วันนี้"
    - a past date renders as "ถึงกำหนดแล้ว — รอยืนยัน"
- [ ] **Step 2: Run it.** Expected: it fails with no 📅 nav button.
- [ ] **Step 3: Implement** the helpers and `V.upcoming`.
  - Layout: date-group headings with the countdown, then a `grid g2` of
    cards. Each card shows its name, `c/p`, a source badge, its text and a
    "🎟 วิธีได้" line.
  - A top box lists each source's `label` and `how`.
  - Then the "ยังไม่ประกาศวัน" group, then the names block.
  - Badge colours come from existing vars:
    - s5: `--gold`
    - s4: `--cy`
    - season: `--grn`
    - event: `--mg`
  - Add the nav entry `['upcoming','📅','การ์ดที่กำลังจะมา']` after
    `meta`, point the chip at it, and replace the meta-page list with a
    link card.
- [ ] **Step 4: Run the checks.** Run the browser check, `node --test`,
  then `node scripts/repo-tools/check-repo-map.js --facts`, update the
  map, and rerun the check. Expected: all pass, and the map check prints
  PASS.
- [ ] **Step 5: Commit, push and open the PR to main.**
