# Shibuya Neo-Pop Comic UI/UX Overhaul — In-Run & Battle Layout Redesign

**Date:** 2026-11-29  
**Scope:** Opsi 1 — Total UI/UX Layout Redesign for all In-Run Tower Phases (`RunPhasesScreen`, `RunOverlays`), Battle HUD (`BattleHudScreen`), PixiJS Run/Battle Stage Framing (`PixiApp`, `GameStore`), and a brand-new **Custom Pure-Code Shibuya Neo-Pop Comic UI Kit** (`src/ui/components/ShibuyaUiKit.tsx` + `src/styles/global.css`).

---

## 1. Intent & Why

The current In-Run and Battle screens feel like a web prototype rather than a polished native mobile game because of three structural issues:
1. **Inverted Thumb-Zone Ergonomics:** In `picker`, interactive path buttons sit high in the upper half of the screen (out of one-handed thumb reach) while passive read-only status (`PersistentHeroDesk`: party portraits, LV, HP, chapter, 10-beat progress bar) occupies the prime bottom thumb zone.
2. **Stretched Raster Container Frames (`object-fill`):** `pop-panel-frame.webp`, `runPlate*`, `popSkillCard`, `popEnemyBar`, `runChoiceCard*`, `runHeaderGold`, `battleBtnStrikeV2`, and `battleBtnEndturn` are stretched across arbitrary heights/widths with hardcoded `%` offsets (`px-[9%] pt-[22px]`, `top-[11.3%] left-[20.9%]`, `pl-[29%]`), causing border distortion, wasted padding, and text clipping (`NEXT SHOP B7F` colliding with angled frame strokes).
3. **Unbalanced Stage Framing:** `RUN_PLAYER_X=74, RUN_PLAYER_Y=548` pins the hero Chibi awkwardly into the bottom-left corner behind the bottom desk, leaving a large empty cobblestone void in the middle of the Path Picker and spawning a duplicate stray Chibi behind HTML stages in `event`/`vault`/`shrine`/`route`/`reward`/`summary`.

**Design Goal:** Transform the entire In-Run + Battle loop into a cohesive, razor-sharp, real-game mobile vertical experience modeled after **Dawncaster / Phantom Rose** (strict 3-zone vertical thumb ergonomics) fused with **NEO: The World Ends With You × Persona 5: The Phantom X × Zenless Zone Zero** (high-contrast Shibuya Neo-Pop Comic graphic language) using a **100% custom pure-code UI Kit** (zero stretched `object-fill` container PNGs).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Unified 3-Zone Vertical Architecture** across every In-Run phase and Battle:
  - **Top Zone (0%–24%):** Read-only telemetry — Floor badge, Chapter, Currencies, Bag/Menu, and (outside combat) Unified Squad Vitals (3 mini portraits, LV, HP bar, 10-beat Sector Progress Gauge + `NEXT <ANCHOR>`). In combat, switches cleanly to Slim Run Bar + Vector Enemy Telemetry Bar + 1-row Intent/Status/Boss-Passive rail.
  - **Middle Zone (24%–58%):** Unobstructed living 2D PixiJS / staged showcase — Hero centered on the Tower path in `picker`, clean open combat arena in `battle`, clean staged encounters in `shop`/`rest`/`event`/`vault`/`shrine`/`route`/`reward`/`summary` with zero stray duplicate Pixi sprites.
  - **Bottom Thumb Zone (58%–100%):** 100% interactive controls — 3 tall vertical Shibuya Encounter Cards in `picker`, 2×2 comic merch deck + footer in `shop`, choice decks in `rest`/`event`/`vault`/`shrine`/`reward`/`ascension`/`route`/`summary`, and Squad Relay + Combo/AP + 4 Vector Skill Cards + Dual CTA (`STRIKE` / `END TURN`) in `battle`.
