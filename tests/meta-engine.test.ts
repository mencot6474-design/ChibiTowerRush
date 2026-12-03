import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEVEN_STAR_CHIBI_IDS, SIX_STAR_CHIBI_IDS, STARTER_CHIBI_IDS, getChibiById } from '../src/game/ChibiCatalog';
import { EQUIPMENT_CATALOG, computeSynergyBonuses } from '../src/game/EquipmentCatalog';
import { META_SHOP_MATERIALS, META_SHOP_MATERIAL_GEM_PRICE, SIX_STAR_RECIPES, getSixStarRecipe } from '../src/game/MaterialCatalog';
import {
  META_SAVE_VERSION,
  SEVEN_DAY_LOGIN_REWARDS,
  TUTORIAL_COMPLETION_GEMS,
  TUTORIAL_COMPLETION_GOLD,
  applyRunCompletion,
  autoEquipBestGear,
  autoEquipBestSkills,
  autoEquipBestTeam,
  awakenChibi,
  buyShopMaterial,
  claimAllDailyMissionRewards,
  claimCodexMilestone,
  claimDailyMissionReward,
  claimSevenDayLoginReward,
  computeMetaCombatPower,
  computeMetaTeamStats,
  craftSixStarChibi,
  createInitialMetaSave,
  encodeLoadoutPresetCode,
  enhanceGearItem,
  equipGearItem,
  equipSkillSlot,
  equipSoulInherit,
  forgeArtifact,
  fuseSevenStarChibi,
  getArtifactForgeCost,
  getAwakenCost,
  getCodexMilestoneStatuses,
  getDailyMissionsStatus,
  getEquippedGearBySlot,
  getEquippedGearItems,
  getSevenDayLoginStatus,
  getSlotEnhance,
  getSoulInheritCost,
  grantTutorialCompletionReward,
  importLoadoutPresetCode,
  recordDailyMissionProgress,
  levelUpSkill,
  loadMetaSave,
  loadMetaSaveSafe,
  pullEquipmentGacha,
  pullGacha,
  pullSkillGacha,
  salvageGearItem,
  serializeMetaSave,
  setActivePreset,
  setEquippedArtifact,
  setTeamSlot,
  unequipGearSlot,
} from '../src/game/MetaEngine';

