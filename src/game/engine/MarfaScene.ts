import Phaser from 'phaser';
import {
  ArmorVisual,
  Gender,
  ItemInstance,
  MapConfig,
  MapNpcDef,
  MinimapEntity,
  MonsterConfig,
  PlayerClass,
  SiegeOrder,
  WeaponVisual,
} from '../types';
import { buildMapGrid, GeneratedMapData, MAPS, TileKind } from '../config/maps';
import { MONSTERS } from '../config/monsters';
import { createItemInstance, genUid, getDisplayItemName, isEquipmentCategory, ITEMS, RARITY_COLORS } from '../config/items';
import {
  DROP_BALANCE,
  EXTREME_ROLL_CONFIG,
  getExtremePoints,
  getExtremeTierMeta,
  LOOT_PROTECTION_CONFIG,
} from '../config/balance';
import { rollMonsterDrops } from '../systems/worldEconomy';
import { SKILLS } from '../config/skills';
import { findPath, getIsoDirection, GridPoint } from '../systems/pathfinding';
import {
  getGuildRespawnPos,
  getGuildStrategy,
  getRosterMemberName,
  getSabukNavWaypoint,
  pickClassForGuild,
  SpatialHash,
  STRATEGY_META,
} from '../systems/siegeTactics';
import {
  bakeCoreTextures,
  CHAR_ORIGIN_Y,
  CHAR_WORLD_SCALE,
  CharPose,
  getCharacterTextureKey,
  getLootTextureKey,
  getMonsterTextureKey,
  getNpcTextureKey,
  HelmetVisual,
  MONSTER_BASE_WORLD_SCALE,
  MONSTER_ORIGIN_Y,
  MonsterPose,
  NpcPose,
  TILE_H,
  TILE_W,
  WALL_TILE_H,
} from '../systems/textures';
import { audio } from '../systems/audio';
import { resolveQuestHint } from '../systems/onboarding';
import { AssetAtlasManager } from '../rendering/AssetAtlasManager';
import { IsoMapRenderer } from '../rendering/IsoMapRenderer';
import { CombatVfxSystem } from '../rendering/CombatVfxSystem';
import { CameraController } from '../rendering/CameraController';
import { LightingAndShadowPass } from '../rendering/LightingAndShadowPass';
import { GameEngine, SceneBridge } from './GameEngine';

interface MonsterEntity {
  id: string;
  cfg: MonsterConfig;
  spawnX: number;
  spawnY: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  state: 'idle' | 'patrol' | 'chase' | 'attack' | 'return' | 'dead';
  targetId: string | null; // 'player' | summon id | ai id
  targetKind: 'player' | 'summon' | 'ai' | null;
  path: GridPoint[];
  nextMoveThink: number;
  nextAttackAt: number;
  nextBossSkillAt: number;
  respawnAt: number;
  hitFlashUntil: number;
  attackAnimUntil: number;
  poisonUntil: number;
  poisonNextTick: number;
  poisonDmg: number;
  paralyzedUntil: number;
  slowUntil: number;
  dir: number;
  flipX: boolean;
  lastMovedAt: number;
  lastTint: number;
  lastTexKey?: string;
  lastFrame?: number;
  lastFlipX?: boolean;
  sprite: Phaser.GameObjects.Image;
  nameText: Phaser.GameObjects.Text;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBarFill: Phaser.GameObjects.Rectangle;
  isGmSpawn?: boolean;
}

interface AiPlayerEntity {
  id: string;
  name: string;
  playerClass: PlayerClass;
  gender: Gender;
  level: number;
  isLeader: boolean;
  guildId: string;
  guildName: string;
  guildColor: string;
  armor: ArmorVisual;
  weapon: WeaponVisual;
  helmet: HelmetVisual;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  dc: number;
  mc: number;
  sc: number;
  ac: number;
  dir: number;
  state: 'alive' | 'dead';
  aiState: 'fight' | 'retreat' | 'regroup';
  regroupUntil: number;
  respawnAt: number;
  role: 'defender' | 'attacker' | 'roamer' | 'flanker';
  squad: 'gate_guard' | 'tunnel_guard' | 'palace_guard' | 'vanguard' | 'flanker' | 'support';
  path: GridPoint[];
  targetId: string | null;
  nextThinkAt: number;
  nextAttackAt: number;
  nextSkillAt: number;
  nextIceRoarAt: number;
  nextHealAt: number;
  nextFirewallAt: number;
  nextSummonAt: number;
  nextPotionAt: number;
  potionsLeft: number;
  shieldUntil: number;
  poisonUntil: number;
  poisonVulnUntil: number;
  poisonNextTick: number;
  paralyzedUntil: number;
  slowUntil: number;
  hitFlashUntil: number;
  attackAnimUntil: number;
  castAnimUntil: number;
  walkPhase: number;
  lastMovedAt: number;
  headingRad: number;
  pkPoints: number;
  summonId?: string;
  lastTexKey: string;
  guildColorInt: number;
  lastLabelText: string;
  lastLabelColor: string;
  lastVis: boolean;
  lastLabelVis: boolean;
  lastHpVis: boolean;
  lastHpW: number;
  lastTint: number;
  lastSX: number;
  lastSY: number;
  lastIsV2?: boolean;
  lastFrame?: number;
  lastFlipX?: boolean;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
}

interface AiSummonEntity {
  id: string;
  ownerId: string;
  ownerName: string;
  guildId: string;
  guildName: string;
  guildColor: string;
  kind: 'skeleton' | 'beast';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dc: number;
  nextAttackAt: number;
  attackAnimUntil: number;
  hitFlashUntil: number;
  flipX: boolean;
  lastMovedAt: number;
  lastTexKey: string;
  lastVis: boolean;
  lastHpW: number;
  lastSX: number;
  lastSY: number;
  sprite: Phaser.GameObjects.Image;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
}

interface SiegeActorMeta {
  id: string;
  name: string;
  playerClass: PlayerClass;
  guildId: string;
  guildName: string;
  guildColor: string;
  isPlayer?: boolean;
  isLeader?: boolean;
}

interface SummonEntity {
  id: string;
  owner: 'player' | string;
  kind: 'skeleton' | 'beast';
  name: string;
  level: number;
  kills: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dc: number;
  nextAttackAt: number;
  attackAnimUntil: number;
  hitFlashUntil: number;
  flipX: boolean;
  lastMovedAt: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
}

interface LootEntity {
  id: string;
  x: number;
  y: number;
  item?: ItemInstance;
  gold?: number;
  rare: boolean;
  droppedAt: number;
  ownerId?: string;
  ownerName?: string;
  ownerGuildId?: string | null;
  protectedUntil?: number;
  baseLabel: string;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  beam?: Phaser.GameObjects.Rectangle;
}

interface FirewallZone {
  x: number;
  y: number;
  radius: number;
  ownerKind: 'player' | 'ai';
  ownerId: string;
  ownerGuildId: string | null;
  dmg: number;
  expiresAt: number;
  nextTickAt: number;
  nextVisualAt: number;
  centerSx: number;
  centerSy: number;
  pts: { sx: number; sy: number }[];
  lastVis: boolean;
  gfx: Phaser.GameObjects.Graphics;
}

interface NpcEntity {
  def: MapNpcDef;
  fullName: string;
  compactName: string;
  isCompactLabel: boolean;
  dir: number;
  baseScale: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  nextGuardStrikeAt: number;
}

const AI_NAMES_PREFIX = [
  '傲世', '嗜血', '风云', '霸气', '无情', '逍遥', '断魂', '狂暴', '紫衣', '冰霜',
  '烈焰', '苍穹', '战神', '幽冥', '龙腾', '铁血', '问天', '孤影', '逐鹿', '破晓',
  '玄真', '青云', '天罡', '赤月', '残阳', '绝代', '寒江', '九霄', '雷霆', '血煞',
];
const AI_NAMES_SUFFIX = [
  '战魂', '刀客', '法神', '道尊', '剑圣', '狂魔', '散人', '霸主', '行者', '公子',
  '仙子', '天师', '屠夫', '护法', '将军', '刺客', '修罗', '女皇', '浪子', '至尊',
];

export class MarfaScene extends Phaser.Scene implements SceneBridge {
  private engine!: GameEngine;
  private mapCfg!: MapConfig;
  private mapData!: GeneratedMapData;
  private originX = 0;
  private originY = 240;

  private worldGroup!: Phaser.GameObjects.Layer;
  private floorSprites: Phaser.GameObjects.Image[] = [];
  private groundChunkKeys: string[] = [];
  private groundChunkSerial = 0;
  private staticObjects: Phaser.GameObjects.GameObject[] = [];
  private occluders: { img: Phaser.GameObjects.Image; minSx: number; maxSx: number; minSy: number; maxSy: number; depth: number }[] = [];
  private torchGlows: { img: Phaser.GameObjects.Image; sx: number; sy: number; baseAlpha: number; phase: number; flame?: Phaser.GameObjects.Image }[] = [];
  private portals: { def: MapConfig['portals'][number]; sx: number; sy: number; sprite: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }[] = [];
  private npcs: NpcEntity[] = [];
  private monsters: MonsterEntity[] = [];
  private aiPlayers: AiPlayerEntity[] = [];
  private aiSummons: AiSummonEntity[] = [];
  private aiSpatialHash: SpatialHash<AiPlayerEntity> | null = null;
  private aiById = new Map<string, AiPlayerEntity>();
  private loots: LootEntity[] = [];
  private firewalls: FirewallZone[] = [];
  private playerSummon: SummonEntity | null = null;

  // Sabuk Gate visual
  private sabukGateSprite: Phaser.GameObjects.Image | null = null;
  private sabukGateLabel: Phaser.GameObjects.Text | null = null;
  private sabukGateHpBg: Phaser.GameObjects.Rectangle | null = null;
  private sabukGateHpFill: Phaser.GameObjects.Rectangle | null = null;

  // Player state & visuals
  private px = 26;
  private py = 26;
  private pDir = 4;
  private pHeadingRad = Math.PI / 2;
  private pLastMovedAt = 0;
  private pPath: GridPoint[] = [];
  private pRunning = false;
  private pWalkPhase = 0;
  private pAttackAnimUntil = 0;
  private pCastAnimUntil = 0;
  private pHitFlashUntil = 0;
  private pNextAttackAt = 0;
  private pNextPortalAt = 0;
  private pTarget: { kind: 'monster' | 'ai' | 'gate' | 'npc' | 'loot'; id: string } | null = null;
  private pointerHoldButton: 'left' | 'right' | null = null;
  private lastPointerWorld = { x: 0, y: 0 };
  private lastPathRecalc = 0;

  private playerSprite!: Phaser.GameObjects.Image;
  private playerLabel!: Phaser.GameObjects.Text;
  private playerGuildLabel!: Phaser.GameObjects.Text;
  private playerStallSign!: Phaser.GameObjects.Text;
  private playerHpBg!: Phaser.GameObjects.Rectangle;
  private playerHpFill!: Phaser.GameObjects.Rectangle;
  private playerShieldGfx!: Phaser.GameObjects.Graphics;
  private clickMarker!: Phaser.GameObjects.Graphics;
  private questTargetRingGfx!: Phaser.GameObjects.Graphics;
  private targetRingGfx!: Phaser.GameObjects.Graphics;
  private hoverRingGfx!: Phaser.GameObjects.Graphics;
  private hoverCueText!: Phaser.GameObjects.Text;
  private vfxLayer!: Phaser.GameObjects.Graphics;
  private atlas!: AssetAtlasManager;
  private mapRenderer!: IsoMapRenderer;
  private vfxSys!: CombatVfxSystem;
  private camCtrl!: CameraController;
  private lightingPass!: LightingAndShadowPass;
  private hoveredEntity: { kind: 'npc' | 'monster' | 'ai' | 'gate' | 'loot'; id: string } | null = null;
  private suppressPointerUntil = 0;
  private lastHoverCheckAt = 0;
  private lastNameplateLayoutAt = 0;
  private nameplateOffsetMap = new WeakMap<Phaser.GameObjects.Text, number>();
  private nameplateSuppressedSet = new WeakSet<Phaser.GameObjects.Text>();
  private boundWindowPointerUp?: () => void;
  private boundWindowBlur?: () => void;

  // Player label/HUD dirty-check caches
  private lastPlayerTexKey = '';
  private lastPlayerV2Frame = -1;
  private lastPlayerV2FlipX = false;
  private lastPlayerLabelText = '';
  private lastPlayerLabelColor = '';
  private lastPlayerGuildVisible = false;
  private lastPlayerGuildText = '';
  private lastPlayerGuildColor = '';
  private lastPlayerStallVisible = false;
  private lastPlayerStallText = '';
  private lastPlayerHpW = -1;
  private lastPlayerHpColor = -1;
  private lastPlayerAlpha = 1;
  private shieldWasActive = false;

  // Simulation, LOD & Pooling
  private lastRegenAt = 0;
  private lastMinimapAt = 0;
  private lastQuestHintAt = 0;
  private lastPalaceCheckAt = 0;
  private lastRosterStatsAt = 0;
  private lastFlankLogAt = 0;
  private lastLootTickAt = 0;
  private lastProtectWarnAt = 0;
  private lastAmbientAnimAt = 0;
  private currentEnvTint = 0xffffff;
  private activeVfxCount = 0;
  private fpsSmooth = 60;
  private lodLevel: 0 | 1 | 2 = 0;
  private lowPerfHideLabels = false;
  private lastPerfAdjustAt = 0;
  private simFrameCounter = 0;
  private simDtRing: [number, number, number] = [0.016, 0.016, 0.016];
  private isReady = false;

  private vfxGfxPool: Phaser.GameObjects.Graphics[] = [];
  private floatingTextPool: Phaser.GameObjects.Text[] = [];
  private colorIntCache = new Map<string, number>();
  private mageClusterScratch: AiPlayerEntity[] = [];
  private prebakeQueue: { cls: PlayerClass; gender: Gender; armor: ArmorVisual; weapon: WeaponVisual; dir: number; pose: CharPose; guildColor: string; helmet: HelmetVisual }[] = [];

  constructor() {
    super('MarfaScene');
  }

  public init(data: { engine: GameEngine }) {
    this.engine = data.engine;
  }

  public preload() {
    this.atlas = new AssetAtlasManager(this);
    this.atlas.queuePreload();
  }