- **Custom Pure-Code Shibuya Neo-Pop Comic UI Kit (`src/ui/components/ShibuyaUiKit.tsx`):**
  - High-contrast obsidian `#090b12` surfaces, crisp `2px` white/accent ink borders, hard offset comic drop shadows (`3px 3px 0 #050608`), subtle Ben-Day halftone corner stamps, diagonal `-6°/-7°` accent ribbons/tabs, vibrant Shibuya Pop palette (`#f3e600` Cyber Yellow, `#ff1e5a` / `#ff1e6e` Shibuya Magenta, `#00e5ff` Electric Cyan, `#34d399` Neon Mint, `#a855f7` Rift Violet).
  - Adaptive flex/grid padding — zero magic `%` text offsets, zero overlapping strokes, crisp at 1×/2×/3× DPR.
- **Full Gameplay & Accessibility Preservation:**
  - All existing interactions, keyboard hotkeys, long-press skill inspection, focus-trap modals, `reducedMotion` mode, safe-area insets, and 44px minimum touch targets preserved or improved.

### Non-Goals
- Do **not** redesign the 6 Lobby tabs (`TowerLobbyScreen`, `UnitsScreen`, `SkillsScreen`, `SoulPartsScreen`, `GachaScreen`, `ForgeScreen`) — they stay untouched.
- Do **not** alter pure game logic (`src/game/*`), damage formulas, pacing rules, or `ART_MANIFEST` entries (keeping all 84 Vitest tests green).
- Do **not** delete any artwork in `public/ui-kit/` or `public/art/` (all icons, Chibi sprites, skill/relic/modifier/material icons, and world backdrops remain used).

### Anti-Goals (Failure Conditions)
- Text overlapping borders or clipping on `390×693` (and narrower `360×640` mobile viewports).
- Any remaining `object-fill` stretched raster frame for In-Run or Battle containers/buttons/cards.
- Combat sprites obscured by the Top Enemy Bar or Bottom Command Dock.
- Duplicate Chibi sprites showing behind non-picker HTML stages.

---

## 3. Approaches Considered

1. **Konsep 1 — Inverted Thumb-Deck (`Dawncaster × NEO: TWEWY × ZZZ`) [SELECTED]:**
   - Moves passive Vitals + Squad + 10-Beat Sector Gauge to a sleek **Top Tactical Header**, opens the **Middle Stage** for the centered Hero Chibi, and places **3 tall vertical Shibuya Encounter Cards** directly in the **Bottom Thumb Zone** (1-tap). Same 3-zone grammar governs Battle and every Run Phase.
   - *Tradeoff:* Replaces legacy raster frames with custom vector UI kit; requires repositioning Pixi `RUN_PLAYER` coordinates and unifying all Run phase decks. Best one-handed ergonomics, fastest 1-tap flow, maximum world visibility.
2. **Konsep 2 — Persona 5X Kinetic Slash Stack:**
   - Top Vitals + Open Stage + 3 full-width horizontal diagonal choice banners stacked at the bottom; asymmetric P5X Battle HUD with left-edge vertical party switcher.
   - *Tradeoff:* Maximum text room and P5 drama, but taller bottom deck shrinks the middle 2D stage and drastically shifts Battle muscle memory.
3. **Konsep 3 — ZZZ Spotlight Stage + Pin Selector:**
   - Top Vitals + Large live Hero-vs-Encounter face-off in the middle + 3 TWEWY Pin tabs + big `ENTER` CTA button at the bottom.
   - *Tradeoff:* Most theatrical preview, but adds friction (2 taps per floor instead of 1).

---

## 4. Custom Shibuya Neo-Pop Comic UI Kit Specification

New module: `src/ui/components/ShibuyaUiKit.tsx` + companion styles in `src/styles/global.css` (prefixed `.shb-*`).

