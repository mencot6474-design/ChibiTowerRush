# Chibi Tower Rush Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline/native execution — user explicitly requested no subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete Jobmania-inspired 2D vertical (`9:16`) roguelike tower RPG **Chibi Tower Rush** on PixiJS v8 + TypeScript + Vite + Tailwind CSS v4 + Vitest, uniting all 92 animated Chibi sprites as playable 3-slot tag-team "Jobs", turn-based AP deckbuilder combat, 1-of-3 Floor Picker, Bosses every 10 floors, Standard/Premium/Special Post-Run Gacha, Chibi Awakening, and Soul Inherit — with freshly generated raster UI icons (zero SVG).

**Architecture:** Strictly decoupled 3-layer frontend: `src/game/` holds 100% pure TypeScript game logic, catalogs, combat, run progression, and meta/gacha state (zero PixiJS or DOM imports, fully tested via Vitest); `src/render/` drives the PixiJS v8 WebGL `390×693` portrait stage, 2-state (`idle.webp` + `attack.webp`) Chibi animations, chapter world backdrops, and 2D VFX; `src/ui/` renders the mobile-first `9:16` Tailwind v4 Lobby, Floor Picker, Battle Hand/Switch Dock, and Modals using custom raster PNG/WebP art under `public/art/`.

**Tech Stack:** PixiJS `^8.9.2` (WebGL 2D), TypeScript `5.8.2`, Vite `6.3.5`, Tailwind CSS `v4.1.3`, Vitest `3.1.1`.

