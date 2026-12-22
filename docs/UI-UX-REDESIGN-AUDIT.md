# UI/UX redesign — audit (2026-12-22)

State audited: `main` at `2bea5e4`, clean tree, app build `2026.12.21.3`.

## Architecture
- One static file, `marvel-snap-deck-builder.html`: CSS, vanilla JS and a 1.38 MB embedded data blob. No framework, build step, backend or linter. GitHub Pages serves it from `main`.
- `V.<route>()` returns an HTML string and `render()` replaces `#view`. One delegated click listener reads `data-*`. There are 17 routes plus the archetype guide.
- Data = embedded baseline + JSON patches fetched from GitHub, SHA-256 checked, applied in the browser and stored in IndexedDB `snapdb_patch`.

## Storage (must not change)
| Where | Holds |
|---|---|
| `snapdb.collection.v1`, `snapdb.decks.v1`, `snapdb.settings.v1` | owned card ids, saved decks, settings |
| `snapdb.collection.syncedAt.v1`, `snapdb.collection.level.v1` | last sync, collection level |
| `snapdb.highlight.dismissed.<version>` | dismissed news bar |
| IndexedDB `snapdb_patch`, `snapdb_files` | patched data and history, game-file handle |

## Features to preserve
Collection toggle, game-file and extension sync, list import/export, device transfer code, deck build/save/load/delete, deck code import/export, recommendations, archetype guides, analysis, matchups, location analysis, meta, library, database, upcoming, shop, series, variants, artists, global search, patch update/rollback, image toggle.

**There is no AI integration.** The assistant matches keywords against local data, with no provider, endpoint or key. The redesign must not imply otherwise.

## UX problems found
- Phone: five rows of filters before the first card; Locations was about 160 screens long and the library about 104; 17 menu items in one flat list.
- Contrast of the third text colour was 3.5:1, and roughly half the text on many pages was under 12px.
- Builder: tapping a card opened a dialog although the page said it adds the card. Every change redrew the page and lost scroll position. Opening another deck discarded unsaved work silently.
- No light theme, a constant animated starfield, emoji as icons.
- Dialogs did not take, hold or return keyboard focus.

## Existing bugs confirmed by running the old build
1. **Data loss:** owned ids were filtered against the embedded baseline before patches loaded, so cards newer than August 2026 were dropped, and the next save erased them (315 stored, 293 kept).
2. Opening a meta deck that has no archetype crashed the builder and analyze pages.
3. The cost filter displayed "ค่า 0" while showing every card.
4. The dashboard's "this week's meta" listed beginner decks. The meta page mixed in months of archived decks, and "strongest deck now" could answer with August decks.
5. Energy-curve bars were not proportional.
6. Variant and artist tiles were greyed out as if unowned.

## Risks and strategy
- Risks: the 1.38 MB data line, inline styles using old token names, storage compatibility, the extension's `postMessage` contract.
- Strategy: replace the stylesheet with tokens, keep old variable names as aliases, keep every route, data attribute and storage key, change views one at a time, and check the real page in a browser.