### 4.1 Design Tokens (Shibuya Neo-Pop Comic)
- **Ink & Surface:** `--shb-ink: #06070b`, `--shb-surface: #0b0e16`, `--shb-surface-elevated: #121725`, `--shb-border: rgba(255,255,255,0.92)`
- **Pop Accents:** `--shb-yellow: #f3e600`, `--shb-pink: #ff1e5a`, `--shb-cyan: #00e5ff`, `--shb-mint: #34d399`, `--shb-violet: #a855f7`, `--shb-amber: #fbbf24`
- **Hard Comic Shadow:** `3px 3px 0 #06070b` (cards/buttons), `4px 4px 0 #06070b` (decks/modals)
- **Halftone Texture:** Lightweight CSS `radial-gradient` Ben-Day dot overlays (`opacity: 0.14–0.22`) masked to corners — zero extra network assets.
- **Typography:** Display headers in `ns-font-comic` (Kanit 900 italic uppercase), numeric telemetry in `ctr-font-mono` (Chakra Petch `tabular-nums`), concise body text in `Exo 2`.

### 4.2 Core UI Kit Primitives (`ShibuyaUiKit.tsx`)
1. **`ShibuyaPanel` / `ShibuyaDeck`:**
   - Bottom-docked or modal tactical container with `2px` crisp white border, colored top-edge accent bar (`4px` hazard/accent strip), subtle corner halftone pattern, and clean `px-2.5 py-2.5` internal layout (zero stretched PNG, zero `%` padding hacks).
   - Supports `accentColor`, `headerLeft`, `headerRight`, and responsive max-height flex scrolling.
2. **`ShibuyaRibbon`:**
   - Replaces `runBannerHeader`, `runHeaderGold`, `loadoutHeaderSlash`.
   - Crisp comic-pop tilted headline tag (`-skew-x-8`) with offset neon/magenta shadow plate + halftone corner accent + optional sharp sub-caption strip below.
3. **`ShibuyaCtaButton`:**
   - Replaces `battleBtnStrikeV2` and `battleBtnEndturn` stretched PNGs.
   - Variants: `yellow` (primary strike / extract / deploy / return), `pink` (end turn / abort / leave), `cyan` (reroll / secondary confirm), `dark` (neutral cancel / secondary).
   - Built with crisp `2px` ink border, top specular glint line, diagonal corner notch, hard comic shadow, disabled state, and snappy `active:translate-y-[1px]` press feel.
4. **`ShibuyaEncounterCard`:**
   - Tall vertical comic card for the bottom 3-column Path Picker (and Boss Chamber wide card):
     - **Top Header Strip:** Full-bleed category color bar (`COMBAT`, `ELITE`, `TREASURE`, `SHOP`, `REST`, `GREEN ?`/`VIOLET ?`/`CRIMSON ?`, `RIFT`, `SHRINE`, `BOSS`) with bold uppercase comic label + subtle diagonal stripe.
     - **Visual Window:** Dark radial-lit arena cutout with Ben-Day corner dots, subtle ground shadow, and Chibi enemy / room / signal artwork (smooth hover lift).
     - **Footer Plate:** High-contrast dark nameplate with 2-line max Title + crisp **Stakes Micro-Tag** (`⚔️ +GOLD`, `★ +RELIC`, `🎁 VAULT`, `💚 HEAL·EXIT`, `🛒 SHOP`, `? MYSTERY`, or Boss Passive subtitle chip on Boss floors).
5. **`ShibuyaChoiceRow`:**
   - Replaces `runChoiceCard` / `runChoiceCardGold` stretched PNGs across Event, Vault, Shrine, Reward Boons, Ascension Laws, Skill Picker, and Run Menu.
   - Crisp left color-accent bar (`5px`), framed square icon well (`36×36`), bold comic title, concise description, and right-aligned pill badge (cost / risk / reward).
6. **`ShibuyaMerchCard`:**
   - Replaces `popSkillCard` in Shop 2×2 grid.
   - Crisp framed comic merch card with angled top-left **Yellow Price Corner Tag** (`65G`), top-right **Category Pill** (`RELIC ★3`, `HEAL`, `OVERCLOCK`), glowing center artwork, crisp bottom title + 2-line effect, and bold diagonal `SOLD OUT` rubber stamp overlay.
