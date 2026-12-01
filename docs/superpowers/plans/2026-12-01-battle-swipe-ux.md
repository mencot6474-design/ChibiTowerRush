# Battle HUD Overhaul — Spotlight Swipe Deck & Effortless Chibi Swipe Implementation Plan

> **For agentic workers:** Execute inline task-by-task in the main session (native execution).

**Goal:** Overhaul the Battle HUD into a spacious, newcomer-friendly mobile-first layout featuring a large horizontal Chibi swipe zone, diegetic Enemy Intent & grounded Hero Vitals, a 1-row Center-Spotlight Swipe Skill Carousel (swipe left/right to browse, swipe UP or tap center to cast), AP Pips, plain-language combo coaching, and an adaptive `END TURN` CTA.

**Architecture:** Keep `CombatEngine.ts` combat rules untouched; add a pure read-only `getBasicAttackPreview` helper for live `STRIKE` damage. Add reusable `ShibuyaApPips` and `ShibuyaSpotlightSkillCard` primitives to `ShibuyaUiKit.tsx` plus swipe/pulse styles to `global.css`, then wire gesture-locked pointer handlers (Chibi Arena Swipe + Skill Carousel Swipe/Flick-Up) and plain-language coaching in `BattleHudScreen.tsx`.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, PixiJS v8, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-battle-swipe-ux-design.md`

## Global Constraints
- Zero changes to combat math/rules in `CombatEngine.ts`; all 90+ Vitest tests must pass.
- Preserve all `data-tutorial-target` attributes (`skill-0`, `combo-plate`, `squad-1`, `end-turn`), keyboard shortcuts, long-press/`i` inspector, `FLEE`, Boss/Elite Intel, Status overflow trays, and `reducedMotion`.
- Strict gesture separation: Chibi swipe operates only in the arena zone; Skill swipe operates only in the bottom carousel.
- Desktop mouse parity: every swipe gesture has a direct click/tap equivalent (`≥44px` peek buttons for Chibi swap, tap center card to cast, tap side card to focus).
- Target compact bottom dock (`≤215px` total) so the middle arena stays airy on `390×693` and `360×640`.

## Review Focus
- Swiping horizontally on the skill carousel must never accidentally cast a skill, and swiping UP on a cooldown/insufficient-AP card must snap back smoothly without firing.
- Swiping horizontally in the Chibi arena must lock axis cleanly, show a directional preview pill, and never switch when `ap < switchCost` or `actionLocked`.
- Smart Auto-Focus must not fight the user while they are actively inspecting (`inspectIdx !== null`) or mid-drag, and must default to index `0` at combat start (preserving `skill-0` tutorial spotlight).
- Enemy Intent `✓ BLOCKED` badge must compute total multi-hit incoming damage (`damage * Math.max(1, hits)`) vs. current player guard.
- When `combat.ap > 5` (overtime), `ShibuyaApPips` must cleanly switch to compact `⚡ ×N` readout without overflowing the 30px resource strip.

---

### Task 1: Add `getBasicAttackPreview` Read-Only Helper + Unit Test
**Files:**
- Modify: `src/game/CombatEngine.ts` (near `getSkillCombatPreview`)
- Test: `tests/combat-engine.test.ts`

**Interfaces:**
- Produces: `export function getBasicAttackPreview(state: CombatState): { damage: number; stat: StatArchetype; willCross: boolean }`

- [ ] Add unit test in `tests/combat-engine.test.ts` verifying `getBasicAttackPreview` returns positive integer damage matching active unit archetype.
- [ ] Implement `getBasicAttackPreview` in `src/game/CombatEngine.ts`.
- [ ] Run `npm.cmd test` to confirm pass.

### Task 2: Add `ShibuyaApPips` & `ShibuyaSpotlightSkillCard` + Swipe Styles
**Files:**
- Modify: `src/ui/components/ShibuyaUiKit.tsx`
- Modify: `src/styles/global.css`

**Interfaces:**
- Produces: `ShibuyaApPips({ ap, maxBaseAp })`, `ShibuyaSpotlightSkillCard(...)`

- [ ] Add `ShibuyaApPips` rendering `⚡` lightning pips (up to 5 pips, or `⚡ ×N` when `ap > 5`) with accessible `aria-label`.
- [ ] Add `ShibuyaSpotlightSkillCard` rendering wide center spotlight state (Name, `⚡` AP cost pill, Icon, 1-line plain effect, coaching tag, subtle `▲ SWIPE UP` cue) and compact flank preview state.
- [ ] Add `.shb-spotlight-card`, `.shb-swipe-cast-ready`, `.shb-chibi-swipe-hint`, and `.shb-endturn-pulse` CSS classes (respecting `.ctr-reduced-motion` and `prefers-reduced-motion`).

### Task 3: Overhaul `BattleHudScreen.tsx`
**Files:**
- Modify: `src/ui/screens/BattleHudScreen.tsx`

- [ ] Replace cryptic `COMBO_MILESTONE_HINT` strings with plain-language human coaching copy and helper `getPlainSkillEffectText`.
- [ ] Move Enemy Intent bubble into upper-right arena above the enemy sprite with `✓ BLOCKED` indicator when guard covers total incoming damage; keep Enemy Statuses + Boss Passive/Modifiers compact beneath `ShibuyaEnemyBar`.
- [ ] Build Large **Chibi Arena Swipe Zone** (pointer drag left/right with live preview ghost pill `⇄ Name · FREE` / `⚡ CROSS COMBO!`), flanked by two `≥44px` quick-tap peek portrait buttons (`data-tutorial-target="squad-1"` preserved), and grounded Hero Vitals bar (`HP/MaxHP`, `+GRD`, skewed HP bar, 3 squad dots `○ ● ○`, `⇄ SWIPE` cue).
- [ ] Build **Slim 1-Line Resource & Coaching Strip** (`ShibuyaApPips` + plain-language `ComboReadout` with `data-tutorial-target="combo-plate"` + `FLEE` / `T{turn}` / `i`).
- [ ] Build **1-Row Center-Spotlight Skill Carousel** with axis-locked pointer swipe (left/right browse, swipe-up `dy <= -40px` cast with floating `▲ RELEASE TO CAST` indicator, tap center cast, tap flank focus, long-press inspect, dot indicators, Smart Auto-Focus after cast/turn change).
- [ ] Update Footer Action Bar with live `STRIKE · {dmg} DMG · ⚡1` and adaptive `END TURN ›` (calm while `ap > 0`, bright pulsing CTA when `ap === 0`).

### Task 4: Test, Build & Live Playwright Verification
- [ ] Run `npm.cmd test` and `npm.cmd run build`.
- [ ] Run Playwright interactive gesture & visual verification on `http://localhost:5174/` across `390×844`, `390×693`, `360×640`, and `1280×720` verifying Chibi swipe, Skill horizontal swipe, Skill swipe-up cast, AP=0 `END TURN` pulse, and visual inspection of screenshots.