**Spec:** [2026-11-26-chibi-tower-rush-design.md](file:///c:/Users/HDD/Documents/chibi_tower_rush/docs/superpowers/specs/2026-11-26-chibi-tower-rush-design.md)

---

## Global Constraints

- Pure 2D PixiJS v8 WebGL (`preference: 'webgl'`, logical `390×693`, `DPR <= 2`); zero 3D / zero Three.js.
- **Zero SVG** anywhere in `src/` or `public/art/` (no `<svg>` tags, no `.svg` assets). All new UI/icon/card/room/currency/relic/badge art is raster PNG/WebP under `public/art/`.
- Do NOT reference legacy sibling-game icon folders (`public/research/`, `public/enchants/`, `public/relics/`, `public/potions/`, `public/hud/`, `public/badges/`, `public/weathers/`, `public/meteors/`). Only reuse `public/chibi/` (92 characters, loading **only `idle.webp` and `attack.webp`** — never `walk.webp` or `pose.webp`), `public/worlds/` (12 backdrops), and `public/audio/`.
- `src/game/` must have zero imports from `pixi.js` or browser DOM globals (except an injectable storage adapter for persistence) so every rule is unit-tested via `npm.cmd test`.
- Build verification command: `npm.cmd test && npm.cmd run build` must pass cleanly.

---

## Review Focus

1. **Escalating Switch AP Cost & Invalid Switch Rejection:** First switch in a battle costs `0 AP` and increments `switchCost` to `1 AP`; attempting to switch when `ap < switchCost`, or to the already-active slot, returns state unchanged without triggering the Switch Ability. (Pinned in Task 3)
2. **Empty Draw Pile Reshuffle & Exhaustion Safety:** Drawing cards when `drawPile.length < count` deterministically reshuffles `discardPile` without duplicating or dropping cards, and stops cleanly when both piles are empty. (Pinned in Task 3)
3. **Protect Pierced & Lethal DoT Ordering:** `protectPierced` bypasses Guard directly onto HP; lethal `bleed` or `curse` ticks end combat cleanly, clamp HP to `>= 0`, and reject further card plays once combat is finished. (Pinned in Task 3)
4. **Boss Floor 10 Enforcement & Special Post-Run Gacha Fallback:** Every 10th floor (`floor % 10 === 0`) skips the 1-of-3 picker and starts a Boss encounter awarding Gems + Essence + Boss Relic; ending a run populates Special Gacha from encountered enemies, with a safe fallback pool if Floor 1 defeat had zero kills. (Pinned in Tasks 4 & 5)
5. **Corrupted Save Recovery & Invalid Soul Inherit Guards:** Corrupted/missing `localStorage` JSON falls back to a valid starter profile (3 starter Chibis unlocked); attempting Soul Inherit from a locked Chibi, from itself, or with insufficient Gold/Essence fails cleanly without deducting currencies. (Pinned in Task 5)

---

### Task 1: Core Types & 92-Chibi Modular Catalog

**Files:**
- Modify: `src/game/GameTypes.ts`
- Create: `src/game/ChibiCatalog.ts`
- Create: `tests/chibi-catalog.test.ts`

**Interfaces:**
- Consumes: Directory names of all 92 characters in `public/chibi/`.
- Produces:
  - `src/game/GameTypes.ts`: `RarityTier` (`1 | 2 | 3 | 4 | 5`), `StatArchetype` (`'STR' | 'AGI' | 'INT' | 'MHP'`), `ChibiTrait` (`'crimson' | 'frost' | 'chrono' | 'abyss' | 'eclipse' | 'astral'`), `StatusKind`, `ChibiDef`, `AbilityCardDef`, `RelicDef`, `EventDef`, `RoomChoice`, `CombatState`, `TowerRunState`, `OwnedChibiState`, `MetaSaveState`, `GachaBannerKind`, `GachaPullResult`.
  - `src/game/ChibiCatalog.ts`: `CHIBI_CATALOG: readonly ChibiDef[]` (length `92`), `STARTER_CHIBI_IDS: readonly [string, string, string]`, `BOSS_CHIBI_IDS: readonly string[]`, `getChibiById(id: string): ChibiDef`, `getChibisByRarity(rarity: RarityTier): ChibiDef[]`, `computeChibiStats(def: ChibiDef, runLevel: number, stars: number): CoreStats`.

- [ ] **Step 1: Write the failing test in `tests/chibi-catalog.test.ts`**

```ts
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOSS_CHIBI_IDS,
  CHIBI_CATALOG,
  STARTER_CHIBI_IDS,
  computeChibiStats,
  getChibiById,
} from '../src/game/ChibiCatalog';

describe('ChibiCatalog', () => {
  it('registers every folder in public/chibi (92 unique chibis)', () => {
    const folders = fs
      .readdirSync(path.resolve(process.cwd(), 'public/chibi'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    const catalogIds = CHIBI_CATALOG.map((c) => c.id).sort();
    expect(catalogIds.length).toBe(92);
    expect(catalogIds).toEqual(folders);
  });

  it('provides 3 valid starter chibis covering Offense, Magic/Utility, and Guard', () => {
    expect(STARTER_CHIBI_IDS).toHaveLength(3);
    const archetypes = STARTER_CHIBI_IDS.map((id) => getChibiById(id).archetype);
    expect(new Set(archetypes).size).toBe(3);
    expect(archetypes).toContain('MHP');
  });

  it('has boss pool and scales stats with level and awakening stars', () => {
    expect(BOSS_CHIBI_IDS.length).toBeGreaterThanOrEqual(10);
    const starter = getChibiById(STARTER_CHIBI_IDS[0]);
    const lv1 = computeChibiStats(starter, 1, 1);
    const lv10s3 = computeChibiStats(starter, 10, 3);
    expect(lv10s3.maxHp).toBeGreaterThan(lv1.maxHp);
    expect(lv10s3.str + lv10s3.agi + lv10s3.int).toBeGreaterThan(lv1.str + lv1.agi + lv1.int);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test -- tests/chibi-catalog.test.ts`
Expected: FAIL because `ChibiCatalog.ts` does not exist yet.

- [ ] **Step 3: Implement `src/game/GameTypes.ts` and `src/game/ChibiCatalog.ts`**

Define all shared TypeScript interfaces in `src/game/GameTypes.ts`. In `src/game/ChibiCatalog.ts`, map all 92 `public/chibi/*` IDs deterministically to rarity (`1★–5★`), archetype (`STR`/`AGI`/`INT`/`MHP`), trait (`crimson`/`frost`/`chrono`/`abyss`/`eclipse`/`astral`), 3 starter ability IDs, 1 `passiveId`, and 1 `switchAbilityId`, using thematic naming prefixes (`crimson-*` → `crimson`, `frost*` → `frost`, `chrono-*` → `chrono`, `abyss*` → `abyss`, `eclipse-*` → `eclipse`, etc.).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm.cmd test -- tests/chibi-catalog.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/game/GameTypes.ts src/game/ChibiCatalog.ts tests/chibi-catalog.test.ts
git commit -m "feat: add core game types and 92-chibi modular catalog"
```

---

### Task 2: Ability, Relic, Passive, & Event Catalogs

**Files:**
- Create: `src/game/AbilityCatalog.ts`
- Create: `src/game/RelicCatalog.ts`
- Create: `src/game/EventCatalog.ts`
- Create: `tests/catalogs.test.ts`

**Interfaces:**
- Consumes: `AbilityCardDef`, `RelicDef`, `EventDef`, `PassiveDef`, `SwitchAbilityDef` from `src/game/GameTypes.ts`; `CHIBI_CATALOG` from `src/game/ChibiCatalog.ts`.
- Produces:
  - `src/game/AbilityCatalog.ts`: `ABILITY_CATALOG`, `PASSIVE_CATALOG`, `SWITCH_ABILITY_CATALOG`, `getAbilityById(id)`, `getPassiveById(id)`, `getSwitchAbilityById(id)`, `getDraftableAbilities(rng)`.
  - `src/game/RelicCatalog.ts`: `RELIC_CATALOG` (>= 16 distinct relics), `getRelicById(id)`, `pickRandomRelic(ownedIds, rng, bossOnly?)`.
  - `src/game/EventCatalog.ts`: `EVENT_CATALOG` (>= 12 distinct floor events), `pickRandomEvent(rng)`.

- [ ] **Step 1: Write the failing test in `tests/catalogs.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CHIBI_CATALOG } from '../src/game/ChibiCatalog';
import {
  ABILITY_CATALOG,
  getAbilityById,
  getPassiveById,
  getSwitchAbilityById,
} from '../src/game/AbilityCatalog';
import { RELIC_CATALOG } from '../src/game/RelicCatalog';
import { EVENT_CATALOG } from '../src/game/EventCatalog';

