import type { ChibiTrait, MaterialDef, SixStarRecipe } from './GameTypes';

export const META_SHOP_MATERIAL_GEM_PRICE = 2500;
export const SIX_STAR_CRAFT_GOLD_COST = 25000;
const SIX_STAR_BOSS_MAT_COUNT = 8;
const SIX_STAR_ENEMY_MAT_MULT = 30; // 4/3/2 -> 120/90/60

/**
 * 21 Crafting Materials:
 * - 12 Unique Chapter Boss Materials (1 per Chapter 1-12 Boss)
 * - 6 Trait Materials dropped by normal & elite Tower enemies
 * - 3 Rare Meta Shop Catalysts (2,500 Gems each)
 */
export const MATERIAL_CATALOG: readonly MaterialDef[] = [
  // === 12 UNIQUE CHAPTER BOSS MATERIALS ===
  { id: 'mat-boss-ruins', name: 'Ashen Titan Core', kind: 'boss', chapterId: 'ruins', icon: 'enchants/quaking.webp', color: '#f97316', description: 'Dropped by Ch.1 Ruins Boss (B10F).' },
  { id: 'mat-boss-underground', name: 'Obsidian Crest', kind: 'boss', chapterId: 'underground', icon: 'relics/overlord_sigil.webp', color: '#94a3b8', description: 'Dropped by Ch.2 Underground Boss (B20F).' },
  { id: 'mat-boss-magma', name: 'Crimson King Seal', kind: 'boss', chapterId: 'magma', icon: 'meteors/bloodmoon.webp', color: '#ff3358', description: 'Dropped by Ch.3 Magma Boss (B30F).' },
  { id: 'mat-boss-crystal', name: 'Rime Duchess Heart', kind: 'boss', chapterId: 'crystal', icon: 'relics/frostmoon_chalice.webp', color: '#38bdf8', description: 'Dropped by Ch.4 Crystal Boss (B40F).' },
  { id: 'mat-boss-abyssal', name: 'Leviathan Scale', kind: 'boss', chapterId: 'abyssal', icon: 'relics/abyssal_heart.webp', color: '#a855f7', description: 'Dropped by Ch.5 Abyssal Boss (B50F).' },
  { id: 'mat-boss-chrono', name: 'Chrono Pendulum', kind: 'boss', chapterId: 'chrono', icon: 'relics/celestial_hourglass.webp', color: '#d8ff00', description: 'Dropped by Ch.6 Chrono Boss (B60F).' },
  { id: 'mat-boss-solaris', name: 'Solaris Corona', kind: 'boss', chapterId: 'solaris', icon: 'meteors/celestial.webp', color: '#fbbf24', description: 'Dropped by Ch.7 Solaris Boss (B70F).' },
  { id: 'mat-boss-nightmare', name: 'Nightmare Oculus', kind: 'boss', chapterId: 'nightmare', icon: 'relics/eclipse_nightmare_core.webp', color: '#f43f5e', description: 'Dropped by Ch.8 Nightmare Boss (B80F).' },
  { id: 'mat-boss-astral', name: 'Cosmic Astrolabe', kind: 'boss', chapterId: 'astral', icon: 'relics/chrono_astrolabe.webp', color: '#00f0ff', description: 'Dropped by Ch.9 Astral Boss (B90F).' },
  { id: 'mat-boss-elysium', name: 'Elysian Halo', kind: 'boss', chapterId: 'elysium', icon: 'relics/solaris_elysium_halo.webp', color: '#fde047', description: 'Dropped by Ch.10 Elysium Boss (B100F).' },
  { id: 'mat-boss-starwell', name: 'Starwell Prism', kind: 'boss', chapterId: 'starwell', icon: 'relics/prism_heart.webp', color: '#818cf8', description: 'Dropped by Ch.11 Starwell Boss (B110F).' },
  { id: 'mat-boss-singularity', name: 'Singularity Core', kind: 'boss', chapterId: 'singularity', icon: 'meteors/void.webp', color: '#e879f9', description: 'Dropped by Ch.12 Singularity Boss (B120F).' },

  // === 6 TOWER NORMAL / ELITE ENEMY TRAIT MATERIALS ===
  { id: 'mat-enemy-crimson', name: 'Crimson Ember', kind: 'enemy', trait: 'crimson', icon: 'enchants/blazing.webp', color: '#ff3358', description: 'Dropped by Crimson enemies in the Tower.' },
  { id: 'mat-enemy-frost', name: 'Glacier Shard', kind: 'enemy', trait: 'frost', icon: 'enchants/glacial.webp', color: '#38bdf8', description: 'Dropped by Frost enemies in the Tower.' },
  { id: 'mat-enemy-chrono', name: 'Chrono Cog', kind: 'enemy', trait: 'chrono', icon: 'enchants/timeless.webp', color: '#d8ff00', description: 'Dropped by Chrono enemies in the Tower.' },
  { id: 'mat-enemy-abyss', name: 'Abyssal Dust', kind: 'enemy', trait: 'abyss', icon: 'enchants/cataclysmic.webp', color: '#c084fc', description: 'Dropped by Abyss enemies in the Tower.' },
  { id: 'mat-enemy-eclipse', name: 'Eclipse Fang', kind: 'enemy', trait: 'eclipse', icon: 'enchants/sundering.webp', color: '#f59e0b', description: 'Dropped by Eclipse enemies in the Tower.' },
  { id: 'mat-enemy-astral', name: 'Astral Mote', kind: 'enemy', trait: 'astral', icon: 'enchants/radiant.webp', color: '#00f0ff', description: 'Dropped by Astral enemies in the Tower.' },

  // === 3 META SHOP CATALYSTS (2,500 GEMS EACH) ===
  {
    id: 'mat-shop-sovereign-catalyst',
    name: 'Sovereign Catalyst',
    kind: 'shop',
    gemPrice: META_SHOP_MATERIAL_GEM_PRICE,
    icon: 'relics/starwell_crown.webp',
    color: '#fbbf24',
    description: 'Core catalyst for ★6 Overlord crafting.',
  },
  {
    id: 'mat-shop-astral-alloy',
    name: 'Astral Alloy',
    kind: 'shop',
    gemPrice: META_SHOP_MATERIAL_GEM_PRICE,
    icon: 'relics/astral_orrery.webp',
    color: '#00f0ff',
    description: 'Celestial alloy for ★6 Overlord crafting.',
  },
  {
    id: 'mat-shop-mythic-soulstone',
    name: 'Mythic Soulstone',
    kind: 'shop',
    gemPrice: META_SHOP_MATERIAL_GEM_PRICE,
    icon: 'hud/rift_shard.webp',
    color: '#e879f9',
    description: 'Mythic stone for ★6 Overlord crafting.',
  },
];

