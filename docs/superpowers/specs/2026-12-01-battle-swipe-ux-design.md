# Battle HUD Overhaul — Spotlight Swipe Deck & Effortless Chibi Swipe

**Date:** 2026-12-01  
**Scope:** Mobile-first, newcomer-friendly Battle HUD redesign (`BattleHudScreen.tsx`, `ShibuyaUiKit.tsx`, `global.css`, minor stage coordinate polish in `PixiApp.ts` if needed) preserving 100% of `CombatEngine.ts` mechanical depth and all existing keyboard/tutorial hooks.

---

## 1. Intent & Why

Real playtesting on mobile revealed two major UX barriers in the current Battle HUD:
1. **Newcomers cannot parse the gameplay loop or high-depth combo mechanics:**
   - The 4-column skill grid (`~82px` wide per card) is too cramped to display skill names or plain-language effects.
   - AP (`3` floating in a starburst without an `AP` label) is visually disconnected from card costs (`1`) and `END TURN` (which glows bright crimson-pink even at full AP).
   - Combo progress uses cryptic shorthand (`1/4 +STR/ACT/SGL`, `CRS`, `BRK`, `+2B`) instead of human-readable coaching cues.
   - `STRIKE (1 AP)` hides its live damage preview, making its role vs. skills unclear.
   - Enemy Intent (`Attack 11`) sits far in the top-left corner away from the enemy sprite.
2. **Switching Chibis on mobile is frustrating:**
   - The 3 squad portraits (`~48×52px`) sit in a cramped corner, requiring precise taps on tiny targets mid-battle.

**Design Goal:** Keep the battle arena **more open and less stacked** than today while letting casual mobile players play effortlessly by **swiping** — **swipe left/right directly across the Chibi arena zone to tag-in**, **swipe left/right across the 1-row spotlight skill carousel to browse**, and **swipe UP on the highlighted center card (or tap) to cast** — backed by **silent visual coaching** (plain-language tags, AP pips, adaptive `END TURN`, and contextual glow cues) so players learn combos through feel rather than reading manuals.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Effortless Chibi Swipe Zone:** Full left-half arena touch zone (~50% width × ~42% height) responds to horizontal swipes (`|dx| >= 34px`, horizontal dominance) to swap cleanly between the 3 squad Chibis with live drag-preview ghost pill (`⇄ Frost Vanguard · FREE` / `⚡ CROSS COMBO!`). Two comfortable `≥44px` peek buttons flanking the Hero provide instant 1-tap switching for mouse/desktop and fast touch users.
- **1-Row Center-Spotlight Skill Carousel (No 2×2 Stack):**
  - 4 skill cards arranged in a single horizontal spotlight carousel (`~112px` tall) where the **center active card** (~`176px` wide, elevated & full contrast) clearly displays **Skill Name**, **`⚡` AP Cost**, **Skill Icon**, **1-line plain effect** (`24 DMG`, `+41 SHIELD`, `+1 AGI`), and **human-language synergy badge** (`COMBO +1`, `⚡ CROSS!`, `💥 BREAK!`, `🛡 BLOCK`).
  - Left/right neighbor cards peek cleanly on the flanks (slightly scaled down, tap to focus into center).
  - **Horizontal swipe (`← / →`)** switches the focused skill card smoothly.
  - **Upward swipe (`↑`, `dy <= -40px`)** on the focused center card lifts the card with the finger, displays a crisp `RELEASE TO CAST` indicator, and casts on release.
  - **Direct tap on center card** also casts immediately (1-tap speed for CrazyGames desktop mouse & fast players).
  - **Smart Auto-Focus:** After casting, if the centered skill goes on cooldown or lacks AP, automatically focuses the next castable skill (prioritizing combo-continuing or cross-combo skills).
- **Silent Visual Coaching (Zero Jargon):**
  - Replace `1/4 +STR/ACT/SGL` with plain, compact goals (e.g., `STR ×2 · 2 more → +DMG & SHIELD`, or `SWAP UNIT = CROSS COMBO!` when `combo.count >= 2`).
  - Replace `CRS`/`BRK`/`+2B` card badges with human cues (`COMBO +1`, `⚡ CROSS!`, `💥 BREAK!`, `🛡 BLOCK`).
  - Replace the unlabeled AP starburst with **AP Pips (`⚡ ● ● ● 3/3`)** (or `⚡ ×N` when `ap > 5`) in a single slim resource bar right above the carousel, matching the `⚡` icon on every skill cost badge.
  - Make **`END TURN ›`** visually calm/subdued while `ap > 0`, and **brightly illuminated + pulsing** when `ap === 0` (or no affordable actions remain).
  - Display live damage on **`STRIKE`** (`STRIKE · 18 DMG · ⚡1`).