describe('Catalog Integrity', () => {
  it('resolves every starter ability, passive, and switch ability referenced by all 92 chibis', () => {
    for (const chibi of CHIBI_CATALOG) {
      expect(chibi.starterAbilityIds).toHaveLength(3);
      for (const abId of chibi.starterAbilityIds) {
        expect(getAbilityById(abId).id).toBe(abId);
      }
      expect(getPassiveById(chibi.passiveId).id).toBe(chibi.passiveId);
      expect(getSwitchAbilityById(chibi.switchAbilityId).id).toBe(chibi.switchAbilityId);
    }
  });

  it('contains rich pools of abilities (>=40), relics (>=16), and events (>=12)', () => {
    expect(ABILITY_CATALOG.length).toBeGreaterThanOrEqual(40);
    expect(RELIC_CATALOG.length).toBeGreaterThanOrEqual(16);
    expect(EVENT_CATALOG.length).toBeGreaterThanOrEqual(12);
    expect(ABILITY_CATALOG.some((a) => a.apCost === 0)).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test -- tests/catalogs.test.ts`
Expected: FAIL because catalog modules do not exist yet.

- [ ] **Step 3: Implement `AbilityCatalog.ts`, `RelicCatalog.ts`, and `EventCatalog.ts`**

Author 42+ declarative abilities covering `STR`, `AGI`, `INT`, `MHP/Guard`, `0 AP` combo/draw/AP-refund utilities, status inflicters (`bleed`, `curse`, `chill`, `blind`, `injury`, `dizzy`, `protectPierced`), and upgrades; 18+ Passives & 12+ Switch Abilities; 16+ Relics; 12+ risk/reward Floor Events.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm.cmd test -- tests/catalogs.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/AbilityCatalog.ts src/game/RelicCatalog.ts src/game/EventCatalog.ts tests/catalogs.test.ts
git commit -m "feat: add ability, passive, switch, relic, and event catalogs"
```

---

### Task 3: Turn-Based Deckbuilder Combat Engine

**Files:**
- Create: `src/game/CombatEngine.ts`
- Create: `tests/combat-engine.test.ts`

**Interfaces:**
- Consumes: `ChibiCatalog`, `AbilityCatalog`, `RelicCatalog`, `GameTypes`.
- Produces:
  - `createCombatState(params: CreateCombatParams): CombatState`
  - `startPlayerTurn(state: CombatState, rng?: () => number): CombatState`
  - `playAbilityCard(state: CombatState, handIndex: number, rng?: () => number): CombatState`
  - `switchActiveChibi(state: CombatState, targetSlotIndex: 0 | 1 | 2, rng?: () => number): CombatState`
  - `endPlayerTurn(state: CombatState, rng?: () => number): CombatState`
  - `getActivePassives(state: CombatState): PassiveDef[]` (merges all 3 equipped Chibis' passives + any Soul Inherit passives)

- [ ] **Step 1: Write the failing tests in `tests/combat-engine.test.ts` (including Review Focus #1, #2, #3)**

Test cases to pin:
1. Starts combat with shared HP/Guard pool, 3 slots, all 3 passives + inherited passives active, `switchCost === 0`, base `ap >= 3`, drawn hand, and telegraphed enemy intent.
2. **Review Focus #1 (Escalating Switch AP Cost & Invalid Switch):** First `switchActiveChibi` costs `0 AP`, swaps active slot, triggers Switch Ability, and raises `switchCost` to `1`. Second switch costs `1 AP` and raises `switchCost` to `2`. Attempting to switch when `ap < switchCost` or to the already-active slot returns unchanged state without triggering Switch Ability.
3. **Review Focus #2 (Reshuffle & Exhaustion):** Drawing 5 cards when `drawPile` has 2 and `discardPile` has 4 reshuffles discard into draw without losing/duplicating cards; drawing when both piles are empty stops cleanly without throwing.
4. **Review Focus #3 (Protect Pierced & Lethal DoT):** Attack with `protectPierced` deals damage directly to HP while leaving Guard intact; lethal `bleed`/`curse` clamps HP to `0`, marks `outcome: 'victory' | 'defeat'`, and subsequent `playAbilityCard` calls are no-ops.
5. Enemy intent executes against Guard first then HP, respects `chill`/`dizzy`/`blind`, and boss multi-turn intent rotates (`charge` → `nuke` → `debuff`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test -- tests/combat-engine.test.ts`
Expected: FAIL because `CombatEngine.ts` does not exist.

- [ ] **Step 3: Implement `src/game/CombatEngine.ts`**

Pure immutable state transitions with a combat event log (`lastEvents: CombatVisualEvent[]`) so PixiJS can play matching attack/switch/hit/status VFX without coupling combat logic to rendering.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm.cmd test -- tests/combat-engine.test.ts`
Expected: PASS (all combat & Review Focus tests).

- [ ] **Step 5: Commit**

```bash
git add src/game/CombatEngine.ts tests/combat-engine.test.ts
git commit -m "feat: implement turn-based deckbuilder combat engine with 3-slot switch"
```

---

### Task 4: Tower Run Engine (Floor Picker, Shop, Rest, Event, Bosses Every 10 Floors)

**Files:**
- Create: `src/game/TowerRunEngine.ts`
- Modify: `src/game/TowerRunLogic.ts` (keep or re-export cleanly if needed, then retire legacy stub)
- Modify: `tests/tower-run.test.ts`

**Interfaces:**
- Consumes: `ChibiCatalog`, `AbilityCatalog`, `RelicCatalog`, `EventCatalog`, `CombatEngine`.
- Produces:
  - `startTowerRun(teamSlots: EquippedChibiSlot[], startingGold: number, rng?: () => number): TowerRunState`
  - `generateFloorChoices(floor: number, rng?: () => number): RoomChoice[]` (returns 3 choices on non-boss floors, 1 forced Boss choice on `floor % 10 === 0`)
  - `selectFloorChoice(run: TowerRunState, choiceIndex: number, rng?: () => number): TowerRunState`
  - `resolveCombatVictory(run: TowerRunState, combat: CombatState, rng?: () => number): TowerRunState` (awards EXP/Level-up up to team Max Level Cap, Gold, Gems/Essence on Boss, tracks `encounteredEnemyIds` for Special Gacha, opens reward draft)
  - `pickRewardCard(run: TowerRunState, cardId: string | null): TowerRunState`
  - `buyShopItem(run: TowerRunState, itemId: string): TowerRunState`
  - `resolveRestAction(run: TowerRunState, action: 'heal' | 'upgrade' | 'remove', cardIndex?: number): TowerRunState`
  - `resolveEventChoice(run: TowerRunState, optionIndex: number, rng?: () => number): TowerRunState`
  - `getChapterBackdropId(floor: number): string` (cycles `public/worlds/` every 10 floors)

- [ ] **Step 1: Write failing tests in `tests/tower-run.test.ts` (including Review Focus #4)**

Test cases to pin:
1. Starts at Floor 1, Level 1 with 9-card starter deck (3 per Chibi) and 3 Floor Picker choices.
2. **Review Focus #4 (Boss Every 10 Floors):** Floor 10, 20, 30 always return a single forced `boss` choice (never a 3-room picker); defeating Floor 10 Boss awards `gems > 0`, `essence > 0`, a Boss Relic, and advances to Floor 11 with a new `getChapterBackdropId(11)` world backdrop.
3. Tracks `encounteredEnemyIds` across Combat/Elite/Boss rooms so Special Post-Run Gacha has the exact encountered pool.
4. Shop deducts Gold and adds Ability/Relic or removes a card; Rest heals `% MHP` clamped to `maxHp`; Event applies risk/reward cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test -- tests/tower-run.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/game/TowerRunEngine.ts`**

Pure functions handling the entire tower run state machine (`phase: 'picker' | 'combat' | 'reward' | 'shop' | 'rest' | 'event' | 'summary'`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm.cmd test -- tests/tower-run.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/TowerRunEngine.ts src/game/TowerRunLogic.ts tests/tower-run.test.ts
git commit -m "feat: implement tower run engine with 1-of-3 floor picker and 10-floor bosses"
```

---

### Task 5: Meta Progression Engine (Gacha, Special Post-Run Gacha, Awakening, Soul Inherit, Save/Load)

**Files:**
- Create: `src/game/MetaEngine.ts`
- Create: `tests/meta-engine.test.ts`

**Interfaces:**
- Consumes: `ChibiCatalog`, `AbilityCatalog`, `GameTypes`.
- Produces:
  - `createInitialMetaSave(): MetaSaveState` (3 starter Chibis unlocked, equipped in slots 0–2, starting Gold/Gems)
  - `loadMetaSave(rawJson: string | null): MetaSaveState`
  - `serializeMetaSave(save: MetaSaveState): string`
  - `applyRunCompletion(save: MetaSaveState, summary: RunSummary): MetaSaveState` (banks Gold/Gems/Essence, updates `bestFloor`, unlocks Special Post-Run Gacha pool from `encounteredEnemyIds` with fallback pool if empty)
  - `pullGacha(save: MetaSaveState, banner: GachaBannerKind, count: 1 | 10, rng?: () => number): { save: MetaSaveState; results: GachaPullResult[] }` (Standard = Gold, Premium = Gems with pity, Special = Gold post-run encountered pool; duplicates add Awakening shards or convert to Essence at `5★`)
  - `awakenChibi(save: MetaSaveState, chibiId: string): MetaSaveState` (raises `stars` up to 5 using shards/Essence)
  - `equipSoulInherit(save: MetaSaveState, targetChibiId: string, donorChibiId: string): MetaSaveState` (borrows donor's Passive onto target using Essence + Gold without consuming donor)
  - `setTeamSlot(save: MetaSaveState, slotIndex: 0 | 1 | 2, chibiId: string): MetaSaveState`

- [ ] **Step 1: Write failing tests in `tests/meta-engine.test.ts` (including Review Focus #4 & #5)**

Test cases to pin:
1. **Review Focus #5 (Corrupted Save Recovery):** `loadMetaSave(null)` and `loadMetaSave('{bad json')` return a valid starter profile with all 3 `STARTER_CHIBI_IDS` unlocked and equipped.
2. Standard Gacha deducts Gold, Premium Gacha deducts Gems and respects pity guarantee, duplicate pull grants shards / Essence without losing the Chibi.
3. **Review Focus #4 (Special Post-Run Gacha):** `applyRunCompletion` unlocks `specialGachaPool` from `encounteredEnemyIds`, and falls back to non-empty common enemy pool if `encounteredEnemyIds` is empty (Floor 1 instant defeat).
4. **Review Focus #5 (Soul Inherit Guards):** `equipSoulInherit` fails cleanly (no currency spent) if donor is locked, if `donorChibiId === targetChibiId`, or if Gold/Essence is insufficient; succeeds when valid, attaches donor's `passiveId` to target, and leaves donor intact.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test -- tests/meta-engine.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/game/MetaEngine.ts`**

Pure immutable meta progression and JSON serialization/validation logic.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm.cmd test -- tests/meta-engine.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/MetaEngine.ts tests/meta-engine.test.ts
git commit -m "feat: add meta engine for gacha, special banner, awakening, and soul inherit"
```

---

### Task 6: Custom Raster UI & Icon Asset Pack (Zero SVG)

**Files:**
- Create: `public/art/*.png` (freshly generated illustrated raster icons — currencies: `gold.png`, `gem.png`, `essence.png`; room icons: `room-combat.png`, `room-elite.png`, `room-boss.png`, `room-event.png`, `room-rest.png`, `room-shop.png`, `room-treasure.png`; stat/card emblems: `stat-str.png`, `stat-agi.png`, `stat-int.png`, `stat-guard.png`, `stat-skill.png`; badges/relics: `rarity-1.png`..`rarity-5.png`, `relic-default.png` + core relic icons)
- Create: `src/game/ArtManifest.ts`
- Create: `tests/art-manifest.test.ts`

**Interfaces:**
- Consumes: `assetUrl` from `src/game/AssetUrl.ts`.
- Produces: `ART_MANIFEST` typed lookup map returning `assetUrl('art/...')` for every currency, room kind, stat/card emblem, rarity badge, and relic icon.

- [ ] **Step 1: Write failing test in `tests/art-manifest.test.ts`**

Verify every path in `ART_MANIFEST` exists on disk under `public/art/`, ends in `.png` or `.webp`, contains zero `.svg` files, and zero references to legacy sibling folders (`research/`, `enchants/`, `relics/`, `potions/`, `hud/`, `badges/`, `weathers/`, `meteors/`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test -- tests/art-manifest.test.ts`
Expected: FAIL.

- [ ] **Step 3: Generate fresh raster PNG assets into `public/art/` and implement `src/game/ArtManifest.ts`**

Generate cohesive, crisp illustrated game icons (high-contrast glossy fantasy RPG raster sprites with transparent backgrounds, rendered to PNG) — zero SVG files or inline SVGs.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm.cmd test -- tests/art-manifest.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add public/art src/game/ArtManifest.ts tests/art-manifest.test.ts
git commit -m "feat: add custom raster art pack and art manifest (zero SVG)"
```

---

### Task 7: PixiJS v8 Pure 2D Battle Stage & Chibi Tag-In Renderer

**Files:**
- Modify: `src/render/PixiApp.ts`

**Interfaces:**
- Consumes: `assetUrl` (`src/game/AssetUrl.ts`), `CombatState`, `CombatVisualEvent` (`src/game/GameTypes.ts`), `getChapterBackdropId` (`src/game/TowerRunEngine.ts`).
- Produces:
  - `TowerPixiStage.mount(host: HTMLElement): Promise<void>`
  - `TowerPixiStage.showLobbyPreview(teamIds: string[], backdropId: string): Promise<void>`
  - `TowerPixiStage.syncCombat(combat: CombatState, backdropId: string): Promise<void>`
  - `TowerPixiStage.playVisualEvents(events: CombatVisualEvent[]): void` (plays `attack.webp` lunge on attacks & tag-in flash on switch, hit-shake, floating damage/guard/status popups, boss aura pulse — using only `idle.webp` and `attack.webp`)
  - `TowerPixiStage.destroy(): void`

- [ ] **Step 1: Implement upgraded `TowerPixiStage` in `src/render/PixiApp.ts`**

Keep WebGL `390×693` DPR `<= 2` portrait scaling. Render `public/worlds/<backdropId>.webp` full-bleed inside the arena with subtle vignette, active player Chibi on the lower-left/center pad + subtle bench silhouettes or tag-in portal, enemy/boss Chibi on the upper pad (scaled larger for Bosses), smooth idle bobbing, and lightweight 2D canvas VFX particles (slash arc, switch burst ring, floating damage text).

- [ ] **Step 2: Verify TypeScript compilation**

Run: `npm.cmd run build`
Expected: PASS with zero TS/Vite errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/PixiApp.ts
git commit -m "feat: upgrade PixiJS v8 stage with chapter worlds, 4-pose chibis, and battle VFX"
```

---

### Task 8: Mobile `9:16` Lobby, Gacha, Soul Inherit, Floor Picker, & Battle HUD + App Bootstrap

**Files:**
- Create: `src/ui/LobbyView.ts` (Home/Play button, 3-Slot Team Builder, Gacha screen with Standard/Premium/Special banners, Roster screen with Awakening & Soul Inherit modals)
- Create: `src/ui/BattleHud.ts` (Top Floor/HP/Guard/Relic bar, Enemy Intent badge, Hand of Ability Cards with AP cost & raster emblems, 3-Slot Chibi Switch Dock showing escalating Switch AP cost, End Turn button)
- Create: `src/ui/RunModals.ts` (1-of-3 Floor Picker cards, Post-Battle Ability Draft, Shop, Rest, Event, Boss Victory, and Run Summary + Special Post-Run Gacha shortcut)
- Create: `src/ui/AppController.ts` (Connects `MetaEngine`, `TowerRunEngine`, `CombatEngine`, `TowerPixiStage`, `localStorage`, and `crazygames.ts`)
- Modify: `src/main.ts`
- Modify: `src/styles/global.css`
- Modify: `GAME_MAP.md`

**Interfaces:**
- Consumes: All `src/game/*` engines, `ART_MANIFEST`, `TowerPixiStage`.
- Produces: Full playable end-to-end game mounted in `#pixiRoot` + `#hudRoot`.

- [ ] **Step 1: Implement `src/ui/LobbyView.ts`, `src/ui/BattleHud.ts`, `src/ui/RunModals.ts`, and `src/ui/AppController.ts`**

All UI elements use custom raster icons from `ART_MANIFEST` (`<img src="...">`), zero `<svg>` tags, thumb-zone mobile `9:16` ergonomics, and crisp visual hierarchy.

- [ ] **Step 2: Wire `src/main.ts`, polish `src/styles/global.css`, and update `GAME_MAP.md`**

Update `src/main.ts` to boot `AppController` and sync `GAME_MAP.md` with the final folder structure.

- [ ] **Step 3: Run full verification (Zero SVG check + Unit Tests + Production Build)**

Run: `npm.cmd test && npm.cmd run build`
And check zero `<svg` occurrences in `src/`.
Expected: All Vitest suites PASS, `tsc --noEmit` + `vite build` PASS, 0 SVG occurrences in `src/`.

- [ ] **Step 4: Commit**

```bash
git add src/ui src/main.ts src/styles/global.css GAME_MAP.md
git commit -m "feat: wire full mobile 9:16 UI, lobby, gacha, floor picker, and battle HUD"
```
