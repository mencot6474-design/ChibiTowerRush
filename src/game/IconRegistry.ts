import { ART_MANIFEST, artUrl } from './ArtManifest';
import { getSkillById } from './AbilityCatalog';
import { getEquipmentById } from './EquipmentCatalog';
import { getMaterialById } from './MaterialCatalog';
import { getRelicById } from './RelicCatalog';

/**
 * Custom Icon Drop-In System:
 * Drop generated 256x256 transparent PNG icons into:
 *   - public/equipment/<defId>.png
 *   - public/skills/<skillId>.png
 *   - public/relics/<relicId>.png
 *
 * The UI automatically loads the custom PNG first and gracefully falls back
 * to the bundled placeholder icon if the file has not been generated yet.
 */
export function customEquipmentIconPath(defId: string): string {
  return `equipment/${defId}.webp`;
}

export function customSkillIconPath(skillId: string): string {
  return `skills/${skillId}.webp`;
}

export function customRelicIconPath(relicId: string): string {
  return `relics/${relicId}.webp`;
}

export function customModifierIconPath(modifierKey: string): string {
  return `modifiers/${modifierKey}.webp`;
}

export function renderFallbackImg(
  primaryRelPath: string,
  fallbackRelPath: string,
  className: string,
  alt = '',
): string {
  const primary = artUrl(primaryRelPath);
  const fallback = artUrl(fallbackRelPath);
  return `<img src="${primary}" data-fallback="${fallback}" onerror="if(this.dataset.fallback&&this.src!==this.dataset.fallback){this.src=this.dataset.fallback;this.removeAttribute('data-fallback');}" class="${className}" alt="${alt}" />`;
}

export function renderEquipmentIcon(defId: string, className: string, alt = ''): string {
  const def = getEquipmentById(defId);
  return renderFallbackImg(customEquipmentIconPath(def.id), def.icon, className, alt || def.name);
}

export function renderSkillIcon(skillId: string, className: string, alt = ''): string {
  const def = getSkillById(skillId);
  return renderFallbackImg(customSkillIconPath(def.id), def.icon, className, alt || def.name);
}

export function renderMaterialIcon(materialId: string, className: string, alt = ''): string {
  const mat = getMaterialById(materialId);
  return `<img src="${artUrl(mat.icon)}" class="${className}" alt="${alt || mat.name}" />`;
}

export function renderRelicIcon(relicId: string, className: string, alt = ''): string {
  const relic = getRelicById(relicId);
  return renderFallbackImg(
    customRelicIconPath(relic.id),
    ART_MANIFEST.relicDefault,
    className,
    alt || relic.name,
  );
}