- **Diegetic Arena Telemetry (Airier Vertical Stack):**
  - Move **Enemy Intent** (`⚔ 11 DMG`, `⚠ NUKE 48!`, `🛡 +15`) to float cleanly in the upper-right arena directly above the enemy sprite, showing **`✓ BLOCKED`** when player guard fully covers incoming damage.
  - Move **Player HP & Guard Bar** (`Solar Striker · 268/268 · +41🛡`) to a compact grounded bar directly beneath the Hero in the arena, paired with the 3 squad dots (`○ ● ○`) and `⇄ SWIPE · FREE` / `⚡ SWIPE COMBO!` cue.
- **Full Compatibility:** Preserve all `data-tutorial-target` anchors (`skill-0`, `combo-plate`, `squad-1`, `end-turn`), keyboard shortcuts, long-press/`i` full skill inspector, `FLEE` confirmation, Boss/Elite Intel drawer, Status overflow drawers, `reducedMotion`, and `360×640` / `390×693` / desktop viewport scaling.

### Non-Goals
- Do **not** modify pure combat rules, damage formulas, combo math, or enemy AI in `src/game/CombatEngine.ts`.
- Do **not** change Lobby screens or non-combat Run phases (`RunPhasesScreen.tsx`).

### Anti-Goals (Failure Conditions)
- Horizontal swipe on cards accidentally triggering a Chibi swap, or vice versa (strictly separated vertical touch zones + gesture axis locking).
- Swipe gestures breaking desktop mouse play (every swipe action has a 1-click mouse/tap equivalent).
- Bottom dock growing taller/more crowded than the previous `~265px` dock (target bottom dock height `≤ 210px`, freeing `≥ 55px` of open arena).
- Text clipping or overflow on `360×640` and `390×693`.

---

## 3. Approaches Considered

1. **Opsi A — Static 2×2 Skill Grid + Top-of-Dock Switch Bar:**
   - Very readable cards, but stacks 6 vertical bands in the lower half, feeling cramped (`numpuk`) and shrinking the combat arena. Rejected.
2. **Opsi B — 4-Card Fan + Hold-Scrub Preview + Flick Up (*Marvel Snap / Dawncaster*):**
   - Keeps 1 row, but all 4 cards remain narrow until hovered/held; casual players still see abstract cards at rest. Rejected.
3. **Opsi C — Center-Spotlight 1-Row Swipe Carousel + Large Arena Chibi Swipe Zone (*7DS: Grand Cross × Pokémon TCG Pocket × Skullgirls Mobile*) [SELECTED]:**
   - Combines 1-row compactness (`~200px` dock) with wide, fully readable spotlight card typography, intuitive swipe-up casting, and a massive effortless swipe target over the Hero Chibi (fixing tiny portrait tap frustration on mobile).

---

## 4. Layout & Interaction Blueprint (`390×693` Reference)

### Vertical Budget
- **Top Zone (`~76px`):**
  - Slim `RunTopBar` (`34px`) + `ShibuyaEnemyBar` (`38px`) + compact Boss Passive / Enemy Statuses / Modifiers chips only when active.
- **Middle Living Arena (`flex-1`, `~405px` open):**
  - **Upper-Right (above enemy sprite):** Floating **Enemy Intent Bubble** (`⚔ 11 DMG` / `✓ BLOCKED` / `⚠ NUKE 48`).
  - **Center-Left (around Hero sprite):** **Large Chibi Swipe Zone** (`touch-action: pan-y` / pointer gesture handler):
    - Dragging left/right shows a sleek directional preview pill (`‹ ⇄ Frost Vanguard · FREE` or `Azure Esper · ⚡ CROSS! ›`) and shifts the preview smoothly.
    - Releasing past `34px` horizontal delta invokes `controller.switchSlot(targetIdx)`.
    - Two flank peek portraits (`44×44px` hitboxes) sit beside the Hero for 1-tap mouse/touch switching (Slot 1 carries `data-tutorial-target="squad-1"`).
  - **Lower-Left (grounded under Hero feet):** Compact **Hero Vitals Plate** (Hero Name, `HP/MaxHP`, `+GRD`, skewed HP/Trail/Guard bar, 3 squad dots `○ ● ○`, and `⇄ SWIPE · FREE` / `⚡ SWIPE = CROSS!` hint pill).
  - **Lower-Right (just above dock, when buffs exist):** Compact player active buffs row (`+N` tray preserved).