  public create() {
    bakeCoreTextures(this);
    if (!this.atlas) this.atlas = new AssetAtlasManager(this);
    this.atlas.registerAnimations();
    this.mapRenderer = new IsoMapRenderer(this, this.atlas);
    this.vfxSys = new CombatVfxSystem(this, (gx, gy) => this.gridToScreen(gx, gy));
    this.camCtrl = new CameraController(this.cameras.main);

    this.cameras.main.setBackgroundColor('#0b0907');
    this.input.mouse?.disableContextMenu();

    this.worldGroup = this.add.layer();
    this.vfxLayer = this.add.graphics().setDepth(99990);
    this.clickMarker = this.add.graphics().setDepth(5);
    this.questTargetRingGfx = this.add.graphics().setDepth(18);
    this.targetRingGfx = this.add.graphics().setDepth(19);
    this.hoverRingGfx = this.add.graphics().setDepth(19.5);
    this.hoverCueText = this.add
      .text(0, 0, '', {
        fontFamily: 'SimSun, "Noto Serif SC", serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fff3d1',
        backgroundColor: 'rgba(14,10,7,0.9)',
        padding: { x: 5, y: 2 },
        stroke: '#000000',
        strokeThickness: 2.5,
      })
      .setOrigin(0.5, 1)
      .setDepth(9500)
      .setVisible(false);
    this.playerShieldGfx = this.add.graphics().setDepth(500);
    this.lightingPass = new LightingAndShadowPass(this);

    this.createPlayerVisuals();
    this.setupPointerInput();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleSceneResize, this);
    this.boundWindowPointerUp = () => {
      this.pointerHoldButton = null;
    };
    this.boundWindowBlur = () => {
      this.pointerHoldButton = null;
      this.clearHoverFeedback();
    };
    window.addEventListener('pointerup', this.boundWindowPointerUp);
    window.addEventListener('blur', this.boundWindowBlur);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);

    this.loadMap(this.engine.player.mapId, this.engine.player.x, this.engine.player.y, true);
    this.engine.attachScene(this);
    this.isReady = true;
  }

  private handleSceneResize(gameSize: Phaser.Structs.Size) {
    if (!this.isReady) return;
    const w = Math.max(320, gameSize.width || window.innerWidth);
    const h = Math.max(240, gameSize.height || window.innerHeight);
    this.cameras?.main?.setSize(w, h);
    this.lightingPass?.resize(w, h);
  }

  private onShutdown() {
    this.isReady = false;
    this.engine?.attachScene(null);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.handleSceneResize, this);
    if (this.boundWindowPointerUp) {
      window.removeEventListener('pointerup', this.boundWindowPointerUp);
      this.boundWindowPointerUp = undefined;
    }
    if (this.boundWindowBlur) {
      window.removeEventListener('blur', this.boundWindowBlur);
      this.boundWindowBlur = undefined;
    }
    if (this.game?.canvas) {
      this.game.canvas.style.cursor = 'default';
    }
    this.clearCurrentMap();
    if (this.playerSummon) {
      this.playerSummon.sprite.destroy();
      this.playerSummon.label.destroy();
      this.playerSummon.hpBg.destroy();
      this.playerSummon.hpFill.destroy();
      this.playerSummon = null;
    }
    this.vfxSys?.destroy();
    this.lightingPass?.destroy();
    this.vfxGfxPool.forEach((g) => g.destroy());
    this.vfxGfxPool.length = 0;
    this.floatingTextPool.forEach((t) => t.destroy());
    this.floatingTextPool.length = 0;
    this.questTargetRingGfx?.destroy();
    this.targetRingGfx?.destroy();
    this.hoverRingGfx?.destroy();
    this.hoverCueText?.destroy();
    this.tweens?.killAll();
    this.time?.removeAllEvents();
    this.input?.removeAllListeners();
  }

  public shutdown() {
    this.onShutdown();
  }

  private getColorInt(hex: string): number {
    let c = this.colorIntCache.get(hex);
    if (c === undefined) {
      c = Phaser.Display.Color.HexStringToColor(hex).color;
      this.colorIntCache.set(hex, c);
    }
    return c;
  }

  // ==================== Isometric Projection ====================
  private gridToScreen(gx: number, gy: number): { sx: number; sy: number } {
    return {
      sx: this.originX + (gx - gy) * (TILE_W / 2),
      sy: this.originY + (gx + gy) * (TILE_H / 2),
    };
  }

  private screenToGrid(sx: number, sy: number): { gx: number; gy: number } {
    const dx = sx - this.originX;
    const dy = sy - this.originY;
    const gx = (dx / (TILE_W / 2) + dy / (TILE_H / 2)) / 2;
    const gy = (dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2;
    return { gx, gy };
  }

  private depthFor(gx: number, gy: number, bias = 0): number {
    return 100 + (gx + gy) * 10 + bias;
  }

  private turnHeadingRad(currentRad: number, targetDx: number, targetDy: number, turnRate: number, dt: number): number {
    if (Math.hypot(targetDx, targetDy) < 0.0001) return currentRad;
    const targetRad = Math.atan2(targetDy, targetDx);
    let diff = targetRad - currentRad;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const maxTurn = turnRate * dt;
    if (Math.abs(diff) <= maxTurn) return targetRad;
    return currentRad + Math.sign(diff) * maxTurn;
  }

  private envTintForSprite(spr: Phaser.GameObjects.Image) {
    if (this.currentEnvTint === 0xffffff) spr.clearTint();
    else spr.setTint(this.currentEnvTint);
  }

  private createPlayerVisuals() {
    this.playerSprite = this.add
      .image(0, 0, getCharacterTextureKey(this, 'warrior', 'male', 'cloth', 'wood', 4, 'idle'))
      .setOrigin(0.5, CHAR_ORIGIN_Y)
      .setScale(CHAR_WORLD_SCALE);
    this.playerHpBg = this.add.rectangle(0, 0, 36, 4, 0x000000, 0.8).setOrigin(0.5, 0.5);
    this.playerHpFill = this.add.rectangle(0, 0, 34, 2, 0x3bd16f, 1).setOrigin(0, 0.5);
    this.playerLabel = this.add
      .text(0, 0, this.engine.player.name, {
        fontFamily: 'SimSun, "Noto Serif SC", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fff6e0',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(9200);
    this.playerGuildLabel = this.add
      .text(0, 0, '', {
        fontFamily: 'SimSun, "Noto Serif SC", sans-serif',
        fontSize: '11px',
        color: '#ffd43b',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(9205);
    this.playerStallSign = this.add
      .text(0, 0, '', {
        fontFamily: 'SimSun, "Noto Serif SC", serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fff1b8',
        backgroundColor: 'rgba(66, 36, 12, 0.92)',
        padding: { x: 6, y: 2 },
        stroke: '#1a0c04',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(9210)
      .setVisible(false);
  }

  private clearCurrentMap() {
    this.floorSprites.forEach((s) => s.destroy());
    this.floorSprites = [];
    for (const k of this.groundChunkKeys) {
      if (this.textures.exists(k)) this.textures.remove(k);
    }
    this.groundChunkKeys = [];
    this.prebakeQueue.length = 0;
    this.staticObjects.forEach((o) => o.destroy());
    this.staticObjects = [];
    this.occluders = [];
    this.torchGlows.forEach((t) => {
      t.img.destroy();
      t.flame?.destroy();
    });
    this.torchGlows = [];
    this.portals.forEach((p) => {
      p.sprite.destroy();
      p.label.destroy();
    });
    this.portals = [];
    this.npcs.forEach((n) => {
      n.sprite.destroy();
      n.label.destroy();
    });
    this.npcs = [];
    this.monsters.forEach((m) => {
      m.sprite.destroy();
      m.nameText.destroy();
      m.hpBarBg.destroy();
      m.hpBarFill.destroy();
    });
    this.monsters = [];
    this.aiPlayers.forEach((a) => {
      a.sprite.destroy();
      a.label.destroy();
      a.hpBg.destroy();
      a.hpFill.destroy();
    });
    this.aiPlayers = [];
    this.aiById.clear();
    this.aiSummons.forEach((s) => {
      s.sprite.destroy();
      s.hpBg.destroy();
      s.hpFill.destroy();
    });
    this.aiSummons = [];
    this.loots.forEach((l) => {
      if (l.beam) this.tweens.killTweensOf(l.beam);
      l.sprite.destroy();
      l.label.destroy();
      l.beam?.destroy();
    });
    this.loots = [];
    this.firewalls.forEach((f) => this.returnFirewallGfx(f.gfx));
    this.firewalls = [];
    this.activeVfxCount = 0;
    this.sabukGateSprite?.destroy();
    this.sabukGateSprite = null;
    this.sabukGateLabel?.destroy();
    this.sabukGateLabel = null;
    this.sabukGateHpBg?.destroy();
    this.sabukGateHpBg = null;
    this.sabukGateHpFill?.destroy();
    this.sabukGateHpFill = null;
    this.questTargetRingGfx?.clear();
    this.targetRingGfx?.clear();
    this.hoverRingGfx?.clear();
    this.hoverCueText?.setVisible(false);
    this.hoveredEntity = null;
    this.nameplateOffsetMap = new WeakMap<Phaser.GameObjects.Text, number>();
    this.nameplateSuppressedSet = new WeakSet<Phaser.GameObjects.Text>();
    this.engine.liveQuestMonsterPos = null;
  }

  private loadMap(mapId: string, spawnX: number, spawnY: number, initial = false) {
    this.clearCurrentMap();
    const cfg = MAPS[mapId] || MAPS.ginkgo_valley;
    this.mapCfg = cfg;
    // Clone solid array so Sabuk gate breaking can toggle walkability cleanly
    const baseData = buildMapGrid(cfg);
    this.mapData = {
      ...baseData,
      solid: new Uint8Array(baseData.solid),
    };
    this.aiSpatialHash = new SpatialHash<AiPlayerEntity>(this.mapData.width, this.mapData.height, 6);
    this.originX = cfg.height * (TILE_W / 2) + 200;
    this.originY = 200;

    const { width, height } = this.mapData;
    const rendered = this.mapRenderer.renderMap(
      cfg,
      this.mapData,
      this.originX,
      this.originY,
      (gx, gy) => this.gridToScreen(gx, gy),
      (gx, gy, bias) => this.depthFor(gx, gy, bias),
      this.engine.siege.ownerGuildId
    );
    this.floorSprites = rendered.floorSprites;
    this.groundChunkKeys = rendered.groundChunkKeys;
    this.staticObjects = rendered.staticObjects;
    this.occluders = rendered.occluders;

    // Sabuk destructible City Gate
    if (cfg.id === 'sabuk_city') {
      this.syncSabukGateTiles();
      const { sx, sy } = this.gridToScreen(36, 42);
      const tex = this.getSabukGateTexture();
      const gateDepth = this.depthFor(36, 42.4, 6);
      this.sabukGateSprite = this.add.image(sx, sy + 16, tex).setOrigin(0.5, 0.86).setDepth(gateDepth);
      this.occluders.push({
        img: this.sabukGateSprite,
        minSx: sx - 150,
        maxSx: sx + 150,
        minSy: sy - 140,
        maxSy: sy + 12,
        depth: gateDepth,
      });
      this.sabukGateHpBg = this.add.rectangle(sx, sy - 134, 132, 8, 0x000000, 0.88).setDepth(9000);
      this.sabukGateHpFill = this.add.rectangle(sx - 64, sy - 134, 128, 6, 0xe8590c, 1).setOrigin(0, 0.5).setDepth(9001);
      this.sabukGateLabel = this.add
        .text(sx, sy - 144, '沙巴克城门', {
          fontFamily: 'SimSun, "Noto Serif SC", serif',
          fontSize: '13px',
          color: '#ffd43b',
          stroke: '#000000',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 1)
        .setDepth(9002);
    }

    // Flickering torch & brazier glow halos + animated pixel flame tips
    for (const t of this.mapData.torches) {
      const { sx, sy } = this.gridToScreen(t.x, t.y);
      const glow = this.add
        .image(sx, sy - 16, 'torch_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(this.depthFor(t.x, t.y, 2.2))
        .setScale(cfg.isDark ? 2.15 : 1.25);
      const isLantern = this.mapData.props.some((p) => p.x === t.x && p.y === t.y && p.kind === 'lantern_post');
      let flame: Phaser.GameObjects.Image | undefined;
      if (!isLantern) {
        flame = this.add
          .image(sx, sy - 34, 'flame_tongue_0')
          .setOrigin(0.5, 0.9)
          .setScale(0.62)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(this.depthFor(t.x, t.y, 2.4));
      }
      this.torchGlows.push({
        img: glow,
        sx,
        sy,
        flame,
        baseAlpha: cfg.isDark ? 0.78 : 0.38,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Subtle ground zone markers (Sabuk zones / safe zones)
    for (const zm of this.mapData.zoneMarkers) {
      const { sx, sy } = this.gridToScreen(zm.x, zm.y);
      const txt = this.add
        .text(sx, sy, `【${zm.label}】`, {
          fontFamily: 'SimSun, "Noto Serif SC", serif',
          fontSize: '12px',
          color: 'rgba(242,208,120,0.72)',
          stroke: '#000000',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(8);
      this.staticObjects.push(txt);
    }

    // Portals
    for (const p of cfg.portals) {
      const { sx, sy } = this.gridToScreen(p.x, p.y);
      const spr = this.add.image(sx, sy, 'portal_swirl').setOrigin(0.5, 0.5).setDepth(20);
      const lbl = this.add
        .text(sx, sy - 22, `◈ ${p.label}`, {
          fontFamily: 'SimSun, "Noto Serif SC", serif',
          fontSize: '11px',
          color: '#9ee6ff',
          backgroundColor: 'rgba(10,18,28,0.65)',
          padding: { x: 4, y: 1 },
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5, 1)
        .setDepth(8400);
      this.portals.push({ def: p, sx, sy, sprite: spr, label: lbl });
    }

    // NPCs (V2 illustrated raster NPCs + dedicated semi-realistic fallback portraits, calibrated scale & anchor)
    const centerX = Math.floor(this.mapData.width / 2);
    const centerY = Math.floor(this.mapData.height / 2);
    for (const n of cfg.npcs) {
      const { sx, sy } = this.gridToScreen(n.x, n.y);
      const npcDir = n.role === 'guard' || n.name.includes('雕像') ? 4 : getIsoDirection(centerX - n.x, centerY - n.y);
      const tex = getNpcTextureKey(this, n.role, n.name, 'idle', npcDir);
      const isV2Npc = tex.startsWith('v2_npc_');
      const baseScale = isV2Npc
        ? n.role === 'guard'
          ? 0.285
          : 0.27
        : n.role === 'king' || n.role === 'sabuk_lord' || n.role === 'guard' || n.name.includes('雕像')
        ? 0.68
        : CHAR_WORLD_SCALE;
      const originY = isV2Npc ? 0.95 : CHAR_ORIGIN_Y;
      const spr = this.add.image(sx, sy, tex).setOrigin(0.5, originY).setScale(baseScale).setDepth(this.depthFor(n.x, n.y, 1));
      const fullName = `[NPC] ${n.name}\n<${n.title}>`;
      const compactName = `[NPC] ${n.name}`;
      const labelY = sy - (n.role === 'king' || n.role === 'sabuk_lord' || n.name.includes('雕像') ? 68 : 62);
      const lbl = this.add
        .text(sx, labelY, fullName, {
          fontFamily: 'SimSun, "Noto Serif SC", serif',
          fontSize: '11px',
          fontStyle: 'bold',
          align: 'center',
          color: n.color || '#f4d374',
          stroke: '#000000',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(9050);
      this.npcs.push({
        def: n,
        fullName,
        compactName,
        isCompactLabel: false,
        dir: npcDir,
        baseScale,
        sprite: spr,
        label: lbl,
        nextGuardStrikeAt: 0,
      });
    }

    // Spawn Monsters
    this.spawnMapMonsters();

    // Spawn AI players (60+ during siege in Sabuk, roaming adventurers elsewhere!)
    this.spawnMapAiPlayers();

    // Position player safely
    const safePos = this.findNearestWalkable(spawnX, spawnY);
    this.px = safePos.x;
    this.py = safePos.y;
    this.pLastMovedAt = 0;
    this.pPath = [];
    this.pTarget = null;
    this.engine.target = null;
    this.engine.player.mapId = cfg.id;
    this.engine.player.x = Math.round(this.px);
    this.engine.player.y = Math.round(this.py);
    this.pNextPortalAt = Date.now() + 1400;

    // Move player summon along
    if (this.playerSummon) {
      const sp = this.findNearestWalkable(this.px + 1, this.py + 1);
      this.playerSummon.x = sp.x;
      this.playerSummon.y = sp.y;
    }

    // Coordinated terrain, architecture, NPC, monster & character atmospheric lighting
    this.currentEnvTint = 0xffffff;
    this.updateAtmosphericLighting(Date.now(), true);

    // Camera snap
    const worldW = (width + height) * (TILE_W / 2) + 400;
    const worldH = (width + height) * (TILE_H / 2) + 450;
    this.cameras.main.setBounds(-100, -100, worldW, worldH);
    const pScr = this.gridToScreen(this.px, this.py);
    this.camCtrl.snapTo(pScr.sx, pScr.sy);

    // Play map BGM
    const track = this.engine.siege.active && cfg.isSiegeMap ? 'siege' : cfg.bgm;
    audio.playBgm(track);

    if (!initial) {
      this.engine.addChat('system', `进入地图：【${cfg.name}】（推荐：${cfg.recommendedLevel}）`, '#9ee6ff');
      this.engine.triggerBanner(`${cfg.name} · ${cfg.recommendedLevel}`, cfg.isSiegeMap ? 'crimson' : 'cyan', 2400);
    }
    this.engine.emit(true);
  }

  private findNearestWalkable(gx: number, gy: number): { x: number; y: number } {
    const { width, height, solid } = this.mapData;
    const sx = Math.max(2, Math.min(width - 3, Math.round(gx)));
    const sy = Math.max(2, Math.min(height - 3, Math.round(gy)));
    if (!solid[sy * width + sx]) return { x: sx, y: sy };
    for (let r = 1; r <= 8; r++) {
      for (let oy = -r; oy <= r; oy++) {
        for (let ox = -r; ox <= r; ox++) {
          const nx = sx + ox;
          const ny = sy + oy;
          if (nx >= 2 && ny >= 2 && nx < width - 2 && ny < height - 2 && !solid[ny * width + nx]) {
            return { x: nx, y: ny };
          }
        }
      }
    }
    return { x: sx, y: sy };
  }

  private isInSafeZone(gx: number, gy: number): boolean {
    for (const sz of this.mapCfg.safeZones) {
      if (Math.hypot(gx - sz.x, gy - sz.y) <= sz.radius) return true;
    }
    return false;
  }

  private spawnMapMonsters() {
    const density = this.engine.player.settings.monsterDensity || 1;
    for (const z of this.mapCfg.spawns) {
      const cfg = MONSTERS[z.monsterId];
      if (!cfg) continue;
      const count = cfg.tier === 'boss' || cfg.tier === 'elite' ? z.count : Math.max(1, Math.round(z.count * density));
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.random() * z.radius;
        const pos = this.findNearestWalkable(z.x + Math.cos(ang) * rad, z.y + Math.sin(ang) * rad);
        if (this.isInSafeZone(pos.x, pos.y)) continue;
        this.createMonsterEntity(cfg, pos.x, pos.y);
      }
    }
  }

  private getMonsterVisualConfig(cfg: MonsterConfig, texKey: string): { scale: number; originY: number } {
    if (texKey === 'v2_orc_elite') {
      return { scale: cfg.scale * 0.68, originY: 0.88 };
    }
    if (texKey === 'v2_mon_chicken') {
      return { scale: cfg.scale * 0.23, originY: 0.94 };
    }
    if (texKey.startsWith('v2_mon_')) {
      return { scale: cfg.scale * 0.28, originY: 0.94 };
    }
    return { scale: cfg.scale * MONSTER_BASE_WORLD_SCALE, originY: MONSTER_ORIGIN_Y };
  }

  private applyMonsterVisualPose(m: MonsterEntity, pose: MonsterPose, now = Date.now()) {
    const useOrcV2 = m.cfg.archetype === 'orc_elite' && this.atlas?.hasTexture('v2_orc_elite');
    if (useOrcV2) {
      const animPhase = pose === 'move' ? now / 150 : pose === 'attack' ? now / 90 : 0;
      const frameIdx = this.atlas.getOrcEliteFrameIndex(m.dir, pose, animPhase);
      if (m.lastTexKey !== 'v2_orc_elite' || m.lastFrame !== frameIdx) {
        m.lastTexKey = 'v2_orc_elite';
        m.lastFrame = frameIdx;
        m.sprite.setTexture('v2_orc_elite', frameIdx);
      }
      if (m.lastFlipX) {
        m.lastFlipX = false;
        m.sprite.setFlipX(false);
      }
      const vis = this.getMonsterVisualConfig(m.cfg, 'v2_orc_elite');
      m.sprite.setOrigin(0.5, vis.originY).setScale(vis.scale);
      return;
    }

    const tex = getMonsterTextureKey(this, m.cfg.archetype, m.cfg.primaryColor, m.cfg.secondaryColor, pose, m.flipX, m.cfg.tier);
    const isV2Static = tex.startsWith('v2_mon_');
    if (tex !== m.lastTexKey) {
      m.lastTexKey = tex;
      m.lastFrame = -1;
      m.sprite.setTexture(tex);
      const vis = this.getMonsterVisualConfig(m.cfg, tex);
      m.sprite.setOrigin(0.5, vis.originY).setScale(vis.scale);
    }
    const wantFlip = isV2Static ? m.flipX : false;
    if (wantFlip !== m.lastFlipX) {
      m.lastFlipX = wantFlip;
      m.sprite.setFlipX(wantFlip);
    }
  }

  private createMonsterEntity(cfg: MonsterConfig, x: number, y: number, isGmSpawn = false) {
    const { sx, sy } = this.gridToScreen(x, y);
    const now = Date.now();
    const bossRec = !isGmSpawn ? this.engine.getBossRecord(cfg.id, this.mapCfg.id) : undefined;
    const startDead = Boolean(bossRec && bossRec.status === 'dead' && bossRec.respawnAt > now);
    const initDir = 4;
    const initFlip = Math.random() < 0.5;
    const useOrcV2 = cfg.archetype === 'orc_elite' && this.atlas?.hasTexture('v2_orc_elite');
    const initPose: MonsterPose = startDead ? 'dead' : 'idle';
    const initTex = useOrcV2
      ? 'v2_orc_elite'
      : getMonsterTextureKey(this, cfg.archetype, cfg.primaryColor, cfg.secondaryColor, initPose, initFlip, cfg.tier);
    const initFrame = useOrcV2 ? this.atlas.getOrcEliteFrameIndex(initDir, initPose, 0) : undefined;
    const vis = this.getMonsterVisualConfig(cfg, initTex);
    const spr = this.add.image(sx, sy, initTex, initFrame).setOrigin(0.5, vis.originY).setScale(vis.scale);
    if (initTex.startsWith('v2_mon_')) spr.setFlipX(initFlip);
    this.envTintForSprite(spr);
    const nameColor =
      cfg.tier === 'boss' ? '#ff7a66' : cfg.tier === 'elite' ? '#ffb04f' : cfg.aggressive ? '#f2d6a2' : '#d6d2c0';
    const tagPrefix =
      cfg.tier === 'boss' ? '[首领★] ' : cfg.tier === 'elite' ? '[精英◆] ' : cfg.aggressive ? '[攻] ' : '[中] ';
    const labelOff = Math.round(58 * cfg.scale);
    const nameText = this.add
      .text(sx, sy - labelOff, `${tagPrefix}${cfg.name}`, {
        fontFamily: 'SimSun, "Noto Serif SC", serif',
        fontSize: cfg.tier === 'boss' ? '13px' : cfg.tier === 'elite' ? '11.5px' : '11px',
        fontStyle: cfg.tier === 'boss' || cfg.tier === 'elite' ? 'bold' : 'normal',
        color: nameColor,
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(cfg.tier === 'boss' ? 8600 : cfg.tier === 'elite' ? 8420 : 8300);
    const barW = cfg.tier === 'boss' ? 56 : cfg.tier === 'elite' ? 44 : 32;
    const hpBarBg = this.add.rectangle(sx, sy - labelOff + 4, barW, 4, 0x000000, 0.82).setOrigin(0.5, 0.5).setDepth(8301).setVisible(cfg.tier === 'boss');
    const hpBarFill = this.add.rectangle(sx - barW / 2 + 1, sy - labelOff + 4, barW - 2, 2, 0xd9382e, 1).setOrigin(0, 0.5).setDepth(8302).setVisible(cfg.tier === 'boss');

    if (startDead) {
      spr.setAlpha(0.32);
      nameText.setVisible(false);
      hpBarBg.setVisible(false);
      hpBarFill.setVisible(false);
    }

    this.monsters.push({
      id: genUid('m'),
      cfg,
      spawnX: x,
      spawnY: y,
      x,
      y,
      hp: startDead ? 0 : cfg.maxHp,
      maxHp: cfg.maxHp,
      state: startDead ? 'dead' : 'idle',
      targetId: null,
      targetKind: null,
      path: [],
      nextMoveThink: now + 800 + Math.random() * 2500,
      nextAttackAt: 0,
      nextBossSkillAt: now + 5000 + Math.random() * 4000,
      respawnAt: startDead && bossRec ? bossRec.respawnAt : 0,
      hitFlashUntil: 0,
      attackAnimUntil: 0,
      poisonUntil: 0,
      poisonNextTick: 0,
      poisonDmg: 0,
      paralyzedUntil: 0,
      slowUntil: 0,
      dir: initDir,
      flipX: initFlip,
      lastMovedAt: 0,
      lastTint: 0,
      lastTexKey: initTex,
      lastFrame: initFrame ?? -1,
      lastFlipX: initTex.startsWith('v2_mon_') ? initFlip : false,
      sprite: spr,
      nameText,
      hpBarBg,
      hpBarFill,
      isGmSpawn,
    });
  }

  private spawnMapAiPlayers() {
    const guilds = this.engine.player.guilds;
    if (!guilds.length) return;
    const ownerId = this.engine.siege.ownerGuildId;
    const targetSiegeCount = Math.max(24, Math.min(96, this.engine.siege.targetAiCount || 76));

    // Proportional distribution by each guild's configured rosterSize (typically 26 / 26 / 24 = 76)
    const calcCounts = (totalBudget: number) => {
      const weights = guilds.map((g) => Math.max(12, g.rosterSize || 24));
      const sumW = weights.reduce((a, b) => a + b, 0);
      const counts = weights.map((w) => Math.max(4, Math.round((w / sumW) * totalBudget)));
      let diff = totalBudget - counts.reduce((a, b) => a + b, 0);
      let k = 0;
      while (diff !== 0 && counts.length > 0) {
        const idx = k % counts.length;
        if (diff > 0) { counts[idx]++; diff--; }
        else if (counts[idx] > 4) { counts[idx]--; diff++; }
        else break;
        k++;
      }
      return counts;
    };

    if (this.mapCfg.id === 'sabuk_city') {
      if (this.engine.siege.active) {
        const counts = calcCounts(targetSiegeCount);
        guilds.forEach((g, gi) => {
          const count = counts[gi];
          const isDef = g.id === ownerId;
          const strat = getGuildStrategy(g);
          const meta = STRATEGY_META[strat];
          const camp = getGuildRespawnPos(g, isDef);
          const flankerQuota = Math.max(1, Math.round(count * meta.flankerRatio));
          for (let i = 0; i < count; i++) {
            const isLeader = i === 0;
            const cls = isLeader
              ? (g.id === 'guild_kings' ? 'warrior' : g.id === 'guild_wargod' ? 'warrior' : 'warrior')
              : pickClassForGuild(strat, i, count);
            const name = getRosterMemberName(g, i);
            const lv = isLeader ? 44 : 33 + ((i * 3 + gi) % 10);
            let squad: AiPlayerEntity['squad'] = 'vanguard';
            let role: AiPlayerEntity['role'] = isDef ? 'defender' : 'attacker';
            let spawnX = camp.x;
            let spawnY = camp.y;

            if (isDef) {
              // Authentic 3-layer defender fortification: gate rampart, secret tunnel exit, palace entrance
              if (i % 5 === 0 && !isLeader) {
                squad = 'tunnel_guard';
                spawnX = 25 + (Math.random() - 0.5) * 6;
                spawnY = 31 + (Math.random() - 0.5) * 4;
              } else if (i % 4 === 0) {
                squad = 'palace_guard';
                spawnX = 36 + (Math.random() - 0.5) * 8;
                spawnY = 20.5 + (Math.random() - 0.5) * 3;
              } else {
                squad = 'gate_guard';
                spawnX = 36 + (Math.random() - 0.5) * 14;
                spawnY = cls === 'warrior' ? 39.2 : 37.8;
              }
            } else {
              if (!isLeader && i <= flankerQuota) {
                squad = 'flanker';
                role = 'flanker';
                spawnX = camp.x + (Math.random() - 0.5) * 7;
                spawnY = camp.y + (Math.random() - 0.5) * 4;
              } else if (cls === 'taoist') {
                squad = 'support';
                spawnX = camp.x + (Math.random() - 0.5) * 8;
                spawnY = camp.y + 1.5 + (Math.random() - 0.5) * 3;
              } else {
                squad = 'vanguard';
                spawnX = camp.x + (Math.random() - 0.5) * 9;
                spawnY = camp.y - 1.5 + (Math.random() - 0.5) * 4;
              }
            }

            const pos = this.findNearestWalkable(spawnX, spawnY);
            this.createAiPlayer(g.id, pos.x, pos.y, role, lv, {
              name,
              playerClass: cls,
              isLeader,
              squad,
              homeX: camp.x,
              homeY: camp.y,
            });
          }
        });
      } else {
        for (let i = 0; i < 18; i++) {
          const g = guilds[i % guilds.length];
          const isDef = g.id === ownerId;
          const pos = isDef
            ? this.findNearestWalkable(24 + Math.random() * 24, 21 + Math.random() * 17)
            : this.findNearestWalkable(14 + Math.random() * 44, 51 + Math.random() * 11);
          this.createAiPlayer(g.id, pos.x, pos.y, isDef ? 'defender' : 'roamer', 32 + (i % 11), {
            name: getRosterMemberName(g, Math.floor(i / guilds.length) + 1),
          });
        }
      }
      this.pushSiegeRosterStats(Date.now(), true);
    } else if (this.mapCfg.id === 'sabuk_palace') {
      if (this.engine.siege.active) {
        const budget = Math.max(20, Math.min(48, Math.floor(targetSiegeCount * 0.52)));
        const counts = calcCounts(budget);
        guilds.forEach((g, gi) => {
          const count = counts[gi];
          const isDef = g.id === ownerId;
          const strat = getGuildStrategy(g);
          for (let i = 0; i < count; i++) {
            const isLeader = i === 0;
            const cls = pickClassForGuild(strat, i, count);
            const name = getRosterMemberName(g, i);
            const lv = isLeader ? 44 : 35 + ((i * 2 + gi) % 9);
            let sx = 20;
            let sy = 19;
            if (isDef) {
              sx = 14 + Math.random() * 12;
              sy = cls === 'warrior' ? 21 + Math.random() * 4 : 13 + Math.random() * 6;
            } else if (strat === 'flank_ambush' && i % 2 === 0) {
              // Rear secret tunnel exit inside palace (34,10)
              sx = 30 + Math.random() * 5;
              sy = 11 + Math.random() * 5;
            } else {
              // Main south palace doors (18,31 & 22,31)
              sx = 15 + Math.random() * 10;
              sy = 27.5 + Math.random() * 3.5;
            }
            const pos = this.findNearestWalkable(sx, sy);
            this.createAiPlayer(g.id, pos.x, pos.y, isDef ? 'defender' : 'attacker', lv, {
              name,
              playerClass: cls,
              isLeader,
              squad: isDef ? 'palace_guard' : strat === 'flank_ambush' ? 'flanker' : 'vanguard',
              homeX: pos.x,
              homeY: pos.y,
            });
          }
        });
      } else {
        const owner = guilds.find((x) => x.id === ownerId) || guilds[0];
        for (let i = 0; i < 6; i++) {
          const pos = this.findNearestWalkable(15 + Math.random() * 10, 13 + Math.random() * 8);
          this.createAiPlayer(owner.id, pos.x, pos.y, 'defender', i === 0 ? 44 : 38, {
            name: getRosterMemberName(owner, i),
            isLeader: i === 0,
          });
        }
      }
      this.pushSiegeRosterStats(Date.now(), true);
    } else if (this.mapCfg.id === 'sabuk_secret' && this.engine.siege.active) {
      const attackers = guilds.filter((g) => g.id !== ownerId);
      const defender = guilds.find((g) => g.id === ownerId) || guilds[0];
      // 14 flanker attackers pushing west->center->north/east + 8 defender tunnel patrol guards!
      for (let i = 0; i < 14; i++) {
        const g = attackers.find((x) => getGuildStrategy(x) === 'flank_ambush') && i < 9
          ? attackers.find((x) => getGuildStrategy(x) === 'flank_ambush')!
          : attackers[i % Math.max(1, attackers.length)] || guilds[0];
        const pos = this.findNearestWalkable(7 + Math.random() * 11, 21 + Math.random() * 6);
        this.createAiPlayer(g.id, pos.x, pos.y, 'flanker', 35 + (i % 8), {
          name: getRosterMemberName(g, i + 2),
          playerClass: pickClassForGuild(getGuildStrategy(g), i, 14),
          squad: 'flanker',
          homeX: 6,
          homeY: 24,
        });
      }
      for (let i = 0; i < 8; i++) {
        const pos = this.findNearestWalkable(24 + Math.random() * 11, 15 + Math.random() * 11);
        this.createAiPlayer(defender.id, pos.x, pos.y, 'defender', 35 + (i % 8), {
          name: getRosterMemberName(defender, i + 10),
          playerClass: pickClassForGuild(getGuildStrategy(defender), i, 8),
          squad: 'tunnel_guard',
          homeX: 24,
          homeY: 14,
        });
      }
      this.pushSiegeRosterStats(Date.now(), true);
    } else if (this.mapCfg.id === 'mengzhong_town' || this.mapCfg.id === 'biqi_city') {
      const count = this.engine.siege.active && this.mapCfg.id === 'mengzhong_town' ? 12 : 7;
      const actors = this.engine.getAiActorsForMap(this.mapCfg.id, count);
      for (let i = 0; i < count; i++) {
        const actor = actors[i];
        const pos = this.findNearestWalkable(22 + Math.random() * 14, 21 + Math.random() * 12);
        if (actor) {
          this.createAiPlayer(actor.guildId || 'solo', pos.x, pos.y, 'roamer', actor.level, {
            name: actor.name,
            playerClass: actor.playerClass,
            isLeader: actor.isLeader,
            isSolo: !actor.guildId,
            weaponVisual: ITEMS[actor.weaponId]?.weaponVisual,
            armorVisual: ITEMS[actor.armorId]?.armorVisual,
          });
        } else {
          const g = guilds[i % guilds.length];
          this.createAiPlayer(g.id, pos.x, pos.y, 'roamer', 24 + Math.floor(Math.random() * 18));
        }
      }
    } else if (
      this.mapCfg.id === 'ginkgo_valley' ||
      this.mapCfg.id === 'biqi_mine' ||
      this.mapCfg.id === 'woma_temple' ||
      this.mapCfg.id === 'stone_tomb_7' ||
      this.mapCfg.id === 'death_valley' ||
      this.mapCfg.id === 'zuma_throne' ||
      this.mapCfg.id === 'demon_altar' ||
      this.mapCfg.id === 'redmoon_lair' ||
      this.mapCfg.id === 'bone_cave' ||
      this.mapCfg.id === 'bull_temple'
    ) {
      const count = this.mapCfg.id === 'ginkgo_valley' ? 3 : 4;
      const actors = this.engine.getAiActorsForMap(this.mapCfg.id, count);
      actors.forEach((actor) => {
        const pos = this.findNearestWalkable(
          this.mapCfg.width * 0.3 + Math.random() * Math.min(18, this.mapCfg.width * 0.35),
          this.mapCfg.height * 0.3 + Math.random() * Math.min(18, this.mapCfg.height * 0.35)
        );
        this.createAiPlayer(actor.guildId || 'solo', pos.x, pos.y, 'roamer', actor.level, {
          name: actor.name,
          playerClass: actor.playerClass,
          isLeader: actor.isLeader,
          isSolo: !actor.guildId,
          weaponVisual: ITEMS[actor.weaponId]?.weaponVisual,
          armorVisual: ITEMS[actor.armorId]?.armorVisual,
        });
      });
    }

    // Enqueue unique spawned AI combos for budgeted idle-frame texture pre-warming (eliminates mid-melee bake stutters)
    if (this.mapCfg.isSiegeMap) {
      this.enqueueSiegePrebake();
    }
  }

  private enqueueSiegePrebake() {
    this.prebakeQueue.length = 0;
    const seenCombo = new Set<string>();
    const dirs = [4, 0, 2, 6, 3, 5, 1, 7];
    const poses: CharPose[] = ['idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'attack', 'cast', 'dead'];
    for (const a of this.aiPlayers) {
      const ck = `${a.playerClass}_${a.gender}_${a.armor}_${a.weapon}_${a.helmet}_${a.guildColor}`;
      if (seenCombo.has(ck)) continue;
      seenCombo.add(ck);
      for (const pose of poses) {
        const useDirs = pose === 'dead' ? [4] : dirs;
        for (const dir of useDirs) {
          this.prebakeQueue.push({
            cls: a.playerClass,
            gender: a.gender,
            armor: a.armor,
            weapon: a.weapon,
            dir,
            pose,
            guildColor: a.guildColor,
            helmet: a.helmet,
          });
        }
      }
    }
  }

  private createAiPlayer(
    guildId: string,
    x: number,
    y: number,
    role: AiPlayerEntity['role'],
    level: number,
    opts?: {
      name?: string;
      playerClass?: PlayerClass;
      isLeader?: boolean;
      isSolo?: boolean;
      squad?: AiPlayerEntity['squad'];
      homeX?: number;
      homeY?: number;
      weaponVisual?: WeaponVisual;
      armorVisual?: ArmorVisual;
    }
  ) {
    const isSolo = Boolean(opts?.isSolo || guildId === 'solo');
    const foundGuild = isSolo ? undefined : this.engine.getGuild(guildId) || this.engine.player.guilds[0];
    const gId = foundGuild?.id ?? 'solo';
    const gName = foundGuild?.name ?? '散人';
    const gBanner = foundGuild?.bannerText ?? '散人';
    const gColor = foundGuild?.color ?? '#d4c3a1';
    const gColorInt = this.getColorInt(gColor);
    const classes: PlayerClass[] = ['warrior', 'warrior', 'mage', 'mage', 'taoist'];
    const cls = opts?.playerClass ?? classes[Math.floor(Math.random() * classes.length)];
    const isLeader = Boolean(opts?.isLeader && !isSolo);
    const gender: Gender = isLeader ? 'male' : Math.random() < 0.72 ? 'male' : 'female';
    const name =
      opts?.name ||
      `${AI_NAMES_PREFIX[Math.floor(Math.random() * AI_NAMES_PREFIX.length)]}${AI_NAMES_SUFFIX[Math.floor(Math.random() * AI_NAMES_SUFFIX.length)]}`;
    const armor: ArmorVisual =
      opts?.armorVisual || (isLeader || level >= 41 ? 'god' : level >= 34 ? 'epic' : level >= 22 ? 'heavy' : 'light');
    const weapon: WeaponVisual =
      opts?.weaponVisual ||
      (cls === 'warrior'
        ? isLeader || level >= 42 ? 'dragon' : level >= 34 ? 'judge' : level >= 26 ? 'heavy' : 'blade'
        : cls === 'mage'
        ? isLeader || level >= 42 ? 'soul' : level >= 34 ? 'bone' : 'staff'
        : isLeader || level >= 42 ? 'fan' : level >= 34 ? 'dragon_sword' : 'wuji');
    const helmet: HelmetVisual = isLeader || level >= 41 ? 'god' : level >= 35 ? 'blackiron' : level >= 28 ? 'skull' : 'bronze';

    const baseHp = cls === 'warrior' ? 390 + level * 20 : cls === 'mage' ? 195 + level * 9.5 : 285 + level * 14.5;
    const maxHp = Math.round(isLeader ? baseHp * 1.45 : baseHp);
    const { sx, sy } = this.gridToScreen(x, y);
    const rsx = Math.round(sx);
    const rsy = Math.round(sy);
    const v2Sheet = this.atlas?.resolvePlayerCharSheet(cls, armor, weapon);
    const initV2Spec = v2Sheet ? this.atlas.getChar4x4Frame(v2Sheet, 4, false) : null;
    const tex = v2Sheet || getCharacterTextureKey(this, cls, gender, armor, weapon, 4, 'idle', gColor, helmet);
    const sprite = this.add
      .image(rsx, rsy, tex, initV2Spec ? initV2Spec.frame : undefined)
      .setOrigin(0.5, v2Sheet ? 0.89 : CHAR_ORIGIN_Y)
      .setScale(v2Sheet ? (isLeader ? 0.334 : 0.315) : isLeader ? CHAR_WORLD_SCALE * 1.06 : CHAR_WORLD_SCALE);
    if (initV2Spec?.flipX) sprite.setFlipX(true);
    this.envTintForSprite(sprite);
    const relTag = this.getInitialAiRelationTag(gId);
    const labelText = isLeader ? `★[${relTag}·首领·${gBanner}] ${name}` : `[${relTag}·${gBanner}] ${name}`;
    const labelColor = isLeader ? (relTag === '敌' ? '#ff9f43' : '#ffd43b') : relTag === '友' ? '#7ce8a8' : relTag === '敌' ? '#ff7676' : gColor;
    const label = this.add
      .text(rsx, rsy - (isLeader ? 64 : 59), labelText, {
        fontFamily: 'SimSun, "Noto Serif SC", serif',
        fontSize: isLeader ? '11.5px' : '10.5px',
        fontStyle: isLeader ? 'bold' : 'normal',
        color: labelColor,
        stroke: '#000000',
        strokeThickness: isLeader ? 3 : 2.5,
      })
      .setOrigin(0.5, 1)
      .setDepth(isLeader ? 8520 : 8250);
    const barW = isLeader ? 36 : 28;
    const hpBg = this.add.rectangle(rsx, rsy - 54, barW, isLeader ? 4 : 3, 0x000000, 0.82).setOrigin(0.5, 0.5).setDepth(8251);
    const hpFill = this.add
      .rectangle(rsx - (barW - 2) / 2, rsy - 54, barW - 2, isLeader ? 2.5 : 2, gColorInt, 1)
      .setOrigin(0, 0.5)
      .setDepth(8252);

    const g = { id: gId, name: gName, color: gColor };

    const now = Date.now();
    const entity: AiPlayerEntity = {
      id: genUid('ai'),
      name,
      playerClass: cls,
      gender,
      level,
      isLeader,
      guildId: g.id,
      guildName: g.name,
      guildColor: g.color,
      armor,
      weapon,
      helmet,
      x,
      y,
      homeX: opts?.homeX ?? x,
      homeY: opts?.homeY ?? y,
      hp: maxHp,
      maxHp,
      mp: 480,
      maxMp: 480,
      dc: Math.round((19 + level * 1.48) * (isLeader ? 1.22 : 1)),
      mc: Math.round((17 + level * 1.38) * (isLeader ? 1.22 : 1)),
      sc: Math.round((15 + level * 1.2) * (isLeader ? 1.2 : 1)),
      ac: Math.round((9 + level * 0.58) * (isLeader ? 1.18 : 1)),
      dir: 4,
      state: 'alive',
      aiState: 'fight',
      regroupUntil: 0,
      respawnAt: 0,
      role,
      squad: opts?.squad ?? (role === 'defender' ? 'gate_guard' : role === 'flanker' ? 'flanker' : 'vanguard'),
      path: [],
      targetId: null,
      nextThinkAt: now + Math.random() * 450,
      nextAttackAt: now + Math.random() * 800,
      nextSkillAt: now + 1500 + Math.random() * 4000,
      nextIceRoarAt: now + 3500 + Math.random() * 5000,
      nextHealAt: now + 1000 + Math.random() * 2500,
      nextFirewallAt: now + 2200 + Math.random() * 5500,
      nextSummonAt: now + 800 + Math.random() * 4200,
      nextPotionAt: 0,
      potionsLeft: isLeader ? 20 : 14,
      shieldUntil: cls === 'mage' && level >= 31 ? now + 75000 : 0,
      poisonUntil: 0,
      poisonVulnUntil: 0,
      poisonNextTick: 0,
      paralyzedUntil: 0,
      slowUntil: 0,
      hitFlashUntil: 0,
      attackAnimUntil: 0,
      castAnimUntil: 0,
      walkPhase: Math.random() * 10,
      lastMovedAt: 0,
      headingRad: Math.PI / 2,
      pkPoints: 0,
      lastTexKey: tex,
      guildColorInt: gColorInt,
      lastLabelText: labelText,
      lastLabelColor: labelColor,
      lastVis: true,
      lastLabelVis: true,
      lastHpVis: true,
      lastHpW: barW - 2,
      lastTint: 0,
      lastSX: rsx,
      lastSY: rsy,
      lastIsV2: Boolean(v2Sheet),
      lastFrame: initV2Spec ? initV2Spec.frame : -1,
      lastFlipX: Boolean(initV2Spec?.flipX),
      sprite,
      label,
      hpBg,
      hpFill,
    };
    this.aiPlayers.push(entity);
    this.aiById.set(entity.id, entity);
  }

  private getInitialAiRelationTag(guildId: string): '友' | '敌' | '守' | '中' {
    const pg = this.engine.player.guildId;
    if (pg) {
      if (guildId === pg) return '友';
      const myG = this.engine.getGuild(pg);
      if (myG?.allies.includes(guildId)) return '友';
      if (this.mapCfg.isSiegeMap && this.engine.siege.active && this.areGuildsHostile(guildId, pg)) return '敌';
    }
    if (this.mapCfg.isSiegeMap && guildId === this.engine.siege.ownerGuildId) return '守';
    return '中';
  }

  private getAiRelationMeta(a: AiPlayerEntity): { tag: '友' | '敌' | '守' | '中'; color: string; canAttack: boolean } {
    const pg = this.engine.player.guildId;
    if (pg) {
      if (a.guildId === pg || this.engine.getGuild(pg)?.allies.includes(a.guildId)) {
        return { tag: '友', color: a.isLeader ? '#ffd43b' : '#7ce8a8', canAttack: false };
      }
    }
    if (this.canPlayerAttackAi(a) || (this.mapCfg.isSiegeMap && this.engine.siege.active && pg && this.areGuildsHostile(a.guildId, pg))) {
      return { tag: '敌', color: a.isLeader ? '#ff9f43' : '#ff6b6b', canAttack: this.canPlayerAttackAi(a) };
    }
    if (this.mapCfg.isSiegeMap && a.guildId === this.engine.siege.ownerGuildId) {
      return { tag: '守', color: '#fbbf24', canAttack: false };
    }
    return { tag: '中', color: a.isLeader ? '#ffd43b' : '#93c5fd', canAttack: false };
  }

  private getSabukGateTexture(): string {
    if (this.engine.siege.gateBroken) return 'sabuk_gate_broken';
    if (this.engine.siege.gateHp < this.engine.siege.gateMaxHp * 0.55) return 'sabuk_gate_damaged';
    return 'sabuk_gate_intact';
  }

  private syncSabukGateTiles() {
    if (this.mapCfg.id !== 'sabuk_city') return;
    const blocked = this.engine.siege.gateBroken ? 0 : 1;
    for (const gt of this.mapData.gateTiles) {
      this.mapData.solid[gt.y * this.mapData.width + gt.x] = blocked;
    }
    if (this.sabukGateSprite) {
      this.sabukGateSprite.setTexture(this.getSabukGateTexture());
      const showBar = !this.engine.siege.gateBroken;
      const ratio = this.engine.siege.gateMaxHp > 0 ? Math.max(0, Math.min(1, this.engine.siege.gateHp / this.engine.siege.gateMaxHp)) : 0;
      this.sabukGateHpBg?.setVisible(showBar);
      this.sabukGateHpFill?.setVisible(showBar).setSize(Math.max(1, 128 * ratio), 6);
      this.sabukGateLabel?.setText(
        showBar
          ? `沙巴克城门 (${this.engine.siege.gateHp.toLocaleString()}/${this.engine.siege.gateMaxHp.toLocaleString()})`
          : '沙巴克城门 (已攻破)'
      );
    }
  }

  public clearSelectionTarget() {
    this.pTarget = null;
    this.targetRingGfx?.clear();
  }

  public suppressPointerInput(ms = 180) {
    this.suppressPointerUntil = Math.max(this.suppressPointerUntil, Date.now() + ms);
    this.pointerHoldButton = null;
    this.clearHoverFeedback();
  }

  private clearHoverFeedback() {
    this.hoveredEntity = null;
    this.hoverRingGfx?.clear();
    this.hoverCueText?.setVisible(false);
    if (this.game?.canvas && this.game.canvas.style.cursor !== 'default') {
      this.game.canvas.style.cursor = 'default';
    }
  }

  private isEventOverCanvas(ev: Event | undefined): boolean {
    if (!ev || !this.game?.canvas) return true;
    const tgt = ev.target as Node | null;
    return tgt === this.game.canvas;
  }

  // ==================== Accurate Sprite-Bounds Hit Testing & Hover ====================
  private hitTestSpriteBox(
    wx: number,
    wy: number,
    spr: Phaser.GameObjects.Image,
    halfWFrac: number,
    topFrac: number,
    bottomFrac: number,
    padX = 6,
    padY = 5,
    minHalfW = 18
  ): number | null {
    if (!spr.visible) return null;
    const dw = Math.max(36, spr.displayWidth || spr.width * spr.scaleX || 48);
    const dh = Math.max(44, spr.displayHeight || spr.height * spr.scaleY || 64);
    const halfW = Math.max(minHalfW, dw * halfWFrac + padX);
    const top = spr.y - dh * topFrac - padY;
    const bottom = spr.y + dh * bottomFrac + padY;
    if (wx < spr.x - halfW || wx > spr.x + halfW || wy < top || wy > bottom) return null;
    const cy = spr.y - dh * (topFrac * 0.5);
    const nx = (wx - spr.x) / halfW;
    const ny = (wy - cy) / Math.max(12, (bottom - top) * 0.5);
    return nx * nx + ny * ny;
  }

  private pickEntityAtWorld(
    wx: number,
    wy: number,
    shiftAttack: boolean
  ):
    | { kind: 'npc'; npc: NpcEntity }
    | { kind: 'monster'; monster: MonsterEntity }
    | { kind: 'gate' }
    | { kind: 'ai'; ai: AiPlayerEntity }
    | { kind: 'loot'; loot: LootEntity }
    | { kind: 'ground' } {
    // 1. NPCs (exact anatomical bounds; skipped if holding Shift for forced attack)
    if (!shiftAttack) {
      let bestNpc: NpcEntity | null = null;
      let bestScore = Infinity;
      for (const n of this.npcs) {
        const d = this.hitTestSpriteBox(wx, wy, n.sprite, 0.28, 0.82, 0.12, 7, 5, 20);
        if (d !== null && d < bestScore) {
          bestScore = d;
          bestNpc = n;
        }
      }
      if (bestNpc) return { kind: 'npc', npc: bestNpc };
    }

    // 2. Monsters (front-most sprite wins overlapping silhouette; zero distance overwrite bug)
    let bestM: MonsterEntity | null = null;
    let bestMDepth = -Infinity;
    let bestMDist = Infinity;
    for (const m of this.monsters) {
      if (m.state === 'dead' || !m.sprite.visible) continue;
      const d = this.hitTestSpriteBox(wx, wy, m.sprite, 0.34, 0.82, 0.12, 7, 5, 20);
      if (d === null) continue;
      const depth = m.sprite.depth;
      if (depth > bestMDepth + 6 || (Math.abs(depth - bestMDepth) <= 6 && d < bestMDist)) {
        bestMDepth = depth;
        bestMDist = d;
        bestM = m;
      }
    }
    if (bestM) return { kind: 'monster', monster: bestM };

    // 3. Sabuk City Gate
    if (this.mapCfg.id === 'sabuk_city' && !this.engine.siege.gateBroken && this.sabukGateSprite) {
      const gx = this.sabukGateSprite.x;
      const gy = this.sabukGateSprite.y;
      if (Math.abs(wx - gx) <= 108 && wy >= gy - 112 && wy <= gy + 14) {
        return { kind: 'gate' };
      }
    }

    // 4. AI Players (exact anatomical bounds, front-most wins)
    let bestAi: AiPlayerEntity | null = null;
    let bestAiDepth = -Infinity;
    let bestAiDist = Infinity;
    for (const a of this.aiPlayers) {
      if (a.state === 'dead' || !a.sprite.visible) continue;
      const d = this.hitTestSpriteBox(wx, wy, a.sprite, 0.28, 0.82, 0.12, 6, 4, 18);
      if (d === null) continue;
      const depth = a.sprite.depth;
      if (depth > bestAiDepth + 6 || (Math.abs(depth - bestAiDepth) <= 6 && d < bestAiDist)) {
        bestAiDepth = depth;
        bestAiDist = d;
        bestAi = a;
      }
    }
    if (bestAi) return { kind: 'ai', ai: bestAi };

    // 5. Ground Loot
    let bestLoot: LootEntity | null = null;
    let bestLootD = Infinity;
    for (const l of this.loots) {
      if (!l.sprite.visible) continue;
      const dx = wx - l.sprite.x;
      const dy = wy - l.sprite.y;
      if (Math.abs(dx) <= 19 && Math.abs(dy) <= 17) {
        const d = dx * dx + dy * dy;
        if (d < bestLootD) {
          bestLootD = d;
          bestLoot = l;
        }
      }
    }
    if (bestLoot) return { kind: 'loot', loot: bestLoot };

    return { kind: 'ground' };
  }

  private setupPointerInput() {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (Date.now() < this.suppressPointerUntil) return;
      if (!this.isEventOverCanvas(pointer.event)) return;
      audio.unlock();
      if (this.engine.isDead) return;
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.lastPointerWorld = { x: worldPt.x, y: worldPt.y };

      if (pointer.rightButtonDown()) {
        // Right click = classic fast RUN toward cursor
        this.pointerHoldButton = 'right';
        this.pRunning = true;
        this.pTarget = null;
        this.movePlayerTowardWorld(worldPt.x, worldPt.y, true);
        return;
      }

      if (pointer.leftButtonDown()) {
        this.pointerHoldButton = 'left';
        this.pRunning = false;
        this.handleLeftClick(worldPt.x, worldPt.y, Boolean((pointer.event as MouseEvent)?.shiftKey));
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.isEventOverCanvas(pointer.event)) {
        this.clearHoverFeedback();
        return;
      }
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.lastPointerWorld = { x: worldPt.x, y: worldPt.y };
      const now = Date.now();
      if (now - this.lastHoverCheckAt >= 45) {
        this.lastHoverCheckAt = now;
        this.updateHoverAtWorld(worldPt.x, worldPt.y, Boolean((pointer.event as MouseEvent)?.shiftKey));
      }
    });

    this.input.on('pointerup', () => {
      this.pointerHoldButton = null;
    });

    this.input.on('gameout', () => {
      this.clearHoverFeedback();
    });
  }

  private updateHoverAtWorld(wx: number, wy: number, shiftAttack: boolean) {
    if (!this.isReady || this.engine.isDead || this.engine.activeNpc) {
      this.clearHoverFeedback();
      return;
    }
    const picked = this.pickEntityAtWorld(wx, wy, shiftAttack);
    const canvas = this.game?.canvas;

    if (picked.kind === 'npc') {
      this.hoveredEntity = { kind: 'npc', id: picked.npc.def.id };
      if (canvas) canvas.style.cursor = 'pointer';
      return;
    }
    if (picked.kind === 'monster') {
      this.hoveredEntity = { kind: 'monster', id: picked.monster.id };
      if (canvas) canvas.style.cursor = 'crosshair';
      return;
    }
    if (picked.kind === 'gate') {
      this.hoveredEntity = { kind: 'gate', id: 'sabuk_gate' };
      if (canvas) canvas.style.cursor = 'crosshair';
      return;
    }
    if (picked.kind === 'ai') {
      this.hoveredEntity = { kind: 'ai', id: picked.ai.id };
      if (canvas) canvas.style.cursor = this.canPlayerAttackAi(picked.ai) ? 'crosshair' : 'pointer';
      return;
    }
    if (picked.kind === 'loot') {
      this.hoveredEntity = { kind: 'loot', id: picked.loot.id };
      if (canvas) canvas.style.cursor = 'pointer';
      return;
    }
    this.hoveredEntity = null;
    if (canvas) canvas.style.cursor = 'default';
  }

  private handleLeftClick(wx: number, wy: number, shiftAttack: boolean) {
    const picked = this.pickEntityAtWorld(wx, wy, shiftAttack);

    if (picked.kind === 'npc') {
      const n = picked.npc;
      if (Math.hypot(this.px - n.def.x, this.py - n.def.y) <= 3.8) {
        this.engine.activeNpc = n.def;
        this.engine.emit(true);
        this.pPath = [];
        return;
      }
      this.pTarget = { kind: 'npc', id: n.def.id };
      this.pPath = findPath(this.mapData.width, this.mapData.height, this.mapData.solid, this.px, this.py, n.def.x, n.def.y);
      return;
    }

    if (picked.kind === 'monster') {
      const bestM = picked.monster;
      this.pTarget = { kind: 'monster', id: bestM.id };
      this.engine.target = {
        id: bestM.id,
        name: bestM.cfg.name,
        kind: 'monster',
        level: bestM.cfg.level,
        hp: bestM.hp,
        maxHp: bestM.maxHp,
        tier: bestM.cfg.tier,
      };
      this.engine.activeNpc = null;
      this.engine.emit(true);
      return;
    }

    if (picked.kind === 'gate') {
      this.pTarget = { kind: 'gate', id: 'sabuk_gate' };
      this.engine.target = {
        id: 'sabuk_gate',
        name: '沙巴克城门',
        kind: 'gate',
        hp: this.engine.siege.gateHp,
        maxHp: this.engine.siege.gateMaxHp,
      };
      this.engine.activeNpc = null;
      this.engine.emit(true);
      return;
    }

    if (picked.kind === 'ai') {
      const a = picked.ai;
      this.pTarget = { kind: 'ai', id: a.id };
      this.engine.target = {
        id: a.id,
        name: a.name,
        kind: 'ai',
        level: a.level,
        hp: a.hp,
        maxHp: a.maxHp,
        guildName: a.guildName,
        guildColor: a.guildColor,
        nameColor: a.pkPoints >= 200 ? 'red' : 'white',
      };
      this.engine.activeNpc = null;
      this.engine.emit(true);
      return;
    }

    if (picked.kind === 'loot') {
      const l = picked.loot;
      if (Math.hypot(this.px - l.x, this.py - l.y) <= 2.3) {
        this.collectLoot(l);
        return;
      }
      this.pTarget = { kind: 'loot', id: l.id };
      this.pPath = findPath(this.mapData.width, this.mapData.height, this.mapData.solid, this.px, this.py, l.x, l.y);
      return;
    }

    // Ground move
    this.pTarget = null;
    this.engine.activeNpc = null;
    this.movePlayerTowardWorld(wx, wy, false);
  }

  private movePlayerTowardWorld(wx: number, wy: number, run: boolean) {
    const { gx, gy } = this.screenToGrid(wx, wy);
    const tx = Math.max(1, Math.min(this.mapData.width - 2, Math.round(gx)));
    const ty = Math.max(1, Math.min(this.mapData.height - 2, Math.round(gy)));
    this.pRunning = run;
    this.pPath = findPath(this.mapData.width, this.mapData.height, this.mapData.solid, this.px, this.py, tx, ty, 520);
    // Subtle retro ground click diamond indicator
    const scr = this.gridToScreen(tx, ty);
    this.clickMarker.clear();
    this.clickMarker.lineStyle(1.5, run ? 0xf2c14e : 0x7ce8a8, 0.85);
    this.clickMarker.beginPath();
    this.clickMarker.moveTo(scr.sx, scr.sy - 8);
    this.clickMarker.lineTo(scr.sx + 16, scr.sy);
    this.clickMarker.lineTo(scr.sx, scr.sy + 8);
    this.clickMarker.lineTo(scr.sx - 16, scr.sy);
    this.clickMarker.closePath();
    this.clickMarker.strokePath();
    this.tweens.killTweensOf(this.clickMarker);
    this.clickMarker.setAlpha(1);
    this.tweens.add({ targets: this.clickMarker, alpha: 0, duration: 420 });
  }

  public walkToTile(gx: number, gy: number, run = true) {
    if (this.engine.isDead || !this.isReady) return;
    const { sx, sy } = this.gridToScreen(gx, gy);
    this.pTarget = null;
    this.movePlayerTowardWorld(sx, sy, run);
  }

  // ==================== SceneBridge API ====================
  public teleportToMap(mapId: string, x: number, y: number) {
    if (!this.isReady) return;
    audio.playPortal();
    this.loadMap(mapId, x, y, false);
  }

  public randomTeleport() {
    if (!this.isReady) return;
    for (let i = 0; i < 40; i++) {
      const rx = 3 + Math.floor(Math.random() * (this.mapData.width - 6));
      const ry = 3 + Math.floor(Math.random() * (this.mapData.height - 6));
      if (!this.mapData.solid[ry * this.mapData.width + rx]) {
        this.px = rx;
        this.py = ry;
        this.pPath = [];
        this.pTarget = null;
        this.spawnRingVfx(this.px, this.py, 0x7ec8e3, 38);
        return;
      }
    }
  }

  public pickupNearestLoot() {
    const now = Date.now();
    let bestFree: LootEntity | null = null;
    let bestFreeD = 3.2;
    let bestAny: LootEntity | null = null;
    let bestAnyD = 3.2;
    for (const l of this.loots) {
      const d = Math.hypot(l.x - this.px, l.y - this.py);
      if (d < bestAnyD) {
        bestAnyD = d;
        bestAny = l;
      }
      if (this.canPlayerPickLoot(l, now) && d < bestFreeD) {
        bestFreeD = d;
        bestFree = l;
      }
    }
    const target = bestFree || bestAny;
    if (target) this.collectLoot(target);
  }

  public onBossRespawned(monsterId: string, mapId: string) {
    if (!this.mapCfg || this.mapCfg.id !== mapId) return;
    for (const m of this.monsters) {
      if (m.cfg.id === monsterId && !m.isGmSpawn && m.state === 'dead') {
        m.state = 'idle';
        m.hp = m.maxHp;
        m.x = m.spawnX;
        m.y = m.spawnY;
        m.respawnAt = 0;
        m.targetId = null;
        m.targetKind = null;
        m.poisonUntil = 0;
        m.paralyzedUntil = 0;
        m.sprite.setAlpha(1);
        this.applyMonsterVisualPose(m, 'idle');
        this.envTintForSprite(m.sprite);
        m.nameText.setVisible(true);
        if (m.cfg.tier === 'boss') {
          m.hpBarBg.setVisible(true);
          m.hpBarFill.setVisible(true);
        }
        this.spawnRingVfx(m.x, m.y, 0xff6b4a, 46);
      }
    }
  }

  public onStallStateChanged(open: boolean, title: string) {
    if (!this.playerStallSign) return;
    if (open && this.engine.inSafeZone) {
      this.playerStallSign.setText(`【摊】${title}`).setVisible(true);
    } else {
      this.playerStallSign.setVisible(false);
    }
  }

  public spawnMonsterGm(monsterId: string, count: number) {
    const cfg = MONSTERS[monsterId];
    if (!cfg) return;
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.4;
      const pos = this.findNearestWalkable(this.px + Math.cos(ang) * 3.5, this.py + Math.sin(ang) * 3.5);
      this.createMonsterEntity(cfg, pos.x, pos.y, true);
    }
  }

  public dropItemOnGround(item: ItemInstance) {
    this.spawnLoot(this.px + (Math.random() - 0.5) * 1.4, this.py + (Math.random() - 0.5) * 1.4, item, undefined);
  }

  public onSiegeStateChanged(event: 'start' | 'phase' | 'end' | 'reset_gate') {
    this.syncSabukGateTiles();
    if (event === 'start' && this.mapCfg.isSiegeMap) {
      this.aiPlayers.forEach((a) => {
        a.sprite.destroy(); a.label.destroy(); a.hpBg.destroy(); a.hpFill.destroy();
      });
      this.aiPlayers = [];
      this.aiById.clear();
      this.aiSummons.forEach((s) => {
        s.sprite.destroy(); s.hpBg.destroy(); s.hpFill.destroy();
      });
      this.aiSummons = [];
      this.firewalls.forEach((f) => this.returnFirewallGfx(f.gfx));
      this.firewalls = [];
      this.spawnMapAiPlayers();
      audio.playBgm('siege');
    } else if (event === 'phase') {
      for (const a of this.aiPlayers) {
        a.nextThinkAt = 0;
        a.targetId = null;
      }
      this.pushSiegeRosterStats(Date.now(), true);
    } else if (event === 'end') {
      this.aiSummons.forEach((s) => {
        s.sprite.destroy(); s.hpBg.destroy(); s.hpFill.destroy();
      });
      this.aiSummons = [];
      for (const a of this.aiPlayers) a.summonId = undefined;
      this.pushSiegeRosterStats(Date.now(), true);
      audio.playBgm(this.mapCfg.bgm);
    }
  }

  public onGuildOrderChanged(guildId: string, _order: SiegeOrder) {
    for (const a of this.aiPlayers) {
      if (a.guildId === guildId) {
        a.nextThinkAt = 0;
        if (_order === 'regroup_heal' && a.hp < a.maxHp * 0.8) {
          a.aiState = 'retreat';
          a.targetId = null;
        } else if (a.aiState === 'retreat' && _order !== 'regroup_heal' && a.hp > a.maxHp * 0.45) {
          a.aiState = 'fight';
        }
      }
    }
  }

  public revivePlayer(mode: boolean | 'camp') {
    const st = this.engine.computeStats();
    this.engine.isDead = false;
    this.engine.player.hp = st.maxHp;
    this.engine.player.mp = st.maxMp;
    this.engine.buffs.poisonUntil = 0;
    this.engine.buffs.paralyzedUntil = 0;
    if (mode === 'camp') {
      const g = this.engine.getGuild(this.engine.player.guildId);
      const isDef = Boolean(g && g.id === this.engine.siege.ownerGuildId);
      const rp = g ? getGuildRespawnPos(g, isDef) : { x: 36, y: 62 };
      this.loadMap('sabuk_city', rp.x, rp.y, false);
      this.spawnRingVfx(this.px, this.py, 0x56e088, 36);
      this.engine.addChat('siege', `你已在【${isDef ? '沙城内院复活点' : g ? STRATEGY_META[getGuildStrategy(g)].campLabel : '城外南先锋营地'}】满血复活！`, '#66f0a8');
    } else if (!mode) {
      if (this.mapCfg.isSiegeMap && this.engine.isSabukOwnerMember()) {
        this.loadMap('sabuk_city', 26, 35, false);
      } else {
        this.loadMap(this.mapCfg.homeMapId, this.mapCfg.homeX, this.mapCfg.homeY, false);
      }
    }
    this.engine.syncPlayerInGuildAndParty();
    this.engine.emit(true);
  }

  public summonPartyMemory() {
    if (!this.engine.player.guildId) return;
    let moved = 0;
    for (const a of this.aiPlayers) {
      if (a.guildId === this.engine.player.guildId && a.state === 'alive' && moved < 6) {
        const pos = this.findNearestWalkable(this.px + (Math.random() - 0.5) * 3, this.py + (Math.random() - 0.5) * 3);
        a.x = pos.x;
        a.y = pos.y;
        this.spawnRingVfx(a.x, a.y, 0xffd43b, 28);
        moved++;
      }
    }
    if (moved === 0) {
      for (let i = 0; i < 3; i++) {
        const pos = this.findNearestWalkable(this.px + (Math.random() - 0.5) * 3, this.py + (Math.random() - 0.5) * 3);
        this.createAiPlayer(this.engine.player.guildId, pos.x, pos.y, 'attacker', Math.max(30, this.engine.player.level));
      }
    }
  }

  public updateDensity() {
    if (this.mapCfg.isSiegeMap && this.engine.siege.active) {
      const target =
        this.mapCfg.id === 'sabuk_palace'
          ? Math.max(20, Math.min(48, Math.floor(this.engine.siege.targetAiCount * 0.52)))
          : this.mapCfg.id === 'sabuk_secret'
          ? 22
          : Math.max(24, Math.min(96, this.engine.siege.targetAiCount));
      const guilds = this.engine.player.guilds;
      const ownerId = this.engine.siege.ownerGuildId;
      while (this.aiPlayers.length < target && guilds.length > 0) {
        const g = guilds[this.aiPlayers.length % guilds.length];
        const isDef = g.id === ownerId;
        const camp = getGuildRespawnPos(g, isDef);
        const pos =
          this.mapCfg.id === 'sabuk_palace'
            ? this.findNearestWalkable(18 + Math.random() * 6, isDef ? 15 + Math.random() * 5 : 27 + Math.random() * 3)
            : this.findNearestWalkable(camp.x + (Math.random() - 0.5) * 7, camp.y + (Math.random() - 0.5) * 4);
        this.createAiPlayer(g.id, pos.x, pos.y, isDef ? 'defender' : 'attacker', 33 + Math.floor(Math.random() * 10), {
          name: getRosterMemberName(g, this.aiPlayers.length + 1),
          playerClass: pickClassForGuild(getGuildStrategy(g), this.aiPlayers.length, target),
          homeX: camp.x,
          homeY: camp.y,
        });
      }
      while (this.aiPlayers.length > target) {
        const rmIdx = this.aiPlayers.findIndex((x) => !x.isLeader);
        const rm = rmIdx >= 0 ? this.aiPlayers.splice(rmIdx, 1)[0] : this.aiPlayers.pop();
        if (rm) {
          this.destroyAiEntity(rm);
        }
      }
      this.pushSiegeRosterStats(Date.now(), true);
    }
  }

  private destroyAiEntity(a: AiPlayerEntity) {
    this.aiById.delete(a.id);
    if (a.summonId) {
      const si = this.aiSummons.findIndex((s) => s.id === a.summonId);
      if (si >= 0) {
        const s = this.aiSummons.splice(si, 1)[0];
        s.sprite.destroy(); s.hpBg.destroy(); s.hpFill.destroy();
      }
    }
    a.sprite.destroy();
    a.label.destroy();
    a.hpBg.destroy();
    a.hpFill.destroy();
  }

  public showFloatingText(text: string, color: string, gx?: number, gy?: number, size = 13) {
    if (this.activeVfxCount > 44) return;
    const p = this.gridToScreen(gx ?? this.px, gy ?? this.py);
    let t = this.floatingTextPool.pop();
    if (!t) {
      t = this.add
        .text(0, 0, '', {
          fontFamily: '"JetBrains Mono", SimSun, sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(99000);
    }
    this.tweens.killTweensOf(t);
    t.setPosition(p.sx + (Math.random() - 0.5) * 18, p.sy - 46)
      .setText(text)
      .setFontSize(size)
      .setColor(color)
      .setAlpha(1)
      .setVisible(true);
    this.activeVfxCount++;
    this.tweens.add({
      targets: t,
      y: t.y - 36,
      alpha: 0,
      duration: 850,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.activeVfxCount = Math.max(0, this.activeVfxCount - 1);
        if (this.isReady && this.floatingTextPool.length < 28) {
          t!.setVisible(false);
          this.floatingTextPool.push(t!);
        } else {
          t!.destroy();
        }
      },
    });
  }

  // ==================== Combat & Skills (All 24 Skills!) ====================
  private canPlayerAttackAi(ai: AiPlayerEntity): boolean {
    if (this.inSafeZoneCheck(ai.x, ai.y) || this.inSafeZoneCheck(this.px, this.py)) return false;
    const mode = this.engine.player.pkMode;
    if (this.mapCfg.isSiegeMap && this.engine.siege.active) {
      if (this.engine.player.guildId && ai.guildId === this.engine.player.guildId) return false;
      const myG = this.engine.getGuild(this.engine.player.guildId);
      if (myG && myG.allies.includes(ai.guildId)) return false;
      return true;
    }
    if (mode === 'peace') return false;
    if (mode === 'all') return true;
    if (mode === 'guild') {
      if (!this.engine.player.guildId) return true;
      const myG = this.engine.getGuild(this.engine.player.guildId);
      return ai.guildId !== this.engine.player.guildId && !(myG?.allies.includes(ai.guildId));
    }
    if (mode === 'karma') return ai.pkPoints >= 60;
    if (mode === 'group') return !this.engine.party.some((m) => m.name === ai.name);
    return false;
  }

  private inSafeZoneCheck(x: number, y: number): boolean {
    return this.isInSafeZone(x, y);
  }

  private getCurrentAttackCoords(): { tx: number; ty: number; mon?: MonsterEntity; ai?: AiPlayerEntity; isGate?: boolean } {
    if (this.pTarget?.kind === 'monster') {
      const m = this.monsters.find((x) => x.id === this.pTarget!.id && x.state !== 'dead');
      if (m) return { tx: m.x, ty: m.y, mon: m };
    }
    if (this.pTarget?.kind === 'ai') {
      const a = this.aiById.get(this.pTarget.id);
      if (a && a.state === 'alive') return { tx: a.x, ty: a.y, ai: a };
    }
    if (this.pTarget?.kind === 'gate' && this.mapCfg.id === 'sabuk_city' && !this.engine.siege.gateBroken) {
      return { tx: 36, ty: 42, isGate: true };
    }
    // Fall back to nearest alive monster near mouse or player
    const mouseG = this.screenToGrid(this.lastPointerWorld.x, this.lastPointerWorld.y);
    let bestM: MonsterEntity | undefined;
    let bestD = 9;
    for (const m of this.monsters) {
      if (m.state === 'dead') continue;
      const d = Math.hypot(m.x - mouseG.gx, m.y - mouseG.gy);
      if (d < bestD && Math.hypot(m.x - this.px, m.y - this.py) < 9.5) {
        bestD = d;
        bestM = m;
      }
    }
    if (bestM) return { tx: bestM.x, ty: bestM.y, mon: bestM };

    let bestAi: AiPlayerEntity | undefined;
    let bestAiD = 8;
    for (const a of this.aiPlayers) {
      if (a.state === 'dead' || !this.canPlayerAttackAi(a)) continue;
      const d = Math.hypot(a.x - mouseG.gx, a.y - mouseG.gy);
      if (d < bestAiD && Math.hypot(a.x - this.px, a.y - this.py) < 9.5) {
        bestAiD = d;
        bestAi = a;
      }
    }
    if (bestAi) return { tx: bestAi.x, ty: bestAi.y, ai: bestAi };

    return { tx: mouseG.gx, ty: mouseG.gy };
  }

  public castSkillById(skillId: string) {
    if (!this.isReady || this.engine.isDead) return;
    audio.unlock();
    const now = Date.now();
    if (now < this.engine.buffs.paralyzedUntil) {
      this.showFloatingText('麻痹中!', '#c58af9');
      return;
    }
    const cfg = SKILLS[skillId];
    if (!cfg) return;
    const skLv = this.engine.getSkillLevel(skillId);
    if (skLv <= 0) {
      this.engine.addChat('system', `尚未学习技能【${cfg.name}】，请先使用技能书学习。`, '#f28b82');
      return;
    }
    if (cfg.type === 'passive') {
      this.engine.addChat('system', `【${cfg.name}】为被动技能，已自动生效。`, '#d9c598');
      return;
    }
    const cdUntil = this.engine.skillCooldownUntil[skillId] || 0;
    if (now < cdUntil) return;
    if (this.engine.player.mp < cfg.mpCost) {
      this.showFloatingText('魔法不足', '#66b8ff');
      return;
    }

    const stats = this.engine.computeStats();
    const lvMul = 1 + (skLv - 1) * 0.22;
    this.engine.player.mp -= cfg.mpCost;
    this.engine.skillCooldownUntil[skillId] = now + cfg.cooldownMs;
    this.engine.trainSkill(skillId, 1);

    // Cancel stealth if attacking
    if (skillId !== 'tao_stealth') {
      this.engine.buffs.stealthUntil = 0;
    }

    // ---- Self Buffs ----
    if (skillId === 'mage_shield') {
      this.engine.buffs.magicShieldUntil = now + (cfg.durationMs ?? 45000) * lvMul;
      this.pCastAnimUntil = now + 260;
      audio.playHeal();
      this.spawnRingVfx(this.px, this.py, 0x52c4ff, 34);
      this.showFloatingText('魔法盾!', '#66d9ff');
      this.engine.emit(true);
      return;
    }
    if (skillId === 'tao_stealth') {
      this.engine.buffs.stealthUntil = now + (cfg.durationMs ?? 18000) * lvMul;
      this.pCastAnimUntil = now + 240;
      audio.playPoison();
      this.showFloatingText('隐身术', '#9ee0cf');
      this.engine.emit(true);
      return;
    }
    if (skillId === 'tao_ghost') {
      this.engine.buffs.ghostShieldUntil = now + (cfg.durationMs ?? 55000) * lvMul;
      this.pCastAnimUntil = now + 260;
      audio.playHeal();
      this.spawnRingVfx(this.px, this.py, 0x569cd6, 36);
      this.showFloatingText('幽灵盾 +魔御', '#7ec8ff');
      this.engine.emit(true);
      return;
    }
    if (skillId === 'tao_armor') {
      this.engine.buffs.holyArmorUntil = now + (cfg.durationMs ?? 55000) * lvMul;
      this.pCastAnimUntil = now + 260;
      audio.playHeal();
      this.spawnRingVfx(this.px, this.py, 0xf2c14e, 36);
      this.showFloatingText('神圣战甲 +防御', '#ffd43b');
      this.engine.emit(true);
      return;
    }

    // ---- Heal ----
    if (skillId === 'tao_heal') {
      const scRoll = this.engine.rollDamageRange(stats.scMin, stats.scMax, stats.luck);
      const healAmt = Math.round((cfg.basePower + scRoll * cfg.scaling) * lvMul);
      this.engine.player.hp = Math.min(stats.maxHp, this.engine.player.hp + healAmt);
      this.spawnRingVfx(this.px, this.py, 0x56e088, 36);
      this.showFloatingText(`+${healAmt} HP`, '#56e088');
      if (this.playerSummon) {
        this.playerSummon.hp = Math.min(this.playerSummon.maxHp, this.playerSummon.hp + healAmt * 2);
        this.showFloatingText(`+${healAmt * 2}`, '#56e088', this.playerSummon.x, this.playerSummon.y);
      }
      // Also heal nearby ally AI players!
      if (this.engine.player.guildId) {
        for (const a of this.aiPlayers) {
          if (a.state === 'alive' && a.guildId === this.engine.player.guildId && Math.hypot(a.x - this.px, a.y - this.py) < 5.5) {
            a.hp = Math.min(a.maxHp, a.hp + healAmt);
          }
        }
      }
      this.pCastAnimUntil = now + 280;
      audio.playHeal();
      this.engine.syncPlayerInGuildAndParty();
      this.engine.emit(true);
      return;
    }

    // ---- Summons ----
    if (skillId === 'tao_skeleton' || skillId === 'tao_beast') {
      this.spawnPlayerSummon(skillId === 'tao_beast' ? 'beast' : 'skeleton', skLv);
      this.pCastAnimUntil = now + 320;
      audio.playHeal();
      this.engine.emit(true);
      return;
    }

    // ---- Blink Teleport ----
    if (skillId === 'mage_blink') {
      const mouseG = this.screenToGrid(this.lastPointerWorld.x, this.lastPointerWorld.y);
      const dx = mouseG.gx - this.px;
      const dy = mouseG.gy - this.py;
      const dist = Math.min(cfg.range, Math.hypot(dx, dy) || 4);
      const ang = Math.atan2(dy, dx);
      const dest = this.findNearestWalkable(this.px + Math.cos(ang) * dist, this.py + Math.sin(ang) * dist);
      this.spawnRingVfx(this.px, this.py, 0x8d88ff, 30);
      this.px = dest.x;
      this.py = dest.y;
      this.pPath = [];
      this.spawnRingVfx(this.px, this.py, 0x8d88ff, 36);
      audio.playPortal();
      this.engine.emit(true);
      return;
    }

    const aim = this.getCurrentAttackCoords();
    this.pDir = getIsoDirection(aim.tx - this.px, aim.ty - this.py);

    // ---- Warrior Dash (野蛮冲撞) ----
    if (skillId === 'war_charge') {
      const ang = Math.atan2(aim.ty - this.py, aim.tx - this.px);
      let nx = this.px;
      let ny = this.py;
      for (let step = 1; step <= 4; step++) {
        const cx = Math.round(this.px + Math.cos(ang) * step);
        const cy = Math.round(this.py + Math.sin(ang) * step);
        if (cx < 2 || cy < 2 || cx >= this.mapData.width - 2 || cy >= this.mapData.height - 2 || this.mapData.solid[cy * this.mapData.width + cx]) break;
        nx = cx;
        ny = cy;
      }
      this.spawnSlashVfx(this.px, this.py, nx, ny, 0xff922b, 8);
      this.px = nx;
      this.py = ny;
      this.pPath = [];
      const dmg = Math.round((cfg.basePower + this.engine.rollDamageRange(stats.dcMin, stats.dcMax, stats.luck) * cfg.scaling) * lvMul);
      for (const m of this.monsters) {
        if (m.state !== 'dead' && Math.hypot(m.x - this.px, m.y - this.py) < 2.2) {
          this.damageMonster(m, dmg, 'physical', 'player', 'player');
          if (m.cfg.tier !== 'boss' && m.cfg.level <= this.engine.player.level + 2) {
            const p = this.findNearestWalkable(m.x + Math.cos(ang) * 2, m.y + Math.sin(ang) * 2);
            m.x = p.x; m.y = p.y;
            m.paralyzedUntil = now + 1100;
          }
        }
      }
      this.pAttackAnimUntil = now + 300;
      audio.playSword(true);
      this.showFloatingText('野蛮冲撞!', '#ff9f43');
      this.engine.emit(true);
      return;
    }

    // ---- Ground DoT: Firewall (火墙) ----
    if (skillId === 'mage_firewall') {
      const mcRoll = this.engine.rollDamageRange(stats.mcMin, stats.mcMax, stats.luck);
      const tickDmg = Math.round((cfg.basePower + mcRoll * cfg.scaling) * lvMul);
      this.createFirewall(aim.tx, aim.ty, 2.2, 'player', this.engine.player.id, this.engine.player.guildId, tickDmg, (cfg.durationMs ?? 12000) * lvMul);
      this.pCastAnimUntil = now + 300;
      audio.playFire();
      this.engine.emit(true);
      return;
    }

    // ---- Self AoE (半月弯刀 / 抗拒火环 / 地狱雷光) ----
    if (cfg.type === 'self_aoe') {
      const radius = cfg.aoeRadius ?? 2.4;
      const isPhys = cfg.playerClass === 'warrior';
      const statRoll = isPhys
        ? this.engine.rollDamageRange(stats.dcMin, stats.dcMax, stats.luck)
        : this.engine.rollDamageRange(stats.mcMin, stats.mcMax, stats.luck);
      const rawDmg = Math.round((cfg.basePower + statRoll * cfg.scaling) * lvMul);

      if (skillId === 'war_halfmoon') {
        this.spawnHalfMoonVfx(this.px, this.py, this.pDir);
      } else {
        const vfxColor = skillId === 'mage_firering' ? 0xff7b29 : 0xa388ff;
        this.spawnRingVfx(this.px, this.py, vfxColor, radius * 28);
        if (skillId === 'mage_hellthunder') {
          for (let b = 0; b < 5; b++) {
            const ang = (b / 5) * Math.PI * 2 + Math.random() * 0.4;
            this.spawnLightningVfx(this.px + Math.cos(ang) * 1.9, this.py + Math.sin(ang) * 1.9);
          }
        }
      }
      if (isPhys) {
        this.pAttackAnimUntil = now + 280;
        audio.playSword(true);
      } else {
        this.pCastAnimUntil = now + 300;
        if (skillId === 'mage_hellthunder') audio.playLightning();
        else audio.playFire();
      }

      for (const m of this.monsters) {
        if (m.state === 'dead') continue;
        const d = Math.hypot(m.x - this.px, m.y - this.py);
        if (d <= radius) {
          let final = rawDmg;
          if (skillId === 'mage_hellthunder' && (m.cfg.archetype === 'skeleton' || m.cfg.archetype === 'zombie' || m.cfg.archetype === 'corpse_king')) {
            final = Math.round(final * 1.35);
          }
          this.damageMonster(m, final, isPhys ? 'physical' : 'magic', 'player', 'player');
          if (skillId === 'mage_firering' && m.cfg.tier !== 'boss') {
            const ang = Math.atan2(m.y - this.py, m.x - this.px);
            const pushed = this.findNearestWalkable(m.x + Math.cos(ang) * 2.5, m.y + Math.sin(ang) * 2.5);
            m.x = pushed.x; m.y = pushed.y;
          }
        }
      }
      for (const a of this.aiPlayers) {
        if (a.state === 'dead' || !this.canPlayerAttackAi(a)) continue;
        if (Math.hypot(a.x - this.px, a.y - this.py) <= radius) {
          this.damageAiPlayer(a, rawDmg, isPhys ? 'physical' : 'magic', 'player');
          if (skillId === 'mage_firering' && a.level <= this.engine.player.level + 2) {
            const ang = Math.atan2(a.y - this.py, a.x - this.px);
            const pushed = this.findNearestWalkable(a.x + Math.cos(ang) * 2.4, a.y + Math.sin(ang) * 2.4);
            a.x = pushed.x; a.y = pushed.y;
          }
        }
      }
      if (this.mapCfg.id === 'sabuk_city' && !this.engine.siege.gateBroken && Math.hypot(36 - this.px, 42 - this.py) <= radius + 2.5) {
        this.hitSabukGate(rawDmg, this.engine.player.name);
      }
      this.engine.emit(true);
      return;
    }

    // ---- Beam (疾光电影) ----
    if (skillId === 'mage_beam') {
      const ang = Math.atan2(aim.ty - this.py, aim.tx - this.px);
      const ex = this.px + Math.cos(ang) * cfg.range;
      const ey = this.py + Math.sin(ang) * cfg.range;
      this.spawnSlashVfx(this.px, this.py, ex, ey, 0x8ce2ff, 7);
      this.pCastAnimUntil = now + 300;
      audio.playLightning();
      const dmg = Math.round((cfg.basePower + this.engine.rollDamageRange(stats.mcMin, stats.mcMax, stats.luck) * cfg.scaling) * lvMul);
      const hitLine = (tx: number, ty: number) => {
        const vx = ex - this.px, vy = ey - this.py;
        const len2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((tx - this.px) * vx + (ty - this.py) * vy) / len2));
        return Math.hypot(tx - (this.px + vx * t), ty - (this.py + vy * t)) < 1.35;
      };
      this.monsters.forEach((m) => { if (m.state !== 'dead' && hitLine(m.x, m.y)) this.damageMonster(m, dmg, 'magic', 'player', 'player'); });
      this.aiPlayers.forEach((a) => { if (a.state === 'alive' && this.canPlayerAttackAi(a) && hitLine(a.x, a.y)) this.damageAiPlayer(a, dmg, 'magic', 'player'); });
      this.engine.emit(true);
      return;
    }

    // ---- Target AoE (冰咆哮) ----
    if (skillId === 'mage_iceroar') {
      const radius = cfg.aoeRadius ?? 2.7;
      const dmg = Math.round((cfg.basePower + this.engine.rollDamageRange(stats.mcMin, stats.mcMax, stats.luck) * cfg.scaling) * lvMul);
      this.spawnIceRoarVfx(aim.tx, aim.ty, radius);
      this.pCastAnimUntil = now + 320;
      audio.playIce();
      for (const m of this.monsters) {
        if (m.state !== 'dead' && Math.hypot(m.x - aim.tx, m.y - aim.ty) <= radius) {
          this.damageMonster(m, dmg, 'true_magic', 'player', 'player');
          m.slowUntil = now + 2600;
        }
      }
      for (const a of this.aiPlayers) {
        if (a.state === 'alive' && this.canPlayerAttackAi(a) && Math.hypot(a.x - aim.tx, a.y - aim.ty) <= radius) {
          this.damageAiPlayer(a, dmg, 'true_magic', 'player');
        }
      }
      if (this.mapCfg.id === 'sabuk_city' && !this.engine.siege.gateBroken && Math.hypot(36 - aim.tx, 42 - aim.ty) <= radius + 2.5) {
        this.hitSabukGate(dmg, this.engine.player.name);
      }
      this.engine.emit(true);
      return;
    }

    // ---- Melee special skills (攻杀/刺杀/烈火) ----
    if (cfg.type === 'melee') {
      const dist = Math.hypot(aim.tx - this.px, aim.ty - this.py);
      if (dist > cfg.range + 1.4 && !aim.isGate) {
        this.showFloatingText('目标距离过远', '#e8d5b0');
        return;
      }
      const dcRoll = this.engine.rollDamageRange(stats.dcMin, stats.dcMax, stats.luck);
      const dmg = Math.round((cfg.basePower + dcRoll * cfg.scaling) * lvMul);
      this.pAttackAnimUntil = now + 320;
      const ignoreDef = skillId === 'war_cisha';
      if (skillId === 'war_fire') {
        audio.playFireSlash();
        this.spawnFireSlashVfx(this.px, this.py, aim.tx, aim.ty);
        this.camCtrl?.triggerImpulse(4.2, 160);
        this.showFloatingText('烈火剑法!', '#ff853b');
      } else {
        const color = skillId === 'war_cisha' ? 0xffe066 : 0xff7b54;
        this.spawnSlashVfx(this.px, this.py, aim.tx, aim.ty, color, skillId === 'war_cisha' ? 7 : 5);
        audio.playSword(true);
      }
      if (aim.mon) this.damageMonster(aim.mon, dmg, ignoreDef ? 'true' : 'physical', 'player', 'player');
      else if (aim.ai && this.canPlayerAttackAi(aim.ai)) this.damageAiPlayer(aim.ai, dmg, ignoreDef ? 'true' : 'physical', 'player');
      else if (aim.isGate) this.hitSabukGate(dmg, this.engine.player.name);
      this.engine.wearDurability('weapon', 16);
      this.engine.emit(true);
      return;
    }

    // ---- Single Target Projectile / Lightning / Talisman / Poison ----
    const statRoll =
      cfg.playerClass === 'mage'
        ? this.engine.rollDamageRange(stats.mcMin, stats.mcMax, stats.luck)
        : this.engine.rollDamageRange(stats.scMin, stats.scMax, stats.luck);
    const dmg = Math.round((cfg.basePower + statRoll * cfg.scaling) * lvMul);
    this.pCastAnimUntil = now + 280;

    if (skillId === 'mage_lightning') {
      audio.playLightning();
      this.spawnLightningVfx(aim.tx, aim.ty);
    } else if (skillId === 'mage_fireball') {
      audio.playFire();
      this.spawnProjectileVfx(this.px, this.py, aim.tx, aim.ty, 0xff6b2b, 6);
    } else if (skillId === 'tao_talisman') {
      audio.playSword(false);
      this.spawnTalismanVfx(this.px, this.py, aim.tx, aim.ty);
    } else if (skillId === 'tao_poison') {
      audio.playPoison();
      this.spawnPoisonCloudVfx(aim.tx, aim.ty);
    }

    if (aim.mon) {
      this.damageMonster(aim.mon, dmg, 'magic', 'player', 'player');
      if (skillId === 'tao_poison') {
        aim.mon.poisonUntil = now + (cfg.durationMs ?? 16000);
        aim.mon.poisonDmg = Math.max(8, Math.round(dmg * 0.45));
        aim.mon.poisonNextTick = now + 1500;
        this.showFloatingText('中毒! 破防', '#76d948', aim.mon.x, aim.mon.y, 11);
      }
    } else if (aim.ai && this.canPlayerAttackAi(aim.ai)) {
      this.damageAiPlayer(aim.ai, dmg, 'magic', 'player');
      if (skillId === 'tao_poison') {
        aim.ai.poisonUntil = now + 12000;
        aim.ai.poisonNextTick = now + 1500;
      }
    } else if (aim.isGate) {
      this.hitSabukGate(dmg, this.engine.player.name);
    }
    this.engine.emit(true);
  }

  private spawnPlayerSummon(kind: 'skeleton' | 'beast', skLv: number) {
    if (this.playerSummon) {
      this.playerSummon.sprite.destroy();
      this.playerSummon.label.destroy();
      this.playerSummon.hpBg.destroy();
      this.playerSummon.hpFill.destroy();
    }
    const pos = this.findNearestWalkable(this.px + 1, this.py + 1);
    const { sx, sy } = this.gridToScreen(pos.x, pos.y);
    const stats = this.engine.computeStats();
    const isBeast = kind === 'beast';
    const maxHp = Math.round((isBeast ? 780 : 260) + stats.scMax * (isBeast ? 18 : 8) + skLv * (isBeast ? 180 : 60));
    const dc = Math.round((isBeast ? 38 : 16) + stats.scMax * (isBeast ? 1.5 : 0.9) + skLv * 6);
    const tex = getMonsterTextureKey(
      this,
      isBeast ? 'summon_beast' : 'summon_skel',
      isBeast ? '#3a8c7a' : '#dcd6c8',
      isBeast ? '#ffd43b' : '#7a7265',
      'idle',
      false,
      isBeast ? 'elite' : 'normal'
    );
    const sprite = this.add.image(sx, sy, tex).setOrigin(0.5, MONSTER_ORIGIN_Y).setScale(isBeast ? 1.04 : 0.86);
    this.envTintForSprite(sprite);
    const label = this.add
      .text(sx, sy - 58, `${this.engine.player.name}的${isBeast ? '神兽' : '骷髅'}(Lv.${skLv})`, {
        fontFamily: 'SimSun, "Noto Serif SC", serif',
        fontSize: '10px',
        color: '#66f0c2',
        stroke: '#000000',
        strokeThickness: 2.5,
      })
      .setOrigin(0.5, 1)
      .setDepth(8280);
    const hpBg = this.add.rectangle(sx, sy - 54, 36, 4, 0x000000, 0.8).setDepth(8281);
    const hpFill = this.add.rectangle(sx - 17, sy - 54, 34, 2, 0x4be0a0, 1).setOrigin(0, 0.5).setDepth(8282);
    this.playerSummon = {
      id: genUid('sum'),
      owner: 'player',
      kind,
      name: isBeast ? '神兽' : '骷髅战士',
      level: skLv,
      kills: 0,
      x: pos.x,
      y: pos.y,
      hp: maxHp,
      maxHp,
      dc,
      nextAttackAt: 0,
      attackAnimUntil: 0,
      hitFlashUntil: 0,
      flipX: false,
      lastMovedAt: 0,
      sprite,
      label,
      hpBg,
      hpFill,
    };
    this.spawnSummonSealVfx(pos.x, pos.y, isBeast);
    this.engine.summonInfo = { name: this.playerSummon.name, hp: maxHp, maxHp, level: skLv };
  }

  private performBasicPlayerAttack(target: { kind: 'monster' | 'ai' | 'gate'; mon?: MonsterEntity; ai?: AiPlayerEntity }) {
    const now = Date.now();
    const stats = this.engine.computeStats();
    this.pNextAttackAt = now + stats.attackSpeedMs;
    this.pAttackAnimUntil = now + 260;
    this.engine.buffs.stealthUntil = 0;

    // Auto-cast basic ranged skill for Mage/Taoist if learned and MP sufficient? Keep authentic melee click with bonus basic sword train
    const raw = this.engine.rollDamageRange(stats.dcMin, stats.dcMax, stats.luck);
    const bonusBasic = this.engine.getSkillLevel('war_basic') * 3;
    const dmg = Math.max(1, raw + bonusBasic);
    if (this.engine.getSkillLevel('war_basic') > 0) this.engine.trainSkill('war_basic', 1);
    if (this.engine.getSkillLevel('tao_spirit') > 0) this.engine.trainSkill('tao_spirit', 1);

    audio.playSword(false);
    this.engine.wearDurability('weapon', 8);

    const paralyzeProc = stats.activeEffects.includes('paralyze') && Math.random() < 0.12;

    if (target.mon) {
      const adx = target.mon.x - this.px;
      const ady = target.mon.y - this.py;
      this.pHeadingRad = Math.atan2(ady, adx);
      this.pDir = getIsoDirection(adx, ady);
      this.spawnSlashVfx(this.px, this.py, target.mon.x, target.mon.y, 0xe8d5b0, 3);
      this.damageMonster(target.mon, dmg, 'physical', 'player', 'player');
      if (paralyzeProc) {
        target.mon.paralyzedUntil = now + 3000;
        this.showFloatingText('石化麻痹!', '#ffd43b', target.mon.x, target.mon.y, 12);
      }
    } else if (target.ai) {
      if (!this.canPlayerAttackAi(target.ai)) {
        this.engine.addChat('system', '当前为和平/友军保护模式或处于安全区，无法攻击该玩家。', '#d9c598');
        this.pTarget = null;
        return;
      }
      const adx = target.ai.x - this.px;
      const ady = target.ai.y - this.py;
      this.pHeadingRad = Math.atan2(ady, adx);
      this.pDir = getIsoDirection(adx, ady);
      this.spawnSlashVfx(this.px, this.py, target.ai.x, target.ai.y, 0xe8d5b0, 3);
      this.damageAiPlayer(target.ai, dmg, 'physical', 'player');
      if (paralyzeProc) {
        target.ai.paralyzedUntil = now + 3000;
        this.showFloatingText('麻痹!', '#ffd43b', target.ai.x, target.ai.y, 12);
      }
    } else if (target.kind === 'gate') {
      const adx = 36 - this.px;
      const ady = 42 - this.py;
      this.pHeadingRad = Math.atan2(ady, adx);
      this.pDir = getIsoDirection(adx, ady);
      this.spawnSlashVfx(this.px, this.py, 36, 42, 0xffa94d, 4);
      this.hitSabukGate(dmg, this.engine.player.name);
    }
  }

  private getPlayerActorMeta(): SiegeActorMeta {
    const p = this.engine.player;
    const g = this.engine.getGuild(p.guildId);
    return {
      id: p.id,
      name: p.name,
      playerClass: p.playerClass,
      guildId: g?.id || 'freelance',
      guildName: g?.name || '散人勇士',
      guildColor: g?.color || '#ffd43b',
      isPlayer: true,
      isLeader: p.guildRole === 'leader',
    };
  }

  private getAiActorMeta(a: AiPlayerEntity): SiegeActorMeta {
    return {
      id: a.id,
      name: a.name,
      playerClass: a.playerClass,
      guildId: a.guildId,
      guildName: a.guildName,
      guildColor: a.guildColor,
      isLeader: a.isLeader,
    };
  }

  private hitSabukGate(dmg: number, attacker: string | SiegeActorMeta) {
    if (this.engine.siege.gateBroken) return;
    const isPlayerHit =
      typeof attacker === 'string'
        ? attacker === this.engine.player.name
        : Boolean(attacker.isPlayer);
    const meta: SiegeActorMeta =
      typeof attacker === 'string'
        ? isPlayerHit
          ? this.getPlayerActorMeta()
          : {
              id: 'ext_gate',
              name: attacker,
              playerClass: 'warrior',
              guildId: 'system',
              guildName: attacker,
              guildColor: '#ff9f43',
            }
        : attacker;

    this.engine.recordGateDamage(meta, dmg);
    this.syncSabukGateTiles();
    const ratio = this.engine.siege.gateMaxHp > 0 ? Math.max(0, Math.min(1, this.engine.siege.gateHp / this.engine.siege.gateMaxHp)) : 0;
    this.sabukGateHpFill?.setSize(Math.max(1, 128 * ratio), 6);
    if (this.engine.target?.kind === 'gate') {
      this.engine.target.hp = this.engine.siege.gateHp;
    }
    if ((isPlayerHit || Math.random() < 0.25) && this.activeVfxCount < 32) {
      const scr = this.gridToScreen(36, 42);
      const cam = this.cameras.main;
      if (scr.sx > cam.scrollX - 120 && scr.sx < cam.scrollX + cam.width + 120 && scr.sy > cam.scrollY - 120 && scr.sy < cam.scrollY + cam.height + 120) {
        this.showFloatingText(`-${Math.round(dmg)}`, isPlayerHit ? '#ffd43b' : '#ff9f43', 36 + (Math.random() - 0.5) * 3.5, 42, isPlayerHit ? 14 : 11);
      }
    }
  }

  private damageMonster(
    m: MonsterEntity,
    rawDmg: number,
    kind: 'physical' | 'magic' | 'true' | 'true_magic',
    attackerId: string,
    attackerKind: 'player' | 'summon' | 'ai'
  ) {
    if (m.state === 'dead') return;
    const now = Date.now();
    const poisonVuln = now < m.poisonUntil ? 0.75 : 1;
    let def = 0;
    if (kind === 'physical') def = m.cfg.ac * poisonVuln;
    else if (kind === 'magic') def = m.cfg.mac * poisonVuln;
    else if (kind === 'true_magic') def = m.cfg.mac * 0.25;
    const synergyDmgMult =
      attackerKind === 'player' ? 1 + this.engine.getPartySynergy().dmgBonusPct / 100 : 1;
    const dmg = Math.max(1, Math.round(rawDmg * synergyDmgMult - def * (0.45 + Math.random() * 0.45)));
    m.hp = Math.max(0, m.hp - dmg);
    m.hitFlashUntil = now + 140;
    m.hpBarBg.setVisible(true);
    m.hpBarFill.setVisible(true);

    if (m.state === 'idle' || m.state === 'patrol' || m.state === 'return') {
      m.state = 'chase';
      m.targetId = attackerId;
      m.targetKind = attackerKind;
    }

    if (attackerKind === 'player' || attackerKind === 'summon') {
      this.engine.notifyMonsterEngaged(m.cfg.id);
      this.showFloatingText(`-${dmg}`, kind === 'magic' || kind === 'true_magic' ? '#7ec8ff' : '#ffdf6b', m.x, m.y, dmg >= 80 ? 15 : 12);
      if (this.engine.target?.id === m.id) {
        this.engine.target.hp = m.hp;
      }
    }

    if (m.hp <= 0) {
      this.killMonster(m, attackerKind, attackerId);
    }
  }

  private killMonster(m: MonsterEntity, killerKind: 'player' | 'summon' | 'ai', attackerId = '') {
    const now = Date.now();
    m.state = 'dead';
    m.respawnAt = now + m.cfg.respawnMs;
    m.hpBarBg.setVisible(false);
    m.hpBarFill.setVisible(false);
    m.nameText.setVisible(false);
    this.applyMonsterVisualPose(m, 'dead', now);
    m.sprite.setAlpha(m.lastTexKey?.startsWith('v2_mon_') ? 0.42 : 0.68);
    this.envTintForSprite(m.sprite);

    if (this.pTarget?.id === m.id) {
      this.pTarget = null;
      this.engine.target = null;
    }

    const rates = this.engine.gmRates;
    const notableDrops: string[] = [];

    if (killerKind === 'player' || killerKind === 'summon') {
      audio.playMonsterDeath();
      const synergy = this.engine.getPartySynergy();
      const expGain = Math.max(1, Math.round(m.cfg.exp * (1 + synergy.expBonusPct / 100) * rates.expMult));
      this.engine.gainExp(expGain);
      this.engine.player.kills += 1;
      if (m.cfg.tier === 'boss' || m.cfg.tier === 'elite') this.engine.player.bossKills += 1;
      this.engine.advanceQuest('kill', m.cfg.id);
      this.showFloatingText(`+${expGain} EXP`, '#c5a3ff', m.x, m.y - 0.5, 11);

      if (killerKind === 'summon' && this.playerSummon && this.playerSummon.level < 7) {
        this.playerSummon.kills += 1;
        if (this.playerSummon.kills >= this.playerSummon.level * 4) {
          this.playerSummon.kills = 0;
          this.playerSummon.level += 1;
          this.playerSummon.maxHp = Math.round(this.playerSummon.maxHp * 1.18);
          this.playerSummon.hp = this.playerSummon.maxHp;
          this.playerSummon.dc = Math.round(this.playerSummon.dc * 1.16);
          this.playerSummon.label.setText(`${this.engine.player.name}的${this.playerSummon.kind === 'beast' ? '神兽' : '骷髅'}(Lv.${this.playerSummon.level})`);
          this.showFloatingText(`${this.playerSummon.name}升至${this.playerSummon.level}级!`, '#4be0a0', this.playerSummon.x, this.playerSummon.y);
        }
      }

      const rawGold = m.cfg.goldMin + Math.floor(Math.random() * (m.cfg.goldMax - m.cfg.goldMin + 1));
      const gold = Math.max(0, Math.round(rawGold * DROP_BALANCE.goldDropScale * rates.goldMult));
      if (gold > 0) {
        this.spawnLoot(m.x + (Math.random() - 0.5) * 1.2, m.y + (Math.random() - 0.5) * 1.2, undefined, gold, false, {
          ownerId: 'player',
          ownerName: this.engine.player.name,
          ownerGuildId: this.engine.player.guildId,
          protectMs: m.cfg.tier === 'boss' ? LOOT_PROTECTION_CONFIG.bossProtectMs : LOOT_PROTECTION_CONFIG.normalProtectMs,
        });
      }

      const dropMult = rates.dropMult * (1 + synergy.dropBonusPct / 100);
      const rolled = rollMonsterDrops(m.cfg, {
        dropMult,
        playerLevel: this.engine.player.level,
        allowExtreme: true,
      });

      let gotRare = false;
      for (const inst of rolled) {
        const icfg = ITEMS[inst.configId];
        if (!icfg) continue;
        const pts = getExtremePoints(inst);
        const exMeta = getExtremeTierMeta(pts);
        const dropCfg = m.cfg.drops.find((d) => d.itemId === inst.configId);
        const isTop = icfg.rarity === 'chiyue' || icfg.rarity === 'legendary';
        const isRareTier = icfg.rarity === 'woma' || icfg.rarity === 'zuma';
        const isRare = Boolean(dropCfg?.announce || pts >= 1 || isRareTier || isTop);
        const protectMs =
          m.cfg.tier === 'boss' || isTop || pts >= EXTREME_ROLL_CONFIG.worldAnnounceMinPoints
            ? LOOT_PROTECTION_CONFIG.bossProtectMs
            : isRare || m.cfg.tier === 'elite'
            ? LOOT_PROTECTION_CONFIG.rareProtectMs
            : LOOT_PROTECTION_CONFIG.normalProtectMs;

        const beamColor =
          pts >= 5 ? 0xffae42 : pts >= 4 ? 0xff6bd6 : isTop ? 0xffd43b : pts >= 1 ? 0x66f0a8 : 0xf2c14e;
        const beamHeight = pts >= 5 ? 122 : pts >= 4 ? 108 : isTop ? 104 : 84;

        const ox = (Math.random() - 0.5) * (m.cfg.tier === 'boss' ? 3.4 : 1.9);
        const oy = (Math.random() - 0.5) * (m.cfg.tier === 'boss' ? 3.4 : 1.9);
        this.spawnLoot(m.x + ox, m.y + oy, inst, undefined, isRare, {
          ownerId: 'player',
          ownerName: this.engine.player.name,
          ownerGuildId: this.engine.player.guildId,
          protectMs,
          beamColor,
          beamHeight,
        });
        if (isRare) gotRare = true;

        const dispName = getDisplayItemName(inst);
        if (pts >= EXTREME_ROLL_CONFIG.worldAnnounceMinPoints) {
          notableDrops.push(`${dispName}(+${pts})`);
          const msg = `逆天极品！勇士【${this.engine.player.name}】在【${this.mapCfg.name}】击败【${m.cfg.name}】，爆出${exMeta.label}【${dispName}】！`;
          this.engine.addChat('loot', `★ ${msg}`, exMeta.color);
          this.engine.triggerBanner(msg, 'gold', 5600);
        } else if (dropCfg?.announce || isTop) {
          notableDrops.push(dispName);
          const msg = `全服爆装！勇士【${this.engine.player.name}】在【${this.mapCfg.name}】击败【${m.cfg.name}】，爆出珍稀【${dispName}】！`;
          this.engine.addChat('loot', `★ ${msg}`, '#ffd43b');
          this.engine.triggerBanner(msg, 'gold', 5200);
        } else if (pts >= 1) {
          if (isRareTier) notableDrops.push(`${dispName}(+${pts})`);
          this.engine.addChat('loot', `✦ ${exMeta.label}掉落：【${dispName}】散落在地面（归属保护 ${Math.round(protectMs / 1000)} 秒）！`, exMeta.color);
        } else if (isRareTier) {
          notableDrops.push(dispName);
          this.engine.addChat('loot', `✦ 稀有掉落：【${dispName}】（保护 ${Math.round(protectMs / 1000)} 秒）！`, RARITY_COLORS[icfg.rarity]);
        }
      }
      if (gotRare) audio.playRareDrop();

      if (!m.isGmSpawn && this.engine.getBossRecord(m.cfg.id, this.mapCfg.id)) {
        const myGuild = this.engine.getGuild(this.engine.player.guildId);
        const rMs = this.engine.syncBossKilledInScene(
          m.cfg.id,
          this.mapCfg.id,
          this.engine.player.name,
          myGuild?.name || '散人',
          true,
          notableDrops
        );
        m.respawnAt = now + rMs;
      }
    } else if (killerKind === 'ai') {
      const killerAi = this.aiById.get(attackerId);
      if (killerAi) {
        const rolled = rollMonsterDrops(m.cfg, {
          dropMult: rates.dropMult,
          playerLevel: killerAi.level,
          allowExtreme: true,
        });
        for (const inst of rolled) {
          const icfg = ITEMS[inst.configId];
          if (!icfg) continue;
          const pts = getExtremePoints(inst);
          const isTop = icfg.rarity === 'chiyue' || icfg.rarity === 'legendary';
          const isRareTier = icfg.rarity === 'woma' || icfg.rarity === 'zuma';
          const isRare = Boolean(pts >= 1 || isRareTier || isTop);
          const protectMs =
            m.cfg.tier === 'boss' || isTop || pts >= EXTREME_ROLL_CONFIG.worldAnnounceMinPoints
              ? LOOT_PROTECTION_CONFIG.bossProtectMs
              : isRare || m.cfg.tier === 'elite'
              ? LOOT_PROTECTION_CONFIG.rareProtectMs
              : LOOT_PROTECTION_CONFIG.normalProtectMs;
          const ox = (Math.random() - 0.5) * 2.2;
          const oy = (Math.random() - 0.5) * 2.2;
          this.spawnLoot(m.x + ox, m.y + oy, inst, undefined, isRare, {
            ownerId: killerAi.id,
            ownerName: killerAi.name,
            ownerGuildId: killerAi.guildId,
            protectMs,
            beamColor: pts >= 5 ? 0xffae42 : pts >= 4 ? 0xff6bd6 : isTop ? 0xffd43b : 0x66f0a8,
            beamHeight: pts >= 4 || isTop ? 104 : 80,
          });
          if (isTop || isRareTier || pts >= 3) {
            notableDrops.push(pts > 0 ? `${getDisplayItemName(inst)}(+${pts})` : getDisplayItemName(inst));
          }
        }
        if (!m.isGmSpawn && this.engine.getBossRecord(m.cfg.id, this.mapCfg.id)) {
          const rMs = this.engine.syncBossKilledInScene(
            m.cfg.id,
            this.mapCfg.id,
            killerAi.name,
            killerAi.guildName,
            false,
            notableDrops
          );
          m.respawnAt = now + rMs;
        }
      }
    }

    if (m.isGmSpawn) {
      this.time.delayedCall(4000, () => {
        const idx = this.monsters.indexOf(m);
        if (idx >= 0) this.monsters.splice(idx, 1);
        m.sprite.destroy(); m.nameText.destroy(); m.hpBarBg.destroy(); m.hpBarFill.destroy();
      });
    }
    this.engine.emit();
  }

  private damageAiPlayer(
    a: AiPlayerEntity,
    rawDmg: number,
    kind: 'physical' | 'magic' | 'true' | 'true_magic',
    attacker: 'player' | AiPlayerEntity
  ) {
    if (a.state === 'dead') return;
    const now = Date.now();
    const vulnMult = now < a.poisonVulnUntil ? 0.7 : 1;
    let dmg = Math.max(1, Math.round(rawDmg - (kind === 'true' ? 0 : a.ac * 0.45 * vulnMult)));
    if (now < a.shieldUntil && kind !== 'true') {
      dmg = Math.max(1, Math.round(dmg * 0.52));
    }
    a.hp = Math.max(0, a.hp - dmg);
    a.hitFlashUntil = now + 120;

    if (attacker === 'player') {
      this.showFloatingText(`-${dmg}`, '#ff8a65', a.x, a.y, 12);
      if (this.engine.target?.id === a.id) this.engine.target.hp = a.hp;
      if (!this.mapCfg.isSiegeMap) {
        this.engine.player.grayUntil = now + 45000;
      }
    }

    // Auto drink HP potion on realistic cooldown (2.4s)
    if (a.hp > 0 && a.hp < a.maxHp * 0.45 && a.potionsLeft > 0 && now >= a.nextPotionAt) {
      a.potionsLeft--;
      a.nextPotionAt = now + 2400;
      a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.34));
    }

    // Trigger tactical retreat if critically wounded & almost out of potions
    if (a.hp > 0 && this.mapCfg.isSiegeMap && this.engine.siege.active) {
      const g = this.engine.getGuild(a.guildId);
      const ratio = g ? STRATEGY_META[getGuildStrategy(g)].retreatHpRatio : 0.24;
      if (a.hp < a.maxHp * ratio && a.potionsLeft <= 2) {
        a.aiState = 'retreat';
        a.targetId = null;
      }
    }

    if (a.hp <= 0) {
      a.state = 'dead';
      a.aiState = 'fight';
      a.targetId = null;
      a.respawnAt = now + (this.mapCfg.isSiegeMap ? 7500 + Math.random() * 2500 : 18000);
      const deadKey = getCharacterTextureKey(this, a.playerClass, a.gender, a.armor, a.weapon, a.dir, 'dead', a.guildColor, a.helmet);
      a.lastTexKey = deadKey;
      a.lastIsV2 = false;
      a.lastFrame = -1;
      if (a.lastFlipX) {
        a.lastFlipX = false;
        a.sprite.setFlipX(false);
      }
      a.sprite
        .setTexture(deadKey)
        .setOrigin(0.5, CHAR_ORIGIN_Y)
        .setScale(a.isLeader ? CHAR_WORLD_SCALE * 1.06 : CHAR_WORLD_SCALE);
      this.envTintForSprite(a.sprite);
      a.hpBg.setVisible(false);
      a.hpFill.setVisible(false);

      if (this.pTarget?.id === a.id) {
        this.pTarget = null;
        this.engine.target = null;
      }

      // Release AI Taoist summon if owner dies
      if (a.summonId) {
        const si = this.aiSummons.findIndex((s) => s.id === a.summonId);
        if (si >= 0) {
          const s = this.aiSummons.splice(si, 1)[0];
          s.sprite.destroy(); s.hpBg.destroy(); s.hpFill.destroy();
        }
        a.summonId = undefined;
      }

      const victimMeta = this.getAiActorMeta(a);

      if (attacker === 'player') {
        audio.playMonsterDeath();
        if (!this.mapCfg.isSiegeMap) {
          this.engine.player.pkPoints += 100;
          this.engine.addChat('system', `你击杀了【${a.name}】！当前PK值：${this.engine.player.pkPoints}${this.engine.player.pkPoints >= 200 ? '（红名！注意大刀卫士）' : ''}。`, '#ff7676');
        } else {
          this.engine.gainExp(a.isLeader ? 620 : 320);
          if (this.engine.siege.active) {
            this.engine.recordSiegeKill(this.getPlayerActorMeta(), victimMeta);
          } else {
            const myG = this.engine.getGuild(this.engine.player.guildId);
            if (myG) myG.kills += 1;
          }
          this.engine.addChat('siege', `⚔ 你在沙城战场斩杀了 [${a.guildName}] ${a.isLeader ? '★会长 ' : ''}${a.name}！`, '#ff9f43');
        }
        this.spawnLoot(a.x, a.y, undefined, (a.isLeader ? 1200 : 280) + Math.floor(Math.random() * 600));
        if (Math.random() < (a.isLeader ? 0.85 : 0.35)) {
          const pot = createItemInstance(a.isLeader ? 'pt_sun_l' : 'pt_sun_s', 2);
          if (pot) this.spawnLoot(a.x + 0.5, a.y, pot);
        }
      } else {
        if (this.mapCfg.isSiegeMap && this.engine.siege.active) {
          this.engine.recordSiegeKill(this.getAiActorMeta(attacker), victimMeta);
        } else {
          const ag = this.engine.getGuild(attacker.guildId);
          if (ag) ag.kills += 1;
        }
      }
    }
  }

  public damagePlayer(rawDmg: number, kind: 'physical' | 'magic', sourceName: string, killerMeta?: SiegeActorMeta) {
    if (this.engine.isDead || this.engine.inSafeZone) return;
    const now = Date.now();
    const stats = this.engine.computeStats();
    const def = kind === 'physical'
      ? stats.acMin + Math.random() * (stats.acMax - stats.acMin)
      : stats.macMin + Math.random() * (stats.macMax - stats.macMin);
    const defMult = 1 + this.engine.getPartySynergy().defBonusPct / 100;
    let dmg = Math.max(1, Math.round(rawDmg - def * defMult * 0.65));

    // Mage Magic Shield mitigation
    if (now < this.engine.buffs.magicShieldUntil) {
      const lv = Math.max(1, this.engine.getSkillLevel('mage_shield'));
      const reduce = 0.42 + (lv - 1) * 0.07;
      dmg = Math.max(1, Math.round(dmg * (1 - reduce)));
    }

    // Special ring: 护身戒指 (absorbs HP damage using MP first!)
    if (stats.activeEffects.includes('magic_shield_ring') && this.engine.player.mp > 0) {
      const mpCost = Math.min(this.engine.player.mp, Math.round(dmg * 1.2));
      this.engine.player.mp -= mpCost;
      dmg = Math.max(0, dmg - Math.round(mpCost / 1.2));
    }

    if (dmg > 0) {
      this.engine.player.hp = Math.max(0, this.engine.player.hp - dmg);
      this.pHitFlashUntil = now + 150;
      this.showFloatingText(`-${dmg}`, '#ff4d4d', this.px, this.py, 13);
      audio.playHit();
      this.engine.wearDurability('armor', 9);
    }

    if (this.engine.player.hp <= 0) {
      // Check Revive Ring (复活戒指)!
      if (stats.activeEffects.includes('revive') && now > this.engine.reviveRingCdUntil) {
        this.engine.reviveRingCdUntil = now + 60000;
        this.engine.player.hp = stats.maxHp;
        this.engine.player.mp = stats.maxMp;
        this.spawnRingVfx(this.px, this.py, 0xffd43b, 48);
        audio.playLevelUp();
        this.engine.addChat('system', '★ 【复活戒指】触发神力！你已原地满血复活！', '#ffd43b');
        this.showFloatingText('复活戒指!', '#ffd43b');
      } else {
        this.engine.isDead = true;
        this.pPath = [];
        this.pTarget = null;
        if (killerMeta && this.mapCfg.isSiegeMap && this.engine.siege.active) {
          this.engine.recordSiegeKill(killerMeta, this.getPlayerActorMeta());
        }
        this.engine.addChat('system', `你被【${sourceName}】击败了！${this.engine.siege.active ? '可选择前线营地复活或返回安全区。' : '点击复活按钮返回安全区。'}`, '#ff5252');
        // Authentic small drop chance on death (higher if red-name, lower during siege battle)
        const dropChance = this.mapCfg.isSiegeMap && this.engine.siege.active ? 0.04 : this.engine.player.pkPoints >= 200 ? 0.55 : 0.14;
        if (Math.random() < dropChance) {
          const filled = this.engine.player.inventory.map((it, idx) => (it ? idx : -1)).filter((i) => i >= 0);
          if (filled.length > 0) {
            const pick = filled[Math.floor(Math.random() * filled.length)];
            const lost = this.engine.player.inventory[pick]!;
            this.engine.player.inventory[pick] = null;
            this.engine.invalidateStats();
            this.spawnLoot(this.px, this.py, lost, undefined, true);
            this.engine.addChat('loot', `死亡掉落：背包中的【${getDisplayItemName(lost)}】掉落在地面！`, '#ff7676');
          }
        }
      }
    }
    this.engine.syncPlayerInGuildAndParty();
    this.engine.emit();
  }

  // ==================== Loot System (with authentic 1.76 drop protection & despawn) ====================
  private spawnLoot(
    gx: number,
    gy: number,
    item?: ItemInstance,
    gold?: number,
    rare = false,
    opts?: {
      ownerId?: string;
      ownerName?: string;
      ownerGuildId?: string | null;
      protectMs?: number;
      beamColor?: number;
      beamHeight?: number;
    }
  ) {
    const pos = this.findNearestWalkable(gx, gy);
    const { sx, sy } = this.gridToScreen(pos.x, pos.y);
    const now = Date.now();
    let tex = 'loot_gold';
    let baseLabel = `${gold} 金币`;
    let color = '#e8c456';

    if (item) {
      const cfg = ITEMS[item.configId];
      if (!cfg) return;
      tex = getLootTextureKey(this, cfg.iconKey, cfg.iconColor);
      const pts = getExtremePoints(item);
      const disp = getDisplayItemName(item);
      baseLabel = item.count > 1 ? `${disp}×${item.count}` : pts >= 3 ? `${disp}(+${pts})` : disp;
      color = pts >= 1 ? getExtremeTierMeta(pts).color : RARITY_COLORS[cfg.rarity];
    }

    const protectedUntil = opts?.ownerId && opts?.protectMs && opts.protectMs > 0 ? now + opts.protectMs : undefined;
    const remSec = protectedUntil ? Math.ceil((protectedUntil - now) / 1000) : 0;
    const initialText =
      protectedUntil && opts?.ownerId !== 'player'
        ? `${baseLabel} [护${remSec}s]`
        : protectedUntil && rare
        ? `${baseLabel} [护${remSec}s]`
        : baseLabel;

    const sprite = this.add.image(sx, sy, tex).setOrigin(0.5, 0.5).setScale(0.72).setDepth(this.depthFor(pos.x, pos.y, -2));
    const showName = rare || this.engine.player.settings.showAllLootNames || (!!item && ITEMS[item.configId]?.category !== 'potion');
    const label = this.add
      .text(sx, sy - 14, initialText, {
        fontFamily: 'SimSun, "Noto Serif SC", serif',
        fontSize: rare ? '12px' : '10px',
        color,
        backgroundColor: rare ? 'rgba(20,10,6,0.78)' : undefined,
        padding: rare ? { x: 3, y: 1 } : undefined,
        stroke: '#000000',
        strokeThickness: 2.5,
      })
      .setOrigin(0.5, 1)
      .setDepth(8150)
      .setVisible(showName);

    let beam: Phaser.GameObjects.Rectangle | undefined;
    if (rare) {
      const bh = opts?.beamHeight ?? 86;
      const bc = opts?.beamColor ?? 0xffd43b;
      beam = this.add.rectangle(sx, sy - bh / 2, bh >= 104 ? 8 : 6, bh, bc, 0.46).setDepth(this.depthFor(pos.x, pos.y, -1));
      this.tweens.add({ targets: beam, alpha: 0.14, duration: 680, yoyo: true, repeat: -1 });
    }

    this.loots.push({
      id: genUid('lt'),
      x: pos.x,
      y: pos.y,
      item,
      gold,
      rare,
      droppedAt: now,
      ownerId: opts?.ownerId,
      ownerName: opts?.ownerName,
      ownerGuildId: opts?.ownerGuildId,
      protectedUntil,
      baseLabel,
      sprite,
      label,
      beam,
    });
    if (this.loots.length > LOOT_PROTECTION_CONFIG.maxGroundLootsPerMap) {
      const old = this.loots.shift()!;
      old.sprite.destroy(); old.label.destroy(); old.beam?.destroy();
    }
  }

  private canPlayerPickLoot(l: LootEntity, now = Date.now()): boolean {
    if (!l.protectedUntil || now >= l.protectedUntil) return true;
    if (!l.ownerId || l.ownerId === 'player') return true;
    return false;
  }

  private collectLoot(l: LootEntity, silent = false) {
    const now = Date.now();
    if (!this.canPlayerPickLoot(l, now)) {
      if (!silent && now - this.lastProtectWarnAt > 1200) {
        this.lastProtectWarnAt = now;
        const rem = Math.max(1, Math.ceil(((l.protectedUntil || now) - now) / 1000));
        this.engine.addChat('loot', `物品【${l.baseLabel}】归属【${l.ownerName || '他人'}】保护中，剩余 ${rem} 秒后可自由拾取。`, '#f2c14e');
        this.showFloatingText(`归属保护 ${rem}s`, '#f2c14e', l.x, l.y, 11);
      }
      return;
    }

    if (l.gold) {
      this.engine.player.gold += l.gold;
      this.engine.recordGoldMinted(l.gold);
      audio.playGoldPickup();
      this.engine.addChat('loot', `拾取金币 +${l.gold}`, '#ffd43b');
      this.showFloatingText(`+${l.gold} 金币`, '#ffd43b', l.x, l.y, 11);
    } else if (l.item) {
      if (!this.engine.addItem(l.item)) return;
      const cfg = ITEMS[l.item.configId];
      const pts = getExtremePoints(l.item);
      audio.playGoldPickup();
      this.engine.addChat(
        'loot',
        `拾取物品：【${getDisplayItemName(l.item)}】${pts > 0 ? `(+${pts})` : ''}${l.item.count > 1 ? `×${l.item.count}` : ''}`,
        pts > 0 ? getExtremeTierMeta(pts).color : RARITY_COLORS[cfg?.rarity || 'normal']
      );
    }
    const idx = this.loots.indexOf(l);
    if (idx >= 0) this.loots.splice(idx, 1);
    l.sprite.destroy();
    l.label.destroy();
    l.beam?.destroy();
    this.engine.emit(true);
  }

  private updateLootTimers(now: number) {
    if (now - this.lastLootTickAt < 950) return;
    this.lastLootTickAt = now;
    for (let i = this.loots.length - 1; i >= 0; i--) {
      const l = this.loots[i];
      const ttl = l.rare ? LOOT_PROTECTION_CONFIG.despawnRareMs : LOOT_PROTECTION_CONFIG.despawnNormalMs;
      if (now - l.droppedAt >= ttl) {
        l.sprite.destroy();
        l.label.destroy();
        l.beam?.destroy();
        this.loots.splice(i, 1);
        continue;
      }
      if (l.protectedUntil) {
        if (now < l.protectedUntil) {
          const rem = Math.ceil((l.protectedUntil - now) / 1000);
          if (l.ownerId !== 'player' || l.rare) {
            l.label.setText(`${l.baseLabel} [护${rem}s]`);
          }
        } else {
          l.protectedUntil = undefined;
          l.ownerId = undefined;
          l.label.setText(l.baseLabel);
        }
      }
    }
  }

  // ==================== VFX Helpers (Pooled Graphics) ====================
  private acquireVfxGfx(depth: number, x = 0, y = 0, additive = false): Phaser.GameObjects.Graphics {
    let g = this.vfxGfxPool.pop();
    if (!g || !g.scene) {
      g = this.add.graphics();
    }
    this.tweens.killTweensOf(g);
    g.clear()
      .setPosition(x, y)
      .setScale(1, 1)
      .setRotation(0)
      .setAlpha(1)
      .setBlendMode(additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
      .setDepth(depth)
      .setVisible(true);
    return g;
  }

  private releaseVfxGfx(g: Phaser.GameObjects.Graphics) {
    this.activeVfxCount = Math.max(0, this.activeVfxCount - 1);
    if (this.isReady && g.scene && this.vfxGfxPool.length < 32) {
      g.clear().setVisible(false);
      this.vfxGfxPool.push(g);
    } else {
      g.destroy();
    }
  }

  private returnFirewallGfx(g: Phaser.GameObjects.Graphics) {
    this.tweens.killTweensOf(g);
    if (this.isReady && g.scene && this.vfxGfxPool.length < 32) {
      g.clear().setVisible(false);
      this.vfxGfxPool.push(g);
    } else {
      g.destroy();
    }
  }

  private static readonly FIREWALL_OFFSETS: readonly [number, number][] = [
    [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
    [0.65, 0.65], [-0.65, 0.65], [0.65, -0.65], [-0.65, -0.65],
  ];

  private createFirewall(gx: number, gy: number, radius: number, ownerKind: 'player' | 'ai', ownerId: string, ownerGuildId: string | null, dmg: number, durationMs: number) {
    const gfx = this.acquireVfxGfx(this.depthFor(gx, gy, -1));
    const center = this.gridToScreen(gx, gy);
    const pts = MarfaScene.FIREWALL_OFFSETS.map(([ox, oy]) => this.gridToScreen(gx + ox * 0.9, gy + oy * 0.9));
    this.firewalls.push({
      x: gx,
      y: gy,
      radius,
      ownerKind,
      ownerId,
      ownerGuildId,
      dmg,
      expiresAt: Date.now() + durationMs,
      nextTickAt: Date.now() + 300,
      nextVisualAt: 0,
      centerSx: center.sx,
      centerSy: center.sy,
      pts,
      lastVis: true,
      gfx,
    });
    if (this.firewalls.length > 26) {
      const old = this.firewalls.shift()!;
      this.returnFirewallGfx(old.gfx);
    }
  }

  private spawnSlashVfx(x1: number, y1: number, x2: number, y2: number, color: number, width: number) {
    this.vfxSys.spawnSlash(x1, y1, x2, y2, color, width);
  }

  /** Classic 1.76 烈火剑法: blazing golden-crimson sword-spirit pillar + flame arc + sparks */
  private spawnFireSlashVfx(x1: number, y1: number, x2: number, y2: number) {
    this.vfxSys.spawnFireSlash(x1, y1, x2, y2);
  }

  /** Classic 1.76 半月弯刀: wide sweeping icy-blue warrior crescent wave */
  private spawnHalfMoonVfx(gx: number, gy: number, dir: number) {
    this.vfxSys.spawnHalfMoon(gx, gy, dir);
  }

  private spawnRingVfx(gx: number, gy: number, color: number, maxR: number) {
    this.vfxSys.spawnRing(gx, gy, color, maxR);
  }

  /** Classic 1.76 雷电术: dramatic forked celestial bolt + violet-blue corona + ground shock ring */
  private spawnLightningVfx(gx: number, gy: number) {
    this.vfxSys.spawnLightning(gx, gy);
  }

  /** Classic 1.76 冰咆哮: swirling multi-tier blizzard cyclone + crystalline ice shards */
  private spawnIceRoarVfx(gx: number, gy: number, radius: number) {
    this.vfxSys.spawnIceRoar(gx, gy, radius);
  }

  /** Classic 1.76 施毒术: billowing toxic green & red armor-shredding vapor cloud */
  private spawnPoisonCloudVfx(gx: number, gy: number) {
    this.vfxSys.spawnPoisonCloud(gx, gy);
  }

  /** Classic 1.76 灵魂火符: spinning glowing Taoist yellow paper talisman */
  private spawnTalismanVfx(x1: number, y1: number, x2: number, y2: number) {
    this.vfxSys.spawnTalisman(x1, y1, x2, y2);
  }

  /** Classic 1.76 召唤神兽 / 召唤骷髅: Taoist Bagua summoning seal + rising pillar of spirit light */
  private spawnSummonSealVfx(gx: number, gy: number, isBeast: boolean) {
    this.vfxSys.spawnSummonSeal(gx, gy, isBeast);
  }

  /** Roaring directional flame-cone breath for Taoist Qilin Divine Beast (神兽喷火) */
  private spawnDragonBreathVfx(x1: number, y1: number, x2: number, y2: number) {
    this.vfxSys.spawnDragonBreath(x1, y1, x2, y2);
  }

  private spawnProjectileVfx(x1: number, y1: number, x2: number, y2: number, color: number, size: number) {
    this.vfxSys.spawnProjectile(x1, y1, x2, y2, color, size);
  }

  // ==================== Main Real-Time Loop ====================
  public update(time: number, delta: number) {
    if (!this.isReady) return;
    const dt = Math.min(0.06, delta / 1000);
    const now = Date.now();

    // Budgeted idle-frame texture pre-warm for siege actors (max 1.4ms / frame)
    if (this.prebakeQueue.length > 0) {
      const startMs = performance.now();
      let done = 0;
      while (this.prebakeQueue.length > 0 && done < 6 && performance.now() - startMs < 1.4) {
        const job = this.prebakeQueue.pop()!;
        getCharacterTextureKey(this, job.cls, job.gender, job.armor, job.weapon, job.dir, job.pose, job.guildColor, job.helmet);
        done++;
      }
    }

    // Smooth FPS monitor & progressive VISUAL-ONLY LOD (never deletes combat units or alters rules)
    const instFps = delta > 0 ? 1000 / Math.max(1, delta) : 60;
    this.fpsSmooth = this.fpsSmooth * 0.92 + instFps * 0.08;
    if (this.engine.player.settings.autoScalePerformance && this.engine.siege.active) {
      if (now - this.lastPerfAdjustAt > 2500) {
        this.lastPerfAdjustAt = now;
        this.lodLevel = this.fpsSmooth < 26 ? 2 : this.fpsSmooth < 42 ? 1 : 0;
        this.lowPerfHideLabels = this.lodLevel >= 1;
      }
    } else {
      this.lodLevel = 0;
      this.lowPerfHideLabels = false;
    }

    // Throttled & viewport-culled torch flicker / portal pulse (~15Hz, or ~6Hz in LOD2)
    const ambientInterval = this.lodLevel === 2 ? 160 : 66;
    if (now - this.lastAmbientAnimAt >= ambientInterval) {
      this.lastAmbientAnimAt = now;
      const cam = this.cameras.main;
      const minSx = cam.scrollX - 180;
      const maxSx = cam.scrollX + cam.width + 180;
      const minSy = cam.scrollY - 180;
      const maxSy = cam.scrollY + cam.height + 180;
      const flameIdx = Math.floor(time / 130) % 3;
      for (const t of this.torchGlows) {
        if (t.sx < minSx || t.sx > maxSx || t.sy < minSy || t.sy > maxSy) continue;
        t.img.setAlpha(t.baseAlpha + Math.sin(time * 0.0085 + t.phase) * 0.14);
        if (t.flame) {
          const fi = (flameIdx + Math.floor(t.phase * 2)) % 3;
          t.flame.setTexture(`flame_tongue_${fi}`);
          t.flame.setAlpha(0.75 + Math.sin(time * 0.015 + t.phase) * 0.2);
        }
      }
      for (const p of this.portals) {
        if (p.sx < minSx || p.sx > maxSx || p.sy < minSy || p.sy > maxSy) continue;
        p.sprite.setScale(0.95 + Math.sin(time * 0.004) * 0.07);
      }
      for (const n of this.npcs) {
        if (n.def.name.includes('雕像') || n.sprite.texture.key.startsWith('v2_npc_')) continue;
        const spr = n.sprite;
        if (spr.x < minSx || spr.x > maxSx || spr.y < minSy || spr.y > maxSy) continue;
        const pose: NpcPose = Math.floor((time + n.def.x * 230) / 920) % 2 === 0 ? 'idle' : 'idle1';
        const texKey = getNpcTextureKey(this, n.def.role, n.def.name, pose, n.dir);
        if (spr.texture.key !== texKey) spr.setTexture(texKey);
      }
    }

    // Continuous drag-move when mouse held
    if (this.pointerHoldButton && !this.engine.isDead && now - this.lastPathRecalc > 220) {
      if (this.pointerHoldButton === 'right' || !this.pTarget) {
        this.lastPathRecalc = now;
        this.movePlayerTowardWorld(this.lastPointerWorld.x, this.lastPointerWorld.y, this.pointerHoldButton === 'right');
      }
    }

    this.updateAtmosphericLighting(now);
    this.updatePlayer(dt, now);
    this.updatePlayerSummon(dt, now);
    this.updateMonsters(dt, now);
    this.updateAiPlayers(dt, now);
    this.updateAiSummons(dt, now);
    this.updateGuards(now);
    this.updateFirewalls(time, now);
    this.updateLootTimers(now);
    this.updatePassiveRegen(now);
    this.updateQuestTargetHintVisual(time, now);
    this.updateHoverAndTargetVisuals(time, now);
    this.layoutWorldNameplates(now);
    this.updateMinimapAndPerf(now);
    this.updatePalaceOccupancy(now);
  }

  private updateAtmosphericLighting(now: number, force = false) {
    this.lightingPass.updateAtmosphere(
      now,
      this.mapCfg,
      this.torchGlows,
      () => {
        const envTint = this.lightingPass.currentEnvTint;
        this.currentEnvTint = envTint;
        const applyTint = (spr: Phaser.GameObjects.Image) => {
          if (envTint === 0xffffff) spr.clearTint();
          else spr.setTint(envTint);
        };
        for (const s of this.floorSprites) applyTint(s);
        for (const obj of this.staticObjects) {
          if (obj instanceof Phaser.GameObjects.Image) applyTint(obj);
        }
        if (this.sabukGateSprite) applyTint(this.sabukGateSprite);
        for (const n of this.npcs) applyTint(n.sprite);
        if (this.playerSummon) applyTint(this.playerSummon.sprite);
        applyTint(this.playerSprite);
        for (const m of this.monsters) {
          if (m.lastTint === 0) applyTint(m.sprite);
        }
        for (const a of this.aiPlayers) {
          if (a.lastTint === 0) applyTint(a.sprite);
        }
        for (const s of this.aiSummons) applyTint(s.sprite);
      },
      force
    );
  }

  private updatePlayer(dt: number, now: number) {
    const p = this.engine.player;
    const stats = this.engine.computeStats();
    this.engine.inSafeZone = this.isInSafeZone(this.px, this.py);

    if (!this.engine.isDead && now >= this.engine.buffs.paralyzedUntil) {
      // Handle active target chasing / interaction
      if (this.pTarget) {
        if (this.pTarget.kind === 'npc') {
          const n = this.npcs.find((x) => x.def.id === this.pTarget!.id);
          if (n && Math.hypot(this.px - n.def.x, this.py - n.def.y) <= 3.5) {
            this.engine.activeNpc = n.def;
            this.pTarget = null;
            this.pPath = [];
            this.engine.emit(true);
          }
        } else if (this.pTarget.kind === 'loot') {
          const l = this.loots.find((x) => x.id === this.pTarget!.id);
          if (!l) this.pTarget = null;
          else if (Math.hypot(this.px - l.x, this.py - l.y) <= 2.2) {
            this.collectLoot(l);
            this.pTarget = null;
            this.pPath = [];
          }
        } else if (this.pTarget.kind === 'monster') {
          const m = this.monsters.find((x) => x.id === this.pTarget!.id && x.state !== 'dead');
          if (!m) {
            this.pTarget = null;
          } else {
            const dist = Math.hypot(this.px - m.x, this.py - m.y);
            if (dist <= 1.85) {
              this.pPath = [];
              if (now >= this.pNextAttackAt) this.performBasicPlayerAttack({ kind: 'monster', mon: m });
            } else if (now - this.lastPathRecalc > 280) {
              this.lastPathRecalc = now;
              this.pRunning = dist > 3.2;
              this.pPath = findPath(this.mapData.width, this.mapData.height, this.mapData.solid, this.px, this.py, m.x, m.y, 260);
            }
          }
        } else if (this.pTarget.kind === 'ai') {
          const a = this.aiPlayers.find((x) => x.id === this.pTarget!.id && x.state === 'alive');
          if (!a) {
            this.pTarget = null;
          } else if (this.canPlayerAttackAi(a)) {
            const dist = Math.hypot(this.px - a.x, this.py - a.y);
            if (dist <= 1.85) {
              this.pPath = [];
              if (now >= this.pNextAttackAt) this.performBasicPlayerAttack({ kind: 'ai', ai: a });
            } else if (now - this.lastPathRecalc > 280) {
              this.lastPathRecalc = now;
              this.pRunning = true;
              this.pPath = findPath(this.mapData.width, this.mapData.height, this.mapData.solid, this.px, this.py, a.x, a.y, 260);
            }
          }
        } else if (this.pTarget.kind === 'gate') {
          if (this.engine.siege.gateBroken) {
            this.pTarget = null;
          } else {
            const dist = Math.hypot(this.px - 36, this.py - 43.2);
            if (dist <= 3.6) {
              this.pPath = [];
              if (now >= this.pNextAttackAt) this.performBasicPlayerAttack({ kind: 'gate' });
            } else if (now - this.lastPathRecalc > 350) {
              this.lastPathRecalc = now;
              this.pRunning = true;
              this.pPath = findPath(this.mapData.width, this.mapData.height, this.mapData.solid, this.px, this.py, 36, 44, 300);
            }
          }
        }
      }

      // Advance along path
      if (this.pPath.length > 0) {
        const next = this.pPath[0];
        const dx = next.x - this.px;
        const dy = next.y - this.py;
        const d = Math.hypot(dx, dy);
        const speed = this.pRunning ? 6.4 : 3.9;
        if (d < 0.08) {
          this.px = next.x;
          this.py = next.y;
          this.pPath.shift();
        } else {
          this.pHeadingRad = this.turnHeadingRad(this.pHeadingRad, dx, dy, 14, dt);
          this.pDir = getIsoDirection(Math.cos(this.pHeadingRad), Math.sin(this.pHeadingRad));
          const step = Math.min(d, speed * dt);
          const nextX = this.px + (dx / d) * step;
          const nextY = this.py + (dy / d) * step;
          const movedDist = Math.hypot(nextX - this.px, nextY - this.py);
          this.px = nextX;
          this.py = nextY;
          if (movedDist > 0.002) {
            this.pLastMovedAt = now;
            this.pWalkPhase += movedDist * (this.pRunning ? 2.45 : 2.1);
          }
          // Moving breaks Taoist active stealth
          this.engine.buffs.stealthUntil = 0;
        }
        p.x = Math.round(this.px);
        p.y = Math.round(this.py);
        if (p.onboarding && !p.onboarding.completed && p.onboarding.step === 'move') {
          this.engine.notifyPlayerMoved(this.px, this.py);
        }
      }

      // Auto-pickup gold & optional potions when walking near (respecting loot protection)
      if (p.settings.autoPickupGold || p.settings.autoPickupPotions) {
        for (let i = this.loots.length - 1; i >= 0; i--) {
          const l = this.loots[i];
          if (Math.hypot(l.x - this.px, l.y - this.py) < 1.35 && this.canPlayerPickLoot(l, now)) {
            if (l.gold && p.settings.autoPickupGold) this.collectLoot(l, true);
            else if (l.item && p.settings.autoPickupPotions && ITEMS[l.item.configId]?.category === 'potion') this.collectLoot(l, true);
          }
        }
      }

      // Portal transition check
      if (now >= this.pNextPortalAt) {
        for (const pt of this.portals) {
          if (Math.hypot(this.px - pt.def.x, this.py - pt.def.y) <= (pt.def.radius ?? 1.25)) {
            this.engine.teleportToMap(pt.def.targetMapId, pt.def.targetX, pt.def.targetY);
            return;
          }
        }
      }
    }

    // Update player sprite texture & visuals (armor + weapon + helmet + 4-frame stride + idle breath!)
    const armorVis: ArmorVisual = (p.equipment.armor && ITEMS[p.equipment.armor.configId]?.armorVisual) || 'cloth';
    const wpVis: WeaponVisual = (p.equipment.weapon && ITEMS[p.equipment.weapon.configId]?.weaponVisual) || 'none';
    const hmId = p.equipment.helmet?.configId || '';
    const helmetVis: HelmetVisual =
      hmId === 'hm_shengzhan' || hmId === 'hm_fashen' || hmId === 'hm_tianzun'
        ? 'god'
        : hmId === 'hm_blackiron' || hmId === 'hm_memory'
        ? 'blackiron'
        : hmId === 'hm_skull'
        ? 'skull'
        : hmId
        ? 'bronze'
        : 'none';
    let pose: CharPose = Math.floor(now / 740) % 2 === 0 ? 'idle' : 'idle1';
    if (this.engine.isDead) pose = 'dead';
    else if (now < this.pHitFlashUntil) pose = 'hit';
    else if (now < this.pAttackAnimUntil) pose = 'attack';
    else if (now < this.pCastAnimUntil) pose = 'cast';
    else if (now - this.pLastMovedAt < 125) {
      const f = Math.floor(this.pWalkPhase) % 4;
      pose = f === 0 ? 'walk0' : f === 1 ? 'walk1' : f === 2 ? 'walk2' : 'walk3';
    }

    const gColor = this.engine.getGuild(p.guildId)?.color;
    const { sx, sy } = this.gridToScreen(this.px, this.py);
    const pDepth = this.depthFor(this.px, this.py, 2);
    const v2Sheet =
      !this.engine.isDead && pose !== 'attack' && pose !== 'cast'
        ? this.atlas?.resolvePlayerCharSheet(p.playerClass, armorVis, wpVis) ?? null
        : null;
    if (v2Sheet) {
      const isMoving = pose.startsWith('walk');
      const spec = this.atlas.getChar4x4Frame(v2Sheet, this.pDir, isMoving, this.pWalkPhase);
      if (v2Sheet !== this.lastPlayerTexKey || spec.frame !== this.lastPlayerV2Frame) {
        this.lastPlayerTexKey = v2Sheet;
        this.lastPlayerV2Frame = spec.frame;
        this.playerSprite.setTexture(v2Sheet, spec.frame);
      }
      if (spec.flipX !== this.lastPlayerV2FlipX) {
        this.lastPlayerV2FlipX = spec.flipX;
        this.playerSprite.setFlipX(spec.flipX);
      }
      const hitBumpY = now < this.pHitFlashUntil ? -2 : 0;
      this.playerSprite.setOrigin(0.5, 0.89).setScale(0.315).setPosition(sx, sy + hitBumpY).setDepth(pDepth);
    } else {
      if (this.lastPlayerV2FlipX) {
        this.lastPlayerV2FlipX = false;
        this.playerSprite.setFlipX(false);
      }
      this.lastPlayerV2Frame = -1;
      const key = getCharacterTextureKey(this, p.playerClass, p.gender, armorVis, wpVis, this.pDir, pose, gColor, helmetVis);
      if (key !== this.lastPlayerTexKey) {
        this.lastPlayerTexKey = key;
        this.playerSprite.setTexture(key);
      }
      this.playerSprite.setOrigin(0.5, CHAR_ORIGIN_Y).setScale(CHAR_WORLD_SCALE).setPosition(sx, sy).setDepth(pDepth);
    }

    // Classic 1.76 Mir wax-candle/lantern aura follows player in dark dungeons & moonlit nights
    this.lightingPass.updatePlayerCandlePos(sx, sy, pDepth);

    // Smooth auto-fade occlusion when player walks behind tall buildings, gatehouse, or giant trees!
    for (const occ of this.occluders) {
      const behind =
        occ.depth > pDepth &&
        sx >= occ.minSx &&
        sx <= occ.maxSx &&
        sy >= occ.minSy &&
        sy <= occ.maxSy;
      const targetA = behind ? 0.52 : 1;
      const curA = occ.img.alpha;
      if (Math.abs(curA - targetA) > 0.01) {
        occ.img.setAlpha(curA + (targetA - curA) * Math.min(1, dt * 10));
      }
    }

    const isStealthed = now < this.engine.buffs.stealthUntil || stats.activeEffects.includes('stealth');
    const targetAlpha = isStealthed ? 0.48 : 1;
    if (targetAlpha !== this.lastPlayerAlpha) {
      this.lastPlayerAlpha = targetAlpha;
      this.playerSprite.setAlpha(targetAlpha);
    }

    // Overhead HP bar & name color (dirty-checked string/style updates)
    const nameCol = this.engine.getPlayerNameColor();
    const pkTag = nameCol === 'red' ? '[红名] ' : nameCol === 'gray' ? '[灰名] ' : '';
    const labelText = p.title ? `${pkTag}<${p.title}> ${p.name}` : `${pkTag}${p.name}`;
    const labelColor = nameCol === 'red' ? '#ff5c5c' : nameCol === 'gray' ? '#b3aba0' : '#f7f0e0';
    this.playerLabel.setPosition(sx, sy - 66);
    if (labelText !== this.lastPlayerLabelText) {
      this.lastPlayerLabelText = labelText;
      this.playerLabel.setText(labelText);
    }
    if (labelColor !== this.lastPlayerLabelColor) {
      this.lastPlayerLabelColor = labelColor;
      this.playerLabel.setColor(labelColor);
    }

    if (p.guildId) {
      const g = this.engine.getGuild(p.guildId);
      const gText = `[${g?.name}]`;
      const gCol = g?.color || '#ffd43b';
      if (!this.lastPlayerGuildVisible) {
        this.lastPlayerGuildVisible = true;
        this.playerGuildLabel.setVisible(true);
      }
      this.playerGuildLabel.setPosition(sx, sy - 79);
      if (gText !== this.lastPlayerGuildText) {
        this.lastPlayerGuildText = gText;
        this.playerGuildLabel.setText(gText);
      }
      if (gCol !== this.lastPlayerGuildColor) {
        this.lastPlayerGuildColor = gCol;
        this.playerGuildLabel.setColor(gCol);
      }
    } else if (this.lastPlayerGuildVisible) {
      this.lastPlayerGuildVisible = false;
      this.playerGuildLabel.setVisible(false);
    }

    if (this.engine.stallOpen && this.engine.inSafeZone && !this.engine.isDead) {
      const signY = p.guildId ? sy - 95 : sy - 82;
      const stallText = `【摊】${this.engine.economy.stallTitle}`;
      if (!this.lastPlayerStallVisible) {
        this.lastPlayerStallVisible = true;
        this.playerStallSign.setVisible(true);
      }
      this.playerStallSign.setPosition(sx, signY);
      if (stallText !== this.lastPlayerStallText) {
        this.lastPlayerStallText = stallText;
        this.playerStallSign.setText(stallText);
      }
    } else if (this.lastPlayerStallVisible) {
      this.lastPlayerStallVisible = false;
      this.playerStallSign.setVisible(false);
    }

    this.playerHpBg.setPosition(sx, sy - 60);
    const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, stats.maxHp)));
    const hpW = Math.round(34 * hpRatio);
    const hpCol = hpRatio < 0.3 ? 0xff4d4d : 0x3bd16f;
    this.playerHpFill.setPosition(sx - 17, sy - 60);
    if (hpW !== this.lastPlayerHpW) {
      this.lastPlayerHpW = hpW;
      this.playerHpFill.setSize(hpW, 2);
    }
    if (hpCol !== this.lastPlayerHpColor) {
      this.lastPlayerHpColor = hpCol;
      this.playerHpFill.setFillStyle(hpCol);
    }

    // Classic faceted 1.76 Magic Shield egg barrier
    const shieldActive = !this.engine.isDead && now < this.engine.buffs.magicShieldUntil;
    if (shieldActive) {
      this.shieldWasActive = true;
      this.playerShieldGfx.clear();
      this.playerShieldGfx.setDepth(this.depthFor(this.px, this.py, 3));
      const pulse = 0.66 + Math.sin(now * 0.008) * 0.14;
      this.playerShieldGfx.fillStyle(0x4dabf7, 0.14);
      this.playerShieldGfx.fillEllipse(sx, sy - 30, 38, 58);
      this.playerShieldGfx.lineStyle(2.2, 0xffe066, pulse);
      this.playerShieldGfx.strokeEllipse(sx, sy - 30, 38, 58);
      this.playerShieldGfx.lineStyle(1, 0x99e9f2, 0.55);
      this.playerShieldGfx.strokeEllipse(sx, sy - 30, 28, 48);
    } else if (this.shieldWasActive) {
      this.shieldWasActive = false;
      this.playerShieldGfx.clear();
    }

    // Smooth V2 damped camera follow
    this.camCtrl.update(sx, sy + 24, dt, now);
  }

  private updatePlayerSummon(dt: number, now: number) {
    const s = this.playerSummon;
    if (!s) {
      this.engine.summonInfo = null;
      return;
    }
    if (s.hp <= 0) {
      s.sprite.destroy(); s.label.destroy(); s.hpBg.destroy(); s.hpFill.destroy();
      this.playerSummon = null;
      this.engine.summonInfo = null;
      this.engine.addChat('system', '你的召唤兽已阵亡。', '#f28b82');
      return;
    }

    // Find enemy monster or hostile AI near player
    let targetM: MonsterEntity | null = null;
    let bestD = 8.5;
    for (const m of this.monsters) {
      if (m.state === 'dead') continue;
      const d = Math.hypot(m.x - this.px, m.y - this.py);
      if (d < bestD) { bestD = d; targetM = m; }
    }
    let targetAi: AiPlayerEntity | null = null;
    if (!targetM && this.mapCfg.isSiegeMap && this.engine.siege.active) {
      let bd = 8.5;
      for (const a of this.aiPlayers) {
        if (a.state === 'dead' || !this.canPlayerAttackAi(a)) continue;
        const d = Math.hypot(a.x - this.px, a.y - this.py);
        if (d < bd) { bd = d; targetAi = a; }
      }
    }

    let gx = this.px + 1.4;
    let gy = this.py + 1.2;
    if (targetM) { gx = targetM.x; gy = targetM.y; }
    else if (targetAi) { gx = targetAi.x; gy = targetAi.y; }

    const distToGoal = Math.hypot(gx - s.x, gy - s.y);
    const atkRange = s.kind === 'beast' ? 2.4 : 1.7;
    if ((targetM || targetAi) && distToGoal <= atkRange) {
      if (now >= s.nextAttackAt) {
        s.nextAttackAt = now + (s.kind === 'beast' ? 980 : 1120);
        s.attackAnimUntil = now + 260;
        s.flipX = gx - gy < s.x - s.y;
        const dmg = Math.round(s.dc * (0.85 + Math.random() * 0.35));
        if (targetM) {
          if (s.kind === 'beast') this.spawnDragonBreathVfx(s.x, s.y, targetM.x, targetM.y);
          this.damageMonster(targetM, dmg, s.kind === 'beast' ? 'magic' : 'physical', s.id, 'summon');
        } else if (targetAi) {
          if (s.kind === 'beast') this.spawnDragonBreathVfx(s.x, s.y, targetAi.x, targetAi.y);
          this.damageAiPlayer(targetAi, dmg, 'magic', 'player');
        }
      }
    } else if (distToGoal > 1.3) {
      if (Math.hypot(this.px - s.x, this.py - s.y) > 15) {
        s.x = this.px + 1; s.y = this.py + 1;
      } else {
        const spd = s.kind === 'beast' ? 4.4 : 3.9;
        const nx = s.x + ((gx - s.x) / distToGoal) * spd * dt;
        const ny = s.y + ((gy - s.y) / distToGoal) * spd * dt;
        if (Math.hypot(nx - s.x, ny - s.y) > 0.003) s.lastMovedAt = now;
        s.flipX = gx - gy < s.x - s.y;
        s.x = nx; s.y = ny;
      }
    }

    const pose: MonsterPose =
      now < s.hitFlashUntil
        ? 'hit'
        : now < s.attackAnimUntil
        ? 'attack'
        : now - s.lastMovedAt < 140
        ? Math.floor(now / 220) % 2 === 0 ? 'move' : 'idle'
        : Math.floor(now / 740) % 2 === 0 ? 'idle' : 'idle1';
    const tex = getMonsterTextureKey(
      this,
      s.kind === 'beast' ? 'summon_beast' : 'summon_skel',
      s.kind === 'beast' ? '#3a8c7a' : '#dcd6c8',
      s.kind === 'beast' ? '#ffd43b' : '#7a7265',
      pose,
      s.flipX,
      s.kind === 'beast' ? 'elite' : 'normal'
    );
    const scr = this.gridToScreen(s.x, s.y);
    s.sprite.setTexture(tex).setPosition(scr.sx, scr.sy).setDepth(this.depthFor(s.x, s.y, 1));
    s.label.setPosition(scr.sx, scr.sy - 58);
    s.hpBg.setPosition(scr.sx, scr.sy - 54);
    s.hpFill.setPosition(scr.sx - 17, scr.sy - 54).setSize(34 * Math.max(0, s.hp / s.maxHp), 2);
    this.engine.summonInfo = { name: s.name, hp: s.hp, maxHp: s.maxHp, level: s.level };
  }

  private updateMonsters(dt: number, now: number) {
    const pStats = this.engine.computeStats();
    const playerStealthed = now < this.engine.buffs.stealthUntil || pStats.activeEffects.includes('stealth');

    for (const m of this.monsters) {
      if (m.state === 'dead') {
        if (!m.isGmSpawn && now >= m.respawnAt) {
          const bossRec = this.engine.getBossRecord(m.cfg.id, this.mapCfg.id);
          if (bossRec && bossRec.status === 'dead' && bossRec.respawnAt > now) {
            m.respawnAt = bossRec.respawnAt;
            continue;
          }
          m.state = 'idle';
          m.hp = m.maxHp;
          m.x = m.spawnX;
          m.y = m.spawnY;
          m.targetId = null;
          m.targetKind = null;
          m.poisonUntil = 0;
          m.paralyzedUntil = 0;
          m.sprite.setAlpha(1);
          this.applyMonsterVisualPose(m, 'idle', now);
          this.envTintForSprite(m.sprite);
          m.lastTint = 0;
          m.nameText.setVisible(true);
          if (m.cfg.tier === 'boss') {
            m.hpBarBg.setVisible(true); m.hpBarFill.setVisible(true);
            if (!bossRec) {
              this.engine.addChat('system', `⚠ BOSS【${m.cfg.name}】已在【${this.mapCfg.name}】重新刷新！`, '#ff8a65');
            } else if (bossRec.status === 'dead') {
              bossRec.status = 'alive';
              bossRec.respawnAt = 0;
              bossRec.preAnnounced = false;
              this.engine.addChat('system', `⚠ BOSS【${m.cfg.name}】已在【${this.mapCfg.name}】重新刷新！`, '#ff8a65');
              this.engine.emit(true);
            }
          }
        }
        continue;
      }

      // Poison DoT tick
      if (now < m.poisonUntil && now >= m.poisonNextTick) {
        m.poisonNextTick = now + 1600;
        this.damageMonster(m, m.poisonDmg, 'true', 'player', 'player');
        if (m.hp <= 0) continue;
      }

      if (now >= m.paralyzedUntil) {
        const distPlayer = Math.hypot(this.px - m.x, this.py - m.y);
        const canSeePlayer =
          !this.engine.isDead &&
          !this.engine.inSafeZone &&
          (!playerStealthed || m.cfg.tier === 'boss' || m.cfg.id === 'm_moonspider');

        if (m.state === 'idle' || m.state === 'patrol') {
          if (m.cfg.aggressive && canSeePlayer && distPlayer <= m.cfg.aggroRange) {
            m.state = 'chase';
            m.targetKind = 'player';
            m.targetId = 'player';
          } else if (now >= m.nextMoveThink) {
            m.nextMoveThink = now + 2200 + Math.random() * 3400;
            const px = m.spawnX + (Math.random() - 0.5) * 6;
            const py = m.spawnY + (Math.random() - 0.5) * 6;
            const dest = this.findNearestWalkable(px, py);
            if (!this.isInSafeZone(dest.x, dest.y)) {
              m.path = [dest];
              m.state = 'patrol';
            }
          }
        }

        if (m.state === 'chase') {
          const distHome = Math.hypot(m.x - m.spawnX, m.y - m.spawnY);
          if (distHome > 16 || (m.targetKind === 'player' && (!canSeePlayer || distPlayer > m.cfg.aggroRange + 7))) {
            m.state = 'return';
            m.targetId = null;
            m.targetKind = null;
            m.path = [{ x: m.spawnX, y: m.spawnY }];
          } else {
            let tx = this.px;
            let ty = this.py;
            if (m.targetKind === 'summon' && this.playerSummon && this.playerSummon.hp > 0) {
              tx = this.playerSummon.x; ty = this.playerSummon.y;
            } else if (m.targetKind === 'ai') {
              const ai = m.targetId ? this.aiById.get(m.targetId) : undefined;
              if (ai && ai.state === 'alive') { tx = ai.x; ty = ai.y; } else { m.state = 'idle'; }
            }
            const d = Math.hypot(tx - m.x, ty - m.y);
            if (d <= m.cfg.attackRange) {
              m.path = [];
              if (now >= m.nextAttackAt) {
                m.nextAttackAt = now + m.cfg.attackCooldownMs;
                m.attackAnimUntil = now + 260;
                m.dir = getIsoDirection(tx - m.x, ty - m.y);
                m.flipX = tx - ty < m.x - m.y;
                const dmg = m.cfg.dcMin + Math.floor(Math.random() * (m.cfg.dcMax - m.cfg.dcMin + 1));

                // BOSS special skills!
                if (m.cfg.bossSkill && now >= m.nextBossSkillAt) {
                  m.nextBossSkillAt = now + 6800 + Math.random() * 4000;
                  this.triggerBossSkill(m, tx, ty, dmg);
                } else {
                  if (m.cfg.attackRange > 3) {
                    this.spawnProjectileVfx(m.x, m.y, tx, ty, 0xc9a66b, 3);
                  }
                  if (m.targetKind === 'player') this.damagePlayer(dmg, 'physical', m.cfg.name);
                  else if (m.targetKind === 'summon' && this.playerSummon) {
                    this.playerSummon.hp = Math.max(0, this.playerSummon.hp - dmg);
                    this.playerSummon.hitFlashUntil = now + 120;
                  } else if (m.targetKind === 'ai') {
                    const ai = m.targetId ? this.aiById.get(m.targetId) : undefined;
                    if (ai) ai.hp = Math.max(0, ai.hp - dmg);
                  }
                }
              }
            } else if (m.cfg.moveSpeed > 0.1) {
              const spd = m.cfg.moveSpeed * (now < m.slowUntil ? 0.55 : 1);
              const nx = m.x + ((tx - m.x) / d) * spd * dt;
              const ny = m.y + ((ty - m.y) / d) * spd * dt;
              const rx = Math.round(nx);
              const ry = Math.round(ny);
              if (rx >= 2 && ry >= 2 && rx < this.mapData.width - 2 && ry < this.mapData.height - 2 && !this.mapData.solid[ry * this.mapData.width + rx] && !this.isInSafeZone(nx, ny)) {
                m.dir = getIsoDirection(tx - m.x, ty - m.y);
                m.flipX = tx - ty < m.x - m.y;
                if (Math.hypot(nx - m.x, ny - m.y) > 0.004) m.lastMovedAt = now;
                m.x = nx; m.y = ny;
              }
            }
          }
        } else if (m.path.length > 0 && m.cfg.moveSpeed > 0.1) {
          const nxt = m.path[0];
          const dx = nxt.x - m.x;
          const dy = nxt.y - m.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.15) {
            m.path.shift();
            if (m.state === 'return') {
              m.state = 'idle';
              m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * 0.25));
            }
          } else {
            const spd = m.cfg.moveSpeed * (m.state === 'patrol' ? 0.55 : 0.9);
            m.dir = getIsoDirection(dx, dy);
            m.flipX = dx - dy < 0;
            const stepX = (dx / d) * spd * dt;
            const stepY = (dy / d) * spd * dt;
            if (Math.hypot(stepX, stepY) > 0.004) m.lastMovedAt = now;
            m.x += stepX;
            m.y += stepY;
          }
        }
      }

      // Render update (culled outside generous camera window)
      const scr = this.gridToScreen(m.x, m.y);
      const cam = this.cameras.main;
      const visible =
        scr.sx > cam.scrollX - 120 &&
        scr.sx < cam.scrollX + cam.width + 120 &&
        scr.sy > cam.scrollY - 120 &&
        scr.sy < cam.scrollY + cam.height + 120;
      m.sprite.setVisible(visible);
      if (!visible) {
        m.nameText.setVisible(false);
        m.hpBarBg.setVisible(false);
        m.hpBarFill.setVisible(false);
        continue;
      }

      const dPlayerMon = Math.hypot(m.x - this.px, m.y - this.py);
      const isSelectedMon = this.pTarget?.id === m.id || this.hoveredEntity?.id === m.id;
      const allowMonLabel =
        m.cfg.tier === 'boss' ||
        m.cfg.tier === 'elite' ||
        m.hp < m.maxHp ||
        isSelectedMon ||
        dPlayerMon <= 8.5;
      const showMonLabel = allowMonLabel && (isSelectedMon || m.cfg.tier === 'boss' || !this.nameplateSuppressedSet.has(m.nameText));
      m.nameText.setVisible(showMonLabel);

      const isMoving = now - m.lastMovedAt < 140;
      const pose: MonsterPose =
        now < m.hitFlashUntil
          ? 'hit'
          : now < m.attackAnimUntil
          ? 'attack'
          : isMoving && Math.floor(now / 220) % 2 === 0
          ? 'move'
          : Math.floor((now + m.spawnX * 140) / 720) % 2 === 0
          ? 'idle'
          : 'idle1';
      this.applyMonsterVisualPose(m, pose, now);
      m.sprite.setPosition(scr.sx, scr.sy).setDepth(this.depthFor(m.x, m.y, 1));
      // Status tints: poison (green) > paralyzed (stone gray) > frost slow (ice cyan) > envTint
      const mTint = now < m.poisonUntil ? 1 : now < m.paralyzedUntil ? 2 : now < m.slowUntil ? 3 : 0;
      if (mTint !== m.lastTint) {
        m.lastTint = mTint;
        if (mTint === 1) m.sprite.setTint(0x76e058);
        else if (mTint === 2) m.sprite.setTint(0x9ea3ad);
        else if (mTint === 3) m.sprite.setTint(0x99e9f2);
        else this.envTintForSprite(m.sprite);
      }

      const yOff = 58 * m.cfg.scale;
      const monDy = isSelectedMon ? 0 : (this.nameplateOffsetMap.get(m.nameText) ?? 0);
      if (showMonLabel) m.nameText.setPosition(scr.sx, scr.sy - yOff + monDy);
      const showHp = m.hp < m.maxHp || m.cfg.tier === 'boss' || isSelectedMon;
      m.hpBarBg.setVisible(showHp).setPosition(scr.sx, scr.sy - yOff + 4);
      const barW = m.cfg.tier === 'boss' ? 54 : m.cfg.tier === 'elite' ? 42 : 30;
      m.hpBarFill.setVisible(showHp).setPosition(scr.sx - barW / 2, scr.sy - yOff + 4).setSize(barW * Math.max(0, m.hp / m.maxHp), 2);
    }
  }

  private triggerBossSkill(m: MonsterEntity, tx: number, ty: number, baseDmg: number) {
    const heavy = Math.round(baseDmg * 1.48);
    if (m.cfg.bossSkill === 'lightning_nova') {
      this.spawnLightningVfx(tx, ty);
      this.spawnRingVfx(m.x, m.y, 0x6bb8ff, 95);
      audio.playLightning();
      if (Math.hypot(this.px - m.x, this.py - m.y) <= m.cfg.attackRange + 2) this.damagePlayer(heavy, 'magic', m.cfg.name);
    } else if (m.cfg.bossSkill === 'poison_mist') {
      this.spawnRingVfx(m.x, m.y, 0x66cc55, 110);
      audio.playPoison();
      if (Math.hypot(this.px - m.x, this.py - m.y) <= 5.5) this.damagePlayer(heavy, 'magic', m.cfg.name);
    } else if (m.cfg.bossSkill === 'fire_wave') {
      this.spawnRingVfx(m.x, m.y, 0xff5226, 105);
      audio.playFire();
      if (Math.hypot(this.px - m.x, this.py - m.y) <= 4.5) this.damagePlayer(heavy, 'magic', m.cfg.name);
    } else if (m.cfg.bossSkill === 'paralyze_bite') {
      if (Math.hypot(this.px - m.x, this.py - m.y) <= 2.4) {
        this.damagePlayer(baseDmg, 'physical', m.cfg.name);
        if (Math.random() < 0.25) {
          this.engine.buffs.paralyzedUntil = Date.now() + 1800;
          this.showFloatingText('被月魔蜘蛛麻痹!', '#c58af9');
        }
      }
    } else {
      this.spawnRingVfx(m.x, m.y, 0xe8a838, 72);
      audio.playSword(true);
      if (Math.hypot(this.px - m.x, this.py - m.y) <= 3.2) this.damagePlayer(heavy, 'physical', m.cfg.name);
    }
  }

  // ==================== High-Performance 76+ AI Players & Sabuk Siege Combat ====================
  private isScreenVisible(sx: number, sy: number, pad = 95): boolean {
    const cam = this.cameras.main;
    return sx > cam.scrollX - pad && sx < cam.scrollX + cam.width + pad && sy > cam.scrollY - pad && sy < cam.scrollY + cam.height + pad;
  }

  private areGuildsHostile(g1: string, g2: string): boolean {
    if (g1 === g2) return false;
    const ga = this.engine.getGuild(g1);
    if (ga && ga.allies.includes(g2)) return false;
    return true;
  }

  private spawnAiTaoistSummon(owner: AiPlayerEntity, now: number) {
    if (this.aiSummons.length >= 12 || owner.summonId) return;
    const isBeast = owner.level >= 35 || owner.isLeader;
    const pos = this.findNearestWalkable(owner.x + (Math.random() - 0.5) * 1.8, owner.y + (Math.random() - 0.5) * 1.8);
    const { sx, sy } = this.gridToScreen(pos.x, pos.y);
    const tex = getMonsterTextureKey(
      this,
      isBeast ? 'summon_beast' : 'summon_skel',
      isBeast ? '#3a8c7a' : '#dcd6c8',
      isBeast ? owner.guildColor : '#8c8374',
      'idle',
      false,
      isBeast ? 'elite' : 'normal'
    );
    const maxHp = isBeast ? 560 + owner.sc * 7 : 260 + owner.sc * 4;
    const dc = isBeast ? Math.round(28 + owner.sc * 0.95) : Math.round(16 + owner.sc * 0.6);
    const sprite = this.add.image(sx, sy, tex).setOrigin(0.5, MONSTER_ORIGIN_Y).setScale(isBeast ? 0.92 : 0.78);
    this.envTintForSprite(sprite);
    const hpBg = this.add.rectangle(sx, sy - 48, 24, 3, 0x000000, 0.78).setDepth(8238);
    const hpFill = this.add
      .rectangle(sx - 11, sy - 48, 22, 2, this.getColorInt(owner.guildColor), 1)
      .setOrigin(0, 0.5)
      .setDepth(8239);
    const id = genUid('aisum');
    owner.summonId = id;
    owner.castAnimUntil = now + 260;
    const rsx = Math.round(sx);
    const rsy = Math.round(sy);
    this.aiSummons.push({
      id,
      ownerId: owner.id,
      ownerName: owner.name,
      guildId: owner.guildId,
      guildName: owner.guildName,
      guildColor: owner.guildColor,
      kind: isBeast ? 'beast' : 'skeleton',
      x: pos.x,
      y: pos.y,
      hp: maxHp,
      maxHp,
      dc,
      nextAttackAt: now + 600,
      attackAnimUntil: 0,
      hitFlashUntil: 0,
      flipX: false,
      lastMovedAt: 0,
      lastTexKey: tex,
      lastVis: true,
      lastHpW: 22,
      lastSX: rsx,
      lastSY: rsy,
      sprite,
      hpBg,
      hpFill,
    });
    if (this.isScreenVisible(sx, sy) && this.activeVfxCount < 20) {
      this.spawnSummonSealVfx(pos.x, pos.y, isBeast);
    }
  }

  private updateAiSummons(dt: number, now: number) {
    if (this.aiSummons.length === 0) return;
    const siege = this.engine.siege;
    const isSabuk = this.mapCfg.id === 'sabuk_city';
    const hash = this.aiSpatialHash;
    const vfxCap = this.lodLevel === 2 ? 8 : this.lodLevel === 1 ? 14 : 24;

    for (let i = this.aiSummons.length - 1; i >= 0; i--) {
      const s = this.aiSummons[i];
      const owner = this.aiById.get(s.ownerId);
      if (!owner || owner.state === 'dead' || s.hp <= 0) {
        if (owner && owner.summonId === s.id) owner.summonId = undefined;
        s.sprite.destroy(); s.hpBg.destroy(); s.hpFill.destroy();
        this.aiSummons.splice(i, 1);
        continue;
      }

      // Passive small regen + stray leash to owner
      const distOwner = Math.hypot(owner.x - s.x, owner.y - s.y);
      let target: AiPlayerEntity | null = null;
      let bestSq = 64; // 8 tiles

      if (siege.active && siege.phase !== 'prepare' && siege.phase !== 'rally' && hash) {
        hash.query(s.x, s.y, 8, (cand) => {
          if (cand.state === 'dead' || !this.areGuildsHostile(s.guildId, cand.guildId)) return;
          if (isSabuk && !siege.gateBroken && ((s.y > 42 && cand.y < 42) || (s.y < 42 && cand.y > 42))) return;
          const dx = cand.x - s.x;
          const dy = cand.y - s.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestSq) { bestSq = dSq; target = cand; }
        });
      }

      const preScr = this.gridToScreen(s.x, s.y);
      const visPre = this.isScreenVisible(preScr.sx, preScr.sy);

      if (distOwner > 14) {
        const p = this.findNearestWalkable(owner.x + (Math.random() - 0.5) * 2, owner.y + (Math.random() - 0.5) * 2);
        s.x = p.x; s.y = p.y;
      } else if (target) {
        const t = target as AiPlayerEntity;
        const d = Math.sqrt(bestSq);
        const range = s.kind === 'beast' ? 2.4 : 1.75;
        if (d <= range) {
          if (now >= s.nextAttackAt) {
            s.nextAttackAt = now + 1100;
            s.attackAnimUntil = now + 260;
            s.flipX = t.x < s.x;
            if (visPre && s.kind === 'beast' && this.activeVfxCount < vfxCap) {
              this.spawnDragonBreathVfx(s.x, s.y, t.x, t.y);
            }
            this.damageAiPlayer(t, s.dc, s.kind === 'beast' ? 'magic' : 'physical', owner);
          }
        } else {
          const step = Math.min(d, (s.kind === 'beast' ? 4.3 : 3.9) * dt);
          const nx = s.x + ((t.x - s.x) / d) * step;
          const ny = s.y + ((t.y - s.y) / d) * step;
          const rx = Math.round(nx);
          const ry = Math.round(ny);
          if (rx >= 2 && ry >= 2 && rx < this.mapData.width - 2 && ry < this.mapData.height - 2 && !this.mapData.solid[ry * this.mapData.width + rx]) {
            s.x = nx; s.y = ny; s.flipX = t.x < s.x;
          }
        }
      } else if (
        isSabuk &&
        siege.active &&
        siege.phase !== 'prepare' &&
        siege.phase !== 'rally' &&
        !siege.gateBroken &&
        s.guildId !== siege.ownerGuildId &&
        Math.hypot(s.x - 36, s.y - 43.5) <= 4.2
      ) {
        if (now >= s.nextAttackAt) {
          s.nextAttackAt = now + 1150;
          s.attackAnimUntil = now + 260;
          if (visPre && s.kind === 'beast' && this.activeVfxCount < vfxCap) {
            this.spawnDragonBreathVfx(s.x, s.y, 36, 42);
          }
          this.hitSabukGate(s.dc, this.getAiActorMeta(owner));
        }
      } else if (distOwner > 2.2) {
        const wp = isSabuk
          ? getSabukNavWaypoint(s.x, s.y, owner.x, owner.y, siege.gateBroken)
          : { wx: owner.x, wy: owner.y };
        const dx = wp.wx - s.x;
        const dy = wp.wy - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.15) {
          const step = Math.min(d, 4.1 * dt);
          const nx = s.x + (dx / d) * step;
          const ny = s.y + (dy / d) * step;
          const rx = Math.round(nx);
          const ry = Math.round(ny);
          if (rx >= 2 && ry >= 2 && rx < this.mapData.width - 2 && ry < this.mapData.height - 2 && !this.mapData.solid[ry * this.mapData.width + rx]) {
            if (Math.hypot(nx - s.x, ny - s.y) > 0.003) s.lastMovedAt = now;
            s.x = nx; s.y = ny; s.flipX = dx < 0;
          }
        }
      }

      const scr = this.gridToScreen(s.x, s.y);
      const vis = this.isScreenVisible(scr.sx, scr.sy);
      if (vis !== s.lastVis) {
        s.lastVis = vis;
        s.sprite.setVisible(vis);
        s.hpBg.setVisible(vis);
        s.hpFill.setVisible(vis);
      }
      if (!vis) continue;

      const pose: MonsterPose =
        now < s.attackAnimUntil
          ? 'attack'
          : now - s.lastMovedAt < 140
          ? Math.floor(now / 220) % 2 === 0 ? 'move' : 'idle'
          : Math.floor(now / 740) % 2 === 0 ? 'idle' : 'idle1';
      const key = getMonsterTextureKey(
        this,
        s.kind === 'beast' ? 'summon_beast' : 'summon_skel',
        s.kind === 'beast' ? '#3a8c7a' : '#dcd6c8',
        s.kind === 'beast' ? s.guildColor : '#8c8374',
        pose,
        s.flipX,
        s.kind === 'beast' ? 'elite' : 'normal'
      );
      if (key !== s.lastTexKey) {
        s.lastTexKey = key;
        s.sprite.setTexture(key);
      }
      const rsx = Math.round(scr.sx);
      const rsy = Math.round(scr.sy);
      if (rsx !== s.lastSX || rsy !== s.lastSY) {
        s.lastSX = rsx;
        s.lastSY = rsy;
        s.sprite.setPosition(rsx, rsy).setDepth(this.depthFor(s.x, s.y, 0.9));
        s.hpBg.setPosition(rsx, rsy - 48);
        s.hpFill.setPosition(rsx - 11, rsy - 48);
      }
      const hw = Math.round(22 * Math.max(0, s.hp / s.maxHp));
      if (hw !== s.lastHpW) {
        s.lastHpW = hw;
        s.hpFill.setSize(hw, 2);
      }
    }
  }

  private pushSiegeRosterStats(now: number, force = false) {
    if (!force && now - this.lastRosterStatsAt < 620) return;
    this.lastRosterStatsAt = now;
    if (!this.mapCfg.isSiegeMap) return;

    const ownerId = this.engine.siege.ownerGuildId;
    const isSabuk = this.mapCfg.id === 'sabuk_city';
    const byGuild = new Map<
      string,
      {
        guildId: string;
        guildName: string;
        color: string;
        leaderName: string;
        totalCount: number;
        aliveCount: number;
        deadCount: number;
        retreatingCount: number;
        warriors: number;
        mages: number;
        taoists: number;
        summonsAlive: number;
        palaceCount: number;
      }
    >();

    for (const g of this.engine.player.guilds) {
      byGuild.set(g.id, {
        guildId: g.id,
        guildName: g.name,
        color: g.color,
        leaderName: g.leaderName,
        totalCount: 0,
        aliveCount: 0,
        deadCount: 0,
        retreatingCount: 0,
        warriors: 0,
        mages: 0,
        taoists: 0,
        summonsAlive: 0,
        palaceCount: this.engine.siege.palaceCounts[g.id] || 0,
      });
    }

    let enemiesInsideCastle = 0;
    for (const a of this.aiPlayers) {
      const rec = byGuild.get(a.guildId);
      if (!rec) continue;
      rec.totalCount++;
      if (a.state === 'alive') {
        rec.aliveCount++;
        if (a.aiState === 'retreat') rec.retreatingCount++;
        if (isSabuk && a.guildId !== ownerId && a.y < 41.5) enemiesInsideCastle++;
      } else {
        rec.deadCount++;
      }
      if (a.playerClass === 'warrior') rec.warriors++;
      else if (a.playerClass === 'mage') rec.mages++;
      else rec.taoists++;
    }

    // Count the player in their guild's live total too!
    const pgId = this.engine.player.guildId;
    if (pgId && byGuild.has(pgId)) {
      const rec = byGuild.get(pgId)!;
      rec.totalCount++;
      if (!this.engine.isDead) {
        rec.aliveCount++;
        if (isSabuk && pgId !== ownerId && this.py < 41.5) enemiesInsideCastle++;
      } else {
        rec.deadCount++;
      }
      if (this.engine.player.playerClass === 'warrior') rec.warriors++;
      else if (this.engine.player.playerClass === 'mage') rec.mages++;
      else rec.taoists++;
    }

    for (const s of this.aiSummons) {
      const rec = byGuild.get(s.guildId);
      if (rec) rec.summonsAlive++;
    }
    if (this.playerSummon && pgId && byGuild.has(pgId)) {
      byGuild.get(pgId)!.summonsAlive++;
    }

    this.engine.updateSiegeRosterStats(
      Array.from(byGuild.values()),
      this.aiPlayers.length,
      this.aiSummons.length + (this.playerSummon ? 1 : 0),
      enemiesInsideCastle
    );
  }

  private updateAiPlayers(dt: number, now: number) {
    const siege = this.engine.siege;
    const ownerId = siege.ownerGuildId;
    const isSabuk = this.mapCfg.id === 'sabuk_city';
    const isPalace = this.mapCfg.id === 'sabuk_palace';
    const isSecret = this.mapCfg.id === 'sabuk_secret';
    const isSiegeCombatMap = (isSabuk || isPalace || isSecret) && siege.active;
    const vfxCap = this.lodLevel === 2 ? 8 : this.lodLevel === 1 ? 14 : 24;

    // 3-bucket staggered dt ring for off-screen AI stepping (preserves speed/sec & cooldown parity with 1/3 off-screen CPU cost)
    this.simFrameCounter = (this.simFrameCounter + 1) % 3;
    this.simDtRing[this.simFrameCounter] = dt;
    const offscreenDt = Math.min(0.16, this.simDtRing[0] + this.simDtRing[1] + this.simDtRing[2]);

    // 1. Rebuild zero-churn spatial hash once per frame in O(N)
    const hash = this.aiSpatialHash;
    if (hash) {
      hash.clear();
      for (let i = 0; i < this.aiPlayers.length; i++) {
        const a = this.aiPlayers[i];
        if (a.state === 'alive') hash.insert(a);
      }
    }

    for (let i = 0; i < this.aiPlayers.length; i++) {
      const a = this.aiPlayers[i];
      if (a.state === 'dead') {
        if (now >= a.respawnAt) {
          a.state = 'alive';
          a.aiState = isSiegeCombatMap ? 'regroup' : 'fight';
          a.regroupUntil = now + 1600;
          a.hp = a.maxHp;
          a.mp = a.maxMp;
          a.potionsLeft = a.isLeader ? 20 : 14;
          a.poisonUntil = 0;
          a.poisonVulnUntil = 0;
          a.paralyzedUntil = 0;
          a.slowUntil = 0;
          a.targetId = null;
          if (a.playerClass === 'mage' && a.level >= 31) a.shieldUntil = now + 75000;

          if (isSabuk) {
            const g = this.engine.getGuild(a.guildId);
            const isDef = a.guildId === ownerId;
            const camp = g ? getGuildRespawnPos(g, isDef) : { x: isDef ? 26 : 36, y: isDef ? 35 : 61 };
            const rp = this.findNearestWalkable(camp.x + (Math.random() - 0.5) * 6, camp.y + (Math.random() - 0.5) * 4);
            a.x = rp.x;
            a.y = rp.y;
          } else {
            const rp = this.findNearestWalkable(a.homeX + (Math.random() - 0.5) * 3, a.homeY + (Math.random() - 0.5) * 3);
            a.x = rp.x;
            a.y = rp.y;
          }
          a.lastHpW = -1;
        }
        continue;
      }

      // Poison DoT tick (绿毒)
      if (now < a.poisonUntil && now >= a.poisonNextTick) {
        a.poisonNextTick = now + 1700;
        a.hp = Math.max(1, a.hp - 16);
      }

      const preScr = this.gridToScreen(a.x, a.y);
      const isVisible = this.isScreenVisible(preScr.sx, preScr.sy);
      const shouldStepSim = isVisible || (i + this.simFrameCounter) % 3 === 0;
      const stepDt = isVisible ? dt : offscreenDt;

      if (shouldStepSim && now >= a.paralyzedUntil) {
        // Mage refreshes Magic Shield (魔法盾)
        if (a.playerClass === 'mage' && a.level >= 31 && now >= a.shieldUntil) {
          a.shieldUntil = now + 65000;
          a.castAnimUntil = now + 220;
          if (isVisible && this.activeVfxCount < vfxCap) this.spawnRingVfx(a.x, a.y, 0x74c0fc, 22);
        }

        // Taoist summons 神兽 / 骷髅 (pooled up to 12 across battle)
        if (a.playerClass === 'taoist' && isSiegeCombatMap && !a.summonId && now >= a.nextSummonAt) {
          a.nextSummonAt = now + 6500 + Math.random() * 5500;
          this.spawnAiTaoistSummon(a, now);
        }

        // Taoist heals wounded guildmates AND heals same-guild player!
        if (a.playerClass === 'taoist' && now >= a.nextHealAt) {
          a.nextHealAt = now + 3100 + Math.random() * 1400;
          let healed = false;
          if (!this.engine.isDead && this.engine.player.guildId && this.engine.player.guildId === a.guildId) {
            const pStats = this.engine.computeStats();
            if (this.engine.player.hp < pStats.maxHp * 0.82 && Math.hypot(this.px - a.x, this.py - a.y) < 7.2) {
              const healAmt = 55 + Math.round(a.sc * 2.2);
              this.engine.player.hp = Math.min(pStats.maxHp, this.engine.player.hp + healAmt);
              a.castAnimUntil = now + 260;
              this.showFloatingText(`+${healAmt} 治愈`, '#56e088', this.px, this.py, 11);
              if (this.activeVfxCount < vfxCap + 4) this.spawnRingVfx(this.px, this.py, 0x56e088, 22);
              healed = true;
            }
          }
          if (!healed && hash) {
            let bestAlly: AiPlayerEntity | null = null;
            let lowestRatio = 0.75;
            hash.query(a.x, a.y, 6.2, (ally) => {
              if (ally.state === 'dead' || ally.guildId !== a.guildId) return;
              const r = ally.hp / ally.maxHp;
              if (r < lowestRatio) {
                const dx = ally.x - a.x;
                const dy = ally.y - a.y;
                if (dx * dx + dy * dy <= 38.5) {
                  lowestRatio = r;
                  bestAlly = ally;
                }
              }
            });
            if (bestAlly) {
              const targetAlly = bestAlly as AiPlayerEntity;
              targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + 68 + Math.round(a.sc * 2.1));
              a.castAnimUntil = now + 260;
              if (isVisible && this.activeVfxCount < vfxCap) this.spawnRingVfx(targetAlly.x, targetAlly.y, 0x56e088, 20);
            }
          }
        }

        if (isSiegeCombatMap) {
          this.stepSiegeAi(a, stepDt, now, isSabuk, isPalace, isSecret, isVisible, vfxCap);
        } else {
          this.stepRoamerAi(a, stepDt, now, isVisible);
        }
      }

      // Skip visual calculations cleanly when off-screen and already hidden
      const scr = shouldStepSim ? this.gridToScreen(a.x, a.y) : preScr;
      const visNow = this.isScreenVisible(scr.sx, scr.sy);
      if (visNow !== a.lastVis) {
        a.lastVis = visNow;
        a.sprite.setVisible(visNow);
      }
      if (!visNow) {
        if (a.lastLabelVis) {
          a.lastLabelVis = false;
          a.label.setVisible(false);
        }
        if (a.lastHpVis) {
          a.lastHpVis = false;
          a.hpBg.setVisible(false);
          a.hpFill.setVisible(false);
        }
        continue;
      }

      const dPlayer = Math.hypot(a.x - this.px, a.y - this.py);
      const isSelectedAi = this.pTarget?.id === a.id || this.hoveredEntity?.id === a.id;
      const allowLabel =
        isSelectedAi ||
        a.isLeader ||
        (this.lodLevel === 0
          ? dPlayer <= 13
          : this.lodLevel === 1
          ? dPlayer < 8.5
          : Boolean(this.engine.player.guildId && a.guildId === this.engine.player.guildId) && dPlayer < 6.5);
      const showLabel = allowLabel && (isSelectedAi || a.isLeader || !this.nameplateSuppressedSet.has(a.label));
      const showHp = isSelectedAi || this.lodLevel < 2 || a.isLeader || a.hp < a.maxHp || dPlayer < 9;

      if (showLabel) {
        const rel = this.getAiRelationMeta(a);
        const banner = this.engine.getGuild(a.guildId)?.bannerText || (a.guildId === 'solo' ? '散人' : a.guildName.slice(0, 2));
        const compact = !a.isLeader && !isSelectedAi && dPlayer > 7.5;
        const desiredText = a.isLeader
          ? `★[${rel.tag}·首领·${banner}] ${a.name}`
          : compact
          ? `[${rel.tag}] ${a.name}`
          : `[${rel.tag}·${banner}] ${a.name}`;
        if (desiredText !== a.lastLabelText) {
          a.lastLabelText = desiredText;
          a.label.setText(desiredText);
        }
        if (rel.color !== a.lastLabelColor) {
          a.lastLabelColor = rel.color;
          a.label.setColor(rel.color);
        }
      }

      if (showLabel !== a.lastLabelVis) {
        a.lastLabelVis = showLabel;
        a.label.setVisible(showLabel);
      }
      if (showHp !== a.lastHpVis) {
        a.lastHpVis = showHp;
        a.hpBg.setVisible(showHp);
        a.hpFill.setVisible(showHp);
      }

      let pose: CharPose = ((i + Math.floor(now / 760)) & 1) === 0 ? 'idle' : 'idle1';
      if (now < a.hitFlashUntil) pose = 'hit';
      else if (now < a.attackAnimUntil) pose = 'attack';
      else if (now < a.castAnimUntil) pose = 'cast';
      else if (now - a.lastMovedAt < 145) {
        const f = Math.floor(a.walkPhase) % 4;
        pose = f === 0 ? 'walk0' : f === 1 ? 'walk1' : f === 2 ? 'walk2' : 'walk3';
      }

      const v2Sheet =
        pose !== 'attack' && pose !== 'cast'
          ? this.atlas?.resolvePlayerCharSheet(a.playerClass, a.armor, a.weapon) ?? null
          : null;
      if (v2Sheet) {
        const isMoving = pose.startsWith('walk');
        const spec = this.atlas.getChar4x4Frame(v2Sheet, a.dir, isMoving, a.walkPhase);
        if (v2Sheet !== a.lastTexKey || spec.frame !== a.lastFrame) {
          a.lastTexKey = v2Sheet;
          a.lastFrame = spec.frame;
          a.sprite.setTexture(v2Sheet, spec.frame);
        }
        if (spec.flipX !== Boolean(a.lastFlipX)) {
          a.lastFlipX = spec.flipX;
          a.sprite.setFlipX(spec.flipX);
        }
        if (!a.lastIsV2) {
          a.lastIsV2 = true;
          a.sprite.setOrigin(0.5, 0.89).setScale(a.isLeader ? 0.334 : 0.315);
        }
      } else {
        if (a.lastFlipX) {
          a.lastFlipX = false;
          a.sprite.setFlipX(false);
        }
        if (a.lastIsV2) {
          a.lastIsV2 = false;
          a.lastFrame = -1;
          a.sprite.setOrigin(0.5, CHAR_ORIGIN_Y).setScale(a.isLeader ? CHAR_WORLD_SCALE * 1.06 : CHAR_WORLD_SCALE);
        }
        const texKey = getCharacterTextureKey(this, a.playerClass, a.gender, a.armor, a.weapon, a.dir, pose, a.guildColor, a.helmet);
        if (texKey !== a.lastTexKey) {
          a.lastTexKey = texKey;
          a.sprite.setTexture(texKey);
        }
      }

      const tintCode = now < a.poisonUntil ? 1 : now < a.paralyzedUntil ? 2 : now < a.slowUntil ? 3 : 0;
      if (tintCode !== a.lastTint) {
        a.lastTint = tintCode;
        if (tintCode === 1) a.sprite.setTint(0x76e058);
        else if (tintCode === 2) a.sprite.setTint(0x9ea3ad);
        else if (tintCode === 3) a.sprite.setTint(0x99e9f2);
        else this.envTintForSprite(a.sprite);
      }

      const rsx = Math.round(scr.sx);
      const rsy = Math.round(scr.sy);
      const aiLabelDy = isSelectedAi ? 0 : (this.nameplateOffsetMap.get(a.label) ?? 0);
      if (rsx !== a.lastSX || rsy !== a.lastSY) {
        a.lastSX = rsx;
        a.lastSY = rsy;
        a.sprite.setPosition(rsx, rsy).setDepth(this.depthFor(a.x, a.y, a.isLeader ? 1.3 : 1));
      }
      if (showLabel) a.label.setPosition(rsx, rsy - (a.isLeader ? 64 : 59) + aiLabelDy);
      if (showHp) {
        const barInnerW = a.isLeader ? 34 : 26;
        a.hpBg.setPosition(rsx, rsy - 54);
        a.hpFill.setPosition(rsx - barInnerW / 2, rsy - 54);
      }

      if (showHp) {
        const barInnerW = a.isLeader ? 34 : 26;
        const hw = Math.round(barInnerW * Math.max(0, a.hp / a.maxHp));
        if (hw !== a.lastHpW) {
          a.lastHpW = hw;
          a.hpFill.setSize(hw, a.isLeader ? 2.5 : 2);
        }
      }
    }

    if (this.mapCfg.isSiegeMap) {
      this.pushSiegeRosterStats(now, false);
    }
  }

  private stepSiegeAi(
    a: AiPlayerEntity,
    dt: number,
    now: number,
    isSabuk: boolean,
    isPalace: boolean,
    isSecret: boolean,
    isVisible: boolean,
    vfxCap = 24
  ) {
    const siege = this.engine.siege;
    const isDef = a.guildId === siege.ownerGuildId;
    const g = this.engine.getGuild(a.guildId);
    const strat = g ? getGuildStrategy(g) : 'balanced';
    const order: SiegeOrder = siege.guildOrders[a.guildId] || (isDef ? 'defend_gate' : 'rally_camp');
    const atkRange = a.playerClass === 'warrior' ? 1.9 : 6.4;
    const slowMult = now < a.slowUntil ? 0.65 : 1.0;
    const baseSpeed = (a.playerClass === 'warrior' ? 4.45 : a.playerClass === 'mage' ? 3.85 : 4.0) * slowMult;

    // 0. Brief respawn regroup pause at guild camp
    if (a.aiState === 'regroup') {
      if (now >= a.regroupUntil) a.aiState = 'fight';
      else return;
    }

    // 1. Tactical retreat to respawn camp when critically wounded or ordered to regroup_heal
    const camp = isSabuk && g ? getGuildRespawnPos(g, isDef) : { x: a.homeX, y: a.homeY };
    if (a.aiState === 'retreat') {
      const dCamp = Math.hypot(a.x - camp.x, a.y - camp.y);
      if (dCamp < 4.5) {
        a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.45 * dt * 2.5));
        if (a.hp >= a.maxHp * 0.9) {
          a.hp = a.maxHp;
          a.potionsLeft = a.isLeader ? 20 : 14;
          if (order !== 'regroup_heal') a.aiState = 'fight';
        }
      } else {
        this.moveAiSiege(a, camp.x, camp.y, baseSpeed * 1.06, dt, isSabuk, siege.gateBroken);
      }
      return;
    }

    // 2. PREPARE phase: hold camp / defense lines, buff & summon, no premature combat
    if (siege.phase === 'prepare') {
      if (isSabuk) {
        const px = isDef ? (a.squad === 'tunnel_guard' ? 26 : a.squad === 'palace_guard' ? 36 : 36 + ((a.walkPhase % 6) - 3) * 2.2) : camp.x + ((a.walkPhase % 4) - 2) * 1.5;
        const py = isDef ? (a.squad === 'tunnel_guard' ? 31 : a.squad === 'palace_guard' ? 21 : 39) : camp.y + ((a.walkPhase % 3) - 1.5);
        if (Math.hypot(px - a.x, py - a.y) > 2.8) this.moveAiSiege(a, px, py, baseSpeed * 0.78, dt, true, siege.gateBroken);
      }
      return;
    }

    // 3. RALLY phase: attackers march into formation facing the 3 moat bridges; defenders line inner rampart
    if (siege.phase === 'rally') {
      if (isSabuk) {
        let rx = camp.x;
        let ry = camp.y;
        if (isDef) {
          rx = a.squad === 'tunnel_guard' ? 26 : a.squad === 'palace_guard' ? 36 : 36 + ((a.walkPhase % 7) - 3.5) * 2.6;
          ry = a.squad === 'tunnel_guard' ? 31 : a.squad === 'palace_guard' ? 20.5 : a.playerClass === 'warrior' ? 39.2 : 37.6;
        } else {
          rx = strat === 'frontal_assault' ? 30 + (a.walkPhase % 10) : strat === 'flank_ambush' ? 51 + (a.walkPhase % 7) : 34 + (a.walkPhase % 6);
          ry = a.playerClass === 'warrior' ? 50.2 : 52.6;
        }
        if (Math.hypot(rx - a.x, ry - a.y) > 2.2) {
          this.moveAiSiege(a, rx, ry, baseSpeed * 0.88, dt, true, siege.gateBroken);
        }
      }
      return;
    }

    // 4. Secret tunnel flank infiltration in sabuk_city (东郊密道 59,60 -> 沙城广场暗口 26,31)
    const shouldFlank =
      isSabuk &&
      !isDef &&
      a.y > 43 &&
      ((order === 'flank_secret' && (a.squad === 'flanker' || Math.floor(a.walkPhase) % 3 !== 0)) ||
        (a.squad === 'flanker' && !siege.gateBroken));
    if (shouldFlank) {
      const distTunnel = Math.hypot(a.x - 59, a.y - 60);
      if (distTunnel < 2.4) {
        const emerge = this.findNearestWalkable(26 + (Math.random() - 0.5) * 3.5, 31.5 + (Math.random() - 0.5) * 2);
        a.x = emerge.x;
        a.y = emerge.y;
        a.targetId = null;
        const scrE = this.gridToScreen(a.x, a.y);
        if (this.isScreenVisible(scrE.sx, scrE.sy) && this.activeVfxCount < vfxCap) {
          this.spawnRingVfx(a.x, a.y, 0x9775fa, 28);
        }
        if (now - this.lastFlankLogAt > 18000) {
          this.lastFlankLogAt = now;
          this.engine.addSiegeLog('flank', `【${a.guildName}】奇袭分队经秘密通道潜出沙巴克广场！`, a.guildColor);
        }
        return;
      }
      if (distTunnel < 46) {
        this.moveAiSiege(a, 59, 60, baseSpeed * 1.05, dt, true, siege.gateBroken);
        return;
      }
    }

    // 5. Staggered target acquisition using SpatialHash (every 220–360ms, O(1) bucket query!)
    let enemy: AiPlayerEntity | null = a.targetId ? this.aiById.get(a.targetId) || null : null;
    if (enemy) {
      const dx = enemy.x - a.x;
      const dy = enemy.y - a.y;
      if (
        enemy.state === 'dead' ||
        !this.areGuildsHostile(a.guildId, enemy.guildId) ||
        dx * dx + dy * dy > 130 ||
        (isSabuk && !siege.gateBroken && a.playerClass === 'warrior' && ((a.y > 42 && enemy.y < 42) || (a.y < 42 && enemy.y > 42)))
      ) {
        enemy = null;
        a.targetId = null;
      }
    }

    if (now >= a.nextThinkAt || !enemy) {
      a.nextThinkAt = now + 220 + Math.random() * 140;
      const hash = this.aiSpatialHash;
      if (hash) {
        let bestCand: AiPlayerEntity | null = null;
        let bestSq = 100; // radius 10
        hash.query(a.x, a.y, 10, (cand) => {
          if (cand.state === 'dead' || !this.areGuildsHostile(a.guildId, cand.guildId)) return;
          if (isSabuk && !siege.gateBroken && a.playerClass === 'warrior') {
            if ((a.y > 42 && cand.y < 42) || (a.y < 42 && cand.y > 42)) return;
          }
          const dx = cand.x - a.x;
          const dy = cand.y - a.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestSq) { bestSq = dSq; bestCand = cand; }
        });
        const found = bestCand as AiPlayerEntity | null;
        enemy = found;
        a.targetId = found ? found.id : null;
      }
    }

    const bestD = enemy ? Math.hypot(enemy.x - a.x, enemy.y - a.y) : 99;

    // Check hostile human player
    const distPlayer = !this.engine.isDead ? Math.hypot(this.px - a.x, this.py - a.y) : 99;
    const playerIsHostile =
      !this.engine.isDead &&
      (!this.engine.player.guildId || this.areGuildsHostile(a.guildId, this.engine.player.guildId)) &&
      distPlayer < Math.min(bestD, 7.8) &&
      !(isSabuk && !siege.gateBroken && ((a.y > 42 && this.py < 42) || (a.y < 42 && this.py > 42)));

    // 6. During gate attack, attackers right outside focus on smashing Sabuk Gate!
    if (isSabuk && !isDef && !siege.gateBroken && a.y >= 41.8) {
      const distGate = Math.hypot(a.x - 36, a.y - 43.4);
      const preferGate = order === 'assault_gate' || (distGate <= atkRange + 2.4 && bestD > 2.4);
      if (preferGate && distGate <= atkRange + 2.3) {
        if (now >= a.nextAttackAt) {
          a.nextAttackAt = now + 900 + Math.random() * 420;
          a.dir = getIsoDirection(36 - a.x, 42 - a.y);
          let dmg = a.playerClass === 'warrior' ? a.dc * 1.18 : a.playerClass === 'mage' ? a.mc * 1.05 : a.sc * 0.9;
          if (a.playerClass === 'warrior' && now >= a.nextSkillAt) {
            // Warrior 烈火剑法 smash on city gate!
            a.nextSkillAt = now + 6800 + Math.random() * 2500;
            dmg *= 1.85;
            a.attackAnimUntil = now + 260;
            if (isVisible && this.activeVfxCount < vfxCap) this.spawnFireSlashVfx(a.x, a.y, 36, 42);
          } else if (a.playerClass === 'warrior') {
            a.attackAnimUntil = now + 230;
            if (isVisible && this.activeVfxCount < vfxCap && Math.random() < 0.45) this.spawnSlashVfx(a.x, a.y, 36, 42, 0xff922b, 3);
          } else {
            a.castAnimUntil = now + 240;
            if (isVisible && this.activeVfxCount < vfxCap) {
              if (a.playerClass === 'mage') this.spawnLightningVfx(36 + (Math.random() - 0.5) * 4, 42);
              else this.spawnTalismanVfx(a.x, a.y, 36, 42);
            }
          }
          this.hitSabukGate(Math.round(dmg), this.getAiActorMeta(a));
        }
        return;
      }
    }

    // 7. Engage hostile player
    if (playerIsHostile) {
      // Mage kites away from close melee player
      if (a.playerClass === 'mage' && distPlayer < 2.6 && now >= a.castAnimUntil) {
        const awayX = a.x + (a.x - this.px) * 1.5;
        const awayY = a.y + (a.y - this.py) * 1.5;
        this.moveAiSiege(a, awayX, awayY, baseSpeed, dt, isSabuk, siege.gateBroken);
        return;
      }
      if (distPlayer <= atkRange) {
        if (now >= a.nextAttackAt) {
          a.nextAttackAt = now + 1180 + Math.random() * 450;
          a.dir = getIsoDirection(this.px - a.x, this.py - a.y);
          const kMeta = this.getAiActorMeta(a);
          const dmg = Math.round((a.playerClass === 'warrior' ? a.dc : a.playerClass === 'mage' ? a.mc : a.sc) * 0.52);
          if (a.playerClass === 'mage') {
            a.castAnimUntil = now + 240;
            if (this.activeVfxCount < 26) this.spawnLightningVfx(this.px, this.py);
            this.damagePlayer(dmg, 'magic', `[${a.guildName}] ${a.name}`, kMeta);
          } else if (a.playerClass === 'taoist') {
            a.castAnimUntil = now + 240;
            if (this.activeVfxCount < 26) this.spawnTalismanVfx(a.x, a.y, this.px, this.py);
            this.damagePlayer(dmg, 'magic', `[${a.guildName}] ${a.name}`, kMeta);
          } else {
            a.attackAnimUntil = now + 240;
            if (this.activeVfxCount < 26) this.spawnSlashVfx(a.x, a.y, this.px, this.py, 0xff922b, 3);
            this.damagePlayer(dmg, 'physical', `[${a.guildName}] ${a.name}`, kMeta);
          }
        }
        return;
      }
      this.moveAiSiege(a, this.px, this.py, baseSpeed, dt, isSabuk, siege.gateBroken);
      return;
    }

    // 8. Engage hostile AI with class-authentic 1.76 skills!
    if (enemy) {
      // Mage backline kiting if melee enemy closes in
      if (a.playerClass === 'mage' && enemy.playerClass === 'warrior' && bestD < 2.5 && now >= a.castAnimUntil && Math.random() < 0.72) {
        const awayX = a.x + (a.x - enemy.x) * 1.6;
        const awayY = a.y + (a.y - enemy.y) * 1.6;
        this.moveAiSiege(a, awayX, awayY, baseSpeed, dt, isSabuk, siege.gateBroken);
        return;
      }

      if (bestD <= atkRange) {
        if (now >= a.nextAttackAt) {
          a.nextAttackAt = now + 940 + Math.random() * 480;
          a.dir = getIsoDirection(enemy.x - a.x, enemy.y - a.y);

          if (a.playerClass === 'mage') {
            a.castAnimUntil = now + 250;
            // Count clustered enemies for 冰咆哮 (3x3 AoE + frost slow) using reused scratch array
            const cluster = this.mageClusterScratch;
            cluster.length = 0;
            if (now >= a.nextIceRoarAt && this.aiSpatialHash) {
              this.aiSpatialHash.query(enemy.x, enemy.y, 2.8, (c) => {
                if (c.state === 'alive' && this.areGuildsHostile(a.guildId, c.guildId)) {
                  const dx = c.x - enemy!.x;
                  const dy = c.y - enemy!.y;
                  if (dx * dx + dy * dy <= 7.8) cluster.push(c);
                }
              });
            }
            if (cluster.length >= 2) {
              a.nextIceRoarAt = now + 5200 + Math.random() * 3200;
              if (isVisible && this.activeVfxCount < vfxCap) this.spawnIceRoarVfx(enemy.x, enemy.y, 2.3);
              const iceDmg = Math.round(a.mc * 0.92);
              for (let k = 0; k < Math.min(4, cluster.length); k++) {
                cluster[k].slowUntil = now + 3200;
                this.damageAiPlayer(cluster[k], iceDmg, 'true_magic', a);
              }
            } else if (now >= a.nextFirewallAt && this.firewalls.length < 14) {
              a.nextFirewallAt = now + 11500 + Math.random() * 6500;
              this.createFirewall(enemy.x, enemy.y, 1.9, 'ai', a.id, a.guildId, Math.round(a.mc * 0.46), 7800);
              this.damageAiPlayer(enemy, Math.round(a.mc * 0.8), 'magic', a);
            } else {
              if (isVisible && this.activeVfxCount < vfxCap) {
                if (Math.random() < 0.62) this.spawnLightningVfx(enemy.x, enemy.y);
                else this.spawnProjectileVfx(a.x, a.y, enemy.x, enemy.y, 0xff6b2b, 4);
              }
              this.damageAiPlayer(enemy, Math.round(a.mc * 1.16), 'magic', a);
            }
          } else if (a.playerClass === 'taoist') {
            a.castAnimUntil = now + 240;
            if (now >= a.nextSkillAt && now >= enemy.poisonUntil) {
              // 施毒术: dual green DoT + red armor shred!
              a.nextSkillAt = now + 4200 + Math.random() * 2500;
              enemy.poisonUntil = now + 8500;
              enemy.poisonVulnUntil = now + 8500;
              enemy.poisonNextTick = now + 1200;
              if (isVisible && this.activeVfxCount < vfxCap) this.spawnPoisonCloudVfx(enemy.x, enemy.y);
              this.damageAiPlayer(enemy, Math.round(a.sc * 0.72), 'true', a);
            } else {
              // 灵魂火符
              if (isVisible && this.activeVfxCount < vfxCap) this.spawnTalismanVfx(a.x, a.y, enemy.x, enemy.y);
              this.damageAiPlayer(enemy, Math.round(a.sc * 1.02), 'magic', a);
            }
          } else {
            // Warrior: 烈火剑法 burst OR 半月弯刀 cleave!
            a.attackAnimUntil = now + 240;
            if (now >= a.nextSkillAt) {
              a.nextSkillAt = now + 6200 + Math.random() * 3200;
              if (Math.random() < 0.58) {
                // 烈火剑法
                if (isVisible && this.activeVfxCount < vfxCap) this.spawnFireSlashVfx(a.x, a.y, enemy.x, enemy.y);
                this.damageAiPlayer(enemy, Math.round(a.dc * 1.82), 'physical', a);
              } else {
                // 半月弯刀 cleave
                if (isVisible && this.activeVfxCount < vfxCap) this.spawnHalfMoonVfx(a.x, a.y, a.dir);
                this.damageAiPlayer(enemy, Math.round(a.dc * 1.12), 'physical', a);
                if (this.aiSpatialHash) {
                  let hits = 0;
                  this.aiSpatialHash.query(a.x, a.y, 2.2, (c) => {
                    if (hits >= 2 || c.id === enemy!.id || c.state === 'dead' || !this.areGuildsHostile(a.guildId, c.guildId)) return;
                    const dx = c.x - a.x;
                    const dy = c.y - a.y;
                    if (dx * dx + dy * dy <= 4.8) {
                      this.damageAiPlayer(c, Math.round(a.dc * 0.78), 'physical', a);
                      hits++;
                    }
                  });
                }
              }
            } else {
              if (isVisible && this.activeVfxCount < vfxCap && Math.random() < 0.3) {
                this.spawnSlashVfx(a.x, a.y, enemy.x, enemy.y, 0xff8c42, 3);
              }
              this.damageAiPlayer(enemy, Math.round(a.dc * 1.1), 'physical', a);
            }
          }
        }
        return;
      }

      this.moveAiSiege(a, enemy.x, enemy.y, baseSpeed, dt, isSabuk, siege.gateBroken);
      return;
    }

    // 9. Strategic formation objective driven by active Guild Leader Order & Squad!
    let objX = 36;
    let objY = 30;
    const spread = ((a.walkPhase * 3.1) % 10) - 5;

    if (isPalace) {
      if (order === 'defend_palace') {
        objX = 20 + spread * 1.1;
        objY = a.playerClass === 'warrior' ? 22 : 14;
      } else {
        objX = 20 + Math.sin(now * 0.00055 + a.walkPhase) * 6.5;
        objY = 18.5 + Math.cos(now * 0.00055 + a.walkPhase) * 4.5;
      }
    } else if (isSecret) {
      // Skirmish across central ambush hall (22,24) -> north (22,10) / east (39,24)
      if (isDef) {
        objX = 23 + spread * 0.9;
        objY = 20 + Math.cos(a.walkPhase) * 4;
      } else {
        objX = a.walkPhase % 2 < 1 ? 22 : 34;
        objY = a.walkPhase % 2 < 1 ? 14 : 24;
      }
    } else if (isSabuk) {
      switch (order) {
        case 'rally_camp':
          objX = camp.x + spread * 0.9;
          objY = camp.y;
          break;
        case 'regroup_heal':
          objX = camp.x + spread * 0.7;
          objY = camp.y;
          break;
        case 'defend_gate':
          if (a.squad === 'tunnel_guard') {
            objX = 26 + spread * 0.7;
            objY = 31.5;
          } else if (a.squad === 'palace_guard') {
            objX = 36 + spread * 0.9;
            objY = 21;
          } else {
            objX = 36 + spread * 1.5;
            objY = a.playerClass === 'warrior' ? 39.4 : 37.2;
          }
          break;
        case 'guard_tunnel':
          objX = a.squad === 'palace_guard' ? 36 + spread : 26.5 + spread * 0.9;
          objY = a.squad === 'palace_guard' ? 22 : 31;
          break;
        case 'defend_palace':
          objX = 36 + spread * 1.2;
          objY = a.playerClass === 'warrior' ? 22.5 : 19.8;
          break;
        case 'assault_gate':
          objX = 36 + spread * 1.1;
          objY = siege.gateBroken ? 29 : 43.8;
          break;
        case 'flank_secret':
          if (a.y < 41.5) {
            objX = 35 + spread * 1.1;
            objY = siege.phase === 'palace' ? 19.5 : 27;
          } else {
            objX = 59;
            objY = 60;
          }
          break;
        case 'contest_plaza':
          objX = 36 + spread * 1.6;
          objY = a.playerClass === 'warrior' ? 29 : 31.5;
          break;
        case 'storm_palace':
          objX = 36 + spread * 0.9;
          objY = 19.4;
          break;
      }
    }

    if (Math.hypot(objX - a.x, objY - a.y) > 2.2) {
      this.moveAiSiege(a, objX, objY, baseSpeed * 0.96, dt, isSabuk, siege.gateBroken);
    }
  }

  private moveAiSiege(
    a: AiPlayerEntity,
    tx: number,
    ty: number,
    speed: number,
    dt: number,
    isSabuk: boolean,
    gateBroken: boolean
  ) {
    let wx = tx;
    let wy = ty;
    if (isSabuk) {
      const wp = getSabukNavWaypoint(a.x, a.y, tx, ty, gateBroken);
      wx = wp.wx;
      wy = wp.wy;
    }
    // Mild soft crowd separation using spatial hash so armies fan out smoothly on bridges & plaza
    let sepX = 0;
    let sepY = 0;
    if (this.aiSpatialHash) {
      let neighbors = 0;
      this.aiSpatialHash.query(a.x, a.y, 1.0, (other) => {
        if (other.id === a.id || other.state === 'dead' || neighbors >= 4) return;
        const dx = a.x - other.x;
        const dy = a.y - other.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.0001 && dSq < 0.52) {
          const inv = 1 / Math.sqrt(dSq);
          sepX += dx * inv * (0.72 - Math.sqrt(dSq));
          sepY += dy * inv * (0.72 - Math.sqrt(dSq));
          neighbors++;
        }
      });
    }
    this.moveAiDirect(a, wx + sepX * 1.4, wy + sepY * 1.4, speed, dt);
  }

  private stepRoamerAi(a: AiPlayerEntity, dt: number, now: number, isVisible: boolean) {
    if (!this.mapCfg.isTown) {
      // Pick up own / expired-protection loot nearby and circulate valuable gear into live AI market!
      let targetLoot: LootEntity | null = null;
      let bestLootD = 4.2;
      for (const l of this.loots) {
        if (!l.item) continue;
        const canAiPick = !l.protectedUntil || now >= l.protectedUntil || l.ownerId === a.id;
        if (!canAiPick) continue;
        const d = Math.hypot(l.x - a.x, l.y - a.y);
        if (d < bestLootD) {
          bestLootD = d;
          targetLoot = l;
        }
      }
      if (targetLoot && targetLoot.item) {
        if (bestLootD <= 1.25) {
          const picked = targetLoot.item;
          const icfg = ITEMS[picked.configId];
          const li = this.loots.indexOf(targetLoot);
          if (li >= 0) this.loots.splice(li, 1);
          targetLoot.sprite.destroy();
          targetLoot.label.destroy();
          targetLoot.beam?.destroy();
          if (icfg && (isEquipmentCategory(icfg.category) || icfg.category === 'book' || icfg.category === 'special')) {
            this.engine.recordSceneAiLootToMarket(a.name, picked);
          }
          return;
        }
        this.moveAiDirect(a, targetLoot.x, targetLoot.y, 3.1, dt);
        return;
      }

      let targetM: MonsterEntity | null = null;
      let bd = 8.5;
      for (const m of this.monsters) {
        if (m.state === 'dead') continue;
        const d = Math.hypot(m.x - a.x, m.y - a.y);
        if (d < bd) { bd = d; targetM = m; }
      }
      if (targetM) {
        const range = a.playerClass === 'warrior' ? 1.8 : 5.6;
        if (bd <= range) {
          if (now >= a.nextAttackAt) {
            a.nextAttackAt = now + 1150;
            a.dir = getIsoDirection(targetM.x - a.x, targetM.y - a.y);
            a.attackAnimUntil = now + 220;
            if (isVisible && a.playerClass === 'mage' && this.activeVfxCount < 18) {
              this.spawnProjectileVfx(a.x, a.y, targetM.x, targetM.y, 0xff6b2b, 4);
            }
            this.damageMonster(targetM, a.playerClass === 'warrior' ? a.dc * 0.65 : a.mc * 0.65, a.playerClass === 'warrior' ? 'physical' : 'magic', a.id, 'ai');
          }
          return;
        }
        this.moveAiDirect(a, targetM.x, targetM.y, 3.3, dt);
        return;
      }
    }

    if (now >= a.nextThinkAt) {
      a.nextThinkAt = now + 2600 + Math.random() * 4000;
      const dest = this.findNearestWalkable(a.homeX + (Math.random() - 0.5) * 9, a.homeY + (Math.random() - 0.5) * 9);
      a.path = [dest];
    }
    if (a.path.length > 0) {
      const nxt = a.path[0];
      if (Math.hypot(nxt.x - a.x, nxt.y - a.y) < 0.4) a.path.shift();
      else this.moveAiDirect(a, nxt.x, nxt.y, 2.4, dt);
    }
  }

  private moveAiDirect(a: AiPlayerEntity, tx: number, ty: number, speed: number, dt: number) {
    const dx = tx - a.x;
    const dy = ty - a.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.1) return;
    const now = Date.now();
    const prevX = a.x;
    const prevY = a.y;
    const step = Math.min(d, speed * dt);
    const nx = a.x + (dx / d) * step;
    const ny = a.y + (dy / d) * step;
    const rx = Math.round(nx);
    const ry = Math.round(ny);
    a.headingRad = this.turnHeadingRad(a.headingRad, dx, dy, 13, dt);
    a.dir = getIsoDirection(Math.cos(a.headingRad), Math.sin(a.headingRad));
    if (rx >= 2 && ry >= 2 && rx < this.mapData.width - 2 && ry < this.mapData.height - 2 && !this.mapData.solid[ry * this.mapData.width + rx]) {
      a.x = nx; a.y = ny;
    } else {
      const sx = Math.round(a.x + Math.sign(dx) * step * 2);
      const sy = Math.round(a.y + Math.sign(dy) * step * 2);
      if (sx >= 2 && sx < this.mapData.width - 2 && !this.mapData.solid[Math.round(a.y) * this.mapData.width + sx]) {
        a.x += Math.sign(dx) * step * 0.72;
      } else if (sy >= 2 && sy < this.mapData.height - 2 && !this.mapData.solid[sy * this.mapData.width + Math.round(a.x)]) {
        a.y += Math.sign(dy) * step * 0.72;
      }
    }
    const moved = Math.hypot(a.x - prevX, a.y - prevY);
    if (moved > 0.003) {
      a.lastMovedAt = now;
      a.walkPhase += moved * 2.15;
    }
  }

  private updateGuards(now: number) {
    for (const n of this.npcs) {
      if (n.def.role !== 'guard' || now < n.nextGuardStrikeAt) continue;
      if (!this.engine.isDead && this.engine.player.pkPoints >= 200 && Math.hypot(this.px - n.def.x, this.py - n.def.y) <= 4.5) {
        n.nextGuardStrikeAt = now + 900;
        this.spawnSlashVfx(n.def.x, n.def.y, this.px, this.py, 0xff3b30, 6);
        this.damagePlayer(180, 'physical', '大刀卫士');
        continue;
      }
      for (const m of this.monsters) {
        if (m.state !== 'dead' && Math.hypot(m.x - n.def.x, m.y - n.def.y) <= 4.5) {
          n.nextGuardStrikeAt = now + 900;
          this.spawnSlashVfx(n.def.x, n.def.y, m.x, m.y, 0xffe066, 5);
          this.damageMonster(m, 9999, 'true', n.def.id, 'ai');
          break;
        }
      }
    }
  }

  private updateFirewalls(time: number, now: number) {
    const fwInterval = this.lodLevel === 2 ? 180 : this.lodLevel === 1 ? 115 : 75;
    for (let i = this.firewalls.length - 1; i >= 0; i--) {
      const f = this.firewalls[i];
      if (now >= f.expiresAt) {
        this.returnFirewallGfx(f.gfx);
        this.firewalls.splice(i, 1);
        continue;
      }

      // Cull off-screen Firewall redraws and throttle flame animation (~13Hz/9Hz/5.5Hz by LOD) without affecting 900ms damage tick
      const vis = this.isScreenVisible(f.centerSx, f.centerSy, 140);
      if (vis !== f.lastVis) {
        f.lastVis = vis;
        f.gfx.setVisible(vis);
      }
      if (vis && now >= f.nextVisualAt) {
        f.nextVisualAt = now + fwInterval;
        f.gfx.clear();
        const pts = f.pts;
        for (let k = 0; k < pts.length; k++) {
          const p = pts[k];
          const wave = Math.sin(time * 0.017 + k * 1.9 + i);
          const sway = Math.cos(time * 0.014 + k * 2.3) * 3;
          const fh = (k < 5 ? 24 : 17) + wave * 7;
          f.gfx.fillStyle(0xb0280a, 0.36);
          f.gfx.fillEllipse(p.sx, p.sy + 3, 28, 13);
          f.gfx.fillStyle(0xd9380f, 0.8);
          f.gfx.fillTriangle(p.sx + sway, p.sy - fh, p.sx - 12, p.sy + 4, p.sx + 12, p.sy + 4);
          f.gfx.fillStyle(0xe8590c, 0.72);
          f.gfx.fillTriangle(p.sx - 6 - sway * 0.5, p.sy - fh * 0.72, p.sx - 13, p.sy + 4, p.sx - 1, p.sy + 4);
          f.gfx.fillTriangle(p.sx + 6 + sway * 0.5, p.sy - fh * 0.68, p.sx + 1, p.sy + 4, p.sx + 13, p.sy + 4);
          f.gfx.fillStyle(0xffa94d, 0.92);
          f.gfx.fillTriangle(p.sx + sway * 0.5, p.sy - fh * 0.66, p.sx - 6, p.sy + 3, p.sx + 6, p.sy + 3);
          f.gfx.fillStyle(0xfff3bf, 0.94);
          f.gfx.fillTriangle(p.sx, p.sy - fh * 0.34, p.sx - 3, p.sy + 2, p.sx + 3, p.sy + 2);
          const sparkY = p.sy - fh - ((time * 0.04 + k * 9) % 16);
          f.gfx.fillStyle(0xffe066, 0.85);
          f.gfx.fillRect(p.sx + sway * 1.4, sparkY, 2, 2);
        }
      }

      if (now >= f.nextTickAt) {
        f.nextTickAt = now + 900;
        const rSq = f.radius * f.radius;
        for (const m of this.monsters) {
          if (m.state !== 'dead') {
            const dx = m.x - f.x;
            const dy = m.y - f.y;
            if (dx * dx + dy * dy <= rSq) {
              this.damageMonster(m, f.dmg, 'magic', f.ownerId, f.ownerKind === 'player' ? 'player' : 'ai');
            }
          }
        }
        const ownerAi = f.ownerKind === 'ai' ? this.aiById.get(f.ownerId) : undefined;
        const visitAi = (a: AiPlayerEntity) => {
          if (a.state !== 'alive') return;
          const dx = a.x - f.x;
          const dy = a.y - f.y;
          if (dx * dx + dy * dy > rSq) return;
          if (f.ownerKind === 'player' && this.canPlayerAttackAi(a)) {
            this.damageAiPlayer(a, f.dmg, 'magic', 'player');
          } else if (f.ownerKind === 'ai' && f.ownerGuildId && this.areGuildsHostile(f.ownerGuildId, a.guildId)) {
            if (ownerAi) this.damageAiPlayer(a, Math.round(f.dmg * 0.72), 'magic', ownerAi);
            else a.hp = Math.max(1, a.hp - Math.round(f.dmg * 0.65));
          }
        };
        if (this.aiSpatialHash) this.aiSpatialHash.query(f.x, f.y, f.radius + 0.5, visitAi);
        else this.aiPlayers.forEach(visitAi);
      }
    }
  }

  private updatePassiveRegen(now: number) {
    if (now - this.lastRegenAt < 2400) return;
    this.lastRegenAt = now;
    if (this.engine.isDead) return;
    const st = this.engine.computeStats();
    const rate = this.engine.inSafeZone ? 0.08 : 0.025;
    if (this.engine.player.hp < st.maxHp) {
      this.engine.player.hp = Math.min(st.maxHp, this.engine.player.hp + Math.max(2, Math.round(st.maxHp * rate)));
    }
    if (this.engine.player.mp < st.maxMp) {
      this.engine.player.mp = Math.min(st.maxMp, this.engine.player.mp + Math.max(3, Math.round(st.maxMp * rate * 1.2)));
    }
    this.engine.syncPlayerInGuildAndParty();
    this.engine.emit();
  }

  private findNearestAliveMonsterForQuest(monsterId: string): MonsterEntity | null {
    let best: MonsterEntity | null = null;
    let bestD = Infinity;
    for (const m of this.monsters) {
      if (m.state === 'dead' || m.cfg.id !== monsterId) continue;
      const d = Math.hypot(m.x - this.px, m.y - this.py);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  private updateQuestTargetHintVisual(time: number, now: number) {
    if (now - this.lastQuestHintAt < 110) return;
    this.lastQuestHintAt = now;
    this.questTargetRingGfx.clear();

    const hintBase = resolveQuestHint(this.engine.player, this.mapCfg, null);
    if (!hintBase) {
      this.engine.liveQuestMonsterPos = null;
      return;
    }

    let gx = hintBase.x;
    let gy = hintBase.y;
    if (hintBase.targetKind === 'monster') {
      const nearest = this.findNearestAliveMonsterForQuest(hintBase.targetId);
      if (nearest) {
        gx = nearest.x;
        gy = nearest.y;
        this.engine.liveQuestMonsterPos = { monsterId: hintBase.targetId, x: nearest.x, y: nearest.y };
      } else {
        this.engine.liveQuestMonsterPos = null;
        return;
      }
    } else {
      this.engine.liveQuestMonsterPos = null;
    }

    const { sx, sy } = this.gridToScreen(gx, gy);
    const pulse = 0.44 + Math.sin(time * 0.0055) * 0.22;
    const rx = 20;
    const ry = 10;
    const col = hintBase.readyToClaim ? 0x56e088 : 0xf2c14e;
    this.questTargetRingGfx.lineStyle(1.75, col, pulse);
    this.questTargetRingGfx.beginPath();
    this.questTargetRingGfx.moveTo(sx, sy - ry);
    this.questTargetRingGfx.lineTo(sx + rx, sy);
    this.questTargetRingGfx.lineTo(sx, sy + ry);
    this.questTargetRingGfx.lineTo(sx - rx, sy);
    this.questTargetRingGfx.closePath();
    this.questTargetRingGfx.strokePath();

    this.questTargetRingGfx.lineStyle(1, col, pulse * 0.45);
    this.questTargetRingGfx.beginPath();
    this.questTargetRingGfx.moveTo(sx, sy - (ry + 5));
    this.questTargetRingGfx.lineTo(sx + (rx + 7), sy);
    this.questTargetRingGfx.lineTo(sx, sy + (ry + 5));
    this.questTargetRingGfx.lineTo(sx - (rx + 7), sy);
    this.questTargetRingGfx.closePath();
    this.questTargetRingGfx.strokePath();
  }

  private drawIsoDiamond(gfx: Phaser.GameObjects.Graphics, sx: number, sy: number, rx: number, ry: number, color: number, alpha: number, lineW = 2) {
    gfx.lineStyle(lineW, color, alpha);
    gfx.beginPath();
    gfx.moveTo(sx, sy - ry);
    gfx.lineTo(sx + rx, sy);
    gfx.lineTo(sx, sy + ry);
    gfx.lineTo(sx - rx, sy);
    gfx.closePath();
    gfx.strokePath();
  }

  private updateHoverAndTargetVisuals(time: number, _now: number) {
    this.targetRingGfx.clear();
    if (this.pTarget) {
      const pulse = 0.72 + Math.sin(time * 0.008) * 0.22;
      if (this.pTarget.kind === 'npc') {
        const n = this.npcs.find((x) => x.def.id === this.pTarget!.id);
        if (n) {
          const { sx, sy } = this.gridToScreen(n.def.x, n.def.y);
          this.drawIsoDiamond(this.targetRingGfx, sx, sy + 2, 22, 11, 0xf2c14e, pulse, 2.2);
        }
      } else if (this.pTarget.kind === 'monster') {
        const m = this.monsters.find((x) => x.id === this.pTarget!.id && x.state !== 'dead');
        if (m) {
          const { sx, sy } = this.gridToScreen(m.x, m.y);
          const sc = Math.max(0.95, m.cfg.scale);
          this.drawIsoDiamond(this.targetRingGfx, sx, sy + 2, 20 * sc, 10 * sc, 0xff5a52, pulse, 2.2);
        }
      } else if (this.pTarget.kind === 'ai') {
        const a = this.aiById.get(this.pTarget.id);
        if (a && a.state === 'alive') {
          const { sx, sy } = this.gridToScreen(a.x, a.y);
          const col = this.canPlayerAttackAi(a) ? 0xff5a52 : 0x56e088;
          this.drawIsoDiamond(this.targetRingGfx, sx, sy + 2, 20, 10, col, pulse, 2.2);
        }
      } else if (this.pTarget.kind === 'gate' && !this.engine.siege.gateBroken) {
        const { sx, sy } = this.gridToScreen(36, 43.2);
        this.drawIsoDiamond(this.targetRingGfx, sx, sy + 4, 48, 22, 0xff9f43, pulse, 2.5);
      } else if (this.pTarget.kind === 'loot') {
        const l = this.loots.find((x) => x.id === this.pTarget!.id);
        if (l) {
          const { sx, sy } = this.gridToScreen(l.x, l.y);
          this.drawIsoDiamond(this.targetRingGfx, sx, sy + 2, 14, 7, 0xfde047, pulse, 2);
        }
      }
    }

    this.hoverRingGfx.clear();
    if (!this.hoveredEntity || this.engine.activeNpc || this.engine.isDead) {
      this.hoverCueText.setVisible(false);
      return;
    }

    let cueLabel = '';
    let cueColor = '#fff3d1';
    let ringColor = 0xf2c14e;
    let hx = 0;
    let hy = 0;
    let rx = 18;
    let ry = 9;
    let cueOffsetY = 66;
    let valid = false;

    if (this.hoveredEntity.kind === 'npc') {
      const n = this.npcs.find((x) => x.def.id === this.hoveredEntity!.id);
      if (n) {
        const scr = this.gridToScreen(n.def.x, n.def.y);
        hx = scr.sx;
        hy = scr.sy;
        cueLabel = `[对话] ${n.def.name}`;
        cueColor = '#ffe066';
        ringColor = 0xffe066;
        cueOffsetY = 78;
        valid = true;
      }
    } else if (this.hoveredEntity.kind === 'monster') {
      const m = this.monsters.find((x) => x.id === this.hoveredEntity!.id && x.state !== 'dead');
      if (m) {
        const scr = this.gridToScreen(m.x, m.y);
        hx = scr.sx;
        hy = scr.sy;
        const sc = Math.max(0.95, m.cfg.scale);
        rx = 18 * sc;
        ry = 9 * sc;
        cueLabel = `[攻击] ${m.cfg.name}`;
        cueColor = '#ff8a7a';
        ringColor = 0xff6b57;
        cueOffsetY = Math.round(52 * m.cfg.scale) + 18;
        valid = true;
      }
    } else if (this.hoveredEntity.kind === 'ai') {
      const a = this.aiById.get(this.hoveredEntity.id);
      if (a && a.state === 'alive') {
        const scr = this.gridToScreen(a.x, a.y);
        hx = scr.sx;
        hy = scr.sy;
        const hostile = this.canPlayerAttackAi(a);
        cueLabel = hostile ? `[攻击] ${a.name}` : `[选中] ${a.name}`;
        cueColor = hostile ? '#ff8a7a' : '#7ce8a8';
        ringColor = hostile ? 0xff5a52 : 0x56e088;
        cueOffsetY = a.isLeader ? 72 : 66;
        valid = true;
      }
    } else if (this.hoveredEntity.kind === 'gate' && !this.engine.siege.gateBroken) {
      const scr = this.gridToScreen(36, 43.2);
      hx = scr.sx;
      hy = scr.sy;
      rx = 44;
      ry = 20;
      cueLabel = '[攻城] 沙巴克城门';
      cueColor = '#ffb04f';
      ringColor = 0xff9f43;
      cueOffsetY = 112;
      valid = true;
    } else if (this.hoveredEntity.kind === 'loot') {
      const l = this.loots.find((x) => x.id === this.hoveredEntity!.id);
      if (l) {
        const scr = this.gridToScreen(l.x, l.y);
        hx = scr.sx;
        hy = scr.sy;
        rx = 13;
        ry = 6.5;
        cueLabel = `[拾取] ${l.baseLabel}`;
        cueColor = '#fde047';
        ringColor = 0xfacc15;
        cueOffsetY = 30;
        valid = true;
      }
    }

    if (!valid) {
      this.hoverCueText.setVisible(false);
      return;
    }
    this.drawIsoDiamond(this.hoverRingGfx, hx, hy + 2, rx, ry, ringColor, 0.85, 1.75);
    this.hoverCueText.setText(cueLabel).setColor(cueColor).setPosition(hx, hy - cueOffsetY).setVisible(true);
  }

  private layoutWorldNameplates(now: number) {
    if (now - this.lastNameplateLayoutAt < 85) return;
    this.lastNameplateLayoutAt = now;

    this.nameplateOffsetMap = new WeakMap<Phaser.GameObjects.Text, number>();
    this.nameplateSuppressedSet = new WeakSet<Phaser.GameObjects.Text>();

    interface PlateCandidate {
      lbl: Phaser.GameObjects.Text;
      baseX: number;
      baseY: number;
      priority: number;
      dist: number;
      protect: boolean;
    }

    const candidates: PlateCandidate[] = [];
    const hint = resolveQuestHint(this.engine.player, this.mapCfg, this.engine.liveQuestMonsterPos);

    // 1. Self always wins (priority 1000)
    if (this.playerLabel.visible) {
      candidates.push({
        lbl: this.playerLabel,
        baseX: this.playerLabel.x,
        baseY: this.playerLabel.y,
        priority: 1000,
        dist: 0,
        protect: true,
      });
    }
    if (this.playerGuildLabel.visible) {
      candidates.push({
        lbl: this.playerGuildLabel,
        baseX: this.playerGuildLabel.x,
        baseY: this.playerGuildLabel.y,
        priority: 995,
        dist: 0,
        protect: true,
      });
    }
    if (this.playerStallSign.visible) {
      candidates.push({
        lbl: this.playerStallSign,
        baseX: this.playerStallSign.x,
        baseY: this.playerStallSign.y,
        priority: 990,
        dist: 0,
        protect: true,
      });
    }

    // 2. NPCs: compact distant titles & prioritize Quest / Important NPCs
    for (const n of this.npcs) {
      const scr = this.gridToScreen(n.def.x, n.def.y);
      if (!this.isScreenVisible(scr.sx, scr.sy, 110)) {
        n.label.setVisible(false);
        continue;
      }
      const d = Math.hypot(n.def.x - this.px, n.def.y - this.py);
      const isSelected = (this.pTarget?.kind === 'npc' && this.pTarget.id === n.def.id) || (this.hoveredEntity?.kind === 'npc' && this.hoveredEntity.id === n.def.id);
      const isQuestNpc = Boolean(hint && hint.targetKind === 'npc' && hint.targetId === n.def.id);
      const isImportant = isQuestNpc || n.def.role === 'king' || n.def.role === 'sabuk_lord' || n.def.role === 'veteran';
      const wantCompact = d > 8.5 && !isSelected && !isQuestNpc;
      if (wantCompact !== n.isCompactLabel) {
        n.isCompactLabel = wantCompact;
        n.label.setText(wantCompact ? n.compactName : n.fullName);
      }
      const prio = isSelected ? 930 : isQuestNpc ? 870 : isImportant ? 790 : 740;
      candidates.push({
        lbl: n.label,
        baseX: scr.sx,
        baseY: scr.sy - 54,
        priority: prio,
        dist: d,
        protect: true,
      });
    }

    // 3. Sabuk Gate
    if (this.sabukGateLabel && this.mapCfg.id === 'sabuk_city') {
      const scr = this.gridToScreen(36, 42);
      if (this.isScreenVisible(scr.sx, scr.sy, 140)) {
        const isSel = this.pTarget?.kind === 'gate' || this.hoveredEntity?.kind === 'gate';
        candidates.push({
          lbl: this.sabukGateLabel,
          baseX: scr.sx,
          baseY: scr.sy - 118,
          priority: isSel ? 925 : 845,
          dist: Math.hypot(36 - this.px, 42 - this.py),
          protect: true,
        });
      }
    }

    // 4. Monsters
    for (const m of this.monsters) {
      if (m.state === 'dead' || !m.sprite.visible) continue;
      const scr = this.gridToScreen(m.x, m.y);
      const d = Math.hypot(m.x - this.px, m.y - this.py);
      const isSel = this.pTarget?.id === m.id || this.hoveredEntity?.id === m.id;
      const isQuestMon = Boolean(hint && hint.targetKind === 'monster' && hint.targetId === m.cfg.id);
      if (!isSel && m.cfg.tier === 'normal' && m.hp >= m.maxHp && d > 8.5 && !isQuestMon) continue;
      const prio = isSel ? 930 : m.cfg.tier === 'boss' ? 855 : isQuestMon ? 760 : m.cfg.tier === 'elite' ? 650 : m.hp < m.maxHp ? 510 : 410;
      candidates.push({
        lbl: m.nameText,
        baseX: scr.sx,
        baseY: scr.sy - 46 * m.cfg.scale,
        priority: prio,
        dist: d,
        protect: isSel || m.cfg.tier === 'boss',
      });
    }

    // 5. AI Players
    for (const a of this.aiPlayers) {
      if (a.state === 'dead' || !a.lastVis || !a.lastLabelVis) continue;
      const d = Math.hypot(a.x - this.px, a.y - this.py);
      const isSel = this.pTarget?.id === a.id || this.hoveredEntity?.id === a.id;
      const scr = this.gridToScreen(a.x, a.y);
      const isAlly = Boolean(this.engine.player.guildId && a.guildId === this.engine.player.guildId);
      const prio = isSel ? 930 : a.isLeader ? 660 : d < 5.5 ? 480 : isAlly ? 430 : 280;
      candidates.push({
        lbl: a.label,
        baseX: Math.round(scr.sx),
        baseY: Math.round(scr.sy) - (a.isLeader ? 55 : 50),
        priority: prio,
        dist: d,
        protect: isSel || a.isLeader,
      });
    }

    // 6. Loots
    for (const l of this.loots) {
      if (!l.label.visible) continue;
      const scr = this.gridToScreen(l.x, l.y);
      if (!this.isScreenVisible(scr.sx, scr.sy, 80)) continue;
      const isSel = (this.pTarget?.kind === 'loot' && this.pTarget.id === l.id) || (this.hoveredEntity?.kind === 'loot' && this.hoveredEntity.id === l.id);
      candidates.push({
        lbl: l.label,
        baseX: scr.sx,
        baseY: scr.sy - 14,
        priority: isSel ? 915 : l.rare ? 540 : 240,
        dist: Math.hypot(l.x - this.px, l.y - this.py),
        protect: isSel || l.rare,
      });
    }

    candidates.sort((a, b) => (b.priority !== a.priority ? b.priority - a.priority : a.dist - b.dist));

    const placed: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const overlaps = (x1: number, y1: number, x2: number, y2: number) => {
      for (const r of placed) {
        if (x1 < r.x2 && x2 > r.x1 && y1 < r.y2 && y2 > r.y1) return true;
      }
      return false;
    };

    for (const c of candidates) {
      const w = Math.min(184, Math.max(38, c.lbl.width || 72));
      const h = Math.max(13, c.lbl.height || 15);
      const x1 = c.baseX - w * 0.5 - 3;
      const x2 = c.baseX + w * 0.5 + 3;

      if (c.priority >= 900) {
        placed.push({ x1, y1: c.baseY - h - 2, x2, y2: c.baseY + 2 });
        c.lbl.setVisible(true);
        continue;
      }

      const offsets = c.protect ? [0, -15, 15, -30] : [0, -14];
      let chosenDy: number | null = null;
      for (const dy of offsets) {
        const y1 = c.baseY + dy - h - 2;
        const y2 = c.baseY + dy + 2;
        if (!overlaps(x1, y1, x2, y2)) {
          chosenDy = dy;
          placed.push({ x1, y1, x2, y2 });
          break;
        }
      }

      if (chosenDy === null) {
        if (c.protect) {
          chosenDy = -16;
          placed.push({ x1, y1: c.baseY + chosenDy - h - 2, x2, y2: c.baseY + chosenDy + 2 });
          this.nameplateOffsetMap.set(c.lbl, chosenDy);
          c.lbl.setPosition(c.baseX, c.baseY + chosenDy).setVisible(true);
        } else {
          this.nameplateSuppressedSet.add(c.lbl);
          c.lbl.setVisible(false);
        }
      } else {
        this.nameplateOffsetMap.set(c.lbl, chosenDy);
        c.lbl.setPosition(c.baseX, c.baseY + chosenDy).setVisible(true);
      }
    }
  }

  private updateMinimapAndPerf(now: number) {
    if (now - this.lastMinimapAt < 500) return;
    this.lastMinimapAt = now;
    const hint = resolveQuestHint(this.engine.player, this.mapCfg, this.engine.liveQuestMonsterPos);
    const targetMonster =
      hint && hint.targetKind === 'monster' ? this.findNearestAliveMonsterForQuest(hint.targetId) : null;

    const list: MinimapEntity[] = [];
    for (const pt of this.portals) {
      list.push({
        x: pt.def.x,
        y: pt.def.y,
        kind: 'portal',
        isQuestTarget: hint?.targetKind === 'portal' && hint.targetId === pt.def.id,
      });
    }
    for (const n of this.npcs) {
      list.push({
        x: n.def.x,
        y: n.def.y,
        kind: 'npc',
        isQuestTarget: hint?.targetKind === 'npc' && hint.targetId === n.def.id,
      });
    }
    if (this.mapCfg.id === 'sabuk_city' && !this.engine.siege.gateBroken) {
      list.push({ x: 36, y: 42, kind: 'gate' });
    }
    let monsterCount = 0;
    for (const m of this.monsters) {
      if (m.state === 'dead') continue;
      monsterCount++;
      list.push({
        x: m.x,
        y: m.y,
        kind: m.cfg.tier === 'boss' || m.cfg.tier === 'elite' ? 'boss' : 'monster',
        isQuestTarget: Boolean(targetMonster && targetMonster.id === m.id),
      });
    }
    let aiCount = 0;
    const playerGuildId = this.engine.player.guildId;
    const siegeBattle = this.engine.siege.active && this.mapCfg.isSiegeMap;
    for (const a of this.aiPlayers) {
      if (a.state === 'dead') continue;
      aiCount++;
      const isAlly = Boolean(playerGuildId && a.guildId === playerGuildId);
      const kind = isAlly ? 'ai_ally' : siegeBattle ? 'ai_enemy' : 'ai_neutral';
      list.push({ x: a.x, y: a.y, kind });
    }
    if (this.playerSummon) list.push({ x: this.playerSummon.x, y: this.playerSummon.y, kind: 'summon' });
    this.engine.minimapEntities = list;
    this.engine.perf = {
      fps: Math.round(this.fpsSmooth),
      monsterCount,
      aiCount,
      lootCount: this.loots.length,
      vfxCount: this.activeVfxCount + (this.vfxSys?.activeCount ?? 0),
    };
    this.engine.emit();
  }

  private updatePalaceOccupancy(now: number) {
    if (!this.engine.siege.active || now - this.lastPalaceCheckAt < 1000) return;
    const dtSec = this.lastPalaceCheckAt > 0 ? Math.min(2.5, (now - this.lastPalaceCheckAt) / 1000) : 1.0;
    this.lastPalaceCheckAt = now;

    if (this.mapCfg.id === 'sabuk_palace') {
      const counts: Record<string, number> = {};
      const playerInPalace = !this.engine.isDead && Boolean(this.engine.player.guildId);
      if (playerInPalace && this.engine.player.guildId) {
        counts[this.engine.player.guildId] = (counts[this.engine.player.guildId] || 0) + 1;
      }
      for (const a of this.aiPlayers) {
        if (a.state === 'alive') {
          counts[a.guildId] = (counts[a.guildId] || 0) + 1;
        }
      }
      this.engine.setPalaceOccupancy(counts, dtSec, playerInPalace);
    } else if (this.mapCfg.id === 'sabuk_city') {
      // Genuine live count around the Sabuk Palace entrance & steps (includes flankers who came via secret tunnel!)
      const nearPalace: Record<string, number> = {};
      const playerAtPalace =
        !this.engine.isDead &&
        Boolean(this.engine.player.guildId) &&
        this.py <= 24.5 &&
        this.px >= 27 &&
        this.px <= 45;
      if (playerAtPalace && this.engine.player.guildId) {
        nearPalace[this.engine.player.guildId] = (nearPalace[this.engine.player.guildId] || 0) + 1;
      }
      for (const a of this.aiPlayers) {
        if (a.state === 'alive' && a.y <= 25 && a.x >= 26 && a.x <= 46) {
          nearPalace[a.guildId] = (nearPalace[a.guildId] || 0) + 1;
        }
      }
      if (Object.keys(nearPalace).length > 0) {
        this.engine.setPalaceOccupancy(nearPalace, dtSec, playerAtPalace);
      }
    }
  }
}
