# Shibuya Neo-Pop Comic In-Run & Battle UI/UX Redesign Implementation Plan

**Goal:** Rebuild all In-Run Tower phases and the Battle HUD with an Inverted Thumb-Zone 3-zone mobile layout powered by a custom pure-code Shibuya Neo-Pop Comic UI Kit (`ShibuyaUiKit.tsx` + `.shb-*` CSS system), eliminating all stretched `object-fill` raster container frames and centering the PixiJS hero stage.

**Architecture:** Top Zone holds read-only telemetry (Floor, Chapter, Currencies, Bag/Menu, and non-combat Squad Vitals + 10-Beat Sector Gauge). Middle Zone is an open 2D PixiJS / staged showcase (Pixi hero centered on `picker` only; pure backdrop on phases with dedicated HTML stages). Bottom Thumb Zone houses all interactive choices (3 tall vertical Shibuya Encounter Cards in `picker`, 2×2 comic merch deck in `shop`, choice decks in all other phases, and Squad Relay + Combo/AP + 4 Vector Skill Cards + Dual CTA in `battle`).

**Tech Stack:** React 19 (TSX), TypeScript 5.8, Tailwind CSS v4, PixiJS v8, Vitest, Vite 6.

**Spec:** `docs/superpowers/specs/2026-11-29-shibuya-inrun-battle-redesign-design.md`

## Global Constraints
- Target reference frame: `390×693` (9:16 mobile portrait inside `.ctr-stage-shell`), safe down to `360×640`.
- Zero `object-fill` stretched raster frames for In-Run or Battle containers, cards, ribbons, enemy bars, or CTA buttons.
- Do not modify `src/game/*` logic or delete any `ART_MANIFEST` entries (all 84 Vitest tests must remain passing).
- Do not modify the 6 Lobby tabs (`TowerLobbyScreen`, `UnitsScreen`, `SkillsScreen`, `SoulPartsScreen`, `GachaScreen`, `ForgeScreen`).
- Respect `env(safe-area-inset-*)`, `:focus-visible`, `reducedMotion`, and `>= 44px` touch targets.

## Review Focus
- Overflow / text clipping on `NEXT SHOP B7F` and 10-beat gauge inside Top Vitals Strip at `360px` width.
- Long enemy/boss names + guard + status chips + boss passive badge fitting on 1 row in `BattleHudScreen`.
- `picker` 3-column Encounter Cards fitting without clipping titles, masked (`??? +30%`) labels, or Boss Chamber subtitle.
- Combat sprites (`COMBAT_ENEMY_Y`, `COMBAT_PLAYER_Y`) staying completely clear of Top Enemy Bar and Bottom Command Console.
- Non-picker Run phases never showing a stray duplicate Pixi Chibi sprite behind HTML decks.

---

### Task 1: Shibuya Neo-Pop Comic CSS Tokens & Primitives
- Modify: `src/styles/global.css` — append `.shb-*` Shibuya Neo-Pop Comic surfaces, Ben-Day halftone corners, hazard top-stripes, ink borders, card hover/press physics, CTA glints, encounter card styles, skill card styles, and `reducedMotion` overrides.

### Task 2: Custom Pure-Code Shibuya UI Kit (`src/ui/components/ShibuyaUiKit.tsx`)
- Create: `src/ui/components/ShibuyaUiKit.tsx` exporting:
  - `ShibuyaDeck`
  - `ShibuyaRibbon`
  - `ShibuyaCtaButton`
  - `ShibuyaEncounterCard`
  - `ShibuyaChoiceRow`
  - `ShibuyaMerchCard`
  - `ShibuyaSquadSlot`
  - `ShibuyaSkillCard`
  - `ShibuyaApCore`
  - `ShibuyaEnemyBar`

### Task 3: Unified Top Header, Vitals Strip & In-Run Modals
- Modify: `src/ui/components/RunOverlays.tsx` — upgrade `RunTopBar` (adding `showVitals` with unified Squad Portraits + LV + HP Bar + 10-Beat Sector Gauge + `NEXT ...` + docked `eventNotice`), replace `PopComicDeck` with `ShibuyaDeck`, and upgrade `RunMenuModal`, `RetreatConfirmModal`, `SkillPickerModal`, `LoadoutModal`.
- Modify: `src/ui/components/RelicOfferModal.tsx` — replace stretched `runHeaderGold`/`loadoutHeaderSlash`/`battleBtnStrikeV2` with `ShibuyaRibbon` & `ShibuyaCtaButton`.

### Task 4: Inverted Thumb-Zone Path Picker & All In-Run Phases
- Modify: `src/ui/screens/RunPhasesScreen.tsx`:
  - `picker`: Top `RunTopBar` (`showVitals`, `eventNotice`), open middle stage for Pixi hero, bottom `ShibuyaRibbon` + 3-column `ShibuyaEncounterCard` grid (with reward/risk micro-tags) or centered Boss Chamber card.
  - `shop`: Top `RunTopBar` (`showVitals`), `ShibuyaRibbon`, 2×2 `ShibuyaMerchCard` grid, bottom `ShibuyaDeck` + `ShibuyaCtaButton`s.
  - `reward`, `rest`, `event`, `vault`, `shrine`, `route`, `ascension`, `summary`: all unified on Top `RunTopBar` (`showVitals`), clean middle showcase, bottom `ShibuyaDeck` + `ShibuyaChoiceRow` + `ShibuyaCtaButton`.

### Task 5: Battle HUD Redesign
- Modify: `src/ui/screens/BattleHudScreen.tsx`:
  - Top: `RunTopBar` (`showVitals={false}`, `hideRunStrip`) + `ShibuyaEnemyBar` + single-row Intent/Status/Modifier rail.
  - Bottom: 3 `ShibuyaSquadSlot` (`battle`) + Player Statuses + Vector Combo Readout + `ShibuyaApCore` + `ShibuyaDeck` Command Console (Player Vitals + 4 `ShibuyaSkillCard`s + Dual `ShibuyaCtaButton` `STRIKE`/`END TURN`).

### Task 6: PixiJS Run & Combat Stage Framing
- Modify: `src/render/PixiApp.ts` — center `RUN_PLAYER_X = 195`, `RUN_PLAYER_Y = 398` and tune `COMBAT_ENEMY_Y = 342`, `COMBAT_PLAYER_Y = 396`.
- Modify: `src/ui/GameStore.ts` — in `syncStage()`, show Pixi run hero only in `phase === 'picker'`, keeping pure backdrop for all other non-combat phases.

### Task 7: Verification
- Run `npm.cmd test` (84 Vitest tests) and `npm.cmd run build` (`tsc --noEmit && vite build`).
- Run a Playwright headless visual check / screenshot sweep on dev server (`390×693` and `360×640`) across Path Picker, Battle HUD, and In-Run phases to visually verify layout alignment, zero clipping, and zero console errors.