- **Bottom Command Dock (`~205px`, 3 clean layers):**
  1. **Slim Resource & Coaching Strip (`30px`):**
     - Left: **AP Pips** (`⚡ ● ● ● 3/3` — filled yellow lightning pips for available AP, dim outlines for spent; numeric `⚡ ×N` when `> 5`).
     - Center (`data-tutorial-target="combo-plate"`): **Human-Readable Combo Pill** (`READY · Tap or swipe ↑` / `STR ×2 · 2 more → +ATK` / `STR ×2 · SWAP = CROSS!`).
     - Right: compact `FLEE` (when allowed), `T{turn}`, and `i` inspect toggle.
  2. **1-Row Center-Spotlight Skill Carousel (`114px`):**
     - Pointer gesture lock after `10px` movement:
       - Horizontal drag → scrub/snap between indices `0..3` (wrap-around or clamped with rubber-band; clamped `0..3` with dot indicators `○ ● ○ ○` so index order stays predictable and matches hotkeys `1–4`).
       - Upward drag on focused center card → card translates up with finger (up to `-68px`), glows bright yellow/cyan past `-40px` threshold with floating `▲ RELEASE TO CAST` badge, casts on release if castable; snaps back smoothly if released below threshold or not castable.
       - Tap on center card (`<10px` move, `<320ms`) → casts immediately if castable (or inspects if inspect mode is active).
       - Tap on flank card → smoothly focuses that card into the center.
       - Long-press (`≥320ms`, `<10px` move) → opens full skill detail tray above dock.
     - Note: `skill-0` keeps `data-tutorial-target="skill-0"` (and on tutorial step `combat_skill`, index `0` is focused by default).
  3. **Adaptive Footer Bar (`40px`):**
     - Left (`1.35fr`): **`STRIKE · {dmg} DMG · ⚡1`** (`ShibuyaCtaButton` yellow when `canBasic`).
     - Right (`1fr`, `data-tutorial-target="end-turn"`): **`END TURN ›`** — calm dark-outlined variant while `combat.ap > 0` (still clickable anytime), automatically switching to glowing pulsing pink/yellow CTA when `combat.ap === 0`!

---

## 5. Technical Architecture & Files Touched

- **`src/ui/components/ShibuyaUiKit.tsx`:**
  - Add `ShibuyaSpotlightSkillCard` (wide readable card for carousel center + compact flank state, showing Name, `⚡` AP badge, Icon, plain-language effect line, archetype bar, cooldown overlay, and human coaching tag).
  - Add `ShibuyaApPips` (compact `⚡ ● ● ● 3/3` bar replacing oversized starburst in battle).
  - Keep existing exported components intact so non-battle screens (`RunPhasesScreen`, etc.) have zero regressions.
- **`src/ui/screens/BattleHudScreen.tsx`:**
  - Implement gesture-locked **Chibi Arena Swipe Handler** (pointer events supporting touch + mouse drag) + grounded Hero Vitals + flank peek buttons (`≥44px`).
  - Move Enemy Intent into the upper-right arena with `✓ BLOCKED` calculation (`shownPlayerGuard >= totalIncomingDamage`).
  - Implement **1-Row Spotlight Skill Carousel** with horizontal swipe, swipe-up-to-cast, 1-tap center cast, flank tap-to-focus, dot indicators, and Smart Auto-Focus on cooldown/AP change.
  - Replace cryptic combo strings with plain-language coaching hints (`getPlainComboCoachHint`).
  - Add live `STRIKE` damage preview (using `getBasicAttackPreview` or computing via `CombatEngine` helper if available — verify existing export before editing) and adaptive `END TURN` highlight when `ap === 0`.
- **`src/styles/global.css`:**
  - Add `.shb-spotlight-card`, `.shb-swipe-hint`, `.shb-endturn-ready` pulse, and smooth transform transitions (all respecting `prefers-reduced-motion` / `reducedMotion`).

---

## 6. Verification Plan

1. `npm.cmd test` — All 90 Vitest tests pass (0 regressions).
2. `npm.cmd run build` — Clean `tsc --noEmit && vite build`.
3. Playwright live verification on `http://localhost:5174/` across `390×844`, `390×693`, `360×640`, and `1280×720`:
   - Test **Chibi swipe left/right** on arena -> verifies active unit switches & Switch Skill triggers.
   - Test **Skill carousel swipe left/right** -> verifies focused skill shifts smoothly.
   - Test **Skill swipe-up to cast** + **1-tap center cast** -> verifies AP pips decrease, damage applies, combo coaching updates, and Smart Auto-Focus shifts off cooldown cards.
   - Test **AP = 0** -> verifies `END TURN` switches to bright pulsing state.
   - Visually inspect screenshots for zero overlap, zero clipping, generous open arena, and clear readability.
