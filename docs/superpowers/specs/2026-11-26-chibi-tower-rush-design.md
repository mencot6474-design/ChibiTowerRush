# Chibi Tower Rush — Design Document

**Date:** 2026-11-26  
**Platform:** Mobile-first Vertical (`9:16`, logical `390×693`) Web / CrazyGames  
**Engine & Stack:** PixiJS v8 (pure 2D WebGL, zero 3D), TypeScript, Vite, Tailwind CSS v4, Vitest

---

## 1. Intent & Why

Build a deeply replayable 2D vertical roguelike tower-climbing RPG inspired by **Jobmania: Eternal Dungeon**, reimagined around a large collectible roster of **92 animated Chibi characters** (`public/chibi/`).

In Jobmania, the core addiction comes from endless floor-by-floor decision making (Floor Picker), tactical turn-based AP/deckbuilding, high-stakes Bosses every 10 floors, and juggling 3 equipped Jobs with escalating-AP Switch Abilities. However, Jobmania separates "Heroes" from "Jobs" and relies on consumable Job Crafting. **Chibi Tower Rush** unifies Jobs into Chibis (**Chibi = Job**), turning every mid-battle switch into a physical animated character tag-in on the PixiJS stage, and replaces consumable Job Crafting with **Soul Inherit + Chibi Awakening** so every collected Chibi stays permanently valuable without ever being destroyed.

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
- Deliver the complete Jobmania-inspired loop in one cohesive vertical `9:16` game:
  - **Lobby & Meta:** 3-Slot Team Builder, Standard/Premium/Special Post-Run Gacha, Chibi Awakening (`1★–5★`), and Soul Inherit (borrowing passives across the 92-Chibi roster).
  - **Tower Run:** Always start at Floor 1 / Level 1, climb endlessly with a **1-of-3 Floor Picker** (Combat, Elite, Event, Rest, Shop, Treasure) and a **Boss every 10th floor**.
  - **Combat:** Turn-based deckbuilding with **AP economy**, **3-Slot Chibi Tag-Team** (1 Center Active + 2 Side), **Passive Inheritance** from all 3 slots, **Escalating-AP Switch Abilities**, **4 Core Stats** (`STR`, `AGI`, `INT`, `MHP/Guard`), **Status Effects**, and **Relics**.
- Make all **92 Chibi characters** (using only `idle.webp` and `attack.webp` sprites for lightweight mobile performance) playable and encounterable as enemies/bosses via a modular, data-driven catalog.
- Keep all game rules, combat math, deck/AP logic, gacha, and progression in pure TypeScript (`src/game/`) with full Vitest coverage, cleanly decoupled from PixiJS rendering (`src/render/`) and HUD (`src/ui/`).

### Non-Goals
- No 3D rendering (zero Three.js).
- No multiplayer, PvP, or backend server (offline-first `localStorage` persistence + CrazyGames SDK v3 hooks).
- No consumable Job Crafting tree with multi-ingredient recipes.
- No pay-to-win real-money IAP store (all Gems/Gold earned through gameplay milestones and optional CrazyGames rewarded hooks if enabled later).

### Anti-Goals (Failure Conditions)
- **No SVG icons or cheap vector UI art.** All new UI icons, card type emblems, room picker icons, currency icons, relic icons, and rarity frames must be custom-generated illustrated raster assets (PNG/WebP) cohesive with the Chibi art style.
- **No recycling sibling-game mechanics or icon packs.** Do NOT reuse leftover icon folders from the previous game (`public/research/`, `public/enchants/`, `public/relics/`, `public/potions/`, `public/hud/`, `public/badges/`, `public/weathers/`, `public/meteors/`). Only `public/chibi/`, `public/worlds/`, and `public/audio/` are kept as base assets.
- **No dead/unplayable Chibis.** Even `1★–2★` Chibis must have distinct passives/switch effects so players want to pull them for Soul Inherit and early synergy.

---

## 3. Approaches Considered

