import { useEffect, useState } from 'react';
import { getSkillById } from '../../game/AbilityCatalog';
import { ART_MANIFEST, artUrl } from '../../game/ArtManifest';
import { getEquipmentById } from '../../game/EquipmentCatalog';
import {
  customEquipmentIconPath,
  customModifierIconPath,
  customRelicIconPath,
  customSkillIconPath,
} from '../../game/IconRegistry';
import { getMaterialById } from '../../game/MaterialCatalog';
import { getRelicById } from '../../game/RelicCatalog';

interface FallbackImgProps {
  primaryRelPath: string;
  fallbackRelPath: string;
  className: string;
  alt?: string;
}

function FallbackImg({ primaryRelPath, fallbackRelPath, className, alt = '' }: FallbackImgProps) {
  const primary = artUrl(primaryRelPath);
  const fallback = artUrl(fallbackRelPath);
  const [src, setSrc] = useState(primary);

  useEffect(() => {
    setSrc(primary);
  }, [primary]);

  return (
    <img
      src={src}
      className={className}
      alt={alt}
      onError={() => {
        if (src !== fallback) setSrc(fallback);
      }}
    />
  );
}

export function EquipmentIcon({
  defId,
  className,
  alt,
}: {
  defId: string;
  className: string;
  alt?: string;
}) {
  const def = getEquipmentById(defId);
  return (
    <FallbackImg
      primaryRelPath={customEquipmentIconPath(def.id)}
      fallbackRelPath={def.icon}
      className={className}
      alt={alt ?? def.name}
    />
  );
}

export function SkillIcon({
  skillId,
  className,
  alt,
}: {
  skillId: string;
  className: string;
  alt?: string;
}) {
  const def = getSkillById(skillId);
  return (
    <FallbackImg
      primaryRelPath={customSkillIconPath(def.id)}
      fallbackRelPath={def.icon}
      className={className}
      alt={alt ?? def.name}
    />
  );
}

export function MaterialIcon({
  materialId,
  className,
  alt,
}: {
  materialId: string;
  className: string;
  alt?: string;
}) {
  const mat = getMaterialById(materialId);
  return <img src={artUrl(mat.icon)} className={className} alt={alt ?? mat.name} />;
}

export function RelicIcon({
  relicId,
  className,
  alt,
}: {
  relicId: string;
  className: string;
  alt?: string;
}) {
  const relic = getRelicById(relicId);
  return (
    <FallbackImg
      primaryRelPath={customRelicIconPath(relic.id)}
      fallbackRelPath={ART_MANIFEST.relicDefault}
      className={className}
      alt={alt ?? relic.name}
    />
  );
}

export function ModifierIcon({
  modifierKey,
  className,
  alt,
  fallbackRelPath = ART_MANIFEST.rooms.event,
}: {
  /** Filename stem inside public/modifiers/ (e.g. 'pact-costly-tempo', 'rule-chrono-flow', 'law-iron-citadel', 'signal-green'). */
  modifierKey: string;
  className: string;
  alt?: string;
  fallbackRelPath?: string;
}) {
  const cleanKey = modifierKey.replace(/^modifiers\//, '').replace(/\.png$/i, '');
  return (
    <FallbackImg
      primaryRelPath={customModifierIconPath(cleanKey)}
      fallbackRelPath={fallbackRelPath}
      className={className}
      alt={alt ?? cleanKey}
    />
  );
}
