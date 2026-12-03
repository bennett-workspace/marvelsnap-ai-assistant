# Next session — pending work

Check plan usage first (`get_usage`), and warn the user before any usage
window passes 95% used.

## Skill ecosystem

- **Brief:** [`2026-09-26-master-skill-ecosystem.md`](2026-09-26-master-skill-ecosystem.md)
- **Plan and status for all 26 skills:** [`docs/skills/ECOSYSTEM.md`](../skills/ECOSYSTEM.md)
- **Shared rules:** [`docs/skills/CONVENTIONS.md`](../skills/CONVENTIONS.md)

**Phase 1 is done** (2026-09-30):
- the `repository-knowledge` skill
- a checked repo map
- the shared conventions and the ecosystem map
- deck-builder Agent 1 now reads the repo map

**Phase 2 is done** (2026-10-01):
- the `game-data-intelligence` skill
- `scripts/game-data/gdi.js`, which covers history at any version,
  provenance, diff and freshness

**Next is phase 3:** `game-data-sync`, which wraps the patch playbook. Use
the same path as before:
1. Agree the scope with the user.
2. Write a spec under `docs/superpowers/specs/`.
3. Write a plan, then build it.
4. Update ECOSYSTEM.md at the end.

## Data state

v016–v017 (2026-12-03) brought the data up to date. They cover the OTAs
through 12 Nov, the Oct–Dec seasons, the 29 Nov meta, and 15 upcoming
cards through 26 Jan 2027. Run `node scripts/game-data/gdi.js freshness`
to see what is due.

The shop was not refreshed. snap.fan/bundles returned only 6 bundles on
3 Dec, and some of them look like test entries (for example "Apple Promo
Code Test", dated 2027). `scripts/build-shop-patch.js` also hard-codes
v012 and would overwrite that patch, so fix it before any shop update.

## Last deck run

Done 2026-09-29 for the account currently logged in on PC (282 owned). The
outputs are in `C:\Users\natta\Desktop\AI\Marvel Snap\deckbuild-runs\2026-09-29\`.