| Approach | Summary | Tradeoffs |
|---|---|---|
| **A. Full Core Loop Terstruktur *(Selected)*** | Build the complete decoupled architecture (`src/game/` pure TS + Vitest, `src/render/` PixiJS v8 stage, `src/ui/` mobile `9:16` HUD) covering Lobby, Gacha, Soul Inherit, Tower Floor Picker, Bosses, and Turn-Based Deckbuilder Combat, backed by a modular 92-Chibi catalog and a freshly generated core raster icon pack (zero SVG). | Balanced delivery speed, visual cohesion, and long-term maintainability; polish/expansion layers cleanly onto tested foundations. |
| **B. Combat-First Prototype** | Build only Battle + 3-Slot Switch + Floor Picker + Floor 10 Boss first; add Lobby, Gacha, Gems, and Soul Inherit in a second phase. | Fastest to playtest raw combat, but delays the core collection/gacha motivation that justifies 92 Chibis. |
| **C. Asset-Heavy First** | Generate the entire final art catalog and hand-author every Chibi/relic/event asset before building the game engine. | Looks polished immediately, but delays playable testing and risks re-generating art if mechanics shift. |

**Decision:** **Approach A** was chosen by the user so all pillars of the Jobmania-inspired Chibi loop work together from the start on a clean, testable foundation.

---

## 4. Core Game Design

