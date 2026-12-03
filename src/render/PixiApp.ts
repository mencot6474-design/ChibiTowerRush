import {
  Application,
  Assets,
  BitmapFont,
  BitmapText,
  ColorMatrixFilter,
  Container,
  Graphics,
  Particle,
  ParticleContainer,
  Rectangle,
  Sprite,
  Texture,
} from 'pixi.js';
import { assetUrl } from '../game/AssetUrl';
import { ART_MANIFEST, chibiAttackUrl, chibiIdleUrl } from '../game/ArtManifest';
import { computeCombatEventSchedule } from '../game/CombatEngine';
import type { CombatState, CombatVisualEvent, StatArchetype, VfxSheetId } from '../game/GameTypes';
import { assetPrewarmer } from './AssetPrewarmer';

const LOBBY_TAB_BACKDROPS = [
  'lobby-sanctum',
  'bg-units',
  'bg-skills',
  'bg-parts',
  'bg-gacha',
  'bg-forge',
] as const;

const ALL_VFX_SHEETS: readonly VfxSheetId[] = [
  'str-slash',
  'agi-flurry',
  'int-plasma',
  'frost-lance',
  'void-curse',
  'mhp-bash',
  'guard-aegis',
  'heal-mend',
  'buff-surge',
  'cross-combo',
];

const VFX_FPS = 18;
const VFX_BASE_SIZE = 188;

const STAT_VFX_COLOR: Record<StatArchetype, number> = {
  STR: 0xff3358,
  AGI: 0xd8ff00,
  INT: 0x00f0ff,
  MHP: 0x38bdf8,
};

export const LOGICAL_WIDTH = 390;
export const LOGICAL_HEIGHT = 693;

const ATTACK_DURATION = 0.3;
const SWITCH_DURATION = 0.26;

interface IdlePose {
  scaleX: number;
  scaleY: number;
  skewX: number;
}

/**
 * Grounded 2D RPG breathing & stance weight shift (feet stay planted on ground shadow).
 * Asymmetric breath curve + volume-preserving squash/stretch + subtle ankle-anchored sway.
 */
function computeGroundedIdle(
  t: number,
  phaseOffset: number,
  tempo: number,
  amplitude: number,
  out: IdlePose,
): IdlePose {
  const w = t * tempo + phaseOffset;
  // Asymmetric inhale/exhale wave: slightly sharper inhale, gentle relaxed exhale
  const breath = (Math.sin(w) + 0.25 * Math.sin(w * 2 - 0.6)) / 1.25;
  const sway = Math.sin(w * 0.5 + 0.4);
  out.scaleY = 1 + breath * 0.026 * amplitude;
  out.scaleX = 1 - breath * 0.017 * amplitude;
  out.skewX = sway * 0.018 * amplitude;
  return out;
}

interface AttackMotion {
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  skewX: number;
  rotation: number;
}

/**
 * 3-Phase Crisp Anime Dash Choreography (Opsi A):
 * 0.00 - 0.16: Anticipation (compact pullback + lean back)
 * 0.16 - 0.36: Snap Dash Strike (fast lunge + forward lean + sleek stretch + hop arc)
 * 0.36 - 1.00: Follow-Through & Ease-Out Settle (smooth return without pancake squash)
 * Allocation-free: writes directly into caller-provided `out` buffer.
 */
function computeAttackMotion(progress: number, dir: 1 | -1, out: AttackMotion): AttackMotion {
  const p = Math.max(0, Math.min(1, progress));
  if (p < 0.16) {
    const u = p / 0.16;
    const easeIn = u * u;
    out.dx = -dir * 13 * easeIn;
    out.dy = 1 * easeIn;
    out.scaleX = 1 + 0.04 * easeIn;
    out.scaleY = 1 - 0.04 * easeIn;
    out.skewX = dir * 0.08 * easeIn;
    out.rotation = -dir * 0.06 * easeIn;
    return out;
  }
  if (p < 0.36) {
    const u = (p - 0.16) / 0.2;
    const easeOut = 1 - Math.pow(1 - u, 3);
    const arc = Math.sin(u * Math.PI);
    out.dx = dir * (-13 + 96 * easeOut);
    out.dy = -dir * 22 * easeOut - arc * 14;
    out.scaleX = 1 - 0.04 * easeOut;
    out.scaleY = 1 + 0.05 * easeOut;
    out.skewX = dir * (0.08 - 0.22 * easeOut);
    out.rotation = dir * (-0.06 + 0.15 * easeOut);
    return out;
  }
  const u = (p - 0.36) / 0.64;
  const settle = Math.pow(1 - u, 2.6);
  out.dx = dir * 83 * settle;
  out.dy = -dir * 22 * settle;
  out.scaleX = 1 - 0.04 * settle;
  out.scaleY = 1 + 0.05 * settle;
  out.skewX = -dir * 0.14 * settle;
  out.rotation = dir * 0.09 * settle;
  return out;
}
const COMBAT_ENEMY_X = 304;
const COMBAT_ENEMY_Y = 342;
const COMBAT_PLAYER_X = 84;
const COMBAT_PLAYER_Y = 396;
const RUN_PLAYER_X = 195;
const RUN_PLAYER_Y = 615;

const POPUP_FONT_NAME = 'CtrPopupBitmapFont';
const BADGE_FONT_NAME = 'CtrPopupBadgeFont';
const POPUP_FONT_BASE_SIZE = 54;
const BADGE_FONT_BASE_SIZE = 32;

type BuffLane = 'player' | 'center' | 'enemy';
type BuffIconKind = 'guard' | 'heal' | 'combo' | 'switch' | 'sigil' | 'warn';

interface FloatingPopup {
  text: BitmapText;
  vx: number;
  vy: number;
  gravity: number;
  baseScale: number;
  startScale: number;
  finalTint: number;
  flashWhiteUntil: number;
  baseRotation: number;
  isBig: boolean;
  age: number;
  life: number;
  maxLife: number;
}

interface FloatingBuffBadge {
  root: Container;
  shadowGfx: Graphics;
  plateGfx: Graphics;
  labelText: BitmapText;
  lane: BuffLane;
  anchorX: number;
  baseY: number;
  stackOffsetY: number;
  targetStackOffsetY: number;
  slideDir: number;
  age: number;
  life: number;
  maxLife: number;
}

interface AmbientMote {
  particle: Particle;
  baseX: number;
  y: number;
  speedY: number;
  phase: number;
  swayAmp: number;
}

interface SparkParticle {
  particle: Particle;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface ActiveSpriteVfx {
  sprite: Sprite;
  frames: Texture[];
  frame: number;
  fps: number;
}

interface ActiveAfterimage {
  sprite: Sprite;
  life: number;
  maxLife: number;
}

export class TowerPixiStage {
  private app: Application | null = null;
  private worldLayer: Container | null = null;
  private backdropLayer: Container | null = null;
  private arenaLayer: Container | null = null;
  private entityLayer: Container | null = null;
  private vfxLayer: Container | null = null;

  private currentBackdropId = '';
  private currentMode: 'lobby' | 'sortie' | 'lobbyBg' | 'run' | 'combat' = 'lobby';
  private lobbyPreviewKey = '';
  private lastLobbyTeamIds: readonly string[] = [];
  private lastLobbyBackdropId = 'lobby-sanctum';
  private wasDesktopWidescreen = false;

  private lobbySprites: Array<{ sprite: Sprite; baseScale: number; flipX: boolean }> = [];
  private playerSprite: Sprite | null = null;
  private enemySprite: Sprite | null = null;
  private playerTargetH = 122;
  private playerMaxWidth = 185;
  private enemyTargetH = 136;
  private enemyMaxWidth = 185;
  private enemyIsBoss = false;
  private enemyIsElite = false;
  private shadowTexture: Texture | null = null;
  private glowTexture: Texture | null = null;
  private dotTexture: Texture | null = null;
  private ambientMotes: AmbientMote[] = [];
  private ambientParticleLayer: ParticleContainer<Particle> | null = null;
  private sparkParticleLayer: ParticleContainer<Particle> | null = null;
  private runPortalColors: number[] = [0x00e5ff, 0x34d399, 0xf3e600];
  private runTrailStones: Array<{ sprite: Sprite; step: number; baseAlpha: number }> = [];

  private activePlayerId = '';
  private activeEnemyId = '';
  private playerAttackTimer = 0;
  private playerAttackDuration = ATTACK_DURATION;
  private enemyAttackTimer = 0;
  private enemyAttackDuration = ATTACK_DURATION;
  private playerSwitchTimer = 0;
  private playerShakeTimer = 0;
  private enemyShakeTimer = 0;
  private playerFlashTimer = 0;
  private enemyFlashTimer = 0;
  private enemyDeathTimer = 0;
  private playerDeathTimer = 0;
  private enemyDead = false;
  private playerDead = false;
  private playerBaseScale = 1;
  private enemyBaseScale = 1;
  private playerIdleBaseScale = 1;
  private enemyIdleBaseScale = 1;
  private playerIdleTexH = 440;
  private enemyIdleTexH = 440;
  private playerSquashX = 1;
  private playerSquashY = 1;
  private playerSquashVx = 0;
  private playerSquashVy = 0;
  private enemySquashX = 1;
  private enemySquashY = 1;
  private enemySquashVx = 0;
  private enemySquashVy = 0;
  private playerKnockX = 0;
  private playerKnockVx = 0;
  private playerTilt = 0;
  private playerTiltV = 0;
  private enemyKnockX = 0;
  private enemyKnockVx = 0;
  private enemyTilt = 0;
  private enemyTiltV = 0;
  private playerLastGhostAt = -1;
  private enemyLastGhostAt = -1;
  private trauma = 0;
  private zoomPunch = 0;
  private shakeTime = 0;
  private hitStopTimer = 0;
  private baseWorldX = 0;
  private baseWorldY = 0;
  private baseWorldScale = 1;
  private elapsed = 0;
  private scheduledImpacts: Array<{ delay: number; run: () => void }> = [];
  private readonly idlePoseBuf: IdlePose = { scaleX: 1, scaleY: 1, skewX: 0 };
  private readonly attackMotionBuf: AttackMotion = { dx: 0, dy: 0, scaleX: 1, scaleY: 1, skewX: 0, rotation: 0 };
  private readonly dueImpactsBuf: Array<() => void> = [];
  private mounted = false;

  private static popupFontInstalled = false;
  private popups: FloatingPopup[] = [];
  private buffBadges: FloatingBuffBadge[] = [];
  private sparks: SparkParticle[] = [];
  private spriteVfxs: ActiveSpriteVfx[] = [];
  private afterimages: ActiveAfterimage[] = [];
  private popupNumberPool: BitmapText[] = [];
  private popupBadgePool: BitmapText[] = [];
  private buffBadgePool: FloatingBuffBadge[] = [];
  private sparkPool: Particle[] = [];
  private spriteVfxPool: Sprite[] = [];
  private afterimagePool: Sprite[] = [];
  private vfxFrameCache = new Map<VfxSheetId, Texture[]>();
  private vfxLoadPromises = new Map<VfxSheetId, Promise<Texture[] | null>>();
  private vfxPreloadStarted = false;
  private lobbyStageTexture: Texture | null = null;
  private runSigilTexture: Texture | null = null;
  private runSigilSprite: Sprite | null = null;
  private loadedBackdropUrl: string | null = null;
  private loadedEnemyUrls: string[] = [];
  private loadedLobbyUrls: string[] = [];
  private loadedPlayerUrls = new Set<string>();
  private cachedTextureLru = new Set<string>();
  private pinnedTextureUrls = new Set<string>();
  private texturePrefetchQueue: string[] = [];
  private texturePrefetchSet = new Set<string>();
  private texturePrefetchActive = 0;
  private backdropRequestSeq = 0;
  private stageRequestSeq = 0;
  private contextLostHandler: ((e: Event) => void) | null = null;
  private contextRestoredHandler: (() => void) | null = null;
  private pointerMoveHandler: ((e: PointerEvent) => void) | null = null;
  private reducedMotion = false;
  private shakeStrength = 1;
  private reduceFlashes = false;
  private lastPlayedEventsRef: readonly CombatVisualEvent[] | null = null;
  private battleSpeed: 1 | 1.5 = 1;

  private playerShadow: Sprite | null = null;
  private enemyShadow: Sprite | null = null;
  private lobbyShadows: Array<{
    sprite: Sprite;
    baseX: number;
    baseY: number;
    baseW: number;
    baseH: number;
    baseAlpha: number;
  }> = [];
  private enemyTelegraphSprite: Sprite | null = null;
  private enemyTelegraphColor = 0xff1e5a;
  private enemyTelegraphIntensity = 0;
  private playerFlashFilter: ColorMatrixFilter | null = null;
  private enemyFlashFilter: ColorMatrixFilter | null = null;
  private pointerNormX = 0;
  private pointerNormY = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;
  private cameraFocusX = 0;
  private cameraFocusY = 0;

  private isDesktopWidescreen(): boolean {
    return Boolean(this.app && this.app.screen.width >= 900 && this.app.screen.width > this.app.screen.height);
  }

  private getVisibleWorldBounds(): { minX: number; maxX: number; effW: number } {
    if (!this.app) return { minX: 0, maxX: LOGICAL_WIDTH, effW: LOGICAL_WIDTH };
    const effW = this.app.screen.width / Math.max(0.01, this.baseWorldScale);
    const halfExtra = Math.max(0, (effW - LOGICAL_WIDTH) * 0.5);
    return { minX: -halfExtra, maxX: LOGICAL_WIDTH + halfExtra, effW };
  }

  private applyCombatSpriteMetrics(): void {
    const desktop = this.isDesktopWidescreen();
    const scaleBoost = desktop ? 1.56 : 1;
    this.playerTargetH = desktop ? 248 : 148;
    this.playerMaxWidth = Math.round(185 * scaleBoost);
    this.enemyTargetH = Math.round((this.enemyIsBoss ? 186 : this.enemyIsElite ? 168 : 154) * scaleBoost);
    this.enemyMaxWidth = Math.round((this.enemyIsBoss ? 210 : 185) * scaleBoost);
  }

  private getCombatSpread(): number {
    if (!this.isDesktopWidescreen()) return 0;
    const { effW } = this.getVisibleWorldBounds();
    return Math.min(185, Math.max(105, (effW - LOGICAL_WIDTH) * 0.22));
  }

  private getCombatPlayerX(): number {
    return COMBAT_PLAYER_X - this.getCombatSpread();
  }

  private getCombatPlayerY(): number {
    return this.isDesktopWidescreen() ? 444 : COMBAT_PLAYER_Y;
  }

  private getCombatEnemyX(): number {
    return COMBAT_ENEMY_X + this.getCombatSpread();
  }

  private getCombatEnemyY(): number {
    return this.isDesktopWidescreen() ? 420 : COMBAT_ENEMY_Y;
  }

  private getRunPlayerX(): number {
    return RUN_PLAYER_X;
  }

  private getRunPlayerY(): number {
    return this.isDesktopWidescreen() ? 592 : RUN_PLAYER_Y;
  }

  setBattleSpeed(speed: 1 | 1.5): void {
    this.battleSpeed = speed;
  }

  setShakeStrength(strength01: number): void {
    this.shakeStrength = Math.max(0, Math.min(1, Number.isFinite(strength01) ? strength01 : 1));
    if (this.shakeStrength <= 0) {
      this.trauma = 0;
      this.zoomPunch = 0;
      this.cameraFocusX = 0;
      this.cameraFocusY = 0;
      this.playerKnockX = 0;
      this.playerKnockVx = 0;
      this.playerTilt = 0;
      this.playerTiltV = 0;
      this.enemyKnockX = 0;
      this.enemyKnockVx = 0;
      this.enemyTilt = 0;
      this.enemyTiltV = 0;
      if (this.worldLayer) {
        this.worldLayer.scale.set(this.baseWorldScale);
        this.worldLayer.x = this.baseWorldX;
        this.worldLayer.y = this.baseWorldY;
        this.worldLayer.rotation = 0;
      }
    }
  }

