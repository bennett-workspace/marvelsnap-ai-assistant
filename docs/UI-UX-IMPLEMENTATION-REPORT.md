# UI/UX redesign — implementation report (2026-12-22)

Build `2026.12.22.1`. In review; not deployed until merged to `main`.

![Dashboard](ui-redesign/desktop-dashboard-light.jpg)
![Builder, light](ui-redesign/desktop-builder-light.jpg)
![Builder, dark](ui-redesign/desktop-builder-dark.jpg)
![Phone](ui-redesign/phone.jpg)

## Changes
- **Whole app:** token-based light and dark themes, grouped sidebar, phone bottom bar, line icons, new type. The animated starfield is gone.
- **Dashboard:** real collection numbers, series progress, computed next steps, this week's top deck, recent saved decks.
- **Builder:** card picker, deck and analysis side by side; tabs on phones. Tapping a card adds it without redrawing the picker. Saved decks can be updated in place. Unsaved changes are shown, and replacing them asks first.
- **Collection:** stats, power filter, clear filters, collapsed filters on phones, a detail button on every card.
- **Assistant:** question-and-answer thread with suggested questions. The logic is the same local keyword search, and the page says it is not AI.
- **Meta:** this week's decks only, with full card art. Older decks stay in the library.
- **Long pages:** library 20 decks at a time, locations 24.
- **Accessibility:** visible focus, focus kept inside dialogs and returned, labels on controls.

## Bugs fixed
All six in the [audit](UI-UX-REDESIGN-AUDIT.md), including the collection data loss. Cards already erased by the old build cannot be recovered; syncing again restores them.

## Behaviour changes
- New confirmations: deleting a deck, clearing the current deck, removing all shown cards, marking every card owned, replacing unsaved work, and leaving the page with unsaved work.
- On phones the count and sync button left the header. Sync is in Settings, the count on the dashboard and collection.
- Storage keys and formats are unchanged. The only addition is an optional `theme` inside the settings object.

## Files
- Modified: `marvel-snap-deck-builder.html`, `app-version.json`, `app.webmanifest`, the repo map, and data-line references in two skill files.
- New: `scripts/e2e/ui-check.js`, `docs/UI-UX-*.md`, `docs/ui-redesign/`.

## Tests
| Check | Result |
|---|---|
| `node scripts/e2e/ui-check.js` (journeys A–F, data safety, themes, layout) | 59 passed, 0 failed |
| `node --test` | 86 passed, 0 failed |
| JS syntax, `verify-manifest.js`, repo map | pass |

The browser suite covers 360, 390, 768, 1024, 1366 and 1920px on 19 views each (overflow, render errors, clipped dialogs, touch targets) and text contrast on 17 pages in both themes.

**Not tested:** real Safari or iPhone hardware (Chromium emulation only), the game-file sync and browser extension on a real PC, and screen readers. There is no build or linter to run, and no AI service to test.

## Limitations
- The file is still about 1.6 MB because the baseline data is embedded.
- Shop data is from 3 December and shows its own age warning.
- Matchup tables scroll sideways inside their panel on small screens.
