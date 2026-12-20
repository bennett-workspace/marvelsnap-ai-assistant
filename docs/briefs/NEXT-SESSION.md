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

v018 refreshed the shop with the 3 Dec snap.fan snapshot (4 bundles).
`scripts/build-shop-patch.js` now numbers patches from the manifest, never
overwrites a patch, and drops placeholder-dated bundles.

v019 (2026-12-20) brought the data up to date again:
- the OTAs of 3 Dec and 17 Dec, covering 26 cards. Soul Stone is a Thanos
  token that is not in `CARDS`, so its buff was skipped.
- 5 releases: Doom Witch, Yelena Belova Doomsday, Professor X Doomsday,
  Incursion Event and Doom Guard. Doom Guard was never in `upcoming`.
- game version 60.x (15 Dec patch notes)
- the 20 Dec meta (15 decks). The 29 Nov block was archived as `arch-ff6-*`.
- `upcoming` now runs through the Mech of Asgard cards (23 Feb 2027).
  Entries that marvelsnapzone dates Oct 2027 or later look like
  placeholders, so they were left out.
- The shop was not refreshed this time; it is still the v018 snapshot.

## Last deck run

Done 2026-09-29 for the account currently logged in on PC (282 owned). The
outputs are in `C:\Users\natta\Desktop\AI\Marvel Snap\deckbuild-runs\2026-09-29\`.