  setReduceFlashes(enabled: boolean): void {
    this.reduceFlashes = enabled;
    if (enabled) {
      this.playerFlashTimer = 0;
      this.enemyFlashTimer = 0;
      if (this.playerSprite) this.playerSprite.filters = null;
      if (this.enemySprite) this.enemySprite.filters = null;
    }
  }

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.trauma = 0;
      this.zoomPunch = 0;
      this.hitStopTimer = 0;
      this.cameraFocusX = 0;
      this.cameraFocusY = 0;
      this.smoothPointerX = 0;
      this.smoothPointerY = 0;
      this.playerShakeTimer = 0;
      this.enemyShakeTimer = 0;
      this.playerFlashTimer = 0;
      this.enemyFlashTimer = 0;
      this.playerKnockX = 0;
      this.playerKnockVx = 0;
      this.playerTilt = 0;
      this.playerTiltV = 0;
      this.enemyKnockX = 0;
      this.enemyKnockVx = 0;
      this.enemyTilt = 0;
      this.enemyTiltV = 0;
      this.clearAfterimages();
      if (this.playerSprite) {
        this.playerSprite.tint = 0xffffff;
        this.playerSprite.rotation = 0;
        this.playerSprite.filters = null;
      }
      if (this.enemySprite) {
        this.enemySprite.tint = 0xffffff;
        this.enemySprite.rotation = 0;
        this.enemySprite.filters = null;
      }
      if (this.backdropLayer) {
        this.backdropLayer.position.set(0, 0);
      }
      if (this.arenaLayer) {
        this.arenaLayer.position.set(0, 0);
      }
      if (this.entityLayer) {
        this.entityLayer.position.set(0, 0);
      }
      if (this.vfxLayer) {
        this.vfxLayer.position.set(0, 0);
      }
      if (this.worldLayer) {
        this.worldLayer.scale.set(this.baseWorldScale);
        this.worldLayer.x = this.baseWorldX;
        this.worldLayer.y = this.baseWorldY;
        this.worldLayer.rotation = 0;
      }
      if (this.ambientParticleLayer) {
        this.ambientParticleLayer.visible = false;
      }
    } else {
      if (this.ambientParticleLayer) {
        this.ambientParticleLayer.visible = true;
      }
    }
  }

  private installPopupBitmapFont(reinstall = false): void {
    if (reinstall && TowerPixiStage.popupFontInstalled) {
      // Flush pooled BitmapText instances before uninstalling so none keep stale font atlas refs
      for (const pooled of this.popupNumberPool) {
        pooled.destroy();
      }
      this.popupNumberPool = [];
      for (const pooled of this.popupBadgePool) {
        pooled.destroy();
      }
      this.popupBadgePool = [];
      for (const badge of this.buffBadgePool) {
        badge.root.destroy({ children: true });
      }
      this.buffBadgePool = [];
      try {
        BitmapFont.uninstall(POPUP_FONT_NAME);
        BitmapFont.uninstall(BADGE_FONT_NAME);
      } catch {
        // Ignore if already uninstalled
      }
      TowerPixiStage.popupFontInstalled = false;
    }
    if (!TowerPixiStage.popupFontInstalled) {
      BitmapFont.install({
        name: POPUP_FONT_NAME,
        resolution: 2,
        padding: 8,
        style: {
          fontFamily: 'Kanit, Chakra Petch, sans-serif',
          fontStyle: 'italic',
          fontSize: POPUP_FONT_BASE_SIZE,
          fontWeight: '900',
          fill: 0xffffff,
          stroke: { color: 0x05060a, width: 10, join: 'round' },
          dropShadow: {
            color: 0x040508,
            alpha: 0.95,
            angle: Math.PI / 4,
            distance: 4,
            blur: 0,
          },
        },
      });
      BitmapFont.install({
        name: BADGE_FONT_NAME,
        resolution: 2,
        padding: 6,
        style: {
          fontFamily: 'Kanit, Chakra Petch, sans-serif',
          fontStyle: 'italic',
          fontSize: BADGE_FONT_BASE_SIZE,
          fontWeight: '800',
          fill: 0xffffff,
          stroke: { color: 0x05060a, width: 6, join: 'round' },
          dropShadow: {
            color: 0x040508,
            alpha: 0.9,
            angle: Math.PI / 4,
            distance: 2,
            blur: 0,
          },
        },
      });
      TowerPixiStage.popupFontInstalled = true;
      if (reinstall) {
        for (const p of this.popups) {
          const isBadge = p.text.style.fontFamily === BADGE_FONT_NAME;
          p.text.style = {
            fontFamily: isBadge ? BADGE_FONT_NAME : POPUP_FONT_NAME,
            fontSize: isBadge ? BADGE_FONT_BASE_SIZE : POPUP_FONT_BASE_SIZE,
          };
        }
        for (const badge of this.buffBadges) {
          badge.labelText.style = { fontFamily: BADGE_FONT_NAME, fontSize: BADGE_FONT_BASE_SIZE };
        }
      }
    }
  }

  async mount(host: HTMLElement): Promise<void> {
    const app = new Application();
    const dpr = window.devicePixelRatio || 1;
    const isDesktopViewport = window.innerWidth >= 900 && window.innerWidth > window.innerHeight;
    const resolution = isDesktopViewport
      ? Math.min(Math.max(dpr, 1), 1.25)
      : Math.min(Math.max(dpr, 1), 1.5);
    await app.init({
      preference: 'webgl',
      powerPreference: 'high-performance',
      antialias: true,
      background: 0x080a0e,
      resolution,
      autoDensity: true,
      resizeTo: host,
    });

    host.innerHTML = '';
    host.appendChild(app.canvas);
    this.app = app;
    this.mounted = true;
    Object.assign(window, {
      __CTR_PIXI_PROBE__: () => ({
        backend: app.renderer?.name ?? 'unknown',
        stageChildren: app.stage?.children?.length ?? 0,
        tickerRunning: Boolean(app.ticker?.started),
        canvasSize: [app.canvas?.width ?? 0, app.canvas?.height ?? 0],
      }),
    });
    if (import.meta.env.DEV) {
      Object.assign(window, { app });
    }

    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
    };
    this.contextRestoredHandler = () => {
      this.syncStageScale();
      this.drawArenaPads(this.currentMode);
    };
    app.canvas.addEventListener('webglcontextlost', this.contextLostHandler, false);
    app.canvas.addEventListener('webglcontextrestored', this.contextRestoredHandler, false);

    if (typeof window !== 'undefined') {
      this.pointerMoveHandler = (e: PointerEvent) => {
        if (this.reducedMotion || window.innerWidth <= 0 || window.innerHeight <= 0) return;
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        this.pointerNormX = Math.max(-1, Math.min(1, nx));
        this.pointerNormY = Math.max(-1, Math.min(1, ny));
      };
      window.addEventListener('pointermove', this.pointerMoveHandler, { passive: true });
    }

    const worldLayer = new Container();
    this.worldLayer = worldLayer;
    this.backdropLayer = new Container({ isRenderGroup: true });
    this.arenaLayer = new Container();
    this.entityLayer = new Container();
    this.vfxLayer = new Container();
    this.sparkParticleLayer = new ParticleContainer({
      texture: this.getDotTexture(),
      dynamicProperties: {
        position: true,
        color: true,
        vertex: false,
        rotation: false,
        uvs: false,
      },
      boundsArea: new Rectangle(-400, -100, LOGICAL_WIDTH + 800, LOGICAL_HEIGHT + 200),
    });
    this.vfxLayer.addChild(this.sparkParticleLayer);

    worldLayer.addChild(this.backdropLayer, this.arenaLayer, this.entityLayer, this.vfxLayer);
    app.stage.addChild(worldLayer);

    this.drawArenaPads('lobby');
    this.syncStageScale();
    this.installPopupBitmapFont(false);
    // Re-rasterize BitmapFont once external Google Fonts (Chakra Petch) finish loading on cold boot
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!this.mounted || !this.app) return;
        this.installPopupBitmapFont(true);
      });
    }

    app.renderer.on('resize', () => this.syncStageScale());
    app.ticker.add((ticker) => {
      const dt = Math.min(0.08, ticker.deltaMS / 1000);
      this.update(dt);
    });
  }

  private applyUniformScale(
    sprite: Sprite,
    tex: Texture,
    targetHeight: number,
    flipX = false,
    maxWidth = 172,
  ): number {
    const scaleH = targetHeight / Math.max(1, tex.height);
    const scaleW = maxWidth / Math.max(1, tex.width);
    const s = Math.min(scaleH, scaleW);
    sprite.scale.set(flipX ? -s : s, s);
    return s;
  }

  /** Locks idle scale with maxWidth clamp and caches reference metrics so wide attack textures preserve identical body size. */
  private setCombatIdleSpriteTexture(role: 'player' | 'enemy', tex: Texture): void {
    const isEnemy = role === 'enemy';
    const sprite = isEnemy ? this.enemySprite : this.playerSprite;
    if (!sprite) return;
    sprite.texture = tex;
    const targetH = isEnemy ? this.enemyTargetH : this.playerTargetH;
    const maxW = isEnemy ? this.enemyMaxWidth : this.playerMaxWidth;
    const s = this.applyUniformScale(sprite, tex, targetH, isEnemy, maxW);
    const texH = Math.max(1, tex.height);
    if (isEnemy) {
      this.enemyBaseScale = s;
      this.enemyIdleBaseScale = s;
      this.enemyIdleTexH = texH;
    } else {
      this.playerBaseScale = s;
      this.playerIdleBaseScale = s;
      this.playerIdleTexH = texH;
    }
  }

  /** Matches attack sprite scale 1:1 to idle body height so horizontal weapon swings never shrink the Chibi. */
  private setCombatAttackSpriteTexture(role: 'player' | 'enemy', tex: Texture): void {
    const isEnemy = role === 'enemy';
    const sprite = isEnemy ? this.enemySprite : this.playerSprite;
    if (!sprite) return;
    sprite.texture = tex;
    const idleScale = isEnemy ? this.enemyIdleBaseScale : this.playerIdleBaseScale;
    const idleTexH = isEnemy ? this.enemyIdleTexH : this.playerIdleTexH;
    const s = idleScale > 0
      ? idleScale * (idleTexH / Math.max(1, tex.height))
      : this.applyUniformScale(
          sprite,
          tex,
          isEnemy ? this.enemyTargetH : this.playerTargetH,
          isEnemy,
          isEnemy ? this.enemyMaxWidth : this.playerMaxWidth,
        );
    sprite.scale.set(isEnemy ? -s : s, s);
    if (isEnemy) {
      this.enemyBaseScale = s;
    } else {
      this.playerBaseScale = s;
    }
  }

  private refreshCombatSpriteScaleOnResize(role: 'player' | 'enemy'): void {
    const isEnemy = role === 'enemy';
    const sprite = isEnemy ? this.enemySprite : this.playerSprite;
    if (!sprite || !this.isUsableTexture(sprite.texture)) return;
    const id = isEnemy ? this.activeEnemyId : this.activePlayerId;
    const idleCached = id ? this.getCachedTexture(chibiIdleUrl(id)) : null;
    const idleTex = this.isUsableTexture(idleCached) ? idleCached : sprite.texture;
    const targetH = isEnemy ? this.enemyTargetH : this.playerTargetH;
    const maxW = isEnemy ? this.enemyMaxWidth : this.playerMaxWidth;
    const idleH = Math.max(1, idleTex.height);
    const idleS = Math.min(targetH / idleH, maxW / Math.max(1, idleTex.width));
    const activeTimer = isEnemy ? this.enemyAttackTimer : this.playerAttackTimer;
    if (isEnemy) {
      this.enemyIdleBaseScale = idleS;
      this.enemyIdleTexH = idleH;
    } else {
      this.playerIdleBaseScale = idleS;
      this.playerIdleTexH = idleH;
    }
    if (activeTimer > 0) {
      this.setCombatAttackSpriteTexture(role, sprite.texture);
    } else {
      this.setCombatIdleSpriteTexture(role, sprite.texture);
    }
  }

  private getShadowTexture(): Texture {
    if (this.shadowTexture) return this.shadowTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.translate(128, 32);
      ctx.scale(1, 0.25);
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 122);
      grad.addColorStop(0, 'rgba(6, 4, 12, 0.72)');
      grad.addColorStop(0.36, 'rgba(8, 6, 14, 0.44)');
      grad.addColorStop(0.7, 'rgba(8, 6, 14, 0.14)');
      grad.addColorStop(1, 'rgba(8, 6, 14, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 122, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    this.shadowTexture = Texture.from(canvas);
    return this.shadowTexture;
  }

  private getSoftGlowTexture(): Texture {
    if (this.glowTexture) return this.glowTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.58)');
      grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.16)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(64, 64, 62, 0, Math.PI * 2);
      ctx.fill();
    }
    this.glowTexture = Texture.from(canvas);
    return this.glowTexture;
  }

  private getDotTexture(): Texture {
    if (this.dotTexture) return this.dotTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.beginPath();
      ctx.arc(8, 8, 6.8, 0, Math.PI * 2);
      ctx.fill();
    }
    this.dotTexture = Texture.from(canvas);
    return this.dotTexture;
  }

  private createWhiteFlashFilter(): ColorMatrixFilter {
    const f = new ColorMatrixFilter();
    f.matrix = [
      1, 0, 0, 0, 0.85,
      0, 1, 0, 0, 0.85,
      0, 0, 1, 0, 0.85,
      0, 0, 0, 1, 0,
    ];
    return f;
  }

  private addSoftGroundShadow(cx: number, cy: number, width: number, height: number, alpha = 1): Sprite | null {
    if (!this.arenaLayer) return null;
    const spr = new Sprite(this.getShadowTexture());
    spr.anchor.set(0.5);
    spr.x = cx;
    spr.y = cy;
    spr.width = width;
    spr.height = height;
    spr.alpha = alpha;
    this.arenaLayer.addChild(spr);
    return spr;
  }

  private clearContainer(container: Container): void {
    const removed = container.removeChildren();
    for (const child of removed) {
      child.destroy({ children: true });
    }
  }

  private clearAfterimages(): void {
    for (const ghost of this.afterimages) {
      if (this.afterimagePool.length < 12 && !ghost.sprite.destroyed) {
        ghost.sprite.visible = false;
        this.afterimagePool.push(ghost.sprite);
      } else if (!ghost.sprite.destroyed) {
        ghost.sprite.destroy();
      }
    }
    this.afterimages = [];
  }

  private clearEntityLayer(): void {
    if (!this.entityLayer) return;
    this.afterimages = [];
    this.afterimagePool = [];
    this.clearContainer(this.entityLayer);
  }

  private clearFloatingCombatUi(): void {
    for (const p of this.popups) {
      const pool = p.text.style.fontFamily === BADGE_FONT_NAME ? this.popupBadgePool : this.popupNumberPool;
      if (pool.length < 12) {
        p.text.visible = false;
        p.text.rotation = 0;
        pool.push(p.text);
      } else {
        p.text.destroy();
      }
    }
    this.popups = [];
    for (const b of this.buffBadges) {
      if (this.buffBadgePool.length < 10) {
        b.root.visible = false;
        this.buffBadgePool.push(b);
      } else {
        b.root.destroy({ children: true });
      }
    }
    this.buffBadges = [];
    if (this.sparks.length > 0 && this.sparkParticleLayer) {
      for (const sp of this.sparks) {
        this.sparkParticleLayer.removeParticle(sp.particle);
        if (this.sparkPool.length < 24) {
          this.sparkPool.push(sp.particle);
        }
      }
      this.sparks = [];
    }
  }

  private drawArenaPads(mode: 'lobby' | 'sortie' | 'lobbyBg' | 'run' | 'combat'): void {
    if (!this.arenaLayer) return;
    this.currentMode = mode;
    if (mode !== 'combat') {
      this.clearFloatingCombatUi();
    }
    this.clearContainer(this.arenaLayer);
    this.runTrailStones = [];
    this.runSigilSprite = null;
    this.playerShadow = null;
    this.enemyShadow = null;
    this.lobbyShadows = [];
    this.enemyTelegraphSprite = null;

    const g = new Graphics();
    // Oversized full-bleed scrim rect so ultrawide desktop stages never show a portrait box seam
    const scrimX = -900;
    const scrimY = -450;
    const scrimW = LOGICAL_WIDTH + 1800;
    const scrimH = LOGICAL_HEIGHT + 900;
    if (mode === 'lobby') {
      // Subtle atmospheric scrim for Lobby showcase (lets warm terrace & castle art shine)
      g.rect(scrimX, scrimY, scrimW, scrimH).fill({ color: 0x0b0e1a, alpha: 0.18 });
    } else if (mode === 'sortie') {
      // Tactical spotlight framing for Live-Stage Sortie Prep
      g.rect(scrimX, scrimY, scrimW, scrimH).fill({ color: 0x090c17, alpha: 0.24 });
    } else if (mode === 'lobbyBg') {
      // Pure unobstructed Hub background for Roster & Gacha (no orphan floor shadow)
      g.rect(scrimX, scrimY, scrimW, scrimH).fill({ color: 0x0b0e1a, alpha: 0.2 });
    } else if (mode === 'run') {
      // Vivid full-color world backdrop for Floor Picker / Events / Shop
      g.rect(scrimX, scrimY, scrimW, scrimH).fill({ color: 0x0b0d17, alpha: 0.1 });
    } else {
      // Unobstructed full-bleed combat stage (zero top/bottom dark shadow boxes!)
    }
    this.arenaLayer.addChild(g);

    if (mode === 'lobby' || mode === 'sortie') {
      // Render illustrated Neo-Shibuya 3-Hero Rooftop Launch Stage (tower-squad-stage.webp) under the 3 chibis
      const isSortie = mode === 'sortie';
      const isDesktopSortie = isSortie && this.isDesktopWidescreen();
      const isDesktopLobby = !isSortie && this.isDesktopWidescreen();
      const stageX = isDesktopSortie ? LOGICAL_WIDTH / 2 : isSortie ? 230 : LOGICAL_WIDTH / 2;
      const stageY = isDesktopSortie ? 278 : isSortie ? 280 : isDesktopLobby ? 396 : 456;
      const targetW = isDesktopSortie ? 500 : isSortie ? 280 : isDesktopLobby ? 480 : 358;
      const expectedMode = mode;

      const stageContainer = new Container();
      this.arenaLayer.addChild(stageContainer);

      const attachStage = (tex: Texture) => {
        if (!this.mounted || this.currentMode !== expectedMode || stageContainer.destroyed) return;
        if (!this.isUsableTexture(tex)) return;
        const spr = new Sprite(tex);
        spr.anchor.set(0.5, 0.5);
        const s = targetW / Math.max(1, tex.width);
        spr.scale.set(s);
        spr.x = stageX;
        spr.y = stageY;
        stageContainer.addChild(spr);
      };

      if (this.isUsableTexture(this.lobbyStageTexture)) {
        attachStage(this.lobbyStageTexture);
      } else {
        this.lobbyStageTexture = null;
        const stageUrl = assetUrl(ART_MANIFEST.uiKit.towerSquadStage);
        void this.loadTextureSafe(stageUrl, false).then((tex) => {
          if (!this.isUsableTexture(tex)) return;
          this.lobbyStageTexture = tex;
          attachStage(tex);
        });
      }

      // Grounded smooth radial AO contact shadows right on top of the 3 dark stage pads
      const shadowSpecs = isDesktopSortie
        ? [
            { x: 50, y: 267, w: 88, h: 19, a: 0.88 },
            { x: 340, y: 267, w: 88, h: 19, a: 0.88 },
            { x: 195, y: 285, w: 116, h: 24, a: 0.94 },
          ]
        : isSortie
          ? [
              { x: 144, y: 272, w: 52, h: 12, a: 0.88 },
              { x: 316, y: 272, w: 52, h: 12, a: 0.88 },
              { x: 230, y: 284, w: 72, h: 15, a: 0.94 },
            ]
          : isDesktopLobby
          ? [
              { x: 56, y: 385, w: 90, h: 20, a: 0.88 },
              { x: 334, y: 385, w: 90, h: 20, a: 0.88 },
              { x: 195, y: 404, w: 124, h: 26, a: 0.94 },
            ]
          : [
              { x: 86, y: 448, w: 64, h: 14, a: 0.88 },
              { x: 304, y: 448, w: 64, h: 14, a: 0.88 },
              { x: 195, y: 462, w: 90, h: 18, a: 0.94 },
            ];
      for (const spec of shadowSpecs) {
        const spr = this.addSoftGroundShadow(spec.x, spec.y, spec.w, spec.h, spec.a);
        if (spr) {
          this.lobbyShadows.push({
            sprite: spr,
            baseX: spec.x,
            baseY: spec.y,
            baseW: spec.w,
            baseH: spec.h,
            baseAlpha: spec.a,
          });
        }
      }
    } else if (mode === 'run') {
      const glowTex = this.getSoftGlowTexture();
      const colors = this.runPortalColors.length > 0 ? this.runPortalColors : [0x00e5ff, 0x34d399, 0xf3e600];

      // Soft warm ground halo under the Hero's feet
      const runPx = this.getRunPlayerX();
      const runPy = this.getRunPlayerY();
      const heroGlow = new Sprite(glowTex);
      heroGlow.anchor.set(0.5);
      heroGlow.x = runPx;
      heroGlow.y = runPy - 2;
      heroGlow.width = 166;
      heroGlow.height = 48;
      heroGlow.tint = colors.length === 1 ? 0xff1e5a : 0xffe999;
      heroGlow.alpha = colors.length === 1 ? 0.44 : 0.3;
      heroGlow.blendMode = 'add';
      this.arenaLayer.addChild(heroGlow);

      if (colors.length >= 2) {
        // Illustrated Neo-Shibuya Pop-Comic Crossroads Floor Sigil (Hero stands inside the hollow ring!)
        const sigilContainer = new Container();
        this.arenaLayer.addChildAt(sigilContainer, 1);

        const attachSigil = (tex: Texture) => {
          if (!this.mounted || this.currentMode !== 'run' || sigilContainer.destroyed || !this.isUsableTexture(tex)) {
            return;
          }
          if (sigilContainer.children.length > 0) return;
          const spr = new Sprite(tex);
          spr.anchor.set(0.494, 0.722);
          spr.x = runPx;
          spr.y = runPy - 8;
          spr.width = 368;
          spr.height = 208;
          spr.alpha = 0.96;
          sigilContainer.addChild(spr);
          this.runSigilSprite = spr;
        };

        if (this.isUsableTexture(this.runSigilTexture)) {
          attachSigil(this.runSigilTexture);
        } else {
          this.runSigilTexture = null;
          const sigilUrl = assetUrl(ART_MANIFEST.uiKit.runPathSigil);
          void this.loadTextureSafe(sigilUrl, false).then((tex) => {
            if (!this.isUsableTexture(tex)) return;
            this.runSigilTexture = tex;
            attachSigil(tex);
          });
        }
      } else {
        // Single-gate Boss Chamber: dramatic crimson energy stepping-stones straight to the Boss Gate
        const startX = runPx;
        const startY = runPy - 58;
        const tgtY = 382;
        const steps = 6;
        for (let s = 0; s < steps; s++) {
          const u = 0.12 + (s / (steps - 1)) * 0.84;
          const py = startY + (tgtY - startY) * u;
          const persp = 1 - u * 0.34;
          const bloom = new Sprite(glowTex);
          bloom.anchor.set(0.5);
          bloom.x = startX;
          bloom.y = py;
          bloom.width = 58 * persp;
          bloom.height = 20 * persp;
          bloom.tint = colors[0] ?? 0xff1e5a;
          bloom.alpha = 0.54;
          bloom.blendMode = 'add';
          this.arenaLayer.addChild(bloom);
          this.runTrailStones.push({ sprite: bloom, step: s, baseAlpha: 0.54 });
        }
      }

      this.playerShadow = this.addSoftGroundShadow(runPx, runPy + 2, 92, 20, 0.9);
    } else if (mode === 'combat') {
      const cpx = this.getCombatPlayerX();
      const cpy = this.getCombatPlayerY();
      const cex = this.getCombatEnemyX();
      const cey = this.getCombatEnemyY();
      const glowTex = this.getSoftGlowTexture();
      const telegraph = new Sprite(glowTex);
      telegraph.anchor.set(0.5);
      telegraph.x = cex;
      telegraph.y = cey + 2;
      telegraph.width = 180;
      telegraph.height = 46;
      telegraph.tint = this.enemyTelegraphColor;
      telegraph.alpha = 0;
      telegraph.blendMode = 'add';
      this.arenaLayer.addChild(telegraph);
      this.enemyTelegraphSprite = telegraph;

      this.enemyShadow = this.addSoftGroundShadow(cex, cey + 3, 130, 26, 0.92);
      this.playerShadow = this.addSoftGroundShadow(cpx, cpy + 3, 108, 22, 0.9);
    }

    // Pooled ambient energy motes batched in a single PixiJS v8 ParticleContainer draw call
    this.ambientMotes = [];
    const moteColors = [0x00f0ff, 0xd8ff00, 0xc084fc];
    const dotTex = this.getDotTexture();
    const ambientLayer = new ParticleContainer<Particle>({
      texture: dotTex,
      dynamicProperties: {
        position: true,
        color: true,
        vertex: false,
        rotation: false,
        uvs: false,
      },
      boundsArea: new Rectangle(-400, -100, LOGICAL_WIDTH + 800, LOGICAL_HEIGHT + 200),
    });
    ambientLayer.visible = !this.reducedMotion;
    const dotBaseSize = Math.max(1, dotTex.width);
    for (let i = 0; i < 14; i++) {
      const radius = 1.5 + (i % 3) * 0.65;
      const moteScale = (radius * 2) / dotBaseSize;
      const baseX = -320 + ((i * 113) % (LOGICAL_WIDTH + 640));
      const y = 70 + ((i * 83) % (LOGICAL_HEIGHT - 160));
      const particle = new Particle({
        texture: dotTex,
        x: baseX,
        y,
        anchorX: 0.5,
        anchorY: 0.5,
        scaleX: moteScale,
        scaleY: moteScale,
        tint: moteColors[i % moteColors.length],
        alpha: 0.4,
      });
      ambientLayer.addParticle(particle);
      this.ambientMotes.push({
        particle,
        baseX,
        y,
        speedY: 9 + (i % 4) * 3.5,
        phase: i * 1.15,
        swayAmp: 7 + (i % 3) * 3.5,
      });
    }
    this.ambientParticleLayer = ambientLayer;
    this.arenaLayer.addChild(ambientLayer);
  }

  private isUsableTexture(tex: Texture | null | undefined): tex is Texture {
    return Boolean(tex && !tex.destroyed && tex.source && !tex.source.destroyed);
  }

  private touchTextureUrl(url: string): void {
    const stageUrl = assetUrl(ART_MANIFEST.uiKit.towerSquadStage);
    const sigilUrl = assetUrl(ART_MANIFEST.uiKit.runPathSigil);
    if (url === stageUrl || url === sigilUrl) return;
    this.cachedTextureLru.delete(url);
    this.cachedTextureLru.add(url);
    const maxLru = 56;
    if (this.cachedTextureLru.size <= maxLru) return;
    for (const candidate of this.cachedTextureLru) {
      if (this.cachedTextureLru.size <= maxLru) break;
      if (
        candidate === stageUrl ||
        candidate === sigilUrl ||
        this.pinnedTextureUrls.has(candidate) ||
        candidate === this.loadedBackdropUrl ||
        this.loadedLobbyUrls.includes(candidate) ||
        this.loadedEnemyUrls.includes(candidate) ||
        this.loadedPlayerUrls.has(candidate)
      ) {
        continue;
      }
      this.cachedTextureLru.delete(candidate);
      void Assets.unload(candidate).catch(() => {});
    }
  }

  private getCachedTexture(url: string): Texture | null {
    if (!Assets.cache.has(url)) return null;
    const tex = Assets.get<Texture>(url);
    return this.isUsableTexture(tex) ? tex : null;
  }

  hasBackdropCached(backdropId: string): boolean {
    return this.getCachedTexture(assetUrl(`worlds/${backdropId}.webp`)) !== null;
  }

  private async loadTextureSafe(url: string, trackLru = true): Promise<Texture | null> {
    try {
      const existing = this.getCachedTexture(url);
      if (existing) {
        if (trackLru) this.touchTextureUrl(url);
        return existing;
      }
      const tex = (await Assets.load(url)) as Texture;
      if (!this.isUsableTexture(tex)) {
        return null;
      }
      if (trackLru) {
        if (!tex.source.autoGenerateMipmaps) {
          tex.source.autoGenerateMipmaps = true;
          tex.source.scaleMode = 'linear';
          tex.source.maxAnisotropy = 4;
          tex.source.updateMipmaps();
        }
        this.touchTextureUrl(url);
      }
      return tex;
    } catch {
      return null;
    }
  }

  private async loadVfxFrames(vfxId: VfxSheetId): Promise<Texture[] | null> {
    const cached = this.vfxFrameCache.get(vfxId);
    if (cached) return cached;
    const inflight = this.vfxLoadPromises.get(vfxId);
    if (inflight) return inflight;

    const promise = (async (): Promise<Texture[] | null> => {
      const baseTex = await this.loadTextureSafe(assetUrl(`vfx/vfx-${vfxId}.jpg`), false);
      if (!baseTex || !this.mounted) return null;

      const cols = 4;
      const rows = 2;
      const fw = Math.floor(baseTex.width / cols);
      const fh = Math.floor(baseTex.height / rows);
      const inset = 3;
      const frames: Texture[] = [];
      for (let i = 0; i < cols * rows; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const frame = new Rectangle(
          col * fw + inset,
          row * fh + inset,
          Math.max(1, fw - inset * 2),
          Math.max(1, fh - inset * 2),
        );
        frames.push(new Texture({ source: baseTex.source, frame }));
      }
      this.vfxFrameCache.set(vfxId, frames);
      return frames;
    })().finally(() => {
      this.vfxLoadPromises.delete(vfxId);
    });

    this.vfxLoadPromises.set(vfxId, promise);
    return promise;
  }

  ensureVfxPreloaded(): void {
    if (this.vfxPreloadStarted) return;
    this.vfxPreloadStarted = true;
    void Promise.all(ALL_VFX_SHEETS.map((id) => this.loadVfxFrames(id)));
  }

  private pumpTexturePrefetch(): void {
    const maxConcurrency = 3;
    while (this.texturePrefetchActive < maxConcurrency && this.texturePrefetchQueue.length > 0) {
      const url = this.texturePrefetchQueue.shift();
      if (!url) break;
      this.texturePrefetchSet.delete(url);
      if (this.getCachedTexture(url)) {
        this.touchTextureUrl(url);
        continue;
      }
      this.texturePrefetchActive += 1;
      void this.loadTextureSafe(url).finally(() => {
        this.texturePrefetchActive = Math.max(0, this.texturePrefetchActive - 1);
        if (this.mounted && this.texturePrefetchQueue.length > 0) {
          window.setTimeout(() => this.pumpTexturePrefetch(), 0);
        }
      });
    }
  }

  private enqueuePixiTextures(urls: readonly string[], highPriority = false): void {
    let added = false;
    for (const url of urls) {
      if (!url) continue;
      if (this.getCachedTexture(url)) {
        this.touchTextureUrl(url);
        continue;
      }
      if (this.texturePrefetchSet.has(url)) continue;
      this.texturePrefetchSet.add(url);
      if (highPriority) {
        this.texturePrefetchQueue.unshift(url);
      } else {
        this.texturePrefetchQueue.push(url);
      }
      added = true;
    }
    if (added) {
      this.pumpTexturePrefetch();
    }
  }

  pinSquadTextures(chibiIds: readonly string[]): void {
    this.pinnedTextureUrls.clear();
    this.pinnedTextureUrls.add(assetUrl(ART_MANIFEST.uiKit.towerSquadStage));
    for (const bg of LOBBY_TAB_BACKDROPS) {
      this.pinnedTextureUrls.add(assetUrl(`worlds/${bg}.webp`));
    }
    for (const id of chibiIds) {
      if (!id) continue;
      this.pinnedTextureUrls.add(chibiIdleUrl(id));
      this.pinnedTextureUrls.add(chibiAttackUrl(id));
    }
  }

  prewarmLobbyBackdrops(): void {
    const urls = LOBBY_TAB_BACKDROPS.map((bg) => assetUrl(`worlds/${bg}.webp`));
    this.enqueuePixiTextures(urls, false);
  }

  warmDomImages(urls: readonly string[], highPriority = false): void {
    assetPrewarmer.enqueue(urls, highPriority);
  }

  /**
   * Silently pre-warms squad heroes, upcoming floor room enemies, entire sector pool,
   * backdrops, and combat VFX in the background — making tab and floor switches instant.
   */
  prefetchRunAssets(
    squadIds: readonly string[],
    upcomingEnemyIds: readonly string[],
    backdropIds: readonly string[] = [],
  ): void {
    this.pinSquadTextures(squadIds);
    this.ensureVfxPreloaded();

    const highUrls = new Set<string>();
    for (const id of squadIds) {
      if (!id) continue;
      highUrls.add(chibiIdleUrl(id));
      highUrls.add(chibiAttackUrl(id));
    }
    for (const bg of backdropIds) {
      if (!bg) continue;
      highUrls.add(assetUrl(`worlds/${bg}.webp`));
    }

    const enemyUrls = new Set<string>();
    for (const id of upcomingEnemyIds) {
      if (!id) continue;
      enemyUrls.add(chibiIdleUrl(id));
      enemyUrls.add(chibiAttackUrl(id));
    }

    const highList = Array.from(highUrls);
    const enemyList = Array.from(enemyUrls);
    this.enqueuePixiTextures(highList, true);
    this.enqueuePixiTextures(enemyList, false);
    this.warmDomImages(highList, true);
    this.warmDomImages(enemyList, false);
  }

  private spawnSpriteVfx(vfxId: VfxSheetId, x: number, y: number, scale = 1.15, fps = VFX_FPS): void {
    const spawnWithFrames = (frames: Texture[]) => {
      if (!this.vfxLayer || frames.length === 0) return;
      const sprite = this.spriteVfxPool.pop() ?? new Sprite(frames[0]);
      sprite.texture = frames[0];
      sprite.visible = true;
      sprite.alpha = 1;
      sprite.anchor.set(0.5);
      sprite.x = x;
      sprite.y = y;
      const vfxScaleMul = this.currentMode === 'combat' && this.isDesktopWidescreen() ? 1.38 : 1;
      const drawSize = VFX_BASE_SIZE * scale * vfxScaleMul;
      sprite.width = drawSize;
      sprite.height = drawSize;
      sprite.blendMode = 'add';
      if (sprite.parent !== this.vfxLayer) {
        this.vfxLayer.addChild(sprite);
      }
      this.spriteVfxs.push({ sprite, frames, frame: 0, fps });
    };

    const cached = this.vfxFrameCache.get(vfxId);
    if (cached) {
      spawnWithFrames(cached);
      return;
    }
    void this.loadVfxFrames(vfxId).then((frames) => {
      if (frames) spawnWithFrames(frames);
    });
  }

  private async setBackdrop(backdropId: string): Promise<void> {
    if (!this.backdropLayer || this.currentBackdropId === backdropId) return;
    const reqId = ++this.backdropRequestSeq;
    const nextUrl = assetUrl(`worlds/${backdropId}.webp`);
    const tex = await this.loadTextureSafe(nextUrl);
    if (reqId !== this.backdropRequestSeq || !this.isUsableTexture(tex) || !this.backdropLayer) return;

    this.currentBackdropId = backdropId;
    const prevUrl = this.loadedBackdropUrl;
    this.clearContainer(this.backdropLayer);
    const spr = new Sprite(tex);
    this.backdropLayer.addChild(spr);
    this.fitBackdropSprite();
    this.loadedBackdropUrl = nextUrl;

    if (prevUrl && prevUrl !== nextUrl) {
      this.triggerZoomPunch(0.04);
    }
  }

  async showLobbyPreview(
    teamIds: readonly string[],
    backdropId: string,
    formation: 'lobby' | 'sortie' = 'lobby',
  ): Promise<void> {
    if (!this.entityLayer) return;
    const desktopFlag = this.isDesktopWidescreen();
    const previewKey = `${backdropId}|${formation}|${desktopFlag ? 'D' : 'M'}|${teamIds.join(',')}`;
    if (this.lobbyPreviewKey === previewKey && (teamIds.length === 0 || this.lobbySprites.length > 0)) {
      return;
    }
    const reqId = ++this.stageRequestSeq;
    this.lobbyPreviewKey = previewKey;
    this.lastLobbyTeamIds = [...teamIds];
    this.lastLobbyBackdropId = backdropId;
    this.wasDesktopWidescreen = desktopFlag;

    // Draw back flank Subs first (0, 2), then front-center Lead (1) last for crisp 2.5D depth layering
    const drawOrder = teamIds.length >= 3 ? [0, 2, 1] : teamIds.map((_, idx) => idx);
    const targetUrls = drawOrder.filter((i) => i < teamIds.length).map((i) => ({ i, url: chibiIdleUrl(teamIds[i]) }));

    // Load backdrop + all team sprites in parallel before clearing old sprites (zero blank flash)
    const [, loadedEntries] = await Promise.all([
      this.setBackdrop(backdropId),
      Promise.all(
        targetUrls.map(async (entry) => ({
          ...entry,
          tex: await this.loadTextureSafe(entry.url),
        })),
      ),
    ]);
    if (reqId !== this.stageRequestSeq || !this.entityLayer) return;

    const desiredMode = teamIds.length > 0 ? formation : 'lobbyBg';
    if (this.currentMode !== desiredMode) {
      this.drawArenaPads(desiredMode);
    }

    this.clearEntityLayer();
    this.lobbySprites = [];
    this.playerSprite = null;
    this.enemySprite = null;
    this.activePlayerId = '';
    this.activeEnemyId = '';
    this.playerKnockX = 0;
    this.playerKnockVx = 0;
    this.playerTilt = 0;
    this.playerTiltV = 0;
    this.enemyKnockX = 0;
    this.enemyKnockVx = 0;
    this.enemyTilt = 0;
    this.enemyTiltV = 0;
    this.loadedPlayerUrls.clear();
    this.loadedEnemyUrls = [];
    this.enemyDeathTimer = 0;
    this.playerDeathTimer = 0;
    this.enemyDead = false;
    this.playerDead = false;
    this.scheduledImpacts = [];
    this.lastPlayedEventsRef = null;

    const isDesktopSortie = formation === 'sortie' && this.isDesktopWidescreen();
    const isDesktopLobby = formation !== 'sortie' && this.isDesktopWidescreen();
    const layout =
      isDesktopSortie
        ? teamIds.length === 1
          ? [{ x: 195, y: 285, targetH: 162, flipX: false }]
          : [
              { x: 50, y: 267, targetH: 128, flipX: false },
              { x: 195, y: 285, targetH: 162, flipX: false },
              { x: 340, y: 267, targetH: 128, flipX: true },
            ]
        : formation === 'sortie'
          ? teamIds.length === 1
            ? [{ x: 230, y: 284, targetH: 110, flipX: false }]
            : [
                { x: 144, y: 272, targetH: 86, flipX: false },
                { x: 230, y: 284, targetH: 110, flipX: false },
                { x: 316, y: 272, targetH: 86, flipX: true },
              ]
          : isDesktopLobby
          ? teamIds.length === 1
            ? [{ x: 195, y: 404, targetH: 200, flipX: false }]
            : [
                { x: 56, y: 385, targetH: 154, flipX: false },
                { x: 195, y: 404, targetH: 200, flipX: false },
                { x: 334, y: 385, targetH: 154, flipX: true },
              ]
          : teamIds.length === 1
            ? [{ x: 195, y: 462, targetH: 144, flipX: false }]
            : [
                { x: 86, y: 448, targetH: 110, flipX: false },
                { x: 195, y: 462, targetH: 144, flipX: false },
                { x: 304, y: 448, targetH: 110, flipX: true },
              ];

    const nextLobbyUrls: string[] = [];
    for (const { i, url, tex } of loadedEntries) {
      if (!this.isUsableTexture(tex)) continue;
      nextLobbyUrls.push(url);
      const spr = new Sprite(tex);
      spr.anchor.set(0.5, 0.96);
      const flipX = layout[i].flipX;
      const baseScale = this.applyUniformScale(spr, tex, layout[i].targetH, flipX);
      spr.x = layout[i].x;
      spr.y = layout[i].y;
      this.entityLayer.addChild(spr);
      this.lobbySprites.push({ sprite: spr, baseScale, flipX });
    }

    // Keep LRU cache warm instead of evicting squad textures on every tab / reward / shop screen
    this.loadedLobbyUrls = nextLobbyUrls;
  }

  /**
   * Seamless Tower Run Stage (Floor Picker, Shop, Rest, Event):
   * Vivid full-color world backdrop + Active Player Chibi anchored lower-left beside the Hero Desk!
   */
  async showRunStage(
    activeChibiId: string,
    backdropId: string,
    portalColors?: readonly number[],
  ): Promise<void> {
    if (!this.entityLayer) return;
    const reqId = ++this.stageRequestSeq;
    this.lobbyPreviewKey = '';

    const nextColors = portalColors && portalColors.length > 0 ? [...portalColors] : [0x00e5ff, 0x34d399, 0xf3e600];
    const colorsChanged =
      nextColors.length !== this.runPortalColors.length ||
      nextColors.some((c, i) => c !== this.runPortalColors[i]);
    if (colorsChanged) {
      this.runPortalColors = nextColors;
    }

    const enteringRun = this.currentMode !== 'run';
    const needsPlayerTex =
      enteringRun ||
      activeChibiId !== this.activePlayerId ||
      !this.playerSprite ||
      this.lobbySprites.length > 0 ||
      Boolean(this.enemySprite);
    const idleUrl = chibiIdleUrl(activeChibiId);

    const [, idleTex] = await Promise.all([
      this.setBackdrop(backdropId),
      needsPlayerTex ? this.loadTextureSafe(idleUrl) : Promise.resolve(null),
    ]);
    if (reqId !== this.stageRequestSeq || !this.entityLayer) return;

    if (this.currentMode !== 'run' || colorsChanged) {
      this.drawArenaPads('run');
    }

    if (this.lobbySprites.length > 0 || this.enemySprite) {
      this.clearEntityLayer();
      this.lobbySprites = [];
      this.enemySprite = null;
      this.playerSprite = null;
      this.activeEnemyId = '';
      this.activePlayerId = '';
    }
    this.clearAfterimages();
    this.playerKnockX = 0;
    this.playerKnockVx = 0;
    this.playerTilt = 0;
    this.playerTiltV = 0;
    this.enemyKnockX = 0;
    this.enemyKnockVx = 0;
    this.enemyTilt = 0;
    this.enemyTiltV = 0;
    this.loadedEnemyUrls = [];
    this.enemyDeathTimer = 0;
    this.playerDeathTimer = 0;
    this.enemyDead = false;
    this.playerDead = false;
    this.scheduledImpacts = [];
    this.lastPlayedEventsRef = null;

    if ((enteringRun || activeChibiId !== this.activePlayerId || !this.playerSprite) && this.isUsableTexture(idleTex)) {
      this.activePlayerId = activeChibiId;
      this.playerTargetH = 132;
      this.playerMaxWidth = 172;
      this.loadedPlayerUrls.clear();
      this.loadedPlayerUrls.add(idleUrl);
      if (this.playerSprite) {
        this.entityLayer.removeChild(this.playerSprite);
        this.playerSprite.destroy();
      }
      const spr = new Sprite(idleTex);
      spr.anchor.set(0.5, 0.92);
      this.playerSprite = spr;
      this.setCombatIdleSpriteTexture('player', idleTex);
      this.playerSquashX = 1;
      this.playerSquashY = 1;
      this.playerSquashVx = 0;
      this.playerSquashVy = 0;
      spr.x = this.getRunPlayerX();
      spr.y = this.getRunPlayerY();
      this.entityLayer.addChild(spr);
    }
  }

  async syncCombat(combat: CombatState, backdropId: string): Promise<void> {
    if (!this.entityLayer) return;
    const reqId = ++this.stageRequestSeq;
    this.lobbyPreviewKey = '';
    this.ensureVfxPreloaded();

    const enemyId = combat.enemy.chibiId;
    const playerId = combat.slots[combat.activeSlotIndex].chibiId;
    const clearLobbyFirst = this.lobbySprites.length > 0;
    const enteringCombat = this.currentMode !== 'combat';
    const needEnemy = clearLobbyFirst || enteringCombat || enemyId !== this.activeEnemyId || !this.enemySprite;
    const needPlayer = clearLobbyFirst || enteringCombat || playerId !== this.activePlayerId || !this.playerSprite;

    const enemyIdleUrl = chibiIdleUrl(enemyId);
    const enemyAttackUrl = chibiAttackUrl(enemyId);
    const pIdleUrl = chibiIdleUrl(playerId);
    const pAttackUrl = chibiAttackUrl(playerId);

    // Load backdrop, enemy idle, and player idle in parallel (no serial waterfall!)
    const [, enemyIdleTex, playerIdleTex] = await Promise.all([
      this.setBackdrop(backdropId),
      needEnemy ? this.loadTextureSafe(enemyIdleUrl) : Promise.resolve(null),
      needPlayer ? this.loadTextureSafe(pIdleUrl) : Promise.resolve(null),
    ]);
    if (reqId !== this.stageRequestSeq || !this.entityLayer) return;

    if (this.currentMode !== 'combat') {
      this.drawArenaPads('combat');
    }

    if (clearLobbyFirst) {
      this.clearEntityLayer();
      this.lobbySprites = [];
      this.playerSprite = null;
      this.enemySprite = null;
      this.activePlayerId = '';
      this.activeEnemyId = '';
    }

    if (combat.outcome === 'ongoing' && combat.enemy.hp > 0) {
      const intentKind = combat.enemy.intent?.kind;
      if (intentKind === 'nuke' || intentKind === 'charge' || intentKind === 'multiAttack' || combat.enemy.isBoss) {
        this.enemyTelegraphIntensity = intentKind === 'nuke' || intentKind === 'charge' ? 1.45 : 1.1;
        this.enemyTelegraphColor = 0xff1e5a;
      } else if (intentKind === 'attack' || intentKind === 'debuff') {
        this.enemyTelegraphIntensity = 0.85;
        this.enemyTelegraphColor = 0xf59e0b;
      } else {
        this.enemyTelegraphIntensity = 0.5;
        this.enemyTelegraphColor = 0x38bdf8;
      }
    } else {
      this.enemyTelegraphIntensity = 0;
    }
    if (this.enemyTelegraphSprite) {
      this.enemyTelegraphSprite.tint = this.enemyTelegraphColor;
    }

    if (combat.outcome === 'ongoing') {
      if (this.enemyDead || this.enemyDeathTimer > 0) {
        this.enemyDead = false;
        this.enemyDeathTimer = 0;
        if (this.enemySprite) {
          this.enemySprite.alpha = 1;
          this.enemySprite.tint = 0xffffff;
        }
      }
      if (this.playerDead || this.playerDeathTimer > 0) {
        this.playerDead = false;
        this.playerDeathTimer = 0;
        if (this.playerSprite) {
          this.playerSprite.alpha = 1;
          this.playerSprite.tint = 0xffffff;
        }
      }
    }

    if (needEnemy) {
      this.clearAfterimages();
      this.enemyDead = false;
      this.enemyDeathTimer = 0;
      this.activeEnemyId = enemyId;
      this.enemyIsBoss = Boolean(combat.enemy.isBoss);
      this.enemyIsElite = Boolean(combat.enemy.isElite);
      this.applyCombatSpriteMetrics();
      void this.loadTextureSafe(enemyAttackUrl);
      if (this.isUsableTexture(enemyIdleTex)) {
        if (this.enemySprite) {
          this.entityLayer.removeChild(this.enemySprite);
          this.enemySprite.destroy();
        }
        const spr = new Sprite(enemyIdleTex);
        spr.anchor.set(0.5, 0.92);
        this.enemySprite = spr;
        this.setCombatIdleSpriteTexture('enemy', enemyIdleTex);
        this.enemySquashX = 1;
        this.enemySquashY = 1;
        this.enemySquashVx = 0;
        this.enemySquashVy = 0;
        this.enemyKnockX = 0;
        this.enemyKnockVx = 0;
        this.enemyTilt = 0;
        this.enemyTiltV = 0;
        spr.x = this.getCombatEnemyX();
        spr.y = this.getCombatEnemyY();
        this.entityLayer.addChildAt(spr, 0);
        this.loadedEnemyUrls = [enemyIdleUrl, enemyAttackUrl];
      }
    }

    if (needPlayer) {
      this.activePlayerId = playerId;
      this.applyCombatSpriteMetrics();
      void this.loadTextureSafe(pAttackUrl);
      this.loadedPlayerUrls.clear();
      this.loadedPlayerUrls.add(pIdleUrl);
      this.loadedPlayerUrls.add(pAttackUrl);
      if (this.isUsableTexture(playerIdleTex)) {
        if (this.playerSprite) {
          this.entityLayer.removeChild(this.playerSprite);
          this.playerSprite.destroy();
        }
        const spr = new Sprite(playerIdleTex);
        spr.anchor.set(0.5, 0.92);
        this.playerSprite = spr;
        this.setCombatIdleSpriteTexture('player', playerIdleTex);
        this.playerSquashX = 1;
        this.playerSquashY = 1;
        this.playerSquashVx = 0;
        this.playerSquashVy = 0;
        this.playerKnockX = 0;
        this.playerKnockVx = 0;
        this.playerTilt = 0;
        this.playerTiltV = 0;
        spr.x = this.getCombatPlayerX();
        spr.y = this.getCombatPlayerY();
        this.entityLayer.addChild(spr);
      }
    }

    // Warm remaining squad members in background so FREE SWITCH is 0ms instant
    for (const slot of combat.slots) {
      if (slot.chibiId !== playerId) {
        void this.loadTextureSafe(chibiIdleUrl(slot.chibiId));
        void this.loadTextureSafe(chibiAttackUrl(slot.chibiId));
      }
    }

    if (combat.lastEvents.length > 0 && combat.lastEvents !== this.lastPlayedEventsRef) {
      this.lastPlayedEventsRef = combat.lastEvents;
      this.playVisualEvents(combat.lastEvents);
    }
  }

  playVisualEvents(events: readonly CombatVisualEvent[]): void {
    const isBuffOnlySwitch =
      events.some((e) => e.type === 'switchChibi') &&
      !events.some((e) => e.type === 'playerAttack');
    const schedule = computeCombatEventSchedule(events, this.reducedMotion, this.battleSpeed);
    const baseAttackDuration = ATTACK_DURATION / this.battleSpeed;
    const hitPoseDuration =
      schedule.playerHitStepSec > 0
        ? Math.min(baseAttackDuration, Math.max(0.11, schedule.playerHitStepSec * 1.15))
        : baseAttackDuration;
    let offset = 0;
    let playerAttackCount = 0;
    let enemyAttackCount = 0;
    const scheduleOrRun = (delaySec: number, run: () => void): void => {
      if (delaySec <= 0) {
        run();
      } else {
        this.scheduledImpacts.push({ delay: delaySec, run });
      }
    };

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const delaySec = schedule.delays[i] ?? 0;
      const evOffset = offset;
      if (ev.type === 'playerAttack') {
        const hitIdx = playerAttackCount;
        playerAttackCount += 1;
        const spreadIdx = hitIdx;
        scheduleOrRun(delaySec, () => {
          const isOverkill = Boolean(ev.overkill);
          const vfxColor = ev.crit
            ? 0xd8ff00
            : isOverkill
              ? 0xff3358
              : ev.stat
                ? STAT_VFX_COLOR[ev.stat]
                : 0xff3358;
          const fallbackVfx: VfxSheetId =
            ev.stat === 'AGI'
              ? 'agi-flurry'
              : ev.stat === 'INT'
                ? 'int-plasma'
                : ev.stat === 'MHP'
                  ? 'mhp-bash'
                  : 'str-slash';
          this.triggerPlayerAttackPose(hitIdx === 0 ? baseAttackDuration : hitPoseDuration);
          this.enemyShakeTimer = 0.14;
          this.enemyFlashTimer = 0.09;
          this.triggerSquash('enemy', hitIdx === 0 || isOverkill ? 1.07 : 1.05, hitIdx === 0 || isOverkill ? 0.94 : 0.96);
          this.triggerKnockback('enemy', ev.crit || isOverkill ? 22 : 17, ev.crit || isOverkill ? 0.18 : 0.13);
          const fanX = ((spreadIdx % 3) - 1) * 14;
          const fanY = ((spreadIdx % 2) - 0.5) * 14;
          const cex = this.getCombatEnemyX();
          const cey = this.getCombatEnemyY();
          this.spawnSpriteVfx(
            ev.vfxId ?? fallbackVfx,
            cex + fanX,
            cey - 62 + fanY,
            ev.crit ? 1.32 : isOverkill ? 1.22 : hitIdx > 0 ? 1.08 : 1.15,
          );
          this.spawnSparks(
            cex + fanX * 0.5,
            cey - 58 + fanY * 0.5,
            vfxColor,
            ev.crit || isOverkill ? 14 : 9,
          );
          const traumaAmt =
            hitIdx === 0 ? (ev.crit ? 0.56 : 0.3) : isOverkill ? 0.22 : ev.crit ? 0.2 : 0.14;
          this.addTrauma(traumaAmt);
          if (this.hitStopTimer <= 0 && (ev.crit || isOverkill || hitIdx === 0)) {
            this.triggerHitStop(ev.crit ? 0.065 : isOverkill ? 0.045 : 0.028);
            this.triggerZoomPunch(ev.crit ? 0.026 : 0.018);
          }
          const kicker = isOverkill
            ? 'OVERKILL!'
            : ev.crit
              ? 'CRIT!!'
              : ev.pierced
                ? 'PIERCE'
                : undefined;
          const kickerColor = isOverkill ? 0xf3e600 : ev.crit ? 0xff4d2e : 0x00f0ff;
          const dmgDir = spreadIdx % 2 === 0 ? 1 : -1;
          this.spawnDamageNumber({
            valueText: `${ev.damage}`,
            kicker,
            kickerColor,
            x: cex - 10 + dmgDir * (12 + (spreadIdx % 3) * 12),
            y: cey - 94 - (spreadIdx % 3) * 22,
            color: ev.crit ? 0xffe600 : isOverkill ? 0xff2e7a : ev.pierced ? 0xffd166 : 0xffffff,
            fontSize: ev.crit ? 25 : isOverkill ? 24 : ev.pierced ? 21 : 19,
            isBig: Boolean(ev.crit || isOverkill),
            spreadIdx,
          });
        });
      } else if (ev.type === 'comboMilestone') {
        scheduleOrRun(delaySec, () => {
          const c = STAT_VFX_COLOR[ev.stat];
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.spawnSpriteVfx('buff-surge', cpx, cpy - 54, 1.05);
          this.spawnSparks(cpx + 10, cpy - 55, c, 8);
          this.triggerSquash('player', 0.88, 1.14);
          this.addTrauma(0.34);
          this.spawnBuffBadge({
            label: ev.label.toUpperCase(),
            lane: 'center',
            icon: 'combo',
            accentColor: c,
            textColor: 0xf3e600,
          });
        });
      } else if (ev.type === 'crossCombo') {
        scheduleOrRun(delaySec, () => {
          if (!isBuffOnlySwitch) {
            this.triggerPlayerAttackPose();
          } else {
            this.triggerSquash('player', 0.94, 1.07);
          }
          const cex = this.getCombatEnemyX();
          const cey = this.getCombatEnemyY();
          this.enemyShakeTimer = 0.18;
          this.enemyFlashTimer = 0.12;
          this.triggerSquash('enemy', 1.08, 0.93);
          this.triggerKnockback('enemy', ev.guardBroken ? 26 : 20, ev.guardBroken ? 0.2 : 0.15);
          this.addTrauma(ev.guardBroken ? 0.85 : 0.65);
          this.triggerHitStop(ev.guardBroken ? 0.095 : 0.075);
          this.triggerZoomPunch(ev.guardBroken ? 0.05 : 0.036);
          this.spawnSpriteVfx('cross-combo', cex, cey - 64, 1.48, 17);
          this.spawnSparks(cex, cey - 60, 0x00f0ff, 14);
          this.spawnBuffBadge({
            label: ev.guardBroken ? 'CROSS GUARD BREAK!' : 'CROSS SYNC!',
            lane: 'center',
            icon: 'combo',
            accentColor: 0xf3e600,
            textColor: 0xffffff,
          });
          if (ev.damage > 0) {
            this.spawnDamageNumber({
              valueText: `${ev.damage}`,
              kicker: ev.guardBroken ? 'BREAK!' : 'SYNC',
              kickerColor: 0x00f0ff,
              x: cex,
              y: cey - 114,
              color: 0xffe600,
              fontSize: 29,
              isBig: true,
              spreadIdx: evOffset,
            });
          }
        });
      } else if (ev.type === 'sigilShatter') {
        scheduleOrRun(delaySec, () => {
          const c = STAT_VFX_COLOR[ev.stat];
          const cex = this.getCombatEnemyX();
          const cey = this.getCombatEnemyY();
          this.triggerPlayerAttackPose();
          this.enemyShakeTimer = 0.16;
          this.enemyFlashTimer = 0.11;
          this.triggerSquash('enemy', 1.08, 0.93);
          this.triggerKnockback('enemy', ev.maxOverbreak ? 24 : 18, ev.maxOverbreak ? 0.19 : 0.14);
          this.addTrauma(ev.maxOverbreak ? 0.78 : 0.48);
          this.triggerHitStop(ev.maxOverbreak ? 0.085 : 0.055);
          this.triggerZoomPunch(ev.maxOverbreak ? 0.045 : 0.028);
          this.spawnSpriteVfx('cross-combo', cex, cey - 64, ev.maxOverbreak ? 1.45 : 1.2, 17);
          this.spawnSparks(cex, cey - 60, c, ev.maxOverbreak ? 16 : 10);
          const label = ev.maxOverbreak
            ? `${ev.stat} OVERBREAK ×${ev.stacks}`
            : `${ev.stat} SHATTER ×${ev.stacks}`;
          this.spawnBuffBadge({
            label,
            lane: 'center',
            icon: 'sigil',
            accentColor: c,
            textColor: ev.maxOverbreak ? 0xf3e600 : 0xffffff,
          });
        });
      } else if (ev.type === 'switchChibi') {
        scheduleOrRun(delaySec, () => {
          if (isBuffOnlySwitch) {
            this.playerAttackTimer = 0;
          }
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.playerSwitchTimer = SWITCH_DURATION;
          this.triggerSquash('player', 1.08, 0.93);
          this.spawnSpriteVfx('buff-surge', cpx, cpy - 54, 1.0);
          this.spawnSparks(cpx, cpy - 52, 0x00f0ff, 8);
          this.spawnBuffBadge({
            label: 'TAG IN!',
            lane: 'player',
            icon: 'switch',
            accentColor: 0x00f0ff,
            textColor: 0xffffff,
          });
        });
      } else if (ev.type === 'secondChance') {
        scheduleOrRun(delaySec, () => {
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.playerDead = false;
          this.playerDeathTimer = 0;
          if (this.playerSprite) {
            this.playerSprite.alpha = 1;
            this.playerSprite.tint = 0xffffff;
          }
          this.triggerSquash('player', 0.84, 1.22);
          this.addTrauma(0.55);
          this.triggerHitStop(0.065);
          this.triggerZoomPunch(0.035);
          this.spawnSpriteVfx('heal-mend', cpx, cpy - 52, 1.35);
          this.spawnSparks(cpx, cpy - 54, 0xd8ff00, 14);
          this.spawnBuffBadge({
            label: `SECOND CHANCE +${ev.restoredHp}`,
            lane: 'center',
            icon: 'heal',
            accentColor: 0xd8ff00,
            textColor: 0xf3e600,
          });
        });
      } else if (ev.type === 'enemyAttack') {
        const hitIdx = enemyAttackCount;
        enemyAttackCount += 1;
        scheduleOrRun(delaySec, () => {
          const fanX = ((hitIdx % 3) - 1) * 16;
          const fanY = (hitIdx % 3) * 14;
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.triggerEnemyAttackPose(hitIdx === 0 ? ATTACK_DURATION : 0.26);
          this.playerShakeTimer = 0.15;
          if (ev.missed) {
            this.spawnBuffBadge({
              label: 'EVADED!',
              lane: 'player',
              icon: 'switch',
              accentColor: 0xe2e8f0,
              textColor: 0xffffff,
            });
          } else if (ev.damage === 0 && ev.blocked > 0) {
            this.triggerSquash('player', 1.05, 0.96);
            this.triggerKnockback('player', -8, -0.06);
            this.addTrauma(hitIdx === 0 ? 0.22 : 0.14);
            this.spawnSpriteVfx('guard-aegis', cpx + fanX * 0.4, cpy - 56 - fanY * 0.3, 1.05);
            this.spawnBuffBadge({
              label: `BLOCKED · ${ev.blocked}`,
              lane: 'player',
              icon: 'guard',
              accentColor: 0x00f0ff,
              textColor: 0xe0f2fe,
            });
          } else {
            this.playerFlashTimer = 0.09;
            this.triggerSquash('player', 1.07, 0.94);
            this.triggerKnockback('player', -16, -0.13);
            this.addTrauma(hitIdx === 0 ? 0.45 : 0.24);
            if (this.hitStopTimer <= 0) {
              this.triggerHitStop(0.045);
            }
            this.spawnSpriteVfx('str-slash', cpx + fanX * 0.4, cpy - 54 - fanY * 0.3, 1.0);
            this.spawnSparks(cpx + fanX * 0.3, cpy - 52 - fanY * 0.3, 0xff3358, 7);
            this.spawnDamageNumber({
              valueText: `-${ev.damage}`,
              kicker: ev.blocked > 0 ? `GUARD -${ev.blocked}` : undefined,
              kickerColor: 0x38bdf8,
              x: cpx + 18 + fanX,
              y: cpy - 104 - fanY,
              color: 0xff3b5c,
              fontSize: 23,
              isBig: false,
              spreadIdx: hitIdx,
            });
          }
        });
      } else if (ev.type === 'playerGuard') {
        scheduleOrRun(delaySec, () => {
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.triggerSquash('player', 0.9, 1.12);
          this.spawnSpriteVfx('guard-aegis', cpx, cpy - 56, 1.1);
          this.spawnBuffBadge({
            label: `GUARD +${ev.amount}`,
            lane: 'player',
            icon: 'guard',
            accentColor: 0x00f0ff,
            textColor: 0xffffff,
          });
        });
      } else if (ev.type === 'playerHeal' && ev.amount > 0) {
        scheduleOrRun(delaySec, () => {
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.triggerSquash('player', 0.92, 1.1);
          this.spawnSpriteVfx('heal-mend', cpx, cpy - 50, 1.1);
          this.spawnBuffBadge({
            label: `HEAL +${ev.amount}`,
            lane: 'player',
            icon: 'heal',
            accentColor: 0x4ade80,
            textColor: 0xdcfce7,
          });
        });
      } else if (ev.type === 'offensiveHeal') {
        scheduleOrRun(delaySec, () => {
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          const cex = this.getCombatEnemyX();
          const cey = this.getCombatEnemyY();
          this.enemyShakeTimer = 0.14;
          this.enemyFlashTimer = 0.09;
          this.triggerSquash('enemy', 1.06, 0.95);
          this.triggerKnockback('enemy', 14, 0.11);
          this.addTrauma(0.32);
          this.spawnSpriteVfx('heal-mend', cpx, cpy - 50, 1.0);
          this.spawnSpriteVfx('int-plasma', cex, cey - 62, 1.2);
          this.spawnSparks(cex, cey - 60, 0x86efac, 10);
          this.spawnDamageNumber({
            valueText: `${ev.damage}`,
            kicker: 'OVERHEAL',
            kickerColor: 0x4ade80,
            x: cex - 8,
            y: cey - 108,
            color: 0x86efac,
            fontSize: 23,
            isBig: true,
            spreadIdx: evOffset,
          });
        });
      } else if (ev.type === 'timeTravel') {
        scheduleOrRun(delaySec, () => {
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.triggerSquash('player', 0.88, 1.16);
          this.addTrauma(0.42);
          this.triggerHitStop(0.055);
          this.triggerZoomPunch(0.032);
          this.spawnSpriteVfx('buff-surge', cpx, cpy - 54, 1.3);
          this.spawnSparks(cpx, cpy - 52, 0x00f0ff, 12);
          this.spawnBuffBadge({
            label: `TIME TRAVEL ×${ev.cycles}T`,
            lane: 'center',
            icon: 'switch',
            accentColor: 0x00f0ff,
            textColor: 0xffffff,
          });
        });
      } else if (ev.type === 'buffBarrage') {
        scheduleOrRun(delaySec, () => {
          const c = STAT_VFX_COLOR[ev.stat];
          const cex = this.getCombatEnemyX();
          const cey = this.getCombatEnemyY();
          this.enemyShakeTimer = 0.18;
          this.enemyFlashTimer = 0.11;
          this.triggerSquash('enemy', 1.07, 0.94);
          this.triggerKnockback('enemy', 18, 0.14);
          this.addTrauma(0.62);
          this.triggerHitStop(0.06);
          this.triggerZoomPunch(0.042);
          this.spawnSpriteVfx('cross-combo', cex, cey - 62, 1.38, 17);
          this.spawnSparks(cex, cey - 60, c, 14);
          if (ev.totalDamage > 0) {
            this.spawnDamageNumber({
              valueText: `${ev.totalDamage}`,
              kicker: 'BARRAGE',
              kickerColor: c,
              x: cex + 6,
              y: cey - 106,
              color: 0xffe600,
              fontSize: 25,
              isBig: true,
              spreadIdx: evOffset + 1,
            });
          } else {
            this.spawnBuffBadge({
              label: ev.isOvertime ? `OVERTIME BARRAGE ×${ev.hits}` : `BUFF BARRAGE ×${ev.hits}`,
              lane: 'center',
              icon: 'combo',
              accentColor: c,
              textColor: 0xf3e600,
            });
          }
        });
      } else if (ev.type === 'skillVfx') {
        scheduleOrRun(delaySec, () => {
          const x = ev.target === 'enemy' ? this.getCombatEnemyX() : this.getCombatPlayerX();
          const y = ev.target === 'enemy' ? this.getCombatEnemyY() - 62 : this.getCombatPlayerY() - 52;
          this.spawnSpriteVfx(ev.vfxId, x, y, 1.1);
        });
      } else if (ev.type === 'statusTick') {
        scheduleOrRun(delaySec, () => {
          const x = ev.target === 'enemy' ? this.getCombatEnemyX() : this.getCombatPlayerX() + 16;
          const y = ev.target === 'enemy' ? this.getCombatEnemyY() - 96 : this.getCombatPlayerY() - 98;
          this.spawnDamageNumber({
            valueText: `${ev.amount}`,
            kicker: ev.status.toUpperCase(),
            kickerColor: 0xd8b4fe,
            x,
            y,
            color: 0xe9d5ff,
            fontSize: 18,
            isBig: false,
            spreadIdx: evOffset,
          });
        });
      } else if (ev.type === 'bossPassive') {
        scheduleOrRun(delaySec, () => {
          const cex = this.getCombatEnemyX();
          const cey = this.getCombatEnemyY();
          this.triggerSquash('enemy', 1.06, 0.95);
          this.spawnSpriteVfx('void-curse', cex, cey - 66, 1.15);
          this.spawnSparks(cex, cey - 62, 0xff1e6e, 10);
          this.spawnBuffBadge({
            label: ev.name.toUpperCase(),
            lane: 'enemy',
            icon: 'warn',
            accentColor: 0xff1e6e,
            fillColor: 0x200712,
            textColor: 0xffc2d4,
          });
        });
      } else if (ev.type === 'victory') {
        scheduleOrRun(delaySec, () => {
          const cex = this.getCombatEnemyX();
          const cey = this.getCombatEnemyY();
          this.enemyDead = true;
          this.enemyDeathTimer = 1.05;
          this.enemyFlashTimer = 0.24;
          this.addTrauma(0.88);
          this.triggerHitStop(0.09);
          this.triggerZoomPunch(0.048);
          this.spawnSparks(cex, cey - 58, 0xd8ff00, 14);
          this.spawnSparks(cex, cey - 58, 0x00f0ff, 10);
        });
      } else if (ev.type === 'defeat') {
        scheduleOrRun(delaySec, () => {
          const cpx = this.getCombatPlayerX();
          const cpy = this.getCombatPlayerY();
          this.playerDead = true;
          this.playerDeathTimer = 1.05;
          this.playerFlashTimer = 0.24;
          this.addTrauma(0.8);
          this.triggerHitStop(0.08);
          this.triggerZoomPunch(0.035);
          this.spawnSparks(cpx, cpy - 52, 0xff3358, 12);
        });
      }
      offset += 1;
    }
  }

  private triggerPlayerAttackPose(duration = ATTACK_DURATION): void {
    this.playerAttackDuration = Math.max(0.18, duration);
    this.playerAttackTimer = this.playerAttackDuration;
    this.playerLastGhostAt = -1;
    if (!this.playerSprite || !this.activePlayerId) return;
    const id = this.activePlayerId;
    const url = chibiAttackUrl(id);
    const cached = this.getCachedTexture(url);
    if (cached) {
      this.setCombatAttackSpriteTexture('player', cached);
      return;
    }
    void this.loadTextureSafe(url).then((tex) => {
      if (this.isUsableTexture(tex) && this.playerSprite && this.activePlayerId === id && this.playerAttackTimer > 0) {
        this.setCombatAttackSpriteTexture('player', tex);
      }
    });
  }

  private triggerEnemyAttackPose(duration = ATTACK_DURATION): void {
    this.enemyAttackDuration = Math.max(0.18, duration);
    this.enemyAttackTimer = this.enemyAttackDuration;
    this.enemyLastGhostAt = -1;
    if (!this.enemySprite || !this.activeEnemyId) return;
    const id = this.activeEnemyId;
    const url = chibiAttackUrl(id);
    const cached = this.getCachedTexture(url);
    if (cached) {
      this.setCombatAttackSpriteTexture('enemy', cached);
      return;
    }
    void this.loadTextureSafe(url).then((tex) => {
      if (this.isUsableTexture(tex) && this.enemySprite && this.activeEnemyId === id && this.enemyAttackTimer > 0) {
        this.setCombatAttackSpriteTexture('enemy', tex);
      }
    });
  }

  private addTrauma(amount: number): void {
    if (this.reducedMotion || this.shakeStrength <= 0) {
      this.trauma = 0;
      return;
    }
    this.trauma = Math.min(0.85, this.trauma + amount * 0.68 * this.shakeStrength);
  }

  private triggerHitStop(duration: number): void {
    if (this.reducedMotion) return;
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  private triggerZoomPunch(amount: number): void {
    if (this.reducedMotion || this.shakeStrength <= 0) {
      this.zoomPunch = 0;
      return;
    }
    const scaled = amount * this.shakeStrength;
    this.zoomPunch = Math.min(0.05, Math.max(this.zoomPunch, scaled));
    this.cameraFocusX = Math.max(-14, Math.min(14, this.cameraFocusX - 7 * this.shakeStrength));
  }

  private triggerSquash(target: 'player' | 'enemy', sx: number, sy: number): void {
    if (target === 'player') {
      this.playerSquashX = sx;
      this.playerSquashY = sy;
      this.playerSquashVx = 0;
      this.playerSquashVy = 0;
    } else {
      this.enemySquashX = sx;
      this.enemySquashY = sy;
      this.enemySquashVx = 0;
      this.enemySquashVy = 0;
    }
  }

  private triggerKnockback(target: 'player' | 'enemy', dx: number, tilt: number): void {
    if (this.reducedMotion || this.shakeStrength <= 0) return;
    const s = Math.max(0.35, this.shakeStrength);
    if (target === 'player') {
      this.playerKnockX = Math.max(-28, Math.min(28, this.playerKnockX + dx * s));
      this.playerTilt = Math.max(-0.22, Math.min(0.22, tilt * s));
      this.playerKnockVx = 0;
      this.playerTiltV = 0;
    } else {
      this.enemyKnockX = Math.max(-28, Math.min(28, this.enemyKnockX + dx * s));
      this.enemyTilt = Math.max(-0.22, Math.min(0.22, tilt * s));
      this.enemyKnockVx = 0;
      this.enemyTiltV = 0;
    }
  }

  private spawnAfterimage(source: Sprite, tintColor: number): void {
    if (this.reducedMotion || !this.entityLayer || !this.isUsableTexture(source.texture)) return;
    let ghost = this.afterimagePool.pop();
    while (ghost && ghost.destroyed) {
      ghost = this.afterimagePool.pop();
    }
    if (!ghost) {
      ghost = new Sprite(source.texture);
    } else {
      ghost.texture = source.texture;
    }
    ghost.anchor.set(0.5, 0.92);
    ghost.scale.set(source.scale.x, source.scale.y);
    ghost.skew.set(source.skew.x, source.skew.y);
    ghost.rotation = source.rotation;
    ghost.x = source.x;
    ghost.y = source.y;
    ghost.tint = tintColor;
    ghost.alpha = 0.34;
    ghost.visible = true;
    if (ghost.parent !== this.entityLayer) {
      this.entityLayer.addChildAt(ghost, 0);
    } else {
      this.entityLayer.setChildIndex(ghost, 0);
    }
    this.afterimages.push({ sprite: ghost, life: 0.15, maxLife: 0.15 });
  }

  private spawnDamageNumber(opts: {
    valueText: string;
    kicker?: string;
    kickerColor?: number;
    x: number;
    y: number;
    color: number;
    fontSize: number;
    isBig: boolean;
    spreadIdx: number;
  }): void {
    if (!this.vfxLayer) return;
    const dir = opts.spreadIdx % 2 === 0 ? 1 : -1;
    const lateral = this.reducedMotion ? 0 : dir * (38 + (opts.spreadIdx % 3) * 18);
    const arcVy = this.reducedMotion ? -26 : -(145 + (opts.isBig ? 34 : 0) + (opts.spreadIdx % 3) * 12);
    const gravity = this.reducedMotion ? 0 : 440;
    const tilt = this.reducedMotion ? 0 : dir * (opts.isBig ? 0.08 : 0.055);
    const { minX, maxX } = this.getVisibleWorldBounds();
    const clampedX = Math.max(minX + 60, Math.min(maxX - 60, opts.x));
    const clampedY = Math.max(150, Math.min(390, opts.y));
    const speedDiv = this.battleSpeed >= 1.5 ? 1.16 : 1;

    if (opts.kicker) {
      this.spawnRawPopup({
        label: opts.kicker,
        x: clampedX + dir * 4,
        y: clampedY - Math.round(opts.fontSize * 0.72),
        color: opts.kickerColor ?? 0xf3e600,
        fontSize: opts.isBig ? 12.5 : 10.5,
        useBadgeFont: true,
        vx: lateral * 0.65,
        vy: arcVy * 0.85,
        gravity: gravity * 0.65,
        startScale: opts.isBig ? 1.45 : 1.28,
        rotation: -tilt * 0.6,
        flashWhiteUntil: opts.isBig ? 0.035 : 0,
        isBig: opts.isBig,
        life: (opts.isBig ? 0.7 : 0.58) / speedDiv,
      });
    }

    this.spawnRawPopup({
      label: opts.valueText,
      x: clampedX,
      y: clampedY,
      color: opts.color,
      fontSize: opts.fontSize,
      useBadgeFont: false,
      vx: lateral,
      vy: arcVy,
      gravity,
      startScale: opts.isBig ? 2.15 : 1.7,
      rotation: tilt,
      flashWhiteUntil: opts.isBig ? 0.055 : 0.025,
      isBig: opts.isBig,
      life: (opts.isBig ? 0.8 : 0.66) / speedDiv,
    });
  }

  private spawnRawPopup(opts: {
    label: string;
    x: number;
    y: number;
    color: number;
    fontSize: number;
    useBadgeFont: boolean;
    vx: number;
    vy: number;
    gravity: number;
    startScale: number;
    rotation: number;
    flashWhiteUntil: number;
    isBig: boolean;
    life: number;
  }): void {
    if (!this.vfxLayer) return;
    const baseRef = opts.useBadgeFont ? BADGE_FONT_BASE_SIZE : POPUP_FONT_BASE_SIZE;
    const baseScale = opts.fontSize / baseRef;
    const fontFamily = opts.useBadgeFont ? BADGE_FONT_NAME : POPUP_FONT_NAME;
    const pool = opts.useBadgeFont ? this.popupBadgePool : this.popupNumberPool;
    const text =
      pool.pop() ??
      new BitmapText({
        text: opts.label,
        style: { fontFamily, fontSize: baseRef },
      });
    text.text = opts.label;
    const flashDisabled = this.reducedMotion || this.reduceFlashes;
    text.tint = !flashDisabled && opts.flashWhiteUntil > 0 ? 0xffffff : opts.color;
    text.scale.set(this.reducedMotion ? baseScale : baseScale * opts.startScale);
    text.rotation = opts.rotation;
    text.anchor.set(0.5);
    text.visible = true;
    text.alpha = 1;
    const { minX, maxX } = this.getVisibleWorldBounds();
    text.x = Math.max(minX + 58, Math.min(maxX - 58, opts.x));
    text.y = Math.max(135, opts.y);
    if (text.parent !== this.vfxLayer) this.vfxLayer.addChild(text);
    this.popups.push({
      text,
      vx: opts.vx,
      vy: opts.vy,
      gravity: opts.gravity,
      baseScale,
      startScale: opts.startScale,
      finalTint: opts.color,
      flashWhiteUntil: flashDisabled ? 0 : opts.flashWhiteUntil,
      baseRotation: opts.rotation,
      isBig: opts.isBig,
      age: 0,
      life: opts.life,
      maxLife: opts.life,
    });
  }

  private spawnBuffBadge(opts: {
    label: string;
    lane: BuffLane;
    icon: BuffIconKind;
    accentColor: number;
    fillColor?: number;
    textColor?: number;
  }): void {
    if (!this.vfxLayer) return;

    // Opsi 3: Mini Combat Ticker docked top-left below AUTO/2x; max 2 visible rows so center arena stays 100% clear
    for (const existing of this.buffBadges) {
      existing.targetStackOffsetY += 21;
    }
    while (this.buffBadges.length >= 2) {
      const oldest = this.buffBadges.shift()!;
      if (this.buffBadgePool.length < 10) {
        oldest.root.visible = false;
        this.buffBadgePool.push(oldest);
      } else {
        oldest.root.destroy({ children: true });
      }
    }

    let badge = this.buffBadgePool.pop();
    if (!badge) {
      const root = new Container();
      const shadowGfx = new Graphics();
      const plateGfx = new Graphics();
      const labelText = new BitmapText({
        text: opts.label,
        style: { fontFamily: BADGE_FONT_NAME, fontSize: BADGE_FONT_BASE_SIZE },
      });
      labelText.anchor.set(0.5);
      root.addChild(shadowGfx, plateGfx, labelText);
      badge = {
        root,
        shadowGfx,
        plateGfx,
        labelText,
        lane: opts.lane,
        anchorX: 100,
        baseY: 182,
        stackOffsetY: 0,
        targetStackOffsetY: 0,
        slideDir: 1,
        age: 0,
        life: 1.0,
        maxLife: 1.0,
      };
    }

    badge.labelText.text = opts.label;
    const textScale = 9.5 / BADGE_FONT_BASE_SIZE;
    badge.labelText.scale.set(textScale);
    badge.labelText.tint = opts.textColor ?? 0xffffff;

    const textW = Math.ceil(badge.labelText.width);
    const tabW = 16;
    const padRight = 10;
    const pw = Math.max(82, Math.min(184, tabW + textW + padRight + 6));
    const ph = 18;
    const halfW = pw / 2;
    const halfH = ph / 2;
    const sk = 4.5;
    const fill = opts.fillColor ?? 0x090d16;

    // Hard comic ink drop shadow
    badge.shadowGfx.clear();
    badge.shadowGfx
      .poly([
        -halfW + sk + 2,
        -halfH + 2,
        halfW + sk + 2,
        -halfH + 2,
        halfW - sk + 2,
        halfH + 2,
        -halfW - sk + 2,
        halfH + 2,
      ])
      .fill({ color: 0x040508, alpha: 0.9 });

    // Compact slanted ticker plate + diagonal neon left tab + crisp icon
    badge.plateGfx.clear();
    badge.plateGfx
      .poly([-halfW + sk, -halfH, halfW + sk, -halfH, halfW - sk, halfH, -halfW - sk, halfH])
      .fill({ color: fill, alpha: 0.92 })
      .stroke({ color: opts.accentColor, width: 1.5 });

    // Left neon diagonal tab
    badge.plateGfx
      .poly([-halfW + sk, -halfH, -halfW + tabW + sk, -halfH, -halfW + tabW - sk, halfH, -halfW - sk, halfH])
      .fill({ color: opts.accentColor, alpha: 0.96 });

    // Crisp vector icon inside the left tab (x centered around -halfW + tabW / 2)
    const ix = -halfW + tabW * 0.5;
    const ink = 0x06080f;
    if (opts.icon === 'guard') {
      badge.plateGfx
        .poly([ix, -5, ix + 4.2, -3, ix + 3.4, 2, ix, 5.2, ix - 3.4, 2, ix - 4.2, -3])
        .fill({ color: ink });
    } else if (opts.icon === 'heal') {
      badge.plateGfx.rect(ix - 1.4, -4.4, 2.8, 8.8).fill({ color: ink });
      badge.plateGfx.rect(ix - 4.4, -1.4, 8.8, 2.8).fill({ color: ink });
    } else if (opts.icon === 'switch') {
      badge.plateGfx.poly([ix - 4.2, -4.2, ix - 0.8, 0, ix - 4.2, 4.2, ix - 1.8, 4.2, ix + 1.5, 0, ix - 1.8, -4.2]).fill({ color: ink });
      badge.plateGfx.poly([ix + 0.4, -4.2, ix + 3.8, 0, ix + 0.4, 4.2, ix + 2.6, 4.2, ix + 5.4, 0, ix + 2.6, -4.2]).fill({ color: ink });
    } else if (opts.icon === 'sigil') {
      badge.plateGfx.poly([ix, -5.2, ix + 4.6, 0, ix, 5.2, ix - 4.6, 0]).fill({ color: ink });
      badge.plateGfx.poly([ix, -2.2, ix + 1.9, 0, ix, 2.2, ix - 1.9, 0]).fill({ color: 0xffffff });
    } else if (opts.icon === 'warn') {
      badge.plateGfx.poly([ix, -5, ix + 4.6, 4.4, ix - 4.6, 4.4]).fill({ color: ink });
      badge.plateGfx.rect(ix - 0.9, -2.1, 1.8, 3.6).fill({ color: opts.accentColor });
      badge.plateGfx.rect(ix - 0.9, 2.2, 1.8, 1.5).fill({ color: opts.accentColor });
    } else {
      // 'combo' 4-point arcade star
      badge.plateGfx
        .poly([ix, -5.4, ix + 1.6, -1.6, ix + 5.4, 0, ix + 1.6, 1.6, ix, 5.4, ix - 1.6, 1.6, ix - 5.4, 0, ix - 1.6, -1.6])
        .fill({ color: ink });
    }

    badge.labelText.x = tabW * 0.5 - 1;
    badge.labelText.y = 0;

    const anchorX = 10 + halfW;
    const baseY = 182;
    const speedDiv = this.battleSpeed >= 1.5 ? 1.18 : 1;
    const life = (opts.lane === 'center' ? 1.15 : 0.95) / speedDiv;

    badge.lane = opts.lane;
    badge.anchorX = anchorX;
    badge.baseY = baseY;
    badge.stackOffsetY = 0;
    badge.targetStackOffsetY = 0;
    badge.slideDir = 1;
    badge.age = 0;
    badge.life = life;
    badge.maxLife = life;

    badge.root.x = anchorX - (this.reducedMotion ? 0 : 16);
    badge.root.y = baseY;
    badge.root.scale.set(1);
    badge.root.alpha = 1;
    badge.root.visible = true;
    if (badge.root.parent !== this.vfxLayer) {
      this.vfxLayer.addChild(badge.root);
    }
    this.buffBadges.push(badge);
  }

  private spawnSparks(x: number, y: number, color: number, count: number): void {
    if (!this.sparkParticleLayer) return;
    const actualCount = this.reducedMotion ? Math.min(3, count) : count;
    const dotTex = this.getDotTexture();
    const sparkScale = 6.4 / Math.max(1, dotTex.width);
    for (let i = 0; i < actualCount; i++) {
      const angle = (Math.PI * 2 * i) / actualCount + (Math.random() - 0.5) * 0.4;
      const speed = 75 + Math.random() * 110;
      let particle = this.sparkPool.pop();
      if (!particle) {
        particle = new Particle({
          texture: dotTex,
          anchorX: 0.5,
          anchorY: 0.5,
          scaleX: sparkScale,
          scaleY: sparkScale,
        });
      }
      particle.tint = color;
      particle.alpha = 1;
      particle.x = x;
      particle.y = y;
      this.sparkParticleLayer.addParticle(particle);
      this.sparks.push({
        particle,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        life: 0.34,
        maxLife: 0.34,
      });
    }
  }

  private update(realDt: number): void {
    if (this.scheduledImpacts.length > 0) {
      this.dueImpactsBuf.length = 0;
      let writeIdx = 0;
      for (let i = 0; i < this.scheduledImpacts.length; i++) {
        const item = this.scheduledImpacts[i];
        item.delay -= realDt;
        if (item.delay <= 0) {
          this.dueImpactsBuf.push(item.run);
        } else {
          this.scheduledImpacts[writeIdx++] = item;
        }
      }
      this.scheduledImpacts.length = writeIdx;
      for (let i = 0; i < this.dueImpactsBuf.length; i++) {
        this.dueImpactsBuf[i]();
      }
      this.dueImpactsBuf.length = 0;
    }

    // Hit-stop slows simulation animations while trauma shake still decays in real time
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - realDt);
    }
    const dt = this.hitStopTimer > 0 ? realDt * 0.06 : realDt;
    this.elapsed += dt;

    // Allocation-free damped spring-back for squash & stretch (overshoots slightly, snaps cleanly to 1.0)
    const stiffness = 240;
    const damping = 18;
    if (this.playerSquashX !== 1 || this.playerSquashVx !== 0) {
      const nv = this.playerSquashVx + ((1 - this.playerSquashX) * stiffness - this.playerSquashVx * damping) * dt;
      const nx = this.playerSquashX + nv * dt;
      if (Math.abs(1 - nx) < 0.002 && Math.abs(nv) < 0.02) {
        this.playerSquashX = 1;
        this.playerSquashVx = 0;
      } else {
        this.playerSquashX = nx;
        this.playerSquashVx = nv;
      }
    }
    if (this.playerSquashY !== 1 || this.playerSquashVy !== 0) {
      const nv = this.playerSquashVy + ((1 - this.playerSquashY) * stiffness - this.playerSquashVy * damping) * dt;
      const ny = this.playerSquashY + nv * dt;
      if (Math.abs(1 - ny) < 0.002 && Math.abs(nv) < 0.02) {
        this.playerSquashY = 1;
        this.playerSquashVy = 0;
      } else {
        this.playerSquashY = ny;
        this.playerSquashVy = nv;
      }
    }
    if (this.enemySquashX !== 1 || this.enemySquashVx !== 0) {
      const nv = this.enemySquashVx + ((1 - this.enemySquashX) * stiffness - this.enemySquashVx * damping) * dt;
      const nx = this.enemySquashX + nv * dt;
      if (Math.abs(1 - nx) < 0.002 && Math.abs(nv) < 0.02) {
        this.enemySquashX = 1;
        this.enemySquashVx = 0;
      } else {
        this.enemySquashX = nx;
        this.enemySquashVx = nv;
      }
    }
    if (this.enemySquashY !== 1 || this.enemySquashVy !== 0) {
      const nv = this.enemySquashVy + ((1 - this.enemySquashY) * stiffness - this.enemySquashVy * damping) * dt;
      const ny = this.enemySquashY + nv * dt;
      if (Math.abs(1 - ny) < 0.002 && Math.abs(nv) < 0.02) {
        this.enemySquashY = 1;
        this.enemySquashVy = 0;
      } else {
        this.enemySquashY = ny;
        this.enemySquashVy = nv;
      }
    }

    const knockStiffness = 210;
    const knockDamping = 17;
    if (this.playerKnockX !== 0 || this.playerKnockVx !== 0) {
      const nv = this.playerKnockVx + (-this.playerKnockX * knockStiffness - this.playerKnockVx * knockDamping) * dt;
      const nx = this.playerKnockX + nv * dt;
      if (Math.abs(nx) < 0.12 && Math.abs(nv) < 0.5) {
        this.playerKnockX = 0;
        this.playerKnockVx = 0;
      } else {
        this.playerKnockX = nx;
        this.playerKnockVx = nv;
      }
    }
    if (this.enemyKnockX !== 0 || this.enemyKnockVx !== 0) {
      const nv = this.enemyKnockVx + (-this.enemyKnockX * knockStiffness - this.enemyKnockVx * knockDamping) * dt;
      const nx = this.enemyKnockX + nv * dt;
      if (Math.abs(nx) < 0.12 && Math.abs(nv) < 0.5) {
        this.enemyKnockX = 0;
        this.enemyKnockVx = 0;
      } else {
        this.enemyKnockX = nx;
        this.enemyKnockVx = nv;
      }
    }

    const tiltStiffness = 220;
    const tiltDamping = 16;
    if (this.playerTilt !== 0 || this.playerTiltV !== 0) {
      const nv = this.playerTiltV + (-this.playerTilt * tiltStiffness - this.playerTiltV * tiltDamping) * dt;
      const nt = this.playerTilt + nv * dt;
      if (Math.abs(nt) < 0.002 && Math.abs(nv) < 0.02) {
        this.playerTilt = 0;
        this.playerTiltV = 0;
      } else {
        this.playerTilt = nt;
        this.playerTiltV = nv;
      }
    }
    if (this.enemyTilt !== 0 || this.enemyTiltV !== 0) {
      const nv = this.enemyTiltV + (-this.enemyTilt * tiltStiffness - this.enemyTiltV * tiltDamping) * dt;
      const nt = this.enemyTilt + nv * dt;
      if (Math.abs(nt) < 0.002 && Math.abs(nv) < 0.02) {
        this.enemyTilt = 0;
        this.enemyTiltV = 0;
      } else {
        this.enemyTilt = nt;
        this.enemyTiltV = nv;
      }
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const g = this.afterimages[i];
      g.life -= realDt;
      if (g.life <= 0) {
        if (this.afterimagePool.length < 12 && !g.sprite.destroyed) {
          g.sprite.visible = false;
          this.afterimagePool.push(g.sprite);
        } else if (!g.sprite.destroyed) {
          g.sprite.destroy();
        }
        this.afterimages.splice(i, 1);
      } else {
        g.sprite.alpha = (g.life / g.maxLife) * 0.34;
      }
    }

    // Lobby Chibis: grounded breathing + gentle weight sway (feet stay planted on ground shadow)
    for (let i = 0; i < this.lobbySprites.length; i++) {
      const item = this.lobbySprites[i];
      const idle = computeGroundedIdle(this.elapsed, i * 1.45, 2.2, i === 1 ? 1.0 : 0.85, this.idlePoseBuf);
      const sign = item.flipX ? -1 : 1;
      item.sprite.scale.set(sign * item.baseScale * idle.scaleX, item.baseScale * idle.scaleY);
      item.sprite.skew.set(idle.skewX, 0);
      const sh = this.lobbyShadows[i];
      if (sh) {
        sh.sprite.width = sh.baseW * (1 + (idle.scaleX - 1) * 0.65);
        sh.sprite.alpha = sh.baseAlpha;
      }
    }

    if (!this.reducedMotion) {
      const follow = Math.min(1, realDt * 6.5);
      this.smoothPointerX += (this.pointerNormX - this.smoothPointerX) * follow;
      this.smoothPointerY += (this.pointerNormY - this.smoothPointerY) * follow;
      this.cameraFocusX *= Math.pow(0.06, realDt);
      this.cameraFocusY *= Math.pow(0.06, realDt);

      const breathX = Math.sin(this.elapsed * 0.45) * 2.5;
      const breathY = Math.cos(this.elapsed * 0.33) * 1.6;
      if (this.backdropLayer) {
        this.backdropLayer.x = -this.smoothPointerX * 9 + breathX;
        this.backdropLayer.y = -this.smoothPointerY * 5 + breathY;
      }
      if (this.arenaLayer) {
        this.arenaLayer.x = this.smoothPointerX * 3;
        this.arenaLayer.y = this.smoothPointerY * 2;
      }
      if (this.entityLayer) {
        this.entityLayer.x = this.smoothPointerX * 4;
        this.entityLayer.y = this.smoothPointerY * 2.5;
      }
      if (this.vfxLayer) {
        this.vfxLayer.x = this.smoothPointerX * 6;
        this.vfxLayer.y = this.smoothPointerY * 3.5;
      }

      for (const m of this.ambientMotes) {
        m.y -= m.speedY * dt;
        if (m.y < -40) m.y = LOGICAL_HEIGHT + 40;
        m.particle.y = m.y;
        m.particle.x = m.baseX + Math.sin(this.elapsed * 1.1 + m.phase) * m.swayAmp;
        m.particle.alpha = 0.28 + 0.3 * (0.5 + 0.5 * Math.sin(this.elapsed * 2.1 + m.phase));
      }
      for (const st of this.runTrailStones) {
        const wave = 0.5 + 0.5 * Math.sin(this.elapsed * 3.0 - st.step * 0.85);
        st.sprite.alpha = st.baseAlpha * (0.38 + 1.05 * wave);
      }
      if (this.runSigilSprite) {
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.4);
        this.runSigilSprite.alpha = 0.88 + 0.11 * pulse;
      }
      if (this.enemyTelegraphSprite) {
        const ringBoost = this.isDesktopWidescreen() ? 1.45 : 1;
        if (this.enemyTelegraphIntensity > 0 && !this.enemyDead) {
          const speed = this.enemyTelegraphIntensity > 1.2 ? 5.4 : 3.2;
          const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * speed);
          this.enemyTelegraphSprite.alpha = (0.16 + 0.24 * pulse) * Math.min(1.4, this.enemyTelegraphIntensity);
          const ringScale = (0.92 + 0.14 * pulse) * ringBoost;
          this.enemyTelegraphSprite.width = 178 * ringScale;
          this.enemyTelegraphSprite.height = 46 * ringScale;
        } else {
          this.enemyTelegraphSprite.alpha = 0;
        }
      }
    } else {
      for (const st of this.runTrailStones) {
        st.sprite.alpha = st.baseAlpha * 0.8;
      }
      if (this.runSigilSprite) {
        this.runSigilSprite.alpha = 0.94;
      }
      if (this.enemyTelegraphSprite) {
        this.enemyTelegraphSprite.alpha = this.enemyTelegraphIntensity > 0 && !this.enemyDead ? 0.22 : 0;
      }
    }

    if (this.playerSprite) {
      const idle = computeGroundedIdle(this.elapsed, 0, 2.55, 1.0, this.idlePoseBuf);
      const basePlayerX = this.currentMode === 'combat' ? this.getCombatPlayerX() : this.getRunPlayerX();
      const basePlayerY = this.currentMode === 'combat' ? this.getCombatPlayerY() : this.getRunPlayerY();
      let px = basePlayerX + this.playerKnockX;
      let py = basePlayerY;
      let sx = this.playerSquashX * idle.scaleX;
      let sy = this.playerSquashY * idle.scaleY;
      let skewX = idle.skewX;
      let rot = this.playerTilt;
      let spawnGhost = false;

      if (this.playerSwitchTimer > 0) {
        this.playerSwitchTimer = Math.max(0, this.playerSwitchTimer - dt);
        const u = Math.max(0, Math.min(1, 1 - this.playerSwitchTimer / SWITCH_DURATION));
        const easeOut = 1 - Math.pow(1 - u, 3);
        px -= (1 - easeOut) * 34;
        py -= Math.sin(u * Math.PI) * 14;
        skewX -= (1 - easeOut) * 0.14;
      }

      if (this.playerAttackTimer > 0) {
        this.playerAttackTimer -= dt;
        const progress = 1 - Math.max(0, this.playerAttackTimer) / this.playerAttackDuration;
        const atk = computeAttackMotion(progress, 1, this.attackMotionBuf);
        px += atk.dx;
        py += atk.dy;
        sx = this.playerSquashX * atk.scaleX;
        sy = this.playerSquashY * atk.scaleY;
        skewX = atk.skewX;
        rot += atk.rotation;
        if (progress >= 0.16 && progress <= 0.42 && progress - this.playerLastGhostAt >= 0.055) {
          this.playerLastGhostAt = progress;
          spawnGhost = true;
        }
        if (this.playerAttackTimer <= 0 && this.activePlayerId) {
          const id = this.activePlayerId;
          const url = chibiIdleUrl(id);
          const cached = this.getCachedTexture(url);
          if (cached) {
            this.setCombatIdleSpriteTexture('player', cached);
          } else {
            void this.loadTextureSafe(url).then((tex) => {
              if (this.isUsableTexture(tex) && this.playerSprite && this.activePlayerId === id && this.playerAttackTimer <= 0) {
                this.setCombatIdleSpriteTexture('player', tex);
              }
            });
          }
        }
      }
      if (this.playerShakeTimer > 0) {
        this.playerShakeTimer -= dt;
        if (!this.reducedMotion) {
          const decay = Math.max(0, this.playerShakeTimer / 0.15);
          px += Math.sin(this.elapsed * 65) * 3.5 * decay;
          skewX += Math.sin(this.elapsed * 65) * 0.045 * decay;
        }
      }
      if (this.playerFlashTimer > 0) {
        this.playerFlashTimer = Math.max(0, this.playerFlashTimer - dt);
        const canFlash = !this.reducedMotion && !this.reduceFlashes;
        if (canFlash && this.playerFlashTimer > 0) {
          this.playerSprite.tint = 0xffffff;
          if (!this.playerFlashFilter) this.playerFlashFilter = this.createWhiteFlashFilter();
          if (!this.playerSprite.filters || this.playerSprite.filters.length === 0) {
            this.playerSprite.filters = [this.playerFlashFilter];
          }
        } else {
          this.playerSprite.tint = this.reduceFlashes && !this.reducedMotion && this.playerFlashTimer > 0 ? 0xfca5a5 : 0xffffff;
          if (this.playerSprite.filters) this.playerSprite.filters = null;
        }
      } else {
        this.playerSprite.tint = 0xffffff;
        if (this.playerSprite.filters) this.playerSprite.filters = null;
      }
      if (this.playerDead) {
        if (this.playerDeathTimer > 0) {
          this.playerDeathTimer = Math.max(0, this.playerDeathTimer - dt);
          const progress = Math.min(1, (1.05 - this.playerDeathTimer) / 0.78);
          this.playerSprite.alpha = Math.max(0, 1 - progress * 1.15);
          this.playerSprite.tint = this.reducedMotion ? 0xff3358 : progress < 0.25 ? 0xffffff : 0xff3358;
          if (!this.reducedMotion) {
            px += Math.sin(this.elapsed * 90) * (1 - progress) * 8;
          }
          py -= progress * 18;
        } else {
          this.playerSprite.alpha = 0;
        }
      } else {
        this.playerSprite.alpha = 1;
      }
      this.playerSprite.scale.set(this.playerBaseScale * sx, this.playerBaseScale * sy);
      this.playerSprite.skew.set(skewX, 0);
      this.playerSprite.rotation = rot;
      this.playerSprite.x = px;
      this.playerSprite.y = py;
      if (this.playerShadow) {
        const combatDesktop = this.currentMode === 'combat' && this.isDesktopWidescreen();
        const baseW = this.currentMode === 'combat' ? (combatDesktop ? 156 : 108) : 92;
        const baseH = this.currentMode === 'combat' ? (combatDesktop ? 28 : 22) : 20;
        const airHeight = Math.max(0, basePlayerY - py);
        const heightScale = 1 - Math.min(0.36, airHeight * 0.008);
        this.playerShadow.x = basePlayerX + (px - basePlayerX) * 0.88;
        this.playerShadow.y = basePlayerY + (this.currentMode === 'combat' ? 4 : 2);
        this.playerShadow.width = baseW * heightScale;
        this.playerShadow.height = baseH * heightScale;
        this.playerShadow.alpha = 0.9 * this.playerSprite.alpha * (1 - Math.min(0.45, airHeight * 0.01));
      }
      if (spawnGhost) {
        this.spawnAfterimage(this.playerSprite, 0x00f0ff);
      }
    }

    if (this.enemySprite) {
      const idle = computeGroundedIdle(this.elapsed, 1.35, 2.15, 1.05, this.idlePoseBuf);
      const baseEnemyX = this.getCombatEnemyX();
      const baseEnemyY = this.getCombatEnemyY();
      let ex = baseEnemyX + this.enemyKnockX;
      let ey = baseEnemyY;
      let sx = this.enemySquashX * idle.scaleX;
      let sy = this.enemySquashY * idle.scaleY;
      let skewX = -idle.skewX;
      let rot = this.enemyTilt;
      let spawnGhost = false;

      if (this.enemyAttackTimer > 0) {
        this.enemyAttackTimer -= dt;
        const progress = 1 - Math.max(0, this.enemyAttackTimer) / this.enemyAttackDuration;
        const atk = computeAttackMotion(progress, -1, this.attackMotionBuf);
        ex += atk.dx;
        ey += atk.dy;
        sx = this.enemySquashX * atk.scaleX;
        sy = this.enemySquashY * atk.scaleY;
        skewX = atk.skewX;
        rot += atk.rotation;
        if (progress >= 0.16 && progress <= 0.42 && progress - this.enemyLastGhostAt >= 0.055) {
          this.enemyLastGhostAt = progress;
          spawnGhost = true;
        }
        if (this.enemyAttackTimer <= 0 && this.activeEnemyId) {
          const id = this.activeEnemyId;
          const url = chibiIdleUrl(id);
          const cached = this.getCachedTexture(url);
          if (cached) {
            this.setCombatIdleSpriteTexture('enemy', cached);
          } else {
            void this.loadTextureSafe(url).then((tex) => {
              if (this.isUsableTexture(tex) && this.enemySprite && this.activeEnemyId === id && this.enemyAttackTimer <= 0) {
                this.setCombatIdleSpriteTexture('enemy', tex);
              }
            });
          }
        }
      }
      if (this.enemyShakeTimer > 0) {
        this.enemyShakeTimer -= dt;
        if (!this.reducedMotion) {
          const decay = Math.max(0, this.enemyShakeTimer / 0.14);
          ex += Math.sin(this.elapsed * 65) * 3.5 * decay;
          skewX += Math.sin(this.elapsed * 65) * 0.045 * decay;
        }
      }
      if (this.enemyFlashTimer > 0) {
        this.enemyFlashTimer = Math.max(0, this.enemyFlashTimer - dt);
        const canFlash = !this.reducedMotion && !this.reduceFlashes;
        if (canFlash && this.enemyFlashTimer > 0) {
          this.enemySprite.tint = 0xffffff;
          if (!this.enemyFlashFilter) this.enemyFlashFilter = this.createWhiteFlashFilter();
          if (!this.enemySprite.filters || this.enemySprite.filters.length === 0) {
            this.enemySprite.filters = [this.enemyFlashFilter];
          }
        } else {
          this.enemySprite.tint = this.reduceFlashes && !this.reducedMotion && this.enemyFlashTimer > 0 ? 0x93c5fd : 0xffffff;
          if (this.enemySprite.filters) this.enemySprite.filters = null;
        }
      } else {
        this.enemySprite.tint = 0xffffff;
        if (this.enemySprite.filters) this.enemySprite.filters = null;
      }
      if (this.enemyDead) {
        if (this.enemyDeathTimer > 0) {
          this.enemyDeathTimer = Math.max(0, this.enemyDeathTimer - dt);
          const progress = Math.min(1, (1.05 - this.enemyDeathTimer) / 0.78);
          this.enemySprite.alpha = Math.max(0, 1 - progress * 1.15);
          this.enemySprite.tint = this.reducedMotion ? 0x00f0ff : progress < 0.22 ? 0xffffff : 0x00f0ff;
          if (!this.reducedMotion) {
            ex += Math.sin(this.elapsed * 95) * (1 - progress) * 10;
          }
          ey -= progress * 24;
        } else {
          this.enemySprite.alpha = 0;
        }
      } else {
        this.enemySprite.alpha = 1;
      }
      this.enemySprite.scale.set(-this.enemyBaseScale * sx, this.enemyBaseScale * sy);
      this.enemySprite.skew.set(skewX, 0);
      this.enemySprite.rotation = rot;
      this.enemySprite.x = ex;
      this.enemySprite.y = ey;
      if (this.enemyShadow) {
        const combatDesktop = this.isDesktopWidescreen();
        const eBaseW = combatDesktop ? 186 : 130;
        const eBaseH = combatDesktop ? 34 : 26;
        const airHeight = Math.max(0, baseEnemyY - ey);
        const heightScale = 1 - Math.min(0.36, airHeight * 0.008);
        this.enemyShadow.x = baseEnemyX + (ex - baseEnemyX) * 0.88;
        this.enemyShadow.y = baseEnemyY + 4;
        this.enemyShadow.width = eBaseW * heightScale;
        this.enemyShadow.height = eBaseH * heightScale;
        this.enemyShadow.alpha = 0.92 * this.enemySprite.alpha * (1 - Math.min(0.45, airHeight * 0.01));
      }
      if (this.enemyTelegraphSprite) {
        this.enemyTelegraphSprite.x = baseEnemyX;
        this.enemyTelegraphSprite.y = baseEnemyY + 2;
      }
      if (spawnGhost) {
        this.spawnAfterimage(this.enemySprite, 0xff3358);
      }
    }

    if (this.worldLayer) {
      if (this.zoomPunch > 0) {
        this.zoomPunch = Math.max(0, this.zoomPunch - 0.22 * realDt);
      }
      const zoomScale = this.baseWorldScale * (1 + this.zoomPunch);
      const zoomOffX = -LOGICAL_WIDTH * 0.5 * this.baseWorldScale * this.zoomPunch + this.cameraFocusX * this.baseWorldScale;
      const zoomOffY = -LOGICAL_HEIGHT * 0.5 * this.baseWorldScale * this.zoomPunch + this.cameraFocusY * this.baseWorldScale;
      this.worldLayer.scale.set(zoomScale);

      if (this.trauma > 0) {
        this.trauma = Math.max(0, this.trauma - 1.85 * realDt);
        const shake = this.trauma * this.trauma;
        this.shakeTime += realDt * 34;
        const rot = 0.016 * shake * Math.sin(this.shakeTime * 1.1);
        const cx = LOGICAL_WIDTH * 0.5 * zoomScale;
        const cy = LOGICAL_HEIGHT * 0.5 * zoomScale;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const rotOffX = cx - (cx * cosR - cy * sinR);
        const rotOffY = cy - (cx * sinR + cy * cosR);
        this.worldLayer.x = this.baseWorldX + zoomOffX + rotOffX + 12 * shake * Math.sin(this.shakeTime * 1.7);
        this.worldLayer.y = this.baseWorldY + zoomOffY + rotOffY + 9 * shake * Math.sin(this.shakeTime * 2.3);
        this.worldLayer.rotation = rot;
      } else {
        this.worldLayer.x = this.baseWorldX + zoomOffX;
        this.worldLayer.y = this.baseWorldY + zoomOffY;
        this.worldLayer.rotation = 0;
      }
    }

    const { minX: popMinX, maxX: popMaxX } = this.getVisibleWorldBounds();
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      p.life -= dt;
      p.text.x = Math.max(popMinX + 54, Math.min(popMaxX - 54, p.text.x + p.vx * dt));
      p.text.y += p.vy * dt;
      // Parabolic gravity arc + aerodynamic horizontal damping for crisp physical hits
      if (p.gravity > 0) {
        p.vy += p.gravity * dt;
        p.vx *= Math.pow(0.45, dt);
      } else {
        p.vy *= Math.pow(0.22, dt);
        p.vx *= Math.pow(0.25, dt);
      }
      // Flash pure white briefly on spawn for arcade crit/impact punch, then settle into tier hue
      p.text.tint = !this.reducedMotion && !this.reduceFlashes && p.age < p.flashWhiteUntil ? 0xffffff : p.finalTint;
      // Heavy slam-in overshoot scale (starts oversized -> slams to 0.94 -> settles at 1.0)
      if (!this.reducedMotion) {
        if (p.age < 0.068) {
          const u = p.age / 0.068;
          const easeOut = 1 - Math.pow(1 - u, 3);
          p.text.scale.set(p.baseScale * (p.startScale + (0.94 - p.startScale) * easeOut));
        } else if (p.age < 0.14) {
          const u = (p.age - 0.068) / 0.072;
          p.text.scale.set(p.baseScale * (0.94 + 0.06 * u));
        } else {
          p.text.scale.set(p.baseScale);
        }
      }
      const fadeWindow = p.maxLife * 0.34;
      p.text.alpha = p.life < fadeWindow ? Math.max(0, p.life / fadeWindow) : 1;
      if (p.life <= 0) {
        const pool = p.text.style.fontFamily === BADGE_FONT_NAME ? this.popupBadgePool : this.popupNumberPool;
        if (pool.length < 12) {
          p.text.visible = false;
          p.text.rotation = 0;
          pool.push(p.text);
        } else {
          p.text.destroy();
        }
        this.popups.splice(i, 1);
      }
    }

    for (let i = this.buffBadges.length - 1; i >= 0; i--) {
      const b = this.buffBadges[i];
      b.age += realDt;
      b.life -= realDt;
      b.stackOffsetY += (b.targetStackOffsetY - b.stackOffsetY) * Math.min(1, realDt * 18);
      b.root.y = b.baseY + b.stackOffsetY;

      if (!this.reducedMotion) {
        if (b.age < 0.075) {
          const u = b.age / 0.075;
          const easeOut = 1 - Math.pow(1 - u, 3);
          b.root.x = b.anchorX - 16 * (1 - easeOut);
        } else if (b.life < 0.18) {
          const outU = 1 - Math.max(0, b.life / 0.18);
          b.root.x = b.anchorX - 10 * outU;
        } else {
          b.root.x = b.anchorX;
        }
      } else {
        b.root.x = b.anchorX;
      }
      b.root.scale.set(1);

      const fadeOut = 0.18;
      b.root.alpha = b.life < fadeOut ? Math.max(0, b.life / fadeOut) : 1;
      if (b.life <= 0) {
        if (this.buffBadgePool.length < 10) {
          b.root.visible = false;
          this.buffBadgePool.push(b);
        } else {
          b.root.destroy({ children: true });
        }
        this.buffBadges.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.particle.x += sp.vx * dt;
      sp.particle.y += sp.vy * dt;
      sp.vy += 180 * dt;
      sp.particle.alpha = Math.max(0, sp.life / sp.maxLife);
      if (sp.life <= 0) {
        this.sparkParticleLayer?.removeParticle(sp.particle);
        if (this.sparkPool.length < 24) {
          this.sparkPool.push(sp.particle);
        }
        this.sparks.splice(i, 1);
      }
    }

    for (let i = this.spriteVfxs.length - 1; i >= 0; i--) {
      const v = this.spriteVfxs[i];
      v.frame += dt * v.fps;
      const idx = Math.floor(v.frame);
      if (idx >= v.frames.length) {
        if (this.spriteVfxPool.length < 8) {
          v.sprite.visible = false;
          this.spriteVfxPool.push(v.sprite);
        } else {
          v.sprite.destroy();
        }
        this.spriteVfxs.splice(i, 1);
      } else if (v.sprite.texture !== v.frames[idx]) {
        v.sprite.texture = v.frames[idx];
      }
    }
  }

  private fitBackdropSprite(): void {
    if (!this.app || !this.backdropLayer || this.backdropLayer.children.length === 0) return;
    const spr = this.backdropLayer.children[0] as Sprite;
    const tex = spr.texture;
    const effW = this.app.screen.width / Math.max(0.01, this.baseWorldScale);
    const effH = this.app.screen.height / Math.max(0.01, this.baseWorldScale);
    // Overscan bleed covers widescreen parallax (+/-9px), trauma shake (+/-12px X, +/-9px Y), and rotation
    const scale = Math.max((effW + 128) / Math.max(1, tex.width), (effH + 96) / Math.max(1, tex.height));
    spr.scale.set(scale);
    spr.anchor.set(0.5);
    spr.x = LOGICAL_WIDTH / 2;
    spr.y = LOGICAL_HEIGHT / 2;
  }

  private syncStageScale(): void {
    if (!this.app || !this.worldLayer) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const scale = Math.min(w / LOGICAL_WIDTH, h / LOGICAL_HEIGHT);
    this.baseWorldScale = scale;
    this.worldLayer.scale.set(scale);
    this.baseWorldX = (w - LOGICAL_WIDTH * scale) * 0.5;
    this.baseWorldY = (h - LOGICAL_HEIGHT * scale) * 0.5;
    this.worldLayer.x = this.baseWorldX;
    this.worldLayer.y = this.baseWorldY;
    this.fitBackdropSprite();
    const desktopNow = this.isDesktopWidescreen();
    if (this.currentMode === 'lobby' && this.wasDesktopWidescreen !== desktopNow && this.lastLobbyTeamIds.length > 0) {
      void this.showLobbyPreview(this.lastLobbyTeamIds, this.lastLobbyBackdropId, 'lobby');
    } else if (this.currentMode === 'combat') {
      this.applyCombatSpriteMetrics();
      this.refreshCombatSpriteScaleOnResize('player');
      this.refreshCombatSpriteScaleOnResize('enemy');
    }
  }

  destroy(): void {
    if (!this.app) return;
    this.mounted = false;
    this.backdropRequestSeq += 1;
    this.stageRequestSeq += 1;
    if (this.contextLostHandler) {
      this.app.canvas.removeEventListener('webglcontextlost', this.contextLostHandler, false);
      this.contextLostHandler = null;
    }
    if (this.contextRestoredHandler) {
      this.app.canvas.removeEventListener('webglcontextrestored', this.contextRestoredHandler, false);
      this.contextRestoredHandler = null;
    }
    if (this.pointerMoveHandler && typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.pointerMoveHandler);
      this.pointerMoveHandler = null;
    }
    this.playerFlashFilter?.destroy();
    this.playerFlashFilter = null;
    this.enemyFlashFilter?.destroy();
    this.enemyFlashFilter = null;
    this.playerShadow = null;
    this.enemyShadow = null;
    this.lobbyShadows = [];
    this.enemyTelegraphSprite = null;
    for (const url of this.cachedTextureLru) {
      void Assets.unload(url).catch(() => {});
    }
    this.cachedTextureLru.clear();
    this.pinnedTextureUrls.clear();
    this.lobbyStageTexture = null;
    void Assets.unload(assetUrl(ART_MANIFEST.uiKit.towerSquadStage)).catch(() => {});
    this.runSigilTexture = null;
    this.runSigilSprite = null;
    void Assets.unload(assetUrl(ART_MANIFEST.uiKit.runPathSigil)).catch(() => {});
    this.texturePrefetchQueue = [];
    this.texturePrefetchSet.clear();
    this.texturePrefetchActive = 0;
    this.vfxPreloadStarted = false;
    for (const [vfxId, frames] of this.vfxFrameCache.entries()) {
      for (const frameTex of frames) {
        frameTex.destroy(false);
      }
      void Assets.unload(assetUrl(`vfx/vfx-${vfxId}.jpg`)).catch(() => {});
    }
    this.shadowTexture?.destroy(true);
    this.shadowTexture = null;
    this.glowTexture?.destroy(true);
    this.glowTexture = null;
    this.dotTexture?.destroy(true);
    this.dotTexture = null;
    this.vfxLoadPromises.clear();
    this.runTrailStones = [];
    this.app.destroy({ removeView: true, releaseGlobalResources: true }, { children: true });
    if (TowerPixiStage.popupFontInstalled) {
      try {
        BitmapFont.uninstall(POPUP_FONT_NAME);
        BitmapFont.uninstall(BADGE_FONT_NAME);
      } catch {
        // Ignore if already uninstalled
      }
      TowerPixiStage.popupFontInstalled = false;
    }
    this.app = null;
    this.worldLayer = null;
    this.backdropLayer = null;
    this.arenaLayer = null;
    this.entityLayer = null;
    this.vfxLayer = null;
    this.lobbySprites = [];
    this.playerSprite = null;
    this.enemySprite = null;
    this.enemyDead = false;
    this.playerDead = false;
    this.enemyDeathTimer = 0;
    this.playerDeathTimer = 0;
    this.ambientMotes = [];
    this.ambientParticleLayer = null;
    this.sparkParticleLayer = null;
    this.popups = [];
    this.buffBadges = [];
    this.sparks = [];
    this.spriteVfxs = [];
    this.afterimages = [];
    this.scheduledImpacts = [];
    this.popupNumberPool = [];
    this.popupBadgePool = [];
    this.buffBadgePool = [];
    this.sparkPool = [];
    this.spriteVfxPool = [];
    this.afterimagePool = [];
    this.loadedBackdropUrl = null;
    this.loadedEnemyUrls = [];
    this.loadedLobbyUrls = [];
    this.loadedPlayerUrls.clear();
    this.vfxFrameCache.clear();
  }
}
