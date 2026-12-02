import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ART_MANIFEST, getAllManifestPaths } from '../src/game/ArtManifest';
import { MATERIAL_CATALOG } from '../src/game/MaterialCatalog';
import { BGM_FILE_MAP, SFX_FILE_MAP } from '../src/game/SoundFx';

const FORBIDDEN_LEGACY_DIRS = [
  'research/',
  'enchants/',
  'relics/',
  'potions/',
  'hud/',
  'badges/',
  'weathers/',
  'meteors/',
];

describe('ArtManifest (Zero SVG & No Legacy Icons)', () => {
  it('points exclusively to existing raster PNG/WebP files under public/art/', () => {
    const paths = getAllManifestPaths();
    expect(paths.length).toBeGreaterThanOrEqual(20);
    expect(ART_MANIFEST.currencies.gold).toContain('art/');

    for (const relPath of paths) {
      expect(relPath.endsWith('.svg')).toBe(false);
      expect(relPath.endsWith('.png') || relPath.endsWith('.webp')).toBe(true);
      for (const legacy of FORBIDDEN_LEGACY_DIRS) {
        expect(relPath.includes(legacy)).toBe(false);
      }
      const diskPath = path.resolve(process.cwd(), 'public', relPath.replace(/^\/+/, ''));
      expect(fs.existsSync(diskPath), `Missing generated raster file: ${diskPath}`).toBe(true);
    }

    // Verify all active uiKit entries exist on disk
    for (const [key, rawPath] of Object.entries(ART_MANIFEST.uiKit)) {
      const cleanRel = rawPath.split('?')[0].replace(/^\/+/, '');
      const diskPath = path.resolve(process.cwd(), 'public', cleanRel);
      expect(fs.existsSync(diskPath), `Missing uiKit file for "${key}": ${diskPath}`).toBe(true);
    }
  });

  it('maps all 21 crafting materials to unique existing raster PNG/WebP icons', () => {
    expect(MATERIAL_CATALOG).toHaveLength(21);
    const seenIcons = new Set<string>();
    for (const mat of MATERIAL_CATALOG) {
      expect(mat.icon.endsWith('.svg')).toBe(false);
      expect(mat.icon.endsWith('.png') || mat.icon.endsWith('.webp')).toBe(true);
      expect(seenIcons.has(mat.icon), `Duplicate material icon: ${mat.icon}`).toBe(false);
      seenIcons.add(mat.icon);
      const diskPath = path.resolve(process.cwd(), 'public', mat.icon.replace(/^\/+/, ''));
      expect(fs.existsSync(diskPath), `Missing material icon file: ${diskPath}`).toBe(true);
    }
  });

  it('ships Safari/iOS-compatible MP3 files for all 20 SFX and 4 adaptive BGM tracks', () => {
    const sfxEntries = Object.entries(SFX_FILE_MAP);
    expect(sfxEntries).toHaveLength(20);
    for (const [id, relPath] of sfxEntries) {
      expect(relPath.endsWith('.mp3'), `SFX "${id}" must be MP3 for iOS Safari compatibility: ${relPath}`).toBe(true);
      const diskPath = path.resolve(process.cwd(), 'public', relPath.replace(/^\/+/, ''));
      expect(fs.existsSync(diskPath), `Missing SFX MP3 file: ${diskPath}`).toBe(true);
    }

    const bgmEntries = Object.entries(BGM_FILE_MAP);
    expect(bgmEntries).toHaveLength(4);
    for (const [id, relPath] of bgmEntries) {
      expect(relPath.endsWith('.mp3'), `BGM "${id}" must be MP3: ${relPath}`).toBe(true);
      const diskPath = path.resolve(process.cwd(), 'public', relPath.replace(/^\/+/, ''));
      expect(fs.existsSync(diskPath), `Missing BGM MP3 file: ${diskPath}`).toBe(true);
    }
  });
});
