# Design system — Deck Builder Studio

Soft luxury: pastel lavender on white. Card art is the only loud thing on the page. All tokens live at the top of the `<style>` block in `marvel-snap-deck-builder.html`; components never use raw colours.

## Colour
| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` / `--bg-2` | `#FFFFFF` / `#F8F6FC` | `#17141E` | page |
| `--surface` | `#FFFFFF` | `#211C2B` | cards, sidebar, dialogs |
| `--surface-2` | `#F2ECF9` | `#2D253A` | tinted panels, active nav |
| `--accent-soft` | `#D9C7F2` | `#4A3C61` | focus halo |
| `--accent` | `#B69AD9` | `#A98ACF` | bars, chart, dark primary button |
| `--accent-strong` | `#8062A8` | `#CBB5EA` | light primary button, selection |
| `--accent-text` | `#6F5196` | `#CBB5EA` | accent text and icons |
| `--text` / `--text-2` | `#292431` / `#6B6376` | `#F4EFF9` / `#B5A9C2` | text |
| `--border` / `--border-strong` | `#EAE5F0` / `#CFC4DD` | `#393044` / `#51455F` | cards / controls |
| `--ok` `--warn` `--err` `--plum` | `#2F7A53` `#8A5A0B` `#B23A48` `#A3456F` | `#8FD3AE` `#E6C07A` `#F09AA4` `#E3A3C4` | status, Event Pass |

Two values differ from the brief because the originals fail 4.5:1. Secondary text `#81798B` became `#6B6376`. Accent text uses `#6F5196`, because `#8062A8` on `#F2ECF9` measures 4.29:1. Lavender `#B69AD9` is for shapes, never text.

Old names (`--ink`, `--gold`, `--cy` …) are aliases for inline styles in older views. Use the new names in new code.

## Type, spacing, shape
- **Inter** for Latin and numbers, **IBM Plex Sans Thai** for Thai (Inter has no Thai glyphs). Page title 28 (24 on phones), section 19, card title 15.5, body 15, metadata 12.5. Floor 12px, except the small badges on card art (11px).
- Spacing `--s1…--s12`: 4 8 12 16 20 24 32 40 48.
- Radius: 8 small, 11 controls, 16 cards, 20 panels.
- Shadows `--sh-1…3` are soft in light; dark relies on surface contrast.

## Components
| Component | Class |
|---|---|
| Button / primary / small / destructive | `.btn` `.pri` `.sm` `.dgr` |
| Icon button, chip, badge, tag | `.iconbtn` `.chip` `.badge` `.tag` |
| Panel, tinted, warning | `.card` `.soft` `.warnbox` |
| Card tile; states | `.cg`; `.own` `.un` (not owned) `.indeck` `.miss` |
| Deck as art only | `.deckart` |
| Filters (collapse on phones and in the builder) | `.fbar` |
| Builder columns / phone tabs | `.bgrid` / `.btabs` |
| Assistant thread and input | `.msg` `.ask` |
| Dialog, toast, empty state, skeleton | `.ov`+`.md` `.toast` `.empty` `.skel` |

Icons are inline line SVGs: `icon('builder')`. New actions use `data-ui="<action>" data-v="<value>"`.

## Theme
- `data-theme` on `<html>`. A small script in `<head>` sets it before first paint.
- The choice is `theme` inside `snapdb.settings.v1`. No value means follow the system, live.
- Switch from the header button, or Settings → ธีม.

## Layout
| Width | Behaviour |
|---|---|
| ≥ 1280 | sidebar, three builder columns |
| 981–1279 | sidebar, two builder columns |
| 768–980 | sidebar becomes a drawer |
| < 768 | drawer + bottom bar, builder tabs, collapsed filters |

Motion is 150–200ms, nothing loops, and `prefers-reduced-motion` turns it off.