const MATERIAL_MAP = new Map<string, MaterialDef>(MATERIAL_CATALOG.map((m) => [m.id, m]));

export const META_SHOP_MATERIALS: readonly MaterialDef[] = MATERIAL_CATALOG.filter((m) => m.kind === 'shop');

export function getMaterialById(id: string): MaterialDef {
  const found = MATERIAL_MAP.get(id);
  if (!found) throw new Error(`Unknown material id: ${id}`);
  return found;
}

export function getBossMaterialIdForChapter(chapterId: string): string {
  const found = MATERIAL_CATALOG.find((m) => m.kind === 'boss' && m.chapterId === chapterId);
  return found?.id ?? 'mat-boss-ruins';
}

export function getEnemyMaterialIdForTrait(trait: ChibiTrait): string {
  return `mat-enemy-${trait}`;
}

export function mergeMaterialCounts(
  base: Record<string, number> | undefined,
  delta: Record<string, number> | undefined,
): Record<string, number> {
  const next: Record<string, number> = { ...(base ?? {}) };
  if (!delta) return next;
  for (const [id, count] of Object.entries(delta)) {
    const n = Math.max(0, Math.floor(count));
    if (n <= 0) continue;
    next[id] = (next[id] ?? 0) + n;
  }
  return next;
}

/**
 * 21 Craft Recipes for all 21 ★6 Chibis.
 * Every recipe requires 6 distinct materials:
 * 2 Chapter Boss drops (8 each) + 3 Tower Enemy drops (120/90/60) + 1 Meta Shop Catalyst (2,500 Gems) + 25,000G.
 */