7. **`ShibuyaSquadSlot`:**
   - Replaces `battlePartyFrameActive` / `battlePartyFrameReady` and `runPartyFrame*` stretched PNGs.
   - Two sizes:
     - `mini` (for Top Vitals Header in Run Phases): crisp square/slanted portrait tile with active yellow rim.
     - `battle` (for Battle Relay Bar): clean portrait frame, bottom integrated tag strip (`ACTIVE` / `FREE` / `1 AP`), top-right Archetype icon, top-left Sigil Shatter `×N` badge or Cross-Combo cyan diamond.
8. **`ShibuyaSkillCard`:**
   - Replaces `popSkillCard` in Battle 4-column Skill Bar.
   - Pure-CSS tactical skill card with:
     - Top-left angled solid **AP Cost Tag** (yellow normal, hot-pink when AP-taxed, `ALL` for consume-all).
     - Top-right **Combo Tag** (`CRS` cyan, `BRK` crimson, `+N` yellow, `+NB` violet).
     - Center **Skill Icon** (`30×30`) with bold dark overlay + white comic cooldown counter when on CD.
     - Bottom **Metric Readout** (primary damage/heal/guard number + compact tag) + neon **Archetype Bottom Bar** (`STR`/`AGI`/`INT`/`MHP`/`SKILL`).
     - Dynamic highlight border & subtle glow when ready for Chain/Cross-Combo or inspected.
9. **`ShibuyaApCore`:**
   - Replaces `popApBadge` oversized starburst PNG with a crisp geometric octagonal/starburst SVG badge (`52×52`) perfectly aligned with the Combo Gauge and Squad Relay row — bold yellow AP numeral + `AP` micro-label, zero clipping or overflow.
10. **`ShibuyaEnemyBar`:**
    - Replaces `popEnemyBar` stretched PNG in Battle HUD.
    - Asymmetric Neo-Shibuya enemy header plate with left crimson/boss slash accent, tier badge (`BOSS` / `ELITE` / `MIMIC` / `AMBUSH`), enemy name, `+GRD` cyan readout, `HP/MaxHP` tabular readout, and full-width skewed crimson HP track with delayed gold damage trail (`.ns-battle-hp-trail`) + cyan guard overlay.

---

## 5. Screen-by-Screen Layout Architecture

### 5.1 Unified Top Header (`RunTopBar` in `RunOverlays.tsx`)
- **Row 1 (32px uniform height, `px-2 pt-1.5`):**
  - Left: Slanted Floor Emblem (`B5F` yellow / `NM·B5F` crimson) + Compact Chapter Badge (`CH.1 · Ancient Echoes` when `showVitals` is true, or compact floor tag in combat).
  - Center/Right: Unified Currency Pill (`Gold` | `+Gems`) + Armored Bag Button (`6/6`) + Hamburger Menu Button (`☰`) — all locked to identical `30px` height & baseline alignment.
- **Row 2 (Non-Combat Run Phases — `showVitals = true`):**
  - Compact **Squad Vitals & Sector Strip** (`bg-[#090c14]/92`, `2px` border, hard comic shadow):
    - Left: 3 mini Squad Portraits (Lead highlighted in `#f3e600`).
    - Right: `LV X` + `HP / MaxHP` + sleek skewed green/low-HP bar.
    - Sub-row (separated by crisp divider): **10-Beat Sector Progress Gauge** (10 slanted segments, current floor glowing white) on the left + `NEXT SHOP B7F` (or `BOSS B10F`) right-aligned with guaranteed `gap-2` & zero edge collision!
- **Row 3 (Conditional, Slim):**
  - Active Modifier Chips (`Pacts`, `Anomalies`, `Laws`, `Blessings`, `Curses`) — single compact horizontal wrap.
  - Docked Event Toast (`lastEventMessage`) or `saveNotice` alert — slim left-bordered ticker cleanly snapped under the header (never floating in dead space).