### 4.1 Chibi = Job (92-Character Roster & 3-Slot Tag-Team)
- There is no separate "Hero" vs "Job" split. **Every Chibi IS a playable unit/job.**
- **3 Equipped Slots:** Before starting a run, the player equips **3 Chibis** (new players start with **3 starter Chibis** unlocked—covering Offense, Utility/Magic, and Guard—so 3-slot switching works from Run 1):
  - **Center Slot (Active):** Currently fighting on the PixiJS stage; determines active sprite and primary stat scaling.
  - **Left & Right Slots (Side/Bench):** Visible as compact portrait/tag buttons in the thumb zone.
  - **Shared HP & Guard Pool *(Builder Call)*:** Like Jobmania, the team shares **one unified HP & Guard bar** (computed from the 3 equipped Chibis' MHP), so switching is about tactical effects, passives, and stat scaling rather than 3 separate health bars.
- **Passive Inheritance:** Passives from **all 3 equipped Chibis** (plus any Soul Inherit slot) remain active simultaneously throughout combat.
- **Switch Ability & Escalating AP Cost:**
  - Tapping a Side Chibi swaps it into the Center Slot, playing a physical tag-in animation (`attack.webp` + VFX flash) on the PixiJS stage and **immediately triggering its Switch Ability** (e.g., instant Guard, Heal, Bleed burst, AP refund, or Card Draw).
  - Switch AP cost starts at **0 AP** per battle and **increases by +1 AP** after each switch within that battle (`0 → 1 → 2 → 3...`), preventing infinite free loops while rewarding tactical rotations.
- **Rarity & Archetypes:**
  - 92 Chibis are categorized into **4 Rarity Tiers** (`1★ Common`, `2★ Rare`, `3★ Epic`, `4★–5★ Legendary`) and **4 Primary Stat Archetypes** (`STR`, `AGI`, `INT`, `MHP/Guard`), plus thematic traits (e.g., *Crimson/Bleed*, *Frost/Guard*, *Chrono/AP-Draw*, *Abyss/Curse*, *Eclipse/Burst*).

### 4.2 Turn-Based Deckbuilder Combat & AP Economy
- **Deck Construction:** At run start, the player's **Ability Deck** is formed from the **Starter Abilities** of their 3 equipped Chibis (e.g., 3 cards per Chibi = 9-card starter deck). Clearing rooms, opening chests, visiting shops, and surviving events add new abilities (or allow removing weak cards).
- **Turn Loop:**
  1. **Player Turn Start:** Refresh AP (base `3 AP`, modifiable by passives/relics/AGI effects), draw hand (base `4` cards), resolve start-of-turn status effects, and display the enemy's **Telegraphed Intent** (Attack damage, Multi-hit, Guard, Buff, Debuff, or Boss Charge).
  2. **Player Actions:** Play abilities by spending AP (including `0 AP` combo/utility cards, draw cards, and AP-generating cards) and/or **Switch Chibi**. Playing an attack switches the active Chibi sprite briefly to `attack.webp` with lunge/hit VFX.
  3. **End Turn:** Unplayed hand discards; enemy executes its telegraphed intent against the player's **Guard (Protect)** first, then **HP**; end-of-turn DoTs tick.
- **Victory / Defeat:** Defeating the enemy grants **Run EXP** (leveling up in-run from Level 1 up to the team's Max Level Cap), **Gold**, and a post-battle reward picker (e.g., pick 1 of 3 new Ability Cards, or Skip for bonus Gold). Reaching `0 HP` ends the run and triggers the **Run Summary + Special Post-Run Gacha**.

### 4.3 Four Core Stats & Status Effects
- **Core Stats** (sum of active/side Chibi base stats scaled by in-run Level & Awakening Stars):
  - `STR` — Scales physical attacks and multi-hit combo cards.
  - `AGI` — Scales fast strikes, evasion/dodge chance, and draw/cycle abilities.
  - `INT` — Scales elemental/magic spells and healing abilities.
  - `MHP / Guard (Protect)` — Determines Max HP, shield strength, and MHP-scaling / Counter damage (critical for deep floors).
- **Status Effects:**
  - **Buffs:** `STR Up`, `AGI Up`, `INT Up`, `Protect/Guard`, `Counter`, `Regen`.
  - **Debuffs:** `Chill` (reduces enemy attack), `Blind` (chance to miss), `Injury` (reduces healing), `Dizzy` (interrupts/weakens next intent), `Protect Pierced` (bypasses Guard).
  - **DoTs:** `Bleed` (scales with stacks/hits), `Curse` (heavy ticking damage / anti-boss scaling).

### 4.4 Tower Run, Floor Picker, & Bosses Every 10 Floors
- **Run Start:** Every run begins at **Floor 1, Level 1**. World backdrop (`public/worlds/`) transitions every 10 floors to mark a new Tower Chapter.
- **Floor Picker (Non-Boss Floors):** Before each floor (Floors 1–9, 11–19, etc.), the player chooses **1 of 3 room cards**:
  - **Combat:** Standard enemy drawn from the 92-Chibi roster; rewards EXP, Gold, and Ability draft.
  - **Elite:** Stronger Chibi enemy with enhanced intent; rewards higher Gold, Essence, and a **Relic**.
  - **Event / Mystery:** Short risk/reward choice (e.g., trade HP for a rare Ability/Relic, gamble Gold, cleanse/upgrade a card, or encounter a surprise ambush).
  - **Rest:** Heal `% MHP`, upgrade an Ability card, or remove 1 card from deck.
  - **Shop:** Spend Gold on Abilities, Relics, Healing, or Card Removal.
  - **Treasure:** Free Relic, Gold cache, or rare Ability draft.
- **Boss Floors (Every 10th Floor — 10, 20, 30, ...):**
  - No room picker — direct confrontation with a **Chapter Boss** (large-scale Chibi from boss-tier pool like `abyssal-leviathan`, `eclipse-monarch`, `ashen-titan`, etc.).
  - Bosses feature high MHP, multi-turn scripted intent rotations (e.g., Charge → Heavy Nuke → Debuff), and reward **Gems**, **Chibi Essence**, a **Boss Relic**, and full/partial recovery before the next chapter.
- **Endless Scaling:** Runs continue past Floor 10/20/30+ indefinitely with exponential enemy scaling; Best Floor is tracked permanently.

### 4.5 Relics
- Passive items collected during a run (reset each run) that define build identity — e.g., bonus Guard on Switch, +1 AP on turn 1, Bleed/Curse amplifiers, Gold multipliers, or MHP-on-kill scaling.
- Displayed in a compact scrollable strip below the top HUD bar with tap-to-inspect tooltips.

### 4.6 Meta Progression: Currencies, Gacha, Awakening, & Soul Inherit
- **Currencies (3 clean currencies):**
  - **Gold:** Earned during tower runs (from battles, elites, chests, skipping rewards). Can be spent in-run at **Shops**, and banked Gold is used in the Lobby for **Standard Gacha** and **Special Post-Run Gacha**.
  - **Gems (Crystals):** Earned from defeating Bosses (every 10 floors), first-clear floor milestones, and achievements. Used in the Lobby for **Premium Gacha** and **Rotating Trait/Element Gacha**.
  - **Chibi Essence:** Earned from Elites, Bosses, run completion, and max-star duplicate conversions. Used in the Lobby for **Chibi Awakening** and **Soul Inherit**.
- **Gacha Banners (3 Banners):**
  1. **Standard Gacha (Gold):** Broad pool of `1★–4★` Chibis.
  2. **Premium / Featured Gacha (Gems):** Higher rates for `3★–5★` Chibis with pity counter.
  3. **Special Post-Run Gacha (Gold):** Unlocks automatically at the end of a run (limited pulls per run) featuring a curated pool of **enemies and bosses actually encountered during that run**.
- **Replacement for Job Crafting — Soul Inherit + Chibi Awakening:**
  - **Chibi Awakening (`1★ → 5★`):** Duplicate Chibi pulls automatically grant Awakening progress (or Essence if already `5★`). Higher stars increase the Chibi's **Max Level Cap** in runs, boost base stats, and upgrade Switch Ability potency. No Chibi is ever consumed or lost.
  - **Soul Inherit:** Spend **Chibi Essence + Gold** in the Lobby to unlock and equip **1 borrowed Passive** from any other unlocked Chibi onto a target Chibi's Inherit Slot. The donor Chibi remains fully playable. This preserves Jobmania's deep build-crafting while giving all 92 Chibis lasting value.

---

## 5. Architecture & Technical Boundaries

- **`src/game/` (100% Pure TypeScript, Zero PixiJS/DOM, Vitest-tested):**
  - `GameTypes.ts` — Core contracts for Chibi definitions, Abilities, Status Effects, Relics, Combat State, Floor Picker, Run State, Meta/Save State, Gacha results.
  - `ChibiCatalog.ts` — Modular data-driven registry covering all **92 Chibi IDs** from `public/chibi/`, assigning rarity, archetype (`STR/AGI/INT/MHP`), trait, base stats, starter abilities, passive ID, and switch ability ID.
  - `AbilityCatalog.ts` & `RelicCatalog.ts` & `EventCatalog.ts` — Declarative effect pools for cards, relics, and floor events.
  - `CombatEngine.ts` — Pure state transitions for turn start, AP management, playing cards, escalating-AP Chibi switching, status ticks, enemy intent resolution, win/loss detection.
  - `TowerRunEngine.ts` — Floor progression, 1-of-3 room generation, Boss every 10 floors, Shop/Rest/Event resolution, run rewards & encountered-enemy tracking (for Special Gacha).
  - `MetaEngine.ts` — Gacha pulls (Standard, Premium with pity, Special Post-Run), Awakening star-ups, Soul Inherit equip/unlock, and `localStorage` serialization.
- **`src/render/` (PixiJS v8 Pure 2D WebGL):**
  - `PixiApp.ts` — Logical `390×693` portrait stage (`DPR <= 2`), dynamic `public/worlds/` backdrop per 10-floor chapter, active player Chibi sprite + enemy/boss Chibi sprite using **`idle.webp` + `attack.webp` only** (skipping `walk.webp` and `pose.webp` to cut texture memory in half), tag-in swap flash, hit-shake, floating damage/status numbers, and lightweight 2D canvas VFX.
- **`src/ui/` (Mobile-First `9:16` Tailwind v4 Layer):**
  - Screen router for **Lobby** (Team Builder, Gacha, Chibi Roster/Awakening/Soul Inherit) and **Tower Run** (Top Floor/HP/Guard/Relic HUD, Floor Picker overlay, Battle Hand/AP/3-Slot Switch Dock, Shop/Event/Rest/Reward/Post-Run modals).
  - Uses **exclusively raster illustrated assets** (zero inline or file SVGs).
- **`src/sdk/`:** CrazyGames SDK v3 lifecycle hooks (`gameplayStart`, `gameplayStop`, `happytime` on Boss kills).

---

## 6. Custom Raster Asset Plan (Zero SVG)

All new UI/gameplay graphics will be generated as cohesive, crisp illustrated raster assets (PNG/WebP) stored under `public/art/` (keeping them completely separate from legacy folders):
- **Currencies:** Gold coin, Gem crystal, Chibi Essence orb.
- **Room Picker Icons:** Combat, Elite, Boss, Event/Mystery, Rest, Shop, Treasure.
- **Card / Stat Type Emblems:** `STR` (Sword/Physical), `AGI` (Dagger/Speed), `INT` (Staff/Magic), `Guard` (Shield/MHP), `Skill/Utility`.
- **Rarity Frames / Badges:** `1★ Common`, `2★ Rare`, `3★ Epic`, `4★–5★ Legendary`.
- **Relic Icons:** Freshly generated core relic set for the run.

---

## 7. Left to the Builder

The following implementation details are intentionally left to the implementation plan and builder:
- Exact numeric tuning curves (base HP/ATK/Guard formulas, floor-by-floor enemy scaling exponents, gacha drop rates and pity thresholds, Awakening stat multipliers, Soul Inherit Essence costs).
- Exact mapping of which of the 92 Chibi IDs get which specific starter cards/passives/switch abilities (provided all 92 IDs from `public/chibi/` are registered, balanced across rarities/archetypes, and testable).
- Exact list of initial Ability Cards (target ~40–60 distinct modular cards), Relics (~15–20), and Floor Events (~12–15).
- Specific PixiJS VFX animation timings, easing curves, and sound-effect mappings from `public/audio/`.
- Save-state schema versioning and migration helper structure.