const RAW_SIX_STAR_RECIPES: readonly SixStarRecipe[] = [
  {
    chibiId: 'crimson-clock-marshal',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-magma', count: 1 },
      { materialId: 'mat-boss-chrono', count: 1 },
      { materialId: 'mat-enemy-crimson', count: 4 },
      { materialId: 'mat-enemy-chrono', count: 3 },
      { materialId: 'mat-enemy-eclipse', count: 2 },
      { materialId: 'mat-shop-sovereign-catalyst', count: 1 },
    ],
  },
  {
    chibiId: 'aegis-wyrm',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-ruins', count: 1 },
      { materialId: 'mat-boss-underground', count: 1 },
      { materialId: 'mat-enemy-astral', count: 4 },
      { materialId: 'mat-enemy-eclipse', count: 3 },
      { materialId: 'mat-enemy-frost', count: 2 },
      { materialId: 'mat-shop-astral-alloy', count: 1 },
    ],
  },
  {
    chibiId: 'chrono-crystallis',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-crystal', count: 1 },
      { materialId: 'mat-boss-chrono', count: 1 },
      { materialId: 'mat-enemy-chrono', count: 4 },
      { materialId: 'mat-enemy-frost', count: 3 },
      { materialId: 'mat-enemy-astral', count: 2 },
      { materialId: 'mat-shop-astral-alloy', count: 1 },
    ],
  },
  {
    chibiId: 'zephyr-raven',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-astral', count: 1 },
      { materialId: 'mat-boss-singularity', count: 1 },
      { materialId: 'mat-enemy-chrono', count: 4 },
      { materialId: 'mat-enemy-abyss', count: 3 },
      { materialId: 'mat-enemy-astral', count: 2 },
      { materialId: 'mat-shop-mythic-soulstone', count: 1 },
    ],
  },
  {
    chibiId: 'gilded-chainking',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-underground', count: 1 },
      { materialId: 'mat-boss-magma', count: 1 },
      { materialId: 'mat-enemy-eclipse', count: 4 },
      { materialId: 'mat-enemy-crimson', count: 3 },
      { materialId: 'mat-enemy-abyss', count: 2 },
      { materialId: 'mat-shop-sovereign-catalyst', count: 1 },
    ],
  },
  {
    chibiId: 'glitch-monarch',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-chrono', count: 1 },
      { materialId: 'mat-boss-singularity', count: 1 },
      { materialId: 'mat-enemy-chrono', count: 4 },
      { materialId: 'mat-enemy-abyss', count: 3 },
      { materialId: 'mat-enemy-eclipse', count: 2 },
      { materialId: 'mat-shop-astral-alloy', count: 1 },
    ],
  },
  {
    chibiId: 'halcyon-twins',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-solaris', count: 1 },
      { materialId: 'mat-boss-elysium', count: 1 },
      { materialId: 'mat-enemy-astral', count: 4 },
      { materialId: 'mat-enemy-frost', count: 3 },
      { materialId: 'mat-enemy-chrono', count: 2 },
      { materialId: 'mat-shop-astral-alloy', count: 1 },
    ],
  },
  {
    chibiId: 'clockwork-twins',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-chrono', count: 1 },
      { materialId: 'mat-boss-starwell', count: 1 },
      { materialId: 'mat-enemy-chrono', count: 4 },
      { materialId: 'mat-enemy-astral', count: 3 },
      { materialId: 'mat-enemy-crimson', count: 2 },
      { materialId: 'mat-shop-sovereign-catalyst', count: 1 },
    ],
  },
  {
    chibiId: 'yukikage-twins',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-crystal', count: 1 },
      { materialId: 'mat-boss-elysium', count: 1 },
      { materialId: 'mat-enemy-frost', count: 4 },
      { materialId: 'mat-enemy-eclipse', count: 3 },
      { materialId: 'mat-enemy-astral', count: 2 },
      { materialId: 'mat-shop-mythic-soulstone', count: 1 },
    ],
  },
  {
    chibiId: 'lullaby-twins',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-nightmare', count: 1 },
      { materialId: 'mat-boss-elysium', count: 1 },
      { materialId: 'mat-enemy-astral', count: 4 },
      { materialId: 'mat-enemy-abyss', count: 3 },
      { materialId: 'mat-enemy-eclipse', count: 2 },
      { materialId: 'mat-shop-mythic-soulstone', count: 1 },
    ],
  },
  {
    chibiId: 'singularity',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-abyssal', count: 1 },
      { materialId: 'mat-boss-singularity', count: 1 },
      { materialId: 'mat-enemy-abyss', count: 4 },
      { materialId: 'mat-enemy-astral', count: 3 },
      { materialId: 'mat-enemy-chrono', count: 2 },
      { materialId: 'mat-shop-mythic-soulstone', count: 1 },
    ],
  },
  {
    chibiId: 'glitch-cheshire',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-nightmare', count: 1 },
      { materialId: 'mat-boss-singularity', count: 1 },
      { materialId: 'mat-enemy-chrono', count: 4 },
      { materialId: 'mat-enemy-abyss', count: 3 },
      { materialId: 'mat-enemy-crimson', count: 2 },
      { materialId: 'mat-shop-mythic-soulstone', count: 1 },
    ],
  },
  {
    chibiId: 'ocular-maw',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-abyssal', count: 1 },
      { materialId: 'mat-boss-nightmare', count: 1 },
      { materialId: 'mat-enemy-abyss', count: 4 },
      { materialId: 'mat-enemy-crimson', count: 3 },
      { materialId: 'mat-enemy-eclipse', count: 2 },
      { materialId: 'mat-shop-sovereign-catalyst', count: 1 },
    ],
  },
  {
    chibiId: 'paradox-twins',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-chrono', count: 1 },
      { materialId: 'mat-boss-astral', count: 1 },
      { materialId: 'mat-enemy-chrono', count: 4 },
      { materialId: 'mat-enemy-crimson', count: 3 },
      { materialId: 'mat-enemy-astral', count: 2 },
      { materialId: 'mat-shop-astral-alloy', count: 1 },
    ],
  },
  {
    chibiId: 'nocturne-twins',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-underground', count: 1 },
      { materialId: 'mat-boss-nightmare', count: 1 },
      { materialId: 'mat-enemy-eclipse', count: 4 },
      { materialId: 'mat-enemy-abyss', count: 3 },
      { materialId: 'mat-enemy-frost', count: 2 },
      { materialId: 'mat-shop-mythic-soulstone', count: 1 },
    ],
  },
  {
    chibiId: 'seraph-paladin',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-solaris', count: 1 },
      { materialId: 'mat-boss-elysium', count: 1 },
      { materialId: 'mat-enemy-astral', count: 4 },
      { materialId: 'mat-enemy-eclipse', count: 3 },
      { materialId: 'mat-enemy-frost', count: 2 },
      { materialId: 'mat-shop-sovereign-catalyst', count: 1 },
    ],
  },
  {
    chibiId: 'crimson-ronin',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-ruins', count: 1 },
      { materialId: 'mat-boss-magma', count: 1 },
      { materialId: 'mat-enemy-crimson', count: 4 },
      { materialId: 'mat-enemy-eclipse', count: 3 },
      { materialId: 'mat-enemy-chrono', count: 2 },
      { materialId: 'mat-shop-sovereign-catalyst', count: 1 },
    ],
  },
  {
    chibiId: 'glitch-warden',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-starwell', count: 1 },
      { materialId: 'mat-boss-singularity', count: 1 },
      { materialId: 'mat-enemy-chrono', count: 4 },
      { materialId: 'mat-enemy-frost', count: 3 },
      { materialId: 'mat-enemy-abyss', count: 2 },
      { materialId: 'mat-shop-astral-alloy', count: 1 },
    ],
  },
  {
    chibiId: 'vesper-reaver',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-solaris', count: 1 },
      { materialId: 'mat-boss-starwell', count: 1 },
      { materialId: 'mat-enemy-eclipse', count: 4 },
      { materialId: 'mat-enemy-crimson', count: 3 },
      { materialId: 'mat-enemy-astral', count: 2 },
      { materialId: 'mat-shop-sovereign-catalyst', count: 1 },
    ],
  },
  {
    chibiId: 'eclipse-monarch',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-magma', count: 1 },
      { materialId: 'mat-boss-nightmare', count: 1 },
      { materialId: 'mat-enemy-eclipse', count: 4 },
      { materialId: 'mat-enemy-crimson', count: 3 },
      { materialId: 'mat-enemy-abyss', count: 2 },
      { materialId: 'mat-shop-mythic-soulstone', count: 1 },
    ],
  },
  {
    chibiId: 'null-prism',
    goldCost: 2000,
    ingredients: [
      { materialId: 'mat-boss-astral', count: 1 },
      { materialId: 'mat-boss-starwell', count: 1 },
      { materialId: 'mat-enemy-abyss', count: 4 },
      { materialId: 'mat-enemy-astral', count: 3 },
      { materialId: 'mat-enemy-frost', count: 2 },
      { materialId: 'mat-shop-astral-alloy', count: 1 },
    ],
  },
];

export const SIX_STAR_RECIPES: readonly SixStarRecipe[] = RAW_SIX_STAR_RECIPES.map((recipe) => ({
  ...recipe,
  goldCost: SIX_STAR_CRAFT_GOLD_COST,
  ingredients: recipe.ingredients.map((ing) => {
    const kind = MATERIAL_MAP.get(ing.materialId)?.kind;
    if (kind === 'boss') {
      return { ...ing, count: SIX_STAR_BOSS_MAT_COUNT };
    }
    if (kind === 'enemy') {
      return { ...ing, count: ing.count * SIX_STAR_ENEMY_MAT_MULT };
    }
    return ing;
  }),
}));

const RECIPE_MAP = new Map<string, SixStarRecipe>(SIX_STAR_RECIPES.map((r) => [r.chibiId, r]));

export function getSixStarRecipe(chibiId: string): SixStarRecipe | null {
  return RECIPE_MAP.get(chibiId) ?? null;
}
