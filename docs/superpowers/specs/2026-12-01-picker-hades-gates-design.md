# Choose Your Path — 3 Hades Gates at the Crossroads (Option 3)

**Date:** 2026-12-01  
**Scope:** `run.phase === 'picker'` in `RunPhasesScreen.tsx`, `ShibuyaUiKit.tsx`, `PixiApp.ts`, `global.css`.

## Problem
In the previous layout, the Hero stood in the center of the canvas while 3 small room cards sat flat at the very bottom edge with cryptic labels (`GREEN ?`, `◆ GOLD · BOON`). First-time players did not immediately perceive that they were standing at a 3-way fork choosing which room to walk into, nor what each card actually does.

## Design (Option 3: 3 Hades Gates at the Crossroads)
1. **Top (`RunTopBar`):** Unchanged (`showVitals` + `data-tutorial-target="sector-gauge"` preserved).
2. **Upper-Center Prompt Banner:** High-contrast `CHOOSE YOUR PATH` (or `BOSS CHAMBER`) ribbon with plain instruction: `TAP 1 GATE TO ENTER · B{floor}F`.
3. **Center Arena — Floating Hades Gate Cards:**
   - Supports 1 (Boss / single remaining), 2 (after fleeing a room), or 3 (standard fork) choices cleanly.
   - Standard 3-gate layout uses a subtle V-arc (center gate elevated `-translate-y-2`) with 100% opaque high-contrast obsidian portal framing, subtle side arch accents, and accent-colored radial portal glow behind the room artwork.
   - Each gate has 4 crystal-clear layers:
     1. **Top Gate Tag Strip** with custom geometric SVG micro-icon + plain category (`BATTLE`, `ELITE!`, `SAFE!`, `TREASURE`, `SHOP`, `REST`, `MYSTERY`, `RISK!`, `SHRINE`, `RIFT`, `BOSS`). Preserves `BATTLE` text so `scripts/smoke-check.mjs` selectors stay green.
     2. **Portal Window** showing the enemy Chibi or room art with subtle portal glow & ground shadow.
     3. **Readable Name + Plain Effect Line** (e.g. `+Gold & Buff`, `Free Gift · No Fight`, `Relic & Loot`, `Heal HP or Exit`, `Hard · +Relic`).
     4. **Explicit Bottom CTA Strip** (`FIGHT ›`, `ENTER ›`, `OPEN ›`, `HEAL ›`, `SHOP ›`, `ENGAGE BOSS ›`) so newcomers immediately recognize each gate is tappable.
4. **3-Way Neon Crossroads Connector (`↖ ↑ ↗`):**
   - Lightweight inline SVG directly beneath the gates connecting the Hero's lower-center crossroads position up to each gate's center bottom in that gate's exact accent color, with crisp upward chevrons and subtle reduced-motion-safe animated flow.
5. **Lower-Center Crossroads (PixiJS Hero):**
   - `RUN_PLAYER_Y` moved from `398` → `615` (`playerTargetH = 132`) inside `src/render/PixiApp.ts` (exclusively used by `picker` via `showRunStage`).
   - Ground shadow automatically tracks `RUN_PLAYER_Y + 2`.
   - Hero stands cleanly in the open lower stage looking up at the 3 gates, above a slim bottom chapter footer strip (`CH.{chapter} · {chapterMod.summary} · BOSS B{nextBoss}F`) across `360×640`, `390×693`, `390×844`, and desktop viewports.

## Invariants
- Zero raw OS emojis; custom SVG micro-icons or manifest art only.
- Zero translucent stacked overlays; gates are 100% opaque.
- `data-tutorial-target="sector-gauge"` untouched.
- `scripts/smoke-check.mjs` combat selector untouched (`BATTLE`).
- Reduced motion (`.ctr-reduced-motion` and `prefers-reduced-motion`) disables path flow animation.