### 5.2 Path Picker (`RunPhasesScreen.tsx` — `phase === 'picker'`)
- **Top Zone:** Unified `RunTopBar` with `showVitals` (Floor, Chapter, Currencies, Squad Portraits, LV, HP, 10-Beat Sector Gauge + `NEXT ...`).
- **Middle Zone (`flex-1` open living 2D stage):**
  - PixiJS canvas shows the Chapter backdrop with the Lead Hero Chibi centered at `RUN_PLAYER_X = 195, RUN_PLAYER_Y = 392` standing firmly on the cobblestone path with grounded radial shadow and idle breathing animation.
  - No HUD clutter covering the arena!
- **Bottom Thumb Zone (`mt-auto`):**
  - Centered **`ShibuyaRibbon`** (`CHOOSE YOUR PATH` / `BOSS CHAMBER`) straddling the top edge of the choice zone, paired with a compact Chapter Modifier caption chip (`BALANCED CLIMB`, etc.).
  - **3-Column `ShibuyaEncounterCard` Grid** (`grid-cols-3 gap-2 px-2 pb-2.5`, height `~184px` each — tall, rich, 1-tap thumb-friendly!) or a dramatic centered wide Boss Encounter Card (`max-w-[260px]`) on `B10F`/`B20F`/etc.

### 5.3 All Other In-Run Phases (`RunPhasesScreen.tsx`)
Every phase shares the same **Top Vitals Header → Clean Middle Stage → Bottom Thumb Deck** rhythm, with PixiJS showing pure world backdrop (no stray duplicate Chibi):
- **Shop (`shop`):** Top Vitals → Compact `BLACK MARKET` ribbon + **2×2 `ShibuyaMerchCard` Grid** centered cleanly → Slim `ShibuyaDeck` bottom bar (`Gold` + `RELICS X/5` + `REROLL` & `LEAVE SHOP` `ShibuyaCtaButton`s).
- **Reward (`reward`):** Top Vitals → `VICTORY`/`BOSS CLEARED` ribbon + 3-Chibi Squad victory pose + crisp Loot Drop chips (Shards, Materials, Relic) → Bottom `ShibuyaDeck` with 3 `ShibuyaChoiceRow` combat boons.
- **Rest (`rest`):** Top Vitals → `SAFEHOUSE` ribbon + 3-Chibi resting stage + live HP heal-preview bar → Bottom `ShibuyaDeck` with 2×2 action tiles + optional Purify row + full-width yellow `SAFE EXTRACT · 100% LOOT` `ShibuyaCtaButton`.
- **Event (`event`):** Top Vitals → Signal tag ribbon + Lead Chibi facing glowing Signal Emblem + Comic Speech Box → Bottom `ShibuyaDeck` with scrollable `ShibuyaChoiceRow` risk-coded options.
- **Vault (`vault`):** Top Vitals → `OVERCLOCK VAULT` ribbon + Pedestal Treasure Chest → Bottom `ShibuyaDeck` with 3 `ShibuyaChoiceRow` breach options.
- **Shrine (`shrine`):** Top Vitals → `TECH SHRINE` ribbon + Glowing Core → Bottom `ShibuyaDeck` with scrollable `ShibuyaChoiceRow` offerings + `LEAVE SHRINE` `ShibuyaCtaButton`.
- **Route Fork (`route`):** Top Vitals → `SECTOR MIRROR RIFT` ribbon + existing sharp 3-Column Mirror Portal cards (kept & polished!) → Bottom `ShibuyaDeck` with Boss/Rule/★6 Drop Intel + `SAFE EXTRACT 100%` & `ENTER <SECTOR>` `ShibuyaCtaButton`s.
- **Ascension (`ascension`):** Top Vitals → Ribbon + Glowing Law Emblem → Bottom `ShibuyaDeck` with 3 `ShibuyaChoiceRow` Tower Laws + `SAFE EXTRACT` / `CLAIM VICTORY` CTA.
- **Summary (`summary`):** Slim Header → `MISSION COMPLETE` / `SIGNAL LOST` ribbon + Retention badge + 3-Chibi `ShibuyaSquadSlot` showcase + Run meta strip → Bottom `ShibuyaDeck` with 4 Spoil tiles, Gem Breakdown chips, `REPLAY SEED`/`OPEN GACHA` + `RETURN TO BASE` CTA.
- **In-Run Modals (`RunMenuModal`, `RetreatConfirmModal`, `SkillPickerModal`, `LoadoutModal`):** Upgraded from stretched `popPanelFrame`/`runChoiceCardGold` to crisp `ShibuyaPanel` + `ShibuyaChoiceRow` + `ShibuyaCtaButton`.

