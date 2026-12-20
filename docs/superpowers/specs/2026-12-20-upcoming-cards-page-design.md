# Upcoming cards page — design (short)

Approved in chat 2026-12-20.

## Intent

The user wants to see which cards are coming, when each one lands, and how
to get it, so they can save Tokens and Gold for the cards they want. Today
the list sits at the bottom of the meta page, is not sorted by date, and
never says how to get a card.

## Goals

- A new nav page, **📅 การ์ดที่กำลังจะมา**.
  - Entries are grouped by release date, oldest first, and each group
    shows a countdown ("อีก N วัน").
  - Each card shows its cost and power, a coloured source badge (Series 5,
    Series 4, Season Pass, Event Pass) and its ability text.
  - Each card has one line, "🎟 วิธีได้", that explains how to get it.
- One box at the top of the page explains each source once.
- The dashboard chip "กำลังจะมา N ใบ" opens this page.
- The meta page keeps only a short link to this page. The full list is no
  longer duplicated there.

## Non-goals

- No notifications or reminders.
- No price tracking. The prices are the ones current when the data was
  checked.
- No changes to the shop page.

## Anti-goals

- Never invent how a card is obtained. Where the source says
  "Event Pass" but not which event or at what level, the page says so
  ("ยังไม่ยืนยันเลเวล"). It must not guess.

## Constraints

- Data comes from patches; the HTML baseline stays stale (repo
  conventions).
- Older app copies and `freshness.js` read `upcoming[i][1]` as
  `"c/p · Source — D <Thai month> YYYY"`. That format must keep working.
- Prices change over time, so the acquisition text lives in data, not in
  code.

## Approaches

1. **Structured data in a patch plus a new page (picked).** Patch v020
   appends a 4th element `{date, src, note?}` to every `upcoming` entry and
   adds `PATCH.acquire`, the how-to-get text keyed by source. The app
   reads both. If a 4th element or `PATCH.acquire` is missing, the app
   falls back to parsing `u[1]` and to built-in generic text.
2. Parse the existing strings only. This needs no patch, but Series 5
   entries carry no source text today, so the page could not say how to
   get those cards. Rejected.
3. Hard-code how-to-get text in the HTML. Every price change would then
   need an app release. Rejected.

## Data (v020)

- `upcoming[i] = [name, "c/p · Source — D ม.ค. YYYY", text, {date:"YYYY-MM-DD", src:"s5"|"s4"|"season"|"event", note?:string}]`
- `PATCH.acquire = {s5:{label, how}, s4:{…}, season:{…}, event:{…}, checkedAt, source}`
- Values come from the marvelsnapzone Card Shop page and the Season Passes
  page, checked 2026-12-20:
  - New Series 5: 5,000 Tokens in the Token Shop new-card slot. The slot
    rotates Tuesday 19:00 UTC. After it rotates out, the card costs 4,000
    Tokens in the Old Series 5 slot.
  - New Series 4: 2,500 Tokens in the new-card slot. After that, 2,000
    Tokens.
  - Season Pass: the Premium Season Pass, 900 Gold, 50 levels.
  - Event Pass: a reward in a limited-time mode's Event Pass. The level and
    the mode are not confirmed unless `note` says so.

## Addendum (user, 2026-12-20): show every card

The user asked for every card. marvelsnapzone lists 19 dated cards through
23 Feb 2027, all already in v019. It lists 26 more under placeholder
dates: 1 Oct 2027, 1 Nov 2027, and 1 and 4 Jan 2028.

- 4 of those have real stats and text: Lady Sif Mech of Asgard, Brand of
  Shou-Lao, Dragon Breath and Dragon Man. They go in `upcoming` with
  `date: null`. Their `u[1]` carries no Thai date, so `freshness` reports
  them as `unknown`. The page shows them in a final group, "ยังไม่ประกาศวัน".
- 22 are names only (0/0, no text). They go in `PATCH.upcomingNames` as
  `[[name, src], …]`, so they do not flood `freshness`. The page lists
  them in one compact block labelled as names found in game data, with
  no stats, no text and no date. This is DATAMINED-grade data (CONVENTIONS
  §3) and the page says so.

## Left to the builder

- Badge colours from the existing palette.
- The countdown uses the device's local date against the release date.
  Releases go live at 00:00 UTC, so the page shows "วันนี้" on the
  release date.
- Where the nav item sits: right after เมตาปัจจุบัน.