describe('MetaEngine (Equipment, Skill Loadout, Gacha & Save Migration)', () => {
  it('recovers cleanly from missing/corrupt/newer save JSON and migrates v1 saves to v2', () => {
    const fromNull = loadMetaSave(null);
    const fromCorrupt = loadMetaSave('{broken-json');
    const fromFuture = loadMetaSave(JSON.stringify({ version: 999, owned: {}, teamIds: [] }));

    for (const save of [fromNull, fromCorrupt, fromFuture]) {
      expect(save.version).toBe(META_SAVE_VERSION);
      expect(save.teamIds).toEqual(STARTER_CHIBI_IDS);
      expect(save.equipmentInventory.length).toBeGreaterThanOrEqual(6);
      expect(Object.keys(save.ownedSkills).length).toBeGreaterThanOrEqual(4);
    }

    // Migrate a v1 save (no equipmentInventory / ownedSkills / presets)
    const v1Json = JSON.stringify({
      version: 1,
      gold: 777,
      gems: 55,
      essence: 33,
      owned: {
        [STARTER_CHIBI_IDS[0]]: { chibiId: STARTER_CHIBI_IDS[0], stars: 3, shards: 1, inheritedPassiveId: null },
      },
      teamIds: [...STARTER_CHIBI_IDS],
    });
    const migrated = loadMetaSave(v1Json);
    expect(migrated.version).toBe(META_SAVE_VERSION);
    expect(migrated.gold).toBe(777);
    expect(migrated.owned[STARTER_CHIBI_IDS[0]].stars).toBe(3);
    expect(migrated.equipmentInventory).toHaveLength(6);
    expect(migrated.presets).toHaveLength(3);

    const roundTrip = loadMetaSave(serializeMetaSave(migrated));
    expect(roundTrip.gold).toBe(777);
    expect(roundTrip.equipmentInventory).toHaveLength(6);

    // Backup recovery & newer-version overwrite guard (save-systems skill)
    const backupJson = serializeMetaSave({ ...migrated, gold: 1234 });
    const recovered = loadMetaSaveSafe('{corrupted-primary', backupJson);
    expect(recovered.status).toBe('recovered_backup');
    expect(recovered.canOverwrite).toBe(true);
    expect(recovered.save.gold).toBe(1234);

    const newer = loadMetaSaveSafe(JSON.stringify({ version: 999, owned: {}, teamIds: [] }), backupJson);
    expect(newer.status).toBe('newer_version');
    expect(newer.detectedVersion).toBe(999);
    expect(newer.canOverwrite).toBe(false);

    const bothCorrupt = loadMetaSaveSafe('{bad', '{also-bad');
    expect(bothCorrupt.status).toBe('corrupted');
    expect(bothCorrupt.canOverwrite).toBe(true);
  });

  it('RPG invariant: equipping and unequipping any equipment item returns derived stats to exact original values', () => {
    let save = createInitialMetaSave();
    // Unequip all starter slots first
    for (const slot of ['weapon', 'helm', 'accessory', 'armor', 'wings', 'core'] as const) {
      save = unequipGearSlot(save, slot);
    }
    const bareStats = computeMetaTeamStats(save);

    // Equip every single catalog piece one by one, verify stats increase, then unequip and assert EXACT equality
    for (const def of EQUIPMENT_CATALOG) {
      const uid = `test-${def.id}`;
      const withItem = {
        ...save,
        equipmentInventory: [...save.equipmentInventory, { uid, defId: def.id, level: 10, enhance: 3 }],
      };
      const equipped = equipGearItem(withItem, uid);
      const eqStats = computeMetaTeamStats(equipped);
      expect(
        eqStats.maxHp + eqStats.str + eqStats.agi + eqStats.int,
      ).toBeGreaterThan(bareStats.maxHp + bareStats.str + bareStats.agi + bareStats.int);

      const unequipped = unequipGearSlot(equipped, def.slot);
      expect(computeMetaTeamStats(unequipped)).toEqual(bareStats);
    }
  });

  it('supports Equipment Gacha, Enhance, Salvage, Auto Equip, Presets, and Set Synergies', () => {
    let save = { ...createInitialMetaSave(), gold: 15000, gems: 3000, essence: 200 };

    // Pull 10x Equip Gacha with Gems
    const eqPull = pullEquipmentGacha(save, 'gems', 10, () => 0.15);
    expect(eqPull.results).toHaveLength(10);
    expect(eqPull.save.gems).toBeLessThan(save.gems);
    expect(eqPull.save.equipmentInventory.length).toBe(save.equipmentInventory.length + 10);
    save = eqPull.save;

    // Auto Equip picks highest power gear per slot
    save = autoEquipBestGear(save);
    const equipped = getEquippedGearItems(save);
    expect(equipped).toHaveLength(6);
    const synergies = computeSynergyBonuses(equipped);
    expect(synergies.length).toBeGreaterThan(0);

    // Enhance equipped weapon (Slot Enhance: persists across all items equipped in that slot)
    const wpn = getEquippedGearBySlot(save, 'weapon')!;
    const statsBeforeEnh = computeMetaTeamStats(save);
    save = enhanceGearItem(save, wpn.uid);
    expect(getEquippedGearBySlot(save, 'weapon')!.enhance).toBe(wpn.enhance + 1);
    expect(getSlotEnhance(save, 'weapon')).toBe(wpn.enhance + 1);
    const statsAfterEnh = computeMetaTeamStats(save);
    expect(
      statsAfterEnh.str + statsAfterEnh.agi + statsAfterEnh.int + statsAfterEnh.maxHp,
    ).toBeGreaterThan(
      statsBeforeEnh.str + statsBeforeEnh.agi + statsBeforeEnh.int + statsBeforeEnh.maxHp,
    );

    // Equipping a different weapon in the same slot inherits the weapon slot's enhance immediately
    const altWeapon = save.equipmentInventory.find(
      (i) => i.uid !== wpn.uid && EQUIPMENT_CATALOG.find((d) => d.id === i.defId)?.slot === 'weapon',
    );
    if (altWeapon) {
      const swapped = equipGearItem(save, altWeapon.uid);
      expect(getEquippedGearBySlot(swapped, 'weapon')!.uid).toBe(altWeapon.uid);
      expect(getEquippedGearBySlot(swapped, 'weapon')!.enhance).toBe(getSlotEnhance(save, 'weapon'));
    }

    // Switching presets preserves independent gear loadouts
    const preset1Weapon = getEquippedGearBySlot(save, 'weapon')?.uid;
    save = setActivePreset(save, 1);
    expect(save.activePresetIndex).toBe(1);
    save = unequipGearSlot(save, 'weapon');
    expect(getEquippedGearBySlot(save, 'weapon')).toBeNull();
    save = setActivePreset(save, 0);
    expect(getEquippedGearBySlot(save, 'weapon')?.uid).toBe(preset1Weapon);

    // Salvage an unequipped item grants gold & essence
    const equippedUids = new Set(getEquippedGearItems(save).map((i) => i.uid));
    const spare = save.equipmentInventory.find((i) => !equippedUids.has(i.uid))!;
    const goldBeforeSalv = save.gold;
    save = salvageGearItem(save, spare.uid);
    expect(save.gold).toBeGreaterThan(goldBeforeSalv);
    expect(save.equipmentInventory.some((i) => i.uid === spare.uid)).toBe(false);
  });

  it('supports Skill Gacha, duplicate copies, Skill Level Up, and Auto Equip Skills', () => {
    let save = { ...createInitialMetaSave(), gold: 15000, gems: 3000 };

    const skPull = pullSkillGacha(save, 'gems', 10, () => 0.25);
    expect(skPull.results).toHaveLength(10);
    expect(skPull.save.gems).toBeLessThan(save.gems);
    save = skPull.save;

    // Pull again with deterministic RNG to guarantee copies of a skill
    const dupPull = pullSkillGacha(save, 'gold', 10, () => 0.25);
    save = dupPull.save;

    const upgradable = Object.values(save.ownedSkills).find((s) => s.copies >= 1);
    expect(upgradable).toBeDefined();
    const lvBefore = upgradable!.level;
    save = levelUpSkill(save, upgradable!.skillId);
    expect(save.ownedSkills[upgradable!.skillId].level).toBe(lvBefore + 1);

    save = equipSkillSlot(save, 0, upgradable!.skillId);
    expect(save.presets[save.activePresetIndex].skills[0]).toBe(upgradable!.skillId);

    save = autoEquipBestSkills(save);
    expect(save.presets[save.activePresetIndex].skills.filter(Boolean)).toHaveLength(4);
  });

  it('supports Unit Gacha, Soul Inherit, Awakening, and Artifact Forging', () => {
    let save = { ...createInitialMetaSave(), gold: 15000, gems: 3000, essence: 100 };
    const [c0, c1] = STARTER_CHIBI_IDS;

    const prem = pullGacha(save, 'premium', 10, () => 0.5);
    expect(prem.results).toHaveLength(10);
    save = prem.save;

    // Special Banner uses rarity-weighted rolls (2% ★5 / 10% ★4 / 28% ★3 / 35% ★2 / 25% ★1)
    // and prioritizes encountered enemies of that rolled rarity (cannot guarantee ★5 with a ★5-only pool)
    const specialSeed = {
      ...save,
      specialGachaPool: ['abyssal-leviathan'], // ★5 only
      specialGachaPullsLeft: 2,
    };
    const spLow = pullGacha(specialSeed, 'special', 1, () => 0.5);
    expect(spLow.results).toHaveLength(1);
    expect(spLow.results[0].rarity).toBe(2);
    const spMythic = pullGacha(spLow.save, 'special', 1, () => 0.01);
    expect(spMythic.results).toHaveLength(1);
    expect(spMythic.results[0].chibiId).toBe('abyssal-leviathan');
    expect(spMythic.results[0].rarity).toBe(5);

    const goldBeforeInherit = save.gold;
    const essBeforeInherit = save.essence;
    save = equipSoulInherit(save, c0, c1);
    expect(save.owned[c0].inheritedPassiveId).not.toBeNull();
    expect(save.gold).toBe(goldBeforeInherit - getSoulInheritCost(2).gold);
    expect(save.essence).toBe(essBeforeInherit - getSoulInheritCost(2).essence);
    expect(getSoulInheritCost(5)).toEqual({ gold: 800, essence: 80 });
    expect(getSoulInheritCost(7)).toEqual({ gold: 1500, essence: 150 });

    // Rarity-scaled Awaken costs: ★5 takes 5 total shards (1/1/1/2) instead of 20, plus Gold & Essence
    expect(
      [1, 2, 3, 4].reduce((sum, st) => sum + getAwakenCost(st, 5).shards, 0),
    ).toBe(5);
    const awCost = getAwakenCost(1, getChibiById(c0).rarity);
    save = { ...save, owned: { ...save.owned, [c0]: { ...save.owned[c0], shards: 5 } } };
    const goldBeforeAw = save.gold;
    const essBeforeAw = save.essence;
    save = awakenChibi(save, c0);
    expect(save.owned[c0].stars).toBe(2);
    expect(save.owned[c0].shards).toBe(5 - awCost.shards);
    expect(save.gold).toBe(goldBeforeAw - awCost.gold);
    expect(save.essence).toBe(essBeforeAw - awCost.essence);

    save = setTeamSlot(save, 0, c1);
    expect(new Set(save.teamIds).size).toBe(3);

    const firstCost = getArtifactForgeCost(save.unlockedArtifactIds.length);
    save = applyRunCompletion(save, {
      reachedFloor: 10,
      defeatedBosses: 1,
      earnedGold: 100,
      earnedGems: 25,
      earnedEssence: 18,
      earnedArtifactShards: firstCost,
      encounteredEnemyIds: ['bramble-cat'],
      victory: true,
    });
    const forged = forgeArtifact(save, () => 0.1);
    expect(forged.relicId).not.toBeNull();
    expect(getArtifactForgeCost(forged.save.unlockedArtifactIds.length)).toBeGreaterThan(firstCost);
    const eq = setEquippedArtifact(forged.save, forged.relicId);
    expect(eq.equippedArtifactId).toBe(forged.relicId);
  });

  it('loads shipped v1 and v2 save JSON fixtures cleanly through the migration pipeline', () => {
    const v1Raw = readFileSync(resolve(process.cwd(), 'tests/fixtures/meta-save-v1.json'), 'utf8');
    const v2Raw = readFileSync(resolve(process.cwd(), 'tests/fixtures/meta-save-v2.json'), 'utf8');

    const v1Res = loadMetaSaveSafe(v1Raw);
    expect(v1Res.status).toBe('ok');
    expect(v1Res.save.version).toBe(META_SAVE_VERSION);
    expect(v1Res.save.gold).toBe(840);
    expect(v1Res.save.bestFloor).toBe(12);
    expect(v1Res.save.equipmentInventory.length).toBeGreaterThanOrEqual(6);
    expect(v1Res.save.presets).toHaveLength(3);

    const v2Res = loadMetaSaveSafe(v2Raw);
    expect(v2Res.status).toBe('ok');
    expect(v2Res.save.version).toBe(META_SAVE_VERSION);
    expect(v2Res.save.gold).toBe(1520);
    expect(v2Res.save.equippedArtifactId).toBe('relic-iron-buckle');
    expect(v2Res.save.ownedSkills['slash-strike'].level).toBe(4);
    expect(getEquippedGearBySlot(v2Res.save, 'weapon')?.uid).toBe('fixture-wpn-1');
  });

  it('supports Meta Shop (1250 Gems), 6-material ★6 Crafting (50% nerfed mats), 3x ★6 -> ★7 Fusion with consumption, and re-crafting ★6', () => {
    expect(META_SHOP_MATERIALS).toHaveLength(3);
    expect(META_SHOP_MATERIAL_GEM_PRICE).toBe(1250);
    expect(SIX_STAR_RECIPES).toHaveLength(21);
    for (const r of SIX_STAR_RECIPES) {
      expect(r.ingredients).toHaveLength(6);
      expect(r.ingredients[0].count).toBe(4);
      expect(r.ingredients[1].count).toBe(4);
      expect(r.ingredients[2].count).toBe(60);
      expect(r.ingredients[3].count).toBe(45);
      expect(r.ingredients[4].count).toBe(30);
      expect(r.ingredients[5].count).toBe(1);
    }

    let save = { ...createInitialMetaSave(), gold: 150000, gems: 10000 };
    // Buy all 3 Meta Shop catalysts @ 2500 Gems each
    for (const mat of META_SHOP_MATERIALS) {
      const gemsBefore = save.gems;
      save = buyShopMaterial(save, mat.id);
      expect(save.gems).toBe(gemsBefore - META_SHOP_MATERIAL_GEM_PRICE);
      expect(save.materials[mat.id]).toBe(1);
    }

    // Grant Tower Boss & Enemy drops for 3 distinct ★6 Chibis
    const threeSix = [SIX_STAR_CHIBI_IDS[0], SIX_STAR_CHIBI_IDS[1], SIX_STAR_CHIBI_IDS[2]] as const;
    const stock: Record<string, number> = { ...save.materials };
    for (const cid of threeSix) {
      const recipe = getSixStarRecipe(cid)!;
      for (const ing of recipe.ingredients) {
        stock[ing.materialId] = (stock[ing.materialId] ?? 0) + ing.count * 2;
      }
    }
    save = { ...save, materials: stock };

    for (const cid of threeSix) {
      const crafted = craftSixStarChibi(save, cid);
      expect(crafted.crafted).toBe(true);
      expect(crafted.save.owned[cid]?.stars).toBe(6);
      save = crafted.save;
    }

    // Fuse 3x ★6 -> 1x ★7 Apex (consumes all 3 ★6 Chibis!)
    const targetSeven = SEVEN_STAR_CHIBI_IDS[0];
    const fused = fuseSevenStarChibi(save, targetSeven, threeSix);
    expect(fused.fused).toBe(true);
    save = fused.save;
    expect(save.owned[targetSeven]?.stars).toBe(7);
    expect(getChibiById(targetSeven).rarity).toBe(7);
    for (const cid of threeSix) {
      expect(save.owned[cid]).toBeUndefined();
    }

    // Re-craft one of the consumed ★6 Chibis cleanly, and verify duplicate ★6 craft converts to +80 Essence!
    const recrafted = craftSixStarChibi(save, threeSix[0]);
    expect(recrafted.crafted).toBe(true);
    expect(recrafted.isDuplicate).toBe(false);
    expect(recrafted.save.owned[threeSix[0]]?.stars).toBe(6);

    const dupRecipe = getSixStarRecipe(threeSix[0])!;
    const dupStock: Record<string, number> = { ...recrafted.save.materials };
    for (const ing of dupRecipe.ingredients) {
      dupStock[ing.materialId] = (dupStock[ing.materialId] ?? 0) + ing.count;
    }
    const essBeforeDup = recrafted.save.essence;
    const dupCraft = craftSixStarChibi({ ...recrafted.save, materials: dupStock }, threeSix[0]);
    expect(dupCraft.crafted).toBe(true);
    expect(dupCraft.isDuplicate).toBe(true);
    expect(dupCraft.save.essence).toBe(essBeforeDup + 80);

    // Verify Unit Gacha never drops ★6 or ★7
    const pulls = pullGacha({ ...save, gems: 3000 }, 'premium', 10, () => 0.01);
    for (const res of pulls.results) {
      expect(res.rarity).toBeLessThanOrEqual(5);
    }
  });

  it('returns exact derived stats after equipping and unequipping every item in the 36-equipment catalog (rpg skill check)', () => {
    let baseSave = createInitialMetaSave();
    // Unequip all 6 starter slots to establish a clean naked baseline
    for (const slot of ['weapon', 'helm', 'accessory', 'armor', 'wings', 'core'] as const) {
      baseSave = unequipGearSlot(baseSave, slot);
    }
    const baselineStats = computeMetaTeamStats(baseSave);

    // Add one instance of every single equipment def in EQUIPMENT_CATALOG (all 36)
    const allItems = EQUIPMENT_CATALOG.map((def, idx) => ({
      uid: `rt-eq-${idx}`,
      defId: def.id,
      level: 10,
      enhance: 5,
    }));
    const saveWithAll = { ...baseSave, equipmentInventory: allItems };

    for (const item of allItems) {
      const equipped = equipGearItem(saveWithAll, item.uid);
      const boosted = computeMetaTeamStats(equipped);
      expect(boosted.maxHp + boosted.str + boosted.agi + boosted.int).toBeGreaterThan(
        baselineStats.maxHp + baselineStats.str + baselineStats.agi + baselineStats.int,
      );
      const slot = EQUIPMENT_CATALOG.find((d) => d.id === item.defId)!.slot;
      const unequipped = unequipGearSlot(equipped, slot);
      expect(computeMetaTeamStats(unequipped)).toEqual(baselineStats);
    }
  });

  it('tracks dailyBestFloor per UTC dailyDateKey and resets on a new UTC day', () => {
    let save = createInitialMetaSave();
    save = applyRunCompletion(save, {
      reachedFloor: 14,
      dailyDateKey: '2026-11-27',
      defeatedBosses: 1,
      earnedGold: 200,
      earnedGems: 25,
      earnedEssence: 10,
      encounteredEnemyIds: [],
      victory: true,
    });
    expect(save.lastDailyDateKey).toBe('2026-11-27');
    expect(save.dailyBestFloor).toBe(14);

    // Lower floor on same UTC day keeps best (14)
    save = applyRunCompletion(save, {
      reachedFloor: 9,
      dailyDateKey: '2026-11-27',
      defeatedBosses: 0,
      earnedGold: 100,
      earnedGems: 0,
      earnedEssence: 5,
      encounteredEnemyIds: [],
      victory: false,
    });
    expect(save.dailyBestFloor).toBe(14);

    // Next UTC day starts a fresh dailyBestFloor
    save = applyRunCompletion(save, {
      reachedFloor: 7,
      dailyDateKey: '2026-11-28',
      defeatedBosses: 0,
      earnedGold: 80,
      earnedGems: 0,
      earnedEssence: 4,
      encounteredEnemyIds: [],
      victory: false,
    });
    expect(save.lastDailyDateKey).toBe('2026-11-28');
    expect(save.dailyBestFloor).toBe(7);

    // Round-trip persistence preserves daily fields
    const reloaded = loadMetaSaveSafe(serializeMetaSave(save));
    expect(reloaded.status).toBe('ok');
    expect(reloaded.save.lastDailyDateKey).toBe('2026-11-28');
    expect(reloaded.save.dailyBestFloor).toBe(7);
  });

  it('persists nightmareUnlocked and nightmareBestFloor cleanly across save/load round-trip', () => {
    let save = createInitialMetaSave();
    save = applyRunCompletion(save, {
      reachedFloor: 120,
      difficulty: 'normal',
      defeatedBosses: 12,
      earnedGold: 500,
      earnedGems: 150,
      earnedEssence: 60,
      encounteredEnemyIds: [],
      victory: true,
    });
    expect(save.nightmareUnlocked).toBe(true);

    save = applyRunCompletion(save, {
      reachedFloor: 169,
      difficulty: 'nightmare',
      defeatedBosses: 16,
      earnedGold: 900,
      earnedGems: 300,
      earnedEssence: 120,
      encounteredEnemyIds: [],
      victory: false,
    });
    expect(save.bestFloor).toBe(120);
    expect(save.nightmareBestFloor).toBe(169);

    const reloaded = loadMetaSaveSafe(serializeMetaSave(save));
    expect(reloaded.status).toBe('ok');
    expect(reloaded.save.nightmareUnlocked).toBe(true);
    expect(reloaded.save.bestFloor).toBe(120);
    expect(reloaded.save.nightmareBestFloor).toBe(169);
  });

  it('sanitizes unknown inheritedPassiveId on load while preserving valid passives (save-systems)', () => {
    const base = createInitialMetaSave();
    const validDonor = getChibiById(STARTER_CHIBI_IDS[1]).passiveId;
    const raw = serializeMetaSave({
      ...base,
      owned: {
        ...base.owned,
        [STARTER_CHIBI_IDS[0]]: {
          ...base.owned[STARTER_CHIBI_IDS[0]],
          inheritedPassiveId: 'non-existent-legacy-passive',
        },
        [STARTER_CHIBI_IDS[2]]: {
          ...base.owned[STARTER_CHIBI_IDS[2]],
          inheritedPassiveId: validDonor,
        },
      },
    });
    const loaded = loadMetaSaveSafe(raw);
    expect(loaded.status).toBe('ok');
    expect(loaded.save.owned[STARTER_CHIBI_IDS[0]].inheritedPassiveId).toBeNull();
    expect(loaded.save.owned[STARTER_CHIBI_IDS[2]].inheritedPassiveId).toBe(validDonor);
  });

  it('tracks 7-Day Login Event UTC daily claims, blocks same-day re-claim, grants Day 7 ★5 Chibi, and persists via save', () => {
    expect(SEVEN_DAY_LOGIN_REWARDS).toHaveLength(7);
    let save = createInitialMetaSave();

    const s0 = getSevenDayLoginStatus(save, '2026-11-29');
    expect(s0.canClaimToday).toBe(true);
    expect(s0.nextDay).toBe(1);

    // Day 1 claim
    const d1 = claimSevenDayLoginReward(save, '2026-11-29', () => 0.25);
    expect(d1.claimed).toBe(true);
    expect(d1.result?.day).toBe(1);
    expect(d1.save.gold).toBe(save.gold + 1000);
    expect(d1.save.gems).toBe(save.gems + 150);
    save = d1.save;

    // Same-day second claim is blocked
    const dup = claimSevenDayLoginReward(save, '2026-11-29', () => 0.25);
    expect(dup.claimed).toBe(false);
    expect(dup.result).toBeNull();

    // Persistence round-trip preserves loginDaysClaimed & lastLoginClaimDateKey
    const reloaded = loadMetaSaveSafe(serializeMetaSave(save));
    expect(reloaded.status).toBe('ok');
    expect(reloaded.save.loginDaysClaimed).toBe(1);
    expect(reloaded.save.lastLoginClaimDateKey).toBe('2026-11-29');

    // Claim Days 2..7 on consecutive UTC dates
    const dates = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
    let lastResult = d1.result;
    for (let i = 0; i < dates.length; i++) {
      const res = claimSevenDayLoginReward(save, dates[i], () => 0.2);
      expect(res.claimed).toBe(true);
      expect(res.result?.day).toBe(i + 2);
      save = res.save;
      lastResult = res.result;
    }

    // Day 7 grants a guaranteed ★5 Chibi + 500 Gems + 3000 Gold
    expect(lastResult?.day).toBe(7);
    expect(lastResult?.grantedChibiRarity).toBe(5);
    expect(lastResult?.grantedChibiId).toBeTruthy();
    expect(save.owned[lastResult!.grantedChibiId!]).toBeDefined();

    // Completed after Day 7 — Day 8 blocked
    const doneStatus = getSevenDayLoginStatus(save, '2026-12-06');
    expect(doneStatus.isCompleted).toBe(true);
    expect(doneStatus.canClaimToday).toBe(false);
    expect(claimSevenDayLoginReward(save, '2026-12-06').claimed).toBe(false);
  });

  it('initializes new players into the starter gift tutorial, auto-completes legacy veteran saves, and grants +5,000 Gems & +10,000 Gold once', () => {
    const fresh = createInitialMetaSave();
    expect(fresh.tutorialStage).toBe('prologue_story');
    expect(fresh.tutorialRewardClaimed).toBe(false);

    // One-time starter gift bonus (+5,000 Gems & +10,000 Gold) is idempotent on replay
    const first = grantTutorialCompletionReward(fresh);
    expect(first.grantedGems).toBe(TUTORIAL_COMPLETION_GEMS);
    expect(first.grantedGold).toBe(TUTORIAL_COMPLETION_GOLD);
    expect(first.save.gems).toBe(fresh.gems + 5000);
    expect(first.save.gold).toBe(fresh.gold + 10000);
    expect(first.save.tutorialRewardClaimed).toBe(true);

    const replay = grantTutorialCompletionReward(first.save);
    expect(replay.grantedGems).toBe(0);
    expect(replay.grantedGold).toBe(0);
    expect(replay.save.gems).toBe(first.save.gems);
    expect(replay.save.gold).toBe(first.save.gold);

    // Legacy veteran save (bestFloor > 0 without tutorialStage field) migrates cleanly to 'done'
    const v2Raw = readFileSync(resolve(process.cwd(), 'tests/fixtures/meta-save-v2.json'), 'utf8');
    const v2Res = loadMetaSaveSafe(v2Raw);
    expect(v2Res.status).toBe('ok');
    expect(v2Res.save.tutorialStage).toBe('done');
    expect(v2Res.save.tutorialRewardClaimed).toBe(true);
  });

  it('stores Squad Chibis and Artifact per LoadoutPreset and preserves backward compatibility', () => {
    let save = {
      ...createInitialMetaSave(),
      gold: 50000,
      gems: 5000,
      artifactShards: 100,
    };
    // Unlock extra Chibis & Artifacts
    save = pullGacha(save, 'premium', 10, () => 0.15).save;
    const f1 = forgeArtifact(save, () => 0.0);
    save = f1.save;
    const f2 = forgeArtifact(save, () => 0.9);
    save = f2.save;
    expect(save.unlockedArtifactIds.length).toBe(2);

    const extraChibi = Object.keys(save.owned).find((id) => !save.teamIds.includes(id))!;
    expect(extraChibi).toBeDefined();

    const p0Team = [...save.teamIds];
    const p0Art = save.equippedArtifactId;
    expect(p0Art).toBe(f1.relicId);

    // Switch to Preset 2, change Squad Lead + Artifact
    save = setActivePreset(save, 1);
    save = setTeamSlot(save, 0, extraChibi);
    save = setEquippedArtifact(save, f2.relicId);
    expect(save.teamIds[0]).toBe(extraChibi);
    expect(save.equippedArtifactId).toBe(f2.relicId);

    // Switch back to Preset 1 — original Squad + Artifact restored
    save = setActivePreset(save, 0);
    expect(save.teamIds).toEqual(p0Team);
    expect(save.equippedArtifactId).toBe(p0Art);

    // Round-trip save/load preserves per-preset squads & artifacts
    const reloaded = loadMetaSave(serializeMetaSave(save));
    expect(reloaded.teamIds).toEqual(p0Team);
    expect(reloaded.equippedArtifactId).toBe(p0Art);
    const reloadedP2 = setActivePreset(reloaded, 1);
    expect(reloadedP2.teamIds[0]).toBe(extraChibi);
    expect(reloadedP2.equippedArtifactId).toBe(f2.relicId);

    // ★7 Fusion sanitizes any sacrificed ★6 parked in an inactive preset
    const sacIds: [string, string, string] = [
      SIX_STAR_CHIBI_IDS[0],
      SIX_STAR_CHIBI_IDS[1],
      SIX_STAR_CHIBI_IDS[2],
    ];
    let sacSave = setActivePreset(reloaded, 1);
    for (const sid of sacIds) {
      sacSave = {
        ...sacSave,
        owned: {
          ...sacSave.owned,
          [sid]: { chibiId: sid, stars: 6, shards: 0, inheritedPassiveId: null },
        },
      };
    }
    sacSave = setTeamSlot(sacSave, 1, sacIds[0]);
    sacSave = setActivePreset(sacSave, 0); // Preset 2 now inactive with sacIds[0]
    const fused = fuseSevenStarChibi(sacSave, SEVEN_STAR_CHIBI_IDS[0], sacIds);
    expect(fused.fused).toBe(true);
    const afterFusionP2 = setActivePreset(fused.save, 1);
    expect(afterFusionP2.teamIds.every((id) => Boolean(fused.save.owned[id]))).toBe(true);

    // autoEquipBestTeam equips highest-tier owned Chibis into both teamIds & active preset
    const autoTeamSave = autoEquipBestTeam(fused.save);
    expect(autoTeamSave.teamIds).toContain(SEVEN_STAR_CHIBI_IDS[0]);
    expect(autoTeamSave.presets[autoTeamSave.activePresetIndex].teamIds).toEqual(autoTeamSave.teamIds);
  });

  it('tracks and claims Codex collection milestones idempotently across save reload', () => {
    let save = { ...createInitialMetaSave(), gems: 10000, gold: 50000 };
    let seq = 0;
    const variedRng = () => {
      seq = (seq + 0.137) % 1;
      return seq;
    };
    for (let i = 0; i < 4; i++) {
      save = pullGacha(save, 'premium', 10, variedRng).save;
    }

    const statuses = getCodexMilestoneStatuses(save);
    const chibi10 = statuses.find((m) => m.id === 'chibi_10')!;
    expect(chibi10.claimable).toBe(true);

    const claimed = claimCodexMilestone(save, 'chibi_10');
    expect(claimed.claimed).toBe(true);
    expect(claimed.gemsGained).toBe(150);
    expect(claimed.save.gems).toBe(save.gems + 150);

    // Duplicate claim is blocked
    const dup = claimCodexMilestone(claimed.save, 'chibi_10');
    expect(dup.claimed).toBe(false);

    const reloaded = loadMetaSaveSafe(serializeMetaSave(claimed.save));
    expect(reloaded.status).toBe('ok');
    expect(reloaded.save.claimedCodexMilestones).toContain('chibi_10');
  });

  it('tracks UTC daily missions, resets on new UTC date, and claims rewards cleanly', () => {
    let save = createInitialMetaSave();
    save = recordDailyMissionProgress(save, 'clear_floors', 10, '2026-12-02');
    save = recordDailyMissionProgress(save, 'defeat_boss', 1, '2026-12-02');
    save = recordDailyMissionProgress(save, 'upgrade_or_summon', 1, '2026-12-02');

    const dayStatus = getDailyMissionsStatus(save, '2026-12-02');
    expect(dayStatus.find((m) => m.id === 'clear_floors')?.claimable).toBe(true);
    expect(dayStatus.find((m) => m.id === 'defeat_boss')?.claimable).toBe(true);

    const one = claimDailyMissionReward(save, 'clear_floors', '2026-12-02');
    expect(one.claimed).toBe(true);
    expect(one.gemsGained).toBe(250);

    const all = claimAllDailyMissionRewards(one.save, '2026-12-02');
    expect(all.claimedCount).toBe(2);
    expect(all.gemsGained).toBe(300);
    expect(all.goldGained).toBe(1500);
    expect(all.essenceGained).toBe(35);

    // Reload preserves progress for same UTC date, resets cleanly next UTC day
    const reloaded = loadMetaSaveSafe(serializeMetaSave(all.save));
    expect(getDailyMissionsStatus(reloaded.save, '2026-12-02').find((m) => m.id === 'clear_floors')?.claimed).toBe(true);
    const nextDay = getDailyMissionsStatus(reloaded.save, '2026-12-03');
    expect(nextDay.every((m) => m.progress === 0 && !m.claimed)).toBe(true);
  });

  it('encodes and imports LoadoutPreset share codes safely with unowned-item fallback', () => {
    let richSave = { ...createInitialMetaSave(), gems: 5000, gold: 20000 };
    richSave = pullGacha(richSave, 'premium', 10, () => 0.15).save;
    richSave = autoEquipBestTeam(richSave);
    const code = encodeLoadoutPresetCode(richSave, 0);
    expect(code.startsWith('CTR1:')).toBe(true);

    // Fresh account imports rich preset cleanly without unowned leakage
    const fresh = createInitialMetaSave();
    const imported = importLoadoutPresetCode(fresh, code, 1);
    expect(imported.ok).toBe(true);
    expect(imported.save.activePresetIndex).toBe(1);
    expect(imported.save.teamIds.every((id) => Boolean(imported.save.owned[id]))).toBe(true);

    // Rejects invalid code
    const bad = importLoadoutPresetCode(fresh, 'INVALID:123', 0);
    expect(bad.ok).toBe(false);
  });

  it('preserves exact derived stats and Combat Power across full Preset round-trips (Gear + 6pc Synergy + Artifact + Echo + Resonance)', () => {
    let save = { ...createInitialMetaSave(), gems: 50000, gold: 100000 };
    save = pullGacha(save, 'premium', 10, () => 0.15).save;
    save = pullSkillGacha(save, 'gems', 10, () => 0.35).save;

    // Grant 6pc Crimson gear + forge an Artifact + unlock a 4th Chibi for Echo/Preset swap
    const crimsonGear = (['weapon', 'helm', 'accessory', 'armor', 'wings', 'core'] as const).map((slot, i) => {
      const def = EQUIPMENT_CATALOG.find((e) => e.slot === slot && e.setTrait === 'crimson')!;
      return { uid: `p0-crimson-${i}`, defId: def.id, level: 25, enhance: 12 };
    });
    save = { ...save, equipmentInventory: [...save.equipmentInventory, ...crimsonGear] };
    for (const item of crimsonGear) {
      save = equipGearItem(save, item.uid);
    }
    save = applyRunCompletion(save, {
      reachedFloor: 10,
      defeatedBosses: 1,
      earnedGold: 100,
      earnedGems: 25,
      earnedEssence: 50,
      earnedArtifactShards: getArtifactForgeCost(save.unlockedArtifactIds.length),
      encounteredEnemyIds: ['bramble-cat'],
      victory: true,
    });
    const forged = forgeArtifact(save, () => 0.1);
    expect(forged.relicId).not.toBeNull();
    save = setEquippedArtifact(forged.save, forged.relicId);
    const extraOwnedId = Object.keys(save.owned).find((id) => !save.teamIds.includes(id));
    if (extraOwnedId) {
      save = equipSoulInherit(save, save.teamIds[0], extraOwnedId);
    }

    const p0Stats = computeMetaTeamStats(save);
    const p0Cp = computeMetaCombatPower(save);

    // Switch to Preset 1, alter team, strip gear, clear artifact, then swap back to Preset 0
    let p1 = setActivePreset(save, 1);
    if (extraOwnedId) {
      p1 = setTeamSlot(p1, 0, extraOwnedId);
    }
    for (const slot of ['weapon', 'helm', 'accessory', 'armor', 'wings', 'core'] as const) {
      p1 = unequipGearSlot(p1, slot);
    }
    p1 = setEquippedArtifact(p1, null);
    expect(computeMetaTeamStats(p1)).not.toEqual(p0Stats);

    const backToP0 = setActivePreset(p1, 0);
    expect(computeMetaTeamStats(backToP0)).toEqual(p0Stats);
    expect(computeMetaCombatPower(backToP0)).toBe(p0Cp);
    expect(backToP0.equippedArtifactId).toBe(forged.relicId);
  });
});