### 5.4 Battle HUD (`BattleHudScreen.tsx`)
- **Top Zone:**
  - `RunTopBar` (`showVitals={false}`, `hideRunStrip={true}`).
  - Vector `ShibuyaEnemyBar` docked tightly beneath (zero dead gap).
  - Single-Row Utility Strip: Intent Pills + Width-Budgeted Enemy Statuses (`+N` tray) + Boss Passive / Elite Trait / Modifier badges + floating Intel/Status trays.
- **Middle Arena:**
  - Unobstructed PixiJS combat stage (`COMBAT_ENEMY_X=304, COMBAT_ENEMY_Y=338`, `COMBAT_PLAYER_X=84, COMBAT_PLAYER_Y=392`) + centered Action Callout Banner.
- **Bottom Thumb Zone:**
  - **Floating Relay & Combo Strip:** 3 `ShibuyaSquadSlot` (`battle`) tiles on the left + Player Statuses, sleek Vector **Combo Gauge Plate**, and geometric **`ShibuyaApCore`** cleanly aligned on the right.
  - **Command Console (`ShibuyaDeck`):**
    - Player Vitals Row (`Active Name`, `+GRD`, heartbeat critical icon, `HP/MaxHP`, `FLEE`, `T{turn}`, `i` inspect) + Skewed HP/Trail/Guard bar.
    - **4-Column `ShibuyaSkillCard` Grid** (`h-[94px]` crisp vector tiles).
    - **Dual Action Bar:** `ShibuyaCtaButton` (`yellow` `STRIKE · 1 AP` 1.45fr + `pink` `END TURN ›` 1fr).

### 5.5 PixiJS Stage Coordination (`PixiApp.ts` & `GameStore.ts`)
- `PixiApp.ts`:
  - Update `RUN_PLAYER_X = 195`, `RUN_PLAYER_Y = 392` (centered on the open path above the bottom choice deck).
  - Fine-tune `COMBAT_ENEMY_Y = 338`, `COMBAT_PLAYER_Y = 392` so both fighters sit squarely in the open middle arena.
- `GameStore.ts`:
  - In `syncStage()`, only call `showRunStage(leadId, backdropId)` when `this.run.phase === 'picker'`. For all other non-combat phases (`shop`, `rest`, `reward`, `event`, `vault`, `shrine`, `route`, `ascension`, `summary`), call `showLobbyPreview([], this.run.backdropId)` so their staged HTML visuals never collide with a stray Pixi Chibi.

---

## 6. Verification Plan
1. `npm.cmd test` — All 84 Vitest tests pass (`art-manifest`, `combat-engine`, `tower-run`, `meta-engine`, etc.).
2. `npm.cmd run build` — Zero TypeScript (`tsc --noEmit`) or Vite production bundle errors.
3. Visual & Responsive Verification via local dev server / Playwright screenshot inspection across `390×693` (9:16 reference), `360×640` (compact mobile), and desktop viewport (`1280×800` centered 9:16 shell), verifying Path Picker, Battle HUD, Shop, Rest, Event, Vault, Shrine, Route Fork, Reward, and Summary for zero overflow, zero border clipping, and crisp Neo-Shibuya aesthetics.
