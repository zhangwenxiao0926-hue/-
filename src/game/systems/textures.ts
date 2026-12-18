import Phaser from 'phaser';
import { ArmorVisual, Gender, MonsterArchetype, MonsterConfig, NpcRole, PlayerClass, WeaponVisual } from '../types';
import { TileKind } from '../config/maps';
import {
  CHAR_ORIGIN_Y,
  CHAR_WORLD_SCALE,
  CharPose,
  HelmetVisual,
  renderHumanCharacterCanvas,
} from './characterAssets';
import {
  MONSTER_BASE_WORLD_SCALE,
  MONSTER_ORIGIN_Y,
  MonsterPose,
  NpcPose,
  renderMonsterCanvas,
  renderNpcCanvas,
} from './entityAssets';

export {
  CHAR_ORIGIN_Y,
  CHAR_WORLD_SCALE,
  MONSTER_BASE_WORLD_SCALE,
  MONSTER_ORIGIN_Y,
};
export { renderHumanCharacterCanvas as renderCharacterCanvas };
export { bakeGroundTile, bakeProp, bakeBuilding };
export type { CharPose, HelmetVisual, MonsterPose, NpcPose };

export const TILE_W = 64;
export const TILE_H = 32;
export const WALL_TILE_H = 92; // Taller 2.5D extruded fortress & cave walls

export const V2_ASSET_REGISTRY = {
  characters: {
    warrior_starter: '/assets/v2/characters/warrior_starter_4x4.png',
    warrior_armored: '/assets/v2/characters/warrior_armored_4x4.png',
  },
  npcs: {
    veteran: '/assets/v2/npcs/npc_veteran.png',
    merchant: '/assets/v2/npcs/npc_merchant.png',
    guard: '/assets/v2/npcs/npc_guard.png',
    scholar: '/assets/v2/npcs/npc_scholar.png',
  },
  monsters: {
    scarecrow: '/assets/v2/monsters/mon_scarecrow.png',
    rakecat: '/assets/v2/monsters/mon_rakecat.png',
    deer: '/assets/v2/monsters/mon_deer.png',
    chicken: '/assets/v2/monsters/mon_chicken.png',
    orc_elite: '/assets/v2/sprites/orc_elite_8dir.png',
  },
  terrain: {
    grass: '/assets/v2/terrain/grass_meadow.png',
    dirt: '/assets/v2/terrain/dirt_road.png',
    cobble: '/assets/v2/terrain/cobble_plaza.png',
    plank: '/assets/v2/terrain/oak_planks.png',
    courtyard: '/assets/v2/terrain/courtyard_carved.png',
  },
} as const;

const V2_ICON_URL_MAP: Record<string, string> = {
  armor_heavy: '/assets/v2/icons/armor_silver.png',
  armor_zhanshen: '/assets/v2/icons/armor_gold.png',
  armor_emo: '/assets/v2/icons/armor_gold.png',
  armor_youling: '/assets/v2/icons/armor_gold.png',
  armor_god_war: '/assets/v2/icons/armor_gold.png',
  armor_god_mage: '/assets/v2/icons/armor_gold.png',
  armor_god_tao: '/assets/v2/icons/armor_gold.png',
  helmet: '/assets/v2/icons/helmet_iron.png',
  oil_bless: '/assets/v2/icons/canteen_brass.png',
  oil_repair: '/assets/v2/icons/canteen_brass.png',
};

const itemIconDataUrlCache = new Map<string, string>();
const charPreviewCache = new Map<string, string>();
const charPreviewSheetCache = new Map<string, HTMLImageElement>();
const charPreviewListeners = new Set<() => void>();
const shadeHexCache = new Map<string, string>();
const scratchCanvasPool = new Map<string, [HTMLCanvasElement, CanvasRenderingContext2D]>();
const outlineImgDataPool = new Map<string, ImageData>();

const STARTER_PREVIEW_FRAME_BY_DIR: readonly { frame: number; flipX: boolean }[] = [
  { frame: 0, flipX: false },
  { frame: 0, flipX: true },
  { frame: 6, flipX: true },
  { frame: 5, flipX: false },
  { frame: 4, flipX: false },
  { frame: 5, flipX: true },
  { frame: 6, flipX: false },
  { frame: 0, flipX: false },
];

const ARMORED_PREVIEW_FRAME_BY_DIR: readonly { frame: number; flipX: boolean }[] = [
  { frame: 0, flipX: false },
  { frame: 3, flipX: false },
  { frame: 2, flipX: false },
  { frame: 1, flipX: false },
  { frame: 4, flipX: false },
  { frame: 5, flipX: false },
  { frame: 2, flipX: true },
  { frame: 6, flipX: false },
];

export function preloadV2CharacterPreviewSheets(onReady?: () => void): () => void {
  if (onReady) charPreviewListeners.add(onReady);
  const entries: [string, string][] = [
    ['starter', V2_ASSET_REGISTRY.characters.warrior_starter],
    ['armored', V2_ASSET_REGISTRY.characters.warrior_armored],
  ];
  for (const [k, url] of entries) {
    if (charPreviewSheetCache.has(k)) continue;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      charPreviewListeners.forEach((cb) => cb());
    };
    img.src = url;
    charPreviewSheetCache.set(k, img);
  }
  return () => {
    if (onReady) charPreviewListeners.delete(onReady);
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function getScratchCanvas(tag: string, w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const key = `${tag}_${w}x${h}`;
  let pair = scratchCanvasPool.get(key);
  if (!pair) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    pair = [c, ctx];
    scratchCanvasPool.set(key, pair);
  } else {
    pair[1].clearRect(0, 0, w, h);
  }
  return pair;
}

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function shadeHex(hex: string, factor: number): string {
  const cacheKey = `${hex}_${factor}`;
  const cached = shadeHexCache.get(cacheKey);
  if (cached) return cached;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((num & 255) * factor)));
  const out = `rgb(${r},${g},${b})`;
  shadeHexCache.set(cacheKey, out);
  return out;
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function registerCanvas(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, linear = false) {
  if (!scene.textures.exists(key)) {
    scene.textures.addCanvas(key, canvas);
    if (!linear && scene.textures.exists(key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }
}

/**
 * Adds a crisp 1px dark retro pixel-art silhouette outline around non-transparent pixels.
 * Reuses scratch canvas & ImageData buffers to eliminate GC churn during combat texture generation.
 */
function applyPixelOutline(
  fg: HTMLCanvasElement,
  r = 14,
  g = 10,
  b = 8,
  alpha = 225
): HTMLCanvasElement {
  const w = fg.width;
  const h = fg.height;
  const sizeKey = `${w}x${h}`;
  const srcCtx = fg.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [out, outCtx] = getScratchCanvas('outline', w, h);
  let dstImg = outlineImgDataPool.get(sizeKey);
  if (!dstImg) {
    dstImg = outCtx.createImageData(w, h);
    outlineImgDataPool.set(sizeKey, dstImg);
  }
  const dst = dstImg.data;
  dst.fill(0);

  const rowStride = w * 4;
  for (let y = 0; y < h; y++) {
    const rowOff = y * rowStride;
    for (let x = 0; x < w; x++) {
      const i = rowOff + x * 4;
      const a = src[i + 3];
      if (a > 35) {
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = a;
      } else if (
        (x > 0 && src[i - 1] > 90) ||
        (x < w - 1 && src[i + 7] > 90) ||
        (y > 0 && src[i - rowStride + 3] > 90) ||
        (y < h - 1 && src[i + rowStride + 3] > 90)
      ) {
        dst[i] = r;
        dst[i + 1] = g;
        dst[i + 2] = b;
        dst[i + 3] = alpha;
      }
    }
  }
  outCtx.putImageData(dstImg, 0, 0);
  return out;
}

function drawCastShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  skewX = 5,
  alpha = 0.42
) {
  ctx.save();
  // Soft directional drop shadow (top-left warm sunlight -> bottom-right shadow)
  ctx.fillStyle = `rgba(6, 4, 3, ${alpha * 0.65})`;
  ctx.beginPath();
  ctx.ellipse(cx + skewX, cy + 1, rx * 1.16, ry * 0.96, 0.16, 0, Math.PI * 2);
  ctx.fill();
  // Tighter dark contact shadow right under feet/base
  ctx.fillStyle = `rgba(4, 3, 2, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.85, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function clipIsoDiamond(ctx: CanvasRenderingContext2D, offsetY = 0, pad = 0.4) {
  ctx.beginPath();
  ctx.moveTo(TILE_W / 2, offsetY - pad);
  ctx.lineTo(TILE_W + pad, offsetY + TILE_H / 2);
  ctx.lineTo(TILE_W / 2, offsetY + TILE_H + pad);
  ctx.lineTo(-pad, offsetY + TILE_H / 2);
  ctx.closePath();
}

// ==================== 1. RICH 2.5D ISOMETRIC GROUND & WALL TILES ====================
type TileStyleOverride = 'default' | 'tomb' | 'zuma' | 'desert_wall' | 'biqi_wall';

function bakeGroundTile(
  kind: TileKind,
  variant: number,
  override: TileStyleOverride = 'default'
): HTMLCanvasElement {
  const isWall = kind === TileKind.CityWall || kind === TileKind.CaveWall;
  const h = isWall ? WALL_TILE_H : TILE_H + 2;
  const topY = isWall ? WALL_TILE_H - TILE_H - 2 : 0;
  const [c, ctx] = makeCanvas(TILE_W, h);

  const palettes: Record<number, { base: string; hi: string; lo: string; deep: string; spec: string }> = {
    // Low-saturation authentic 2003 Legend of Mir earthy palette
    [TileKind.Grass]: { base: '#344225', hi: '#43542f', lo: '#25311a', deep: '#1b2412', spec: '#556537' },
    [TileKind.GrassDark]: { base: '#25311a', hi: '#324123', lo: '#1a2312', deep: '#12180c', spec: '#414f2a' },
    [TileKind.Dirt]: { base: '#4e3e2c', hi: '#614d36', lo: '#3a2d1f', deep: '#291f15', spec: '#735e44' },
    [TileKind.Stone]: { base: '#4c4942', hi: '#5f5b52', lo: '#383530', deep: '#24211e', spec: '#756f64' },
    [TileKind.SafeStone]: { base: '#595040', hi: '#71654f', lo: '#40382c', deep: '#29231b', spec: '#9b8459' },
    [TileKind.Sand]: { base: '#796441', hi: '#8d764e', lo: '#614f32', deep: '#493b25', spec: '#a68e62' },
    [TileKind.SandStone]: { base: '#69573b', hi: '#7d6847', lo: '#4f412b', deep: '#372c1d', spec: '#937b56' },
    [TileKind.CaveFloor]: { base: '#292622', hi: '#38332d', lo: '#1d1a17', deep: '#12100e', spec: '#4a433a' },
    [TileKind.CaveWall]: { base: '#2c2722', hi: '#413931', lo: '#191613', deep: '#0e0c0a', spec: '#544a40' },
    [TileKind.Water]: { base: '#1a3444', hi: '#264b61', lo: '#122430', deep: '#0b1821', spec: '#4d829e' },
    [TileKind.TempleFloor]: { base: '#383229', hi: '#4b4337', lo: '#26211b', deep: '#171410', spec: '#695d4a' },
    [TileKind.RedMoonFloor]: { base: '#381e22', hi: '#4f292e', lo: '#251215', deep: '#16090b', spec: '#75343c' },
    [TileKind.Carpet]: { base: '#5d1d19', hi: '#782620', lo: '#411310', deep: '#2a0b09', spec: '#b5893d' },
    [TileKind.WoodFloor]: { base: '#4d3622', hi: '#63462c', lo: '#382616', deep: '#24180d', spec: '#7a5838' },
    [TileKind.CityWall]: { base: '#584e40', hi: '#706351', lo: '#3c342a', deep: '#241e18', spec: '#897a64' },
    [TileKind.CityGate]: { base: '#473320', hi: '#61462c', lo: '#2d1f12', deep: '#1c120a', spec: '#8a7250' },
  };

  let pal = palettes[kind] || palettes[TileKind.Dirt];
  if (override === 'tomb') {
    // Iconic warm ochre-terracotta Stone Tomb (猪洞/石墓) brick cavern
    pal = isWall
      ? { base: '#4d3a2c', hi: '#664d3b', lo: '#30231a', deep: '#1a120d', spec: '#7c604a' }
      : { base: '#3c2e24', hi: '#4e3c2f', lo: '#2b2019', deep: '#1b140f', spec: '#67503e' };
  } else if (override === 'zuma') {
    // Iconic olive-slate & tarnished bronze Zuma Temple (祖玛寺庙)
    pal = isWall
      ? { base: '#3a3b31', hi: '#505243', lo: '#24251e', deep: '#141510', spec: '#7a6c47' }
      : { base: '#31322a', hi: '#424438', lo: '#22231d', deep: '#151611', spec: '#786842' };
  } else if (override === 'biqi_wall') {
    // Aged grey-blue imperial masonry for 比奇城
    pal = { base: '#53514b', hi: '#6c6960', lo: '#383632', deep: '#22201d', spec: '#837f74' };
  } else if (override === 'desert_wall') {
    // Sun-baked sandstone ramparts for 盟重土城 / 沙巴克城
    pal = { base: '#69563c', hi: '#826b4a', lo: '#473927', deep: '#2c2217', spec: '#9b825c' };
  }

  ctx.save();
  clipIsoDiamond(ctx, topY, 0.5);
  ctx.fillStyle = pal.base;
  ctx.fill();
  ctx.clip();

  // Organic multi-scale pixel grain & weathering (2px + 1px noise)
  const seedBase = kind * 131 + variant * 47 + (override.charCodeAt(0) * 19);
  for (let y = topY; y < topY + TILE_H; y += 2) {
    for (let x = 0; x < TILE_W; x += 2) {
      const n1 = hash2d(x >> 1, y >> 1, seedBase);
      const n2 = hash2d(x >> 2, y >> 2, seedBase + 13);
      if (n2 < 0.22 && n1 < 0.65) {
        ctx.fillStyle = pal.lo;
        ctx.fillRect(x, y, 2, 2);
      } else if (n2 > 0.8 && n1 > 0.35) {
        ctx.fillStyle = pal.hi;
        ctx.fillRect(x, y, 2, 2);
      } else if (n1 < 0.14) {
        ctx.fillStyle = pal.deep;
        ctx.fillRect(x, y, 1, 1);
      } else if (n1 > 0.88) {
        ctx.fillStyle = pal.spec;
        ctx.fillRect(x, y, 2, 1);
      }
    }
  }

  // Tile-specific micro-architecture for authentic 2003 realism
  if (kind === TileKind.Stone || kind === TileKind.SandStone) {
    // Staggered beveled flagstones along isometric axes
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(14,11,8,0.52)';
    ctx.beginPath();
    ctx.moveTo(16, topY + 8); ctx.lineTo(48, topY + 24);
    ctx.moveTo(48, topY + 8); ctx.lineTo(16, topY + 24);
    if (variant % 2 === 0) {
      ctx.moveTo(24, topY + 4); ctx.lineTo(40, topY + 12);
      ctx.moveTo(24, topY + 28); ctx.lineTo(40, topY + 20);
    } else {
      ctx.moveTo(8, topY + 16); ctx.lineTo(24, topY + 24);
      ctx.moveTo(40, topY + 8); ctx.lineTo(56, topY + 16);
    }
    ctx.stroke();
    // Top-left bevel highlight on stone slabs
    ctx.strokeStyle = 'rgba(235,220,190,0.13)';
    ctx.beginPath();
    ctx.moveTo(17, topY + 8); ctx.lineTo(32, topY + 15.5);
    ctx.moveTo(33, topY + 16.5); ctx.lineTo(48, topY + 24);
    ctx.stroke();
    // Occasional tiny moss speck or hairline crack
    if (variant === 1 && kind === TileKind.Stone) {
      px(ctx, 29, topY + 14, 3, 2, '#344425');
      px(ctx, 32, topY + 15, 2, 1, '#445830');
    } else if (variant === 3) {
      px(ctx, 20, topY + 18, 4, 1, pal.deep);
      px(ctx, 23, topY + 19, 2, 1, pal.deep);
    }
  } else if (kind === TileKind.SafeStone) {
    // Carved imperial safe-zone slab with warm bronze inlay diamond
    ctx.strokeStyle = 'rgba(18,14,10,0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, topY + 8); ctx.lineTo(48, topY + 24);
    ctx.moveTo(48, topY + 8); ctx.lineTo(16, topY + 24);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(198,162,92,0.34)';
    ctx.beginPath();
    ctx.moveTo(32, topY + 4); ctx.lineTo(56, topY + 16);
    ctx.lineTo(32, topY + 28); ctx.lineTo(8, topY + 16);
    ctx.closePath();
    ctx.stroke();
    if (variant === 0) {
      ctx.fillStyle = 'rgba(218,182,104,0.22)';
      ctx.beginPath();
      ctx.moveTo(32, topY + 12); ctx.lineTo(38, topY + 16);
      ctx.lineTo(32, topY + 20); ctx.lineTo(26, topY + 16);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === TileKind.TempleFloor) {
    // Rich stone slab masonry with Tomb brick or Zuma bronze relief
    ctx.strokeStyle = 'rgba(10,8,6,0.58)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, topY + 8); ctx.lineTo(48, topY + 24);
    ctx.moveTo(48, topY + 8); ctx.lineTo(16, topY + 24);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(225,205,165,0.09)';
    ctx.beginPath();
    ctx.moveTo(17, topY + 7); ctx.lineTo(32, topY + 15);
    ctx.stroke();
    if (override === 'zuma') {
      // Engraved tarnished bronze Zuma diamond glyph
      ctx.strokeStyle = 'rgba(156,136,78,0.28)';
      ctx.beginPath();
      ctx.moveTo(32, topY + 6); ctx.lineTo(50, topY + 16);
      ctx.lineTo(32, topY + 26); ctx.lineTo(14, topY + 16);
      ctx.closePath();
      ctx.stroke();
      if (variant === 2) px(ctx, 30, topY + 15, 4, 2, 'rgba(168,144,82,0.35)');
    } else if (override === 'tomb') {
      // Extra brick joint lines & dusty grit (猪洞地砖)
      ctx.strokeStyle = 'rgba(18,10,6,0.45)';
      ctx.beginPath();
      ctx.moveTo(8, topY + 12); ctx.lineTo(40, topY + 28);
      ctx.moveTo(24, topY + 4); ctx.lineTo(56, topY + 20);
      ctx.stroke();
      if (variant === 1) {
        px(ctx, 22, topY + 17, 2, 2, '#221710');
        px(ctx, 41, topY + 12, 3, 1, '#7a5d46');
      }
    }
  } else if (kind === TileKind.Carpet) {
    // Royal crimson runner carpet with woven gold fretwork border
    ctx.strokeStyle = 'rgba(218,172,78,0.56)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(32, topY + 3); ctx.lineTo(58, topY + 16);
    ctx.lineTo(32, topY + 29); ctx.lineTo(6, topY + 16);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242,206,116,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(32, topY + 9); ctx.lineTo(46, topY + 16);
    ctx.lineTo(32, topY + 23); ctx.lineTo(18, topY + 16);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === TileKind.WoodFloor) {
    // Isometric pegged wide timber planks
    ctx.strokeStyle = 'rgba(22,13,6,0.62)';
    ctx.lineWidth = 1;
    for (let i = -24; i <= 40; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, topY + 32);
      ctx.lineTo(i + 48, topY + 8);
      ctx.stroke();
    }
    px(ctx, 20, topY + 16, 1, 1, '#1a1008');
    px(ctx, 40, topY + 14, 1, 1, '#1a1008');
  } else if (kind === TileKind.Water) {
    // Animated-looking dark teal river ripples
    ctx.fillStyle = 'rgba(130,192,220,0.26)';
    ctx.fillRect(10 + ((variant * 9) % 20), topY + 9, 14, 1.5);
    ctx.fillRect(28 - ((variant * 7) % 14), topY + 18, 12, 1.5);
    ctx.fillStyle = 'rgba(190,230,248,0.16)';
    ctx.fillRect(20 + ((variant * 5) % 12), topY + 24, 9, 1);
  } else if (kind === TileKind.Sand) {
    // Wind-rippled desert sand ridges & bleached pebbles (盟重/沙城)
    ctx.strokeStyle = 'rgba(186,158,108,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, topY + 12 + (variant % 2) * 3);
    ctx.quadraticCurveTo(32, topY + 9, 54, topY + 15);
    ctx.moveTo(16, topY + 22);
    ctx.quadraticCurveTo(34, topY + 19, 50, topY + 24);
    ctx.stroke();
    if (variant === 2) {
      px(ctx, 24, topY + 15, 2, 1, '#54432a');
      px(ctx, 41, topY + 19, 2, 2, '#a8926a');
    } else if (variant === 3) {
      // Sparse dry desert scrub blade
      px(ctx, 30, topY + 14, 1, 3, '#6b643b');
      px(ctx, 32, topY + 15, 1, 2, '#544d2c');
    }
  } else if (kind === TileKind.Dirt) {
    // Trampled earth wagon tracks & tiny gravel pebbles
    for (let i = 0; i < 6; i++) {
      const gx = 10 + Math.floor(hash2d(i, variant, 51) * 44);
      const gy = topY + 6 + Math.floor(hash2d(i, variant, 67) * 20);
      px(ctx, gx, gy, 2, 1, i % 2 === 0 ? pal.spec : pal.deep);
    }
  } else if (kind === TileKind.Grass || kind === TileKind.GrassDark) {
    // Organic tufted grass blades & occasional fallen autumn leaf / tiny wildflower
    for (let i = 0; i < 7; i++) {
      const gx = 10 + Math.floor(hash2d(i, variant, 11) * 44);
      const gy = topY + 6 + Math.floor(hash2d(i, variant, 23) * 18);
      px(ctx, gx, gy, 1, 3, pal.spec);
      px(ctx, gx + 1, gy + 1, 1, 2, pal.hi);
      px(ctx, gx - 1, gy + 2, 1, 2, pal.deep);
    }
    if (kind === TileKind.Grass && variant === 3) {
      px(ctx, 28, topY + 16, 2, 1, '#9e8442'); // subtle golden leaf speck
      px(ctx, 42, topY + 12, 1, 1, '#8c7a48');
    }
  } else if (kind === TileKind.CaveFloor) {
    // Damp underground cracks & pebbles
    if (variant === 0 || variant === 2) {
      ctx.strokeStyle = 'rgba(10,8,6,0.58)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18, topY + 14); ctx.lineTo(29, topY + 17); ctx.lineTo(39, topY + 13);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const px0 = 14 + Math.floor(hash2d(i, variant, 83) * 36);
      const py0 = topY + 8 + Math.floor(hash2d(i, variant, 91) * 15);
      px(ctx, px0, py0, 2, 1, pal.spec);
    }
  } else if (kind === TileKind.RedMoonFloor) {
    // Organic crimson Chiyue cavern veins
    ctx.strokeStyle = 'rgba(175,44,60,0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(10, topY + 16); ctx.quadraticCurveTo(28, topY + 10, 48, topY + 19);
    ctx.stroke();
    px(ctx, 26, topY + 14, 2, 2, '#8a2b36');
  }

  ctx.restore();

  // Only faint mortar edge on paved tiles — NO harsh grid wireframe on grass/sand/dirt!
  if (kind === TileKind.Stone || kind === TileKind.SafeStone || kind === TileKind.SandStone || kind === TileKind.TempleFloor || kind === TileKind.Carpet) {
    clipIsoDiamond(ctx, topY, 0);
    ctx.strokeStyle = 'rgba(12,9,6,0.22)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // ==================== EXTRUDED 2.5D WALLS ====================
  if (isWall) {
    const wallH = kind === TileKind.CityWall ? 50 : 44;

    // Ground ambient occlusion rim at wall base
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.moveTo(0, topY + 17);
    ctx.lineTo(32, topY + 34);
    ctx.lineTo(64, topY + 17);
    ctx.lineTo(64, topY + 14);
    ctx.lineTo(32, topY + 30);
    ctx.lineTo(0, topY + 14);
    ctx.closePath();
    ctx.fill();

    // Left sunlit face (SW)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, topY + 16);
    ctx.lineTo(32, topY + 32);
    ctx.lineTo(32, topY + 32 - wallH);
    ctx.lineTo(0, topY + 16 - wallH);
    ctx.closePath();
    ctx.fillStyle = pal.base;
    ctx.fill();
    ctx.clip();

    // Pixel masonry / rock noise on left face
    for (let y = topY - wallH; y < topY + 32; y += 2) {
      for (let x = 0; x < 32; x += 2) {
        const r = hash2d(x, y, seedBase + 201);
        if (r < 0.2) px(ctx, x, y, 2, 2, pal.lo);
        else if (r > 0.84) px(ctx, x, y, 2, 2, pal.hi);
      }
    }
    // Horizontal ashlar courses & staggered vertical joints
    const rowStep = kind === TileKind.CityWall ? 8 : 9;
    for (let row = 0; row < wallH; row += rowStep) {
      const yy = topY + 16 - row;
      ctx.strokeStyle = 'rgba(12,9,6,0.52)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, yy); ctx.lineTo(32, yy + 16);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(235,218,185,0.1)';
      ctx.beginPath();
      ctx.moveTo(0, yy - 1); ctx.lineTo(32, yy + 15);
      ctx.stroke();
      const shift = ((row / rowStep) % 2) * 8;
      for (let vx = 8 + shift; vx < 30; vx += 16) {
        const vy = yy + vx * 0.5;
        ctx.strokeStyle = 'rgba(12,9,6,0.45)';
        ctx.beginPath();
        ctx.moveTo(vx, vy); ctx.lineTo(vx, vy - rowStep);
        ctx.stroke();
      }
    }
    // Base damp/moss shadow band
    ctx.fillStyle = 'rgba(10,8,5,0.34)';
    ctx.beginPath();
    ctx.moveTo(0, topY + 16); ctx.lineTo(32, topY + 32);
    ctx.lineTo(32, topY + 23); ctx.lineTo(0, topY + 7);
    ctx.closePath();
    ctx.fill();
    if (override === 'zuma') {
      // Tarnished bronze relief band
      ctx.strokeStyle = 'rgba(168,144,78,0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, topY + 16 - 26); ctx.lineTo(32, topY + 32 - 26);
      ctx.stroke();
    } else if (kind === TileKind.CityWall && variant === 1) {
      // Dark defensive arrow slit
      px(ctx, 14, topY + 23 - 34, 3, 10, '#100c09');
      px(ctx, 13, topY + 23 - 30, 5, 2, '#100c09');
    }
    ctx.restore();

    // Right shaded face (SE)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(32, topY + 32);
    ctx.lineTo(64, topY + 16);
    ctx.lineTo(64, topY + 16 - wallH);
    ctx.lineTo(32, topY + 32 - wallH);
    ctx.closePath();
    ctx.fillStyle = pal.lo;
    ctx.fill();
    ctx.clip();

    for (let y = topY - wallH; y < topY + 32; y += 2) {
      for (let x = 32; x < 64; x += 2) {
        const r = hash2d(x, y, seedBase + 307);
        if (r < 0.22) px(ctx, x, y, 2, 2, pal.deep);
        else if (r > 0.86) px(ctx, x, y, 2, 2, pal.base);
      }
    }
    for (let row = 0; row < wallH; row += rowStep) {
      const yy = topY + 32 - row;
      ctx.strokeStyle = 'rgba(8,6,4,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(32, yy); ctx.lineTo(64, yy - 16);
      ctx.stroke();
      const shift = ((row / rowStep) % 2) * 8;
      for (let vx = 38 + shift; vx < 62; vx += 16) {
        const vy = yy - (vx - 32) * 0.5;
        ctx.beginPath();
        ctx.moveTo(vx, vy); ctx.lineTo(vx, vy - rowStep);
        ctx.stroke();
      }
    }
    if (override === 'zuma') {
      ctx.strokeStyle = 'rgba(128,108,58,0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(32, topY + 32 - 26); ctx.lineTo(64, topY + 16 - 26);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp dark corner vertical ridge
    ctx.strokeStyle = '#120e0a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(32, topY + 32); ctx.lineTo(32, topY + 32 - wallH);
    ctx.moveTo(0, topY + 16); ctx.lineTo(0, topY + 16 - wallH);
    ctx.moveTo(64, topY + 16); ctx.lineTo(64, topY + 16 - wallH);
    ctx.stroke();

    // Top flat/rocky cap diamond
    ctx.beginPath();
    ctx.moveTo(32, topY - wallH);
    ctx.lineTo(64, topY + 16 - wallH);
    ctx.lineTo(32, topY + 32 - wallH);
    ctx.lineTo(0, topY + 16 - wallH);
    ctx.closePath();
    ctx.fillStyle = pal.hi;
    ctx.fill();
    ctx.strokeStyle = '#1d1711';
    ctx.stroke();

    if (kind === TileKind.CityWall) {
      // Crenelated stone merlons (垛口城堞)
      const drawMerlon = (mx: number, my: number, mw: number, mh: number) => {
        px(ctx, mx, my, mw, mh, pal.spec);
        px(ctx, mx + Math.floor(mw * 0.55), my, Math.ceil(mw * 0.45), mh, pal.lo);
        px(ctx, mx, my, mw, 2, shadeHex(pal.spec, 1.15));
        ctx.strokeStyle = '#1c150f';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
      };
      drawMerlon(25, topY - wallH - 5, 14, 7);
      drawMerlon(6, topY + 6 - wallH - 4, 11, 6);
      drawMerlon(47, topY + 6 - wallH - 4, 11, 6);
      drawMerlon(26, topY + 21 - wallH - 5, 12, 6);
    } else {
      // Jagged cave cliff cap strata
      ctx.fillStyle = pal.spec;
      ctx.beginPath();
      ctx.moveTo(16, topY + 14 - wallH);
      ctx.lineTo(28, topY + 4 - wallH);
      ctx.lineTo(44, topY + 9 - wallH);
      ctx.lineTo(36, topY + 18 - wallH);
      ctx.closePath();
      ctx.fill();
      px(ctx, 36, topY + 12 - wallH, 12, 6, pal.base);
      px(ctx, 18, topY + 16 - wallH, 10, 5, pal.lo);
    }
  }

  return c;
}

// ==================== 2. HIGH-DETAIL 2.5D PROPS ====================
function bakeProp(kind: string, color = '#9c2d1f'): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(80, 108);
  const [fg, fctx] = makeCanvas(80, 108);
  const cx = 40;
  const footY = 92;

  if (kind === 'tree_pine') {
    drawCastShadow(ctx, cx, footY + 2, 24, 10, 9, 0.44);
    // Gnarled pine trunk with flared roots
    px(fctx, cx - 5, footY - 26, 10, 26, '#3b2616');
    px(fctx, cx - 3, footY - 26, 3, 25, '#593b22');
    px(fctx, cx + 2, footY - 24, 3, 24, '#24170c');
    px(fctx, cx - 8, footY - 4, 4, 4, '#362213');
    px(fctx, cx + 4, footY - 4, 4, 4, '#24170c');

    const tiers = [
      { y: 60, w: 30, h: 20, col: '#1c2f18' },
      { y: 45, w: 25, h: 19, col: '#233b1e' },
      { y: 31, w: 19, h: 18, col: '#2c4824' },
      { y: 18, w: 13, h: 16, col: '#38572d' },
    ];
    for (const t of tiers) {
      fctx.beginPath();
      fctx.moveTo(cx, t.y - t.h * 0.45);
      fctx.lineTo(cx + t.w, t.y + t.h * 0.65);
      fctx.lineTo(cx + t.w * 0.55, t.y + t.h * 0.82);
      fctx.lineTo(cx, t.y + t.h * 0.96);
      fctx.lineTo(cx - t.w * 0.55, t.y + t.h * 0.82);
      fctx.lineTo(cx - t.w, t.y + t.h * 0.65);
      fctx.closePath();
      fctx.fillStyle = t.col;
      fctx.fill();
      // Right shade half
      fctx.fillStyle = shadeHex(t.col, 0.72);
      fctx.beginPath();
      fctx.moveTo(cx + 2, t.y - t.h * 0.3);
      fctx.lineTo(cx + t.w, t.y + t.h * 0.65);
      fctx.lineTo(cx, t.y + t.h * 0.94);
      fctx.closePath();
      fctx.fill();
      // Dithered needle clusters on sunlit left
      for (let i = 0; i < 18; i++) {
        const nx = cx - t.w * 0.72 + hash2d(i, t.y, 7) * t.w * 1.1;
        const ny = t.y - 2 + hash2d(i, t.y, 19) * t.h * 0.72;
        px(fctx, nx, ny, 3, 2, nx < cx + 2 ? shadeHex(t.col, 1.38) : shadeHex(t.col, 0.85));
      }
    }
  } else if (kind === 'tree_ginkgo') {
    drawCastShadow(ctx, cx, footY + 2, 28, 12, 10, 0.42);
    // Fallen golden leaf carpet on ground (under fg outline)
    for (let i = 0; i < 18; i++) {
      const lx = cx - 26 + hash2d(i, 1, 99) * 52;
      const ly = footY - 4 + hash2d(i, 2, 99) * 14;
      px(ctx, lx, ly, 3, 2, i % 3 === 0 ? '#e3ba4f' : '#b3892b');
    }
    // Thick ancient trunk + roots + forked branches
    px(fctx, cx - 7, footY - 34, 14, 34, '#47321f');
    px(fctx, cx - 5, footY - 34, 5, 32, '#694c30');
    px(fctx, cx + 3, footY - 34, 4, 34, '#2d1f12');
    px(fctx, cx - 12, footY - 6, 6, 6, '#4a3420');
    px(fctx, cx + 6, footY - 5, 6, 5, '#2d1f12');
    px(fctx, cx - 15, footY - 40, 10, 6, '#47321f');
    px(fctx, cx + 6, footY - 42, 10, 6, '#332315');

    const clusters: [number, number, number, string][] = [
      [22, 48, 16, '#7a5819'], [58, 48, 16, '#664814'],
      [40, 52, 21, '#8f6920'], [20, 36, 15, '#a87d28'],
      [56, 36, 15, '#8c661e'], [40, 38, 22, '#ba8e2e'],
      [27, 25, 14, '#cfa138'], [50, 27, 13, '#b38629'],
      [38, 20, 16, '#deb245'], [32, 16, 10, '#f0c85c'],
    ];
    for (const [bx, by, r, col] of clusters) {
      fctx.fillStyle = col;
      fctx.beginPath();
      fctx.arc(bx, by, r, 0, Math.PI * 2);
      fctx.fill();
      for (let i = 0; i < 10; i++) {
        const ang = hash2d(i, bx, 31) * Math.PI * 2;
        const rad = hash2d(i, by, 41) * r * 0.78;
        px(fctx, bx + Math.cos(ang) * rad, by + Math.sin(ang) * rad, 3, 2, shadeHex(col, i % 2 === 0 ? 1.18 : 0.78));
      }
    }
  } else if (kind === 'tree_dead') {
    drawCastShadow(ctx, cx, footY + 2, 18, 7, 10, 0.36);
    fctx.strokeStyle = '#3d3023';
    fctx.lineWidth = 7;
    fctx.lineCap = 'round';
    fctx.beginPath(); fctx.moveTo(cx, footY); fctx.quadraticCurveTo(cx - 3, footY - 26, cx + 1, footY - 48); fctx.stroke();
    fctx.strokeStyle = '#5c4936';
    fctx.lineWidth = 2;
    fctx.beginPath(); fctx.moveTo(cx - 2, footY - 2); fctx.lineTo(cx - 2, footY - 42); fctx.stroke();
    fctx.strokeStyle = '#382c20';
    fctx.lineWidth = 3.5;
    fctx.beginPath();
    fctx.moveTo(cx - 1, footY - 28); fctx.lineTo(cx - 18, footY - 48); fctx.lineTo(cx - 26, footY - 60);
    fctx.moveTo(cx - 12, footY - 42); fctx.lineTo(cx - 10, footY - 58);
    fctx.moveTo(cx + 1, footY - 34); fctx.lineTo(cx + 18, footY - 52); fctx.lineTo(cx + 25, footY - 64);
    fctx.moveTo(cx + 1, footY - 46); fctx.lineTo(cx - 5, footY - 68);
    fctx.stroke();
  } else if (kind === 'rock') {
    drawCastShadow(ctx, cx, footY + 2, 22, 9, 6, 0.42);
    fctx.beginPath();
    fctx.moveTo(16, footY - 2); fctx.lineTo(20, footY - 22); fctx.lineTo(35, footY - 34);
    fctx.lineTo(52, footY - 28); fctx.lineTo(63, footY - 12); fctx.lineTo(58, footY + 2); fctx.lineTo(24, footY + 3);
    fctx.closePath();
    fctx.fillStyle = '#4c4740';
    fctx.fill();
    // Sunlit upper-left facet
    fctx.fillStyle = '#6c655b';
    fctx.beginPath();
    fctx.moveTo(20, footY - 22); fctx.lineTo(35, footY - 34); fctx.lineTo(48, footY - 24); fctx.lineTo(33, footY - 14);
    fctx.closePath();
    fctx.fill();
    // Shaded right facet
    fctx.fillStyle = '#302c27';
    fctx.beginPath();
    fctx.moveTo(48, footY - 24); fctx.lineTo(63, footY - 12); fctx.lineTo(58, footY + 2); fctx.lineTo(36, footY + 2); fctx.lineTo(33, footY - 14);
    fctx.closePath();
    fctx.fill();
    // Moss specks
    px(fctx, 27, footY - 24, 5, 2, '#3a4c28');
    px(fctx, 29, footY - 26, 3, 2, '#4d6336');
    for (let i = 0; i < 10; i++) {
      px(fctx, 22 + hash2d(i, 1, 71) * 34, footY - 24 + hash2d(i, 2, 71) * 22, 2, 1, i % 2 === 0 ? '#7f786c' : '#24201c');
    }
  } else if (kind === 'pillar' || kind === 'zuma_pillar' || kind === 'tomb_pillar') {
    const isZuma = kind === 'zuma_pillar';
    const isTomb = kind === 'tomb_pillar';
    const base = isZuma ? '#434538' : isTomb ? '#5c4432' : '#574e41';
    const hi = isZuma ? '#5c5f4e' : isTomb ? '#785a43' : '#736756';
    const lo = isZuma ? '#292b22' : isTomb ? '#3a2a1e' : '#363027';
    const trim = isZuma ? '#9c864c' : isTomb ? '#8c694a' : '#947a4b';

    drawCastShadow(ctx, cx, footY + 2, 19, 8, 8, 0.48);
    // Stepped plinth
    px(fctx, cx - 16, footY - 8, 32, 9, lo);
    px(fctx, cx - 16, footY - 8, 16, 8, base);
    px(fctx, cx - 14, footY - 12, 28, 5, hi);
    // Shaft
    px(fctx, cx - 11, footY - 72, 22, 60, base);
    px(fctx, cx - 11, footY - 72, 8, 60, hi);
    px(fctx, cx + 4, footY - 72, 7, 60, lo);
    // Carved vertical flutes & horizontal bronze bands
    px(fctx, cx - 6, footY - 66, 2, 48, lo);
    px(fctx, cx + 1, footY - 66, 2, 48, lo);
    px(fctx, cx - 12, footY - 52, 24, 4, trim);
    px(fctx, cx - 12, footY - 30, 24, 4, trim);
    if (isZuma) {
      // Glowing carved Zuma eye glyph
      px(fctx, cx - 3, footY - 43, 6, 4, '#241f14');
      px(fctx, cx - 1, footY - 42, 2, 2, '#d95b38');
    }
    // Ornate capital
    px(fctx, cx - 15, footY - 78, 30, 7, hi);
    px(fctx, cx - 17, footY - 83, 34, 6, shadeHex(hi, 1.15));
    px(fctx, cx + 1, footY - 83, 16, 12, lo);
  } else if (kind === 'statue') {
    // Iconic ominous Zuma Warrior Statue (祖玛雕像)
    drawCastShadow(ctx, cx, footY + 2, 22, 9, 8, 0.5);
    px(fctx, cx - 17, footY - 12, 34, 13, '#36332c');
    px(fctx, cx - 17, footY - 12, 16, 12, '#4d483e');
    px(fctx, cx - 14, footY - 16, 28, 5, '#665f52');
    // Armored torso & legs
    px(fctx, cx - 10, footY - 30, 8, 15, '#47433a');
    px(fctx, cx + 2, footY - 30, 8, 15, '#333029');
    px(fctx, cx - 13, footY - 56, 26, 28, '#544e43');
    px(fctx, cx - 13, footY - 56, 11, 28, '#6e6658');
    px(fctx, cx - 11, footY - 48, 22, 4, '#8c7a4e');
    px(fctx, cx - 10, footY - 36, 20, 4, '#7d6b43');
    // Broad carved pauldrons & raised stone hammer/arms
    px(fctx, cx - 18, footY - 55, 7, 14, '#5e574b');
    px(fctx, cx + 11, footY - 55, 7, 14, '#3d3830');
    px(fctx, cx + 15, footY - 74, 4, 38, '#4a3d2d');
    px(fctx, cx + 10, footY - 78, 14, 10, '#6b6456');
    // Horned helm head with eerie red ember eyes
    px(fctx, cx - 8, footY - 70, 16, 15, '#635c4f');
    px(fctx, cx - 12, footY - 74, 5, 7, '#7c7464');
    px(fctx, cx + 7, footY - 74, 5, 7, '#524b40');
    px(fctx, cx - 5, footY - 64, 3, 2, '#e04832');
    px(fctx, cx + 2, footY - 64, 3, 2, '#e04832');
  } else if (kind === 'brazier') {
    drawCastShadow(ctx, cx, footY + 1, 17, 7, 5, 0.45);
    // Tripod wrought-iron legs & stone base
    px(fctx, cx - 12, footY - 6, 24, 7, '#342e27');
    px(fctx, cx - 10, footY - 22, 4, 18, '#29231d');
    px(fctx, cx + 6, footY - 22, 4, 18, '#1e1914');
    px(fctx, cx - 2, footY - 20, 4, 16, '#3d352c');
    // Iron coal cauldron
    px(fctx, cx - 14, footY - 32, 28, 12, '#2b241e');
    px(fctx, cx - 14, footY - 32, 12, 11, '#3f352b');
    px(fctx, cx - 16, footY - 35, 32, 4, '#6e5233');
    // Glowing coal bed
    px(fctx, cx - 12, footY - 36, 24, 3, '#b82e12');
    px(fctx, cx - 8, footY - 37, 16, 2, '#ff7b29');
    // Layered flickering fire tongues
    fctx.fillStyle = '#c93810';
    fctx.beginPath();
    fctx.moveTo(cx - 11, footY - 35);
    fctx.lineTo(cx - 5, footY - 52);
    fctx.lineTo(cx, footY - 62);
    fctx.lineTo(cx + 6, footY - 50);
    fctx.lineTo(cx + 11, footY - 35);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = '#ff922b';
    fctx.beginPath();
    fctx.moveTo(cx - 7, footY - 35);
    fctx.lineTo(cx, footY - 54);
    fctx.lineTo(cx + 7, footY - 35);
    fctx.closePath();
    fctx.fill();
    px(fctx, cx - 2, footY - 44, 4, 9, '#fff3bf');
  } else if (kind === 'torch') {
    drawCastShadow(ctx, cx, footY + 1, 9, 4, 4, 0.36);
    px(fctx, cx - 3, footY - 46, 6, 46, '#4a3420');
    px(fctx, cx - 2, footY - 46, 2, 45, '#694a2d');
    px(fctx, cx - 6, footY - 51, 12, 6, '#2f2720');
    px(fctx, cx - 5, footY - 52, 10, 2, '#7c5d3a');
    fctx.fillStyle = '#d9480f';
    fctx.beginPath(); fctx.moveTo(cx - 5, footY - 51); fctx.lineTo(cx, footY - 68); fctx.lineTo(cx + 5, footY - 51); fctx.closePath(); fctx.fill();
    fctx.fillStyle = '#ffa94d';
    fctx.beginPath(); fctx.moveTo(cx - 3, footY - 51); fctx.lineTo(cx, footY - 62); fctx.lineTo(cx + 3, footY - 51); fctx.closePath(); fctx.fill();
    px(fctx, cx - 1, footY - 56, 2, 5, '#fff9db');
  } else if (kind === 'lantern_post') {
    drawCastShadow(ctx, cx, footY + 1, 10, 4, 6, 0.38);
    px(fctx, cx - 3, footY - 64, 6, 64, '#3d2817');
    px(fctx, cx - 2, footY - 64, 2, 64, '#5e3e24');
    px(fctx, cx - 3, footY - 62, 18, 4, '#3d2817');
    px(fctx, cx + 11, footY - 58, 2, 5, '#c9a24b');
    px(fctx, cx + 7, footY - 53, 10, 12, '#c93822');
    px(fctx, cx + 9, footY - 51, 6, 8, '#ff9238');
    px(fctx, cx + 10, footY - 49, 4, 4, '#fff3bf');
    px(fctx, cx + 6, footY - 54, 12, 2, '#d9b252');
    px(fctx, cx + 6, footY - 41, 12, 2, '#d9b252');
    px(fctx, cx + 11, footY - 39, 2, 5, '#b3281d');
  } else if (kind === 'banner') {
    drawCastShadow(ctx, cx, footY + 2, 14, 6, 8, 0.4);
    px(fctx, cx - 2, footY - 78, 4, 78, '#543c24');
    px(fctx, cx - 1, footY - 78, 1, 78, '#7d5b38');
    px(fctx, cx - 3, footY - 82, 6, 5, '#d9b252'); // spearhead finial
    px(fctx, cx - 15, footY - 74, 30, 3, '#c9a44b');
    fctx.fillStyle = color;
    fctx.beginPath();
    fctx.moveTo(cx - 12, footY - 71);
    fctx.lineTo(cx + 12, footY - 71);
    fctx.lineTo(cx + 13, footY - 26);
    fctx.lineTo(cx + 5, footY - 34);
    fctx.lineTo(cx, footY - 24);
    fctx.lineTo(cx - 5, footY - 34);
    fctx.lineTo(cx - 13, footY - 26);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = shadeHex(color, 0.72);
    fctx.fillRect(cx + 2, footY - 70, 9, 36);
    fctx.strokeStyle = '#d9b252';
    fctx.lineWidth = 1.2;
    fctx.stroke();
    // Embroidered dragon/crest motif
    px(fctx, cx - 4, footY - 60, 8, 14, '#e6be5a');
    px(fctx, cx - 2, footY - 58, 4, 10, shadeHex(color, 0.65));
    px(fctx, cx - 1, footY - 56, 2, 6, '#fff0b3');
  } else if (kind === 'well') {
    // Classic Biqi/Sabuk courtyard stone well (古井)
    drawCastShadow(ctx, cx, footY + 2, 22, 10, 6, 0.44);
    // Stone ring wall
    fctx.fillStyle = '#524d45';
    fctx.fillRect(cx - 16, footY - 16, 32, 14);
    fctx.fillStyle = '#6b655a';
    fctx.fillRect(cx - 16, footY - 16, 15, 14);
    fctx.fillStyle = '#36322d';
    fctx.beginPath(); fctx.ellipse(cx, footY - 2, 16, 7, 0, 0, Math.PI * 2); fctx.fill();
    fctx.fillStyle = '#756e62';
    fctx.beginPath(); fctx.ellipse(cx, footY - 16, 17, 7, 0, 0, Math.PI * 2); fctx.fill();
    fctx.fillStyle = '#132633';
    fctx.beginPath(); fctx.ellipse(cx, footY - 16, 11, 4.5, 0, 0, Math.PI * 2); fctx.fill();
    // Wooden hoist posts & tiny tiled roof
    px(fctx, cx - 13, footY - 46, 4, 30, '#4a331e');
    px(fctx, cx + 9, footY - 46, 4, 30, '#362414');
    px(fctx, cx - 11, footY - 36, 22, 3, '#6b4c2d');
    px(fctx, cx - 1, footY - 33, 2, 10, '#bfa678'); // rope
    fctx.fillStyle = '#3c3a35';
    fctx.beginPath();
    fctx.moveTo(cx - 21, footY - 44);
    fctx.lineTo(cx, footY - 58);
    fctx.lineTo(cx + 21, footY - 44);
    fctx.closePath();
    fctx.fill();
    px(fctx, cx - 18, footY - 45, 36, 2, '#5c5850');
  } else if (kind === 'anvil') {
    // Blacksmith forge & anvil (铁匠砧)
    drawCastShadow(ctx, cx, footY + 1, 18, 8, 5, 0.42);
    // Glowing coal furnace behind
    px(fctx, cx - 16, footY - 24, 18, 22, '#47423b');
    px(fctx, cx - 14, footY - 16, 12, 8, '#1a0c06');
    px(fctx, cx - 13, footY - 12, 10, 4, '#ff6b22');
    px(fctx, cx - 10, footY - 13, 5, 2, '#ffd43b');
    // Stump + iron anvil
    px(fctx, cx + 2, footY - 10, 12, 10, '#4d3520');
    px(fctx, cx, footY - 16, 16, 6, '#383d42');
    px(fctx, cx - 3, footY - 18, 20, 4, '#69727a');
    px(fctx, cx - 2, footY - 18, 12, 1, '#a6b0b8');
  } else if (kind === 'crate') {
    // Stacked merchant wooden crates & barrel
    drawCastShadow(ctx, cx, footY + 2, 19, 8, 5, 0.4);
    // Rear crate
    px(fctx, cx - 14, footY - 22, 18, 18, '#5c3f24');
    px(fctx, cx - 14, footY - 22, 18, 5, '#785534');
    px(fctx, cx - 14, footY - 13, 18, 2, '#362312');
    px(fctx, cx - 5, footY - 22, 2, 18, '#362312');
    // Right wooden barrel
    px(fctx, cx + 3, footY - 18, 13, 16, '#4f351e');
    px(fctx, cx + 5, footY - 18, 5, 16, '#6e4c2d');
    px(fctx, cx + 3, footY - 14, 13, 2, '#2d3136');
    px(fctx, cx + 3, footY - 6, 13, 2, '#2d3136');
    // Small front box
    px(fctx, cx - 7, footY - 11, 12, 11, '#6e4e2e');
    px(fctx, cx - 7, footY - 11, 12, 3, '#8c6640');
  } else if (kind === 'stall') {
    // Market timber stall with faded cloth awning (集市货摊)
    drawCastShadow(ctx, cx, footY + 2, 24, 10, 6, 0.4);
    px(fctx, cx - 18, footY - 14, 36, 14, '#593e24');
    px(fctx, cx - 19, footY - 16, 38, 4, '#7d5a36');
    // Goods on table (potions/bolts of cloth)
    px(fctx, cx - 12, footY - 21, 5, 5, '#c9382b');
    px(fctx, cx - 5, footY - 21, 5, 5, '#2b6cb0');
    px(fctx, cx + 4, footY - 20, 10, 4, '#b59a68');
    // Poles & striped faded cloth awning
    px(fctx, cx - 17, footY - 40, 3, 24, '#3d2917');
    px(fctx, cx + 14, footY - 40, 3, 24, '#3d2917');
    for (let sx = -20; sx < 20; sx += 8) {
      px(fctx, cx + sx, footY - 44, 8, 10, ((sx + 20) / 8) % 2 === 0 ? '#7c3424' : '#b89f74');
    }
    px(fctx, cx - 20, footY - 45, 40, 3, '#4f2418');
  } else if (kind === 'bones') {
    // Ancient dungeon bone pile & skull
    drawCastShadow(ctx, cx, footY + 1, 14, 5, 2, 0.35);
    px(fctx, cx - 11, footY - 3, 22, 3, '#a89f8c');
    px(fctx, cx - 8, footY - 6, 14, 3, '#c7beaa');
    px(fctx, cx + 1, footY - 5, 9, 2, '#948b78');
    // Tiny weathered skull
    px(fctx, cx - 4, footY - 11, 8, 7, '#d9d0bc');
    px(fctx, cx - 2, footY - 8, 2, 2, '#1c1814');
    px(fctx, cx + 1, footY - 8, 2, 2, '#1c1814');
  } else if (kind === 'coffin') {
    // Stone Tomb weathered sarcophagus / stele
    drawCastShadow(ctx, cx, footY + 2, 22, 10, 6, 0.45);
    fctx.fillStyle = '#4f463c';
    fctx.beginPath();
    fctx.moveTo(cx - 22, footY - 8);
    fctx.lineTo(cx, footY - 20);
    fctx.lineTo(cx + 22, footY - 8);
    fctx.lineTo(cx, footY + 4);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = '#695d4f';
    fctx.beginPath();
    fctx.moveTo(cx - 20, footY - 14);
    fctx.lineTo(cx, footY - 26);
    fctx.lineTo(cx + 20, footY - 14);
    fctx.lineTo(cx, footY - 2);
    fctx.closePath();
    fctx.fill();
    fctx.strokeStyle = '#29221c';
    fctx.stroke();
  } else if (kind === 'cactus') {
    drawCastShadow(ctx, cx, footY + 1, 12, 5, 6, 0.38);
    px(fctx, cx - 4, footY - 38, 8, 38, '#3b5c2e');
    px(fctx, cx - 3, footY - 38, 3, 37, '#547d42');
    px(fctx, cx + 2, footY - 36, 2, 36, '#263d1e');
    px(fctx, cx - 14, footY - 26, 10, 6, '#3b5c2e');
    px(fctx, cx - 14, footY - 37, 6, 15, '#4b733b');
    px(fctx, cx + 4, footY - 22, 10, 6, '#2d4723');
    px(fctx, cx + 8, footY - 33, 6, 15, '#3b5c2e');
  } else if (kind === 'palm') {
    drawCastShadow(ctx, cx, footY + 2, 22, 9, 10, 0.38);
    fctx.strokeStyle = '#6b4d2e';
    fctx.lineWidth = 8;
    fctx.beginPath(); fctx.moveTo(cx, footY); fctx.quadraticCurveTo(cx + 7, footY - 32, cx - 4, footY - 62); fctx.stroke();
    fctx.strokeStyle = '#47321c';
    fctx.lineWidth = 2;
    for (let y = footY - 8; y > footY - 58; y -= 7) {
      fctx.beginPath(); fctx.moveTo(cx - 2, y); fctx.lineTo(cx + 5, y - 2); fctx.stroke();
    }
    for (let a = 0; a < 7; a++) {
      const ang = (a / 7) * Math.PI * 2 + 0.2;
      fctx.fillStyle = a % 2 === 0 ? '#36612d' : '#467839';
      fctx.beginPath();
      fctx.moveTo(cx - 4, footY - 62);
      fctx.quadraticCurveTo(cx - 4 + Math.cos(ang) * 19, footY - 68 + Math.sin(ang) * 9, cx - 4 + Math.cos(ang) * 32, footY - 54 + Math.sin(ang) * 20);
      fctx.lineTo(cx - 4 + Math.cos(ang) * 15, footY - 56 + Math.sin(ang) * 11);
      fctx.closePath();
      fctx.fill();
    }
  }

  const outlined = applyPixelOutline(fg, 14, 10, 8, 175);
  ctx.drawImage(outlined, 0, 0);
  return c;
}

// ==================== 3. TRUE 2.5D ISOMETRIC ARCHITECTURE ====================
function bakeBuilding(
  style: 'house' | 'shop' | 'palace' | 'temple' | 'tower' | 'desert_house' | 'desert_shop'
): HTMLCanvasElement {
  const isPalace = style === 'palace';
  const isTower = style === 'tower';
  const isDesert = style === 'desert_house' || style === 'desert_shop';
  const isShop = style === 'shop' || style === 'desert_shop';

  const w = isPalace ? 420 : isTower ? 156 : 244;
  const h = isPalace ? 286 : isTower ? 196 : 186;
  const [c, ctx] = makeCanvas(w, h);
  const [fg, fctx] = makeCanvas(w, h);

  const cx = Math.floor(w / 2);
  const baseY = h - 18; // bottom diamond corner (front-most corner facing camera)

  // Isometric half-spans (matching exact 2:1 tile perspective!)
  const rx = isPalace ? 158 : isTower ? 50 : 92;
  const ry = Math.round(rx * 0.5);
  const wallH = isPalace ? 72 : isTower ? 98 : 54;
  const plinthH = isPalace ? 14 : 7;

  // Color schemes anchored in 2003 Legend of Mir earthy low-saturation tones
  const wallLit = isPalace
    ? '#6c2a21'
    : isTower
    ? '#6a5942'
    : isDesert
    ? '#7a6447'
    : style === 'temple'
    ? '#4f4a40'
    : '#665847';
  const wallShade = shadeHex(wallLit, 0.72);
  const timberCol = isPalace ? '#3a140f' : isDesert ? '#473320' : '#322316';
  const roofLit = isPalace
    ? '#9c7328'
    : style === 'temple'
    ? '#3a5054'
    : isDesert
    ? '#6e5034'
    : isShop
    ? '#4a3a30'
    : '#3e3d39';
  const roofShade = shadeHex(roofLit, 0.68);
  const roofRidge = isPalace ? '#e8bd58' : isDesert ? '#9c7b52' : '#7a7265';

  // Soft angled ground cast shadow beneath isometric footprint
  ctx.fillStyle = 'rgba(4, 3, 2, 0.48)';
  ctx.beginPath();
  ctx.moveTo(cx + 12, baseY + 6);
  ctx.lineTo(cx + rx + 24, baseY - ry + 6);
  ctx.lineTo(cx + 16, baseY - ry * 2 + 2);
  ctx.lineTo(cx - rx - 4, baseY - ry + 4);
  ctx.closePath();
  ctx.fill();

  // Isometric diamond corners at bottom (plinth base)
  const pS = { x: cx, y: baseY };
  const pW = { x: cx - rx, y: baseY - ry };
  const pE = { x: cx + rx, y: baseY - ry };
  const pN = { x: cx, y: baseY - ry * 2 };

  // 1) Carved stone plinth foundation
  fctx.fillStyle = '#5c554a';
  fctx.beginPath();
  fctx.moveTo(pW.x - 4, pW.y + 1);
  fctx.lineTo(pS.x, pS.y + 3);
  fctx.lineTo(pS.x, pS.y - plinthH);
  fctx.lineTo(pW.x - 4, pW.y - plinthH);
  fctx.closePath();
  fctx.fill();

  fctx.fillStyle = '#3b362e';
  fctx.beginPath();
  fctx.moveTo(pS.x, pS.y + 3);
  fctx.lineTo(pE.x + 4, pE.y + 1);
  fctx.lineTo(pE.x + 4, pE.y - plinthH);
  fctx.lineTo(pS.x, pS.y - plinthH);
  fctx.closePath();
  fctx.fill();

  const bS = { x: pS.x, y: pS.y - plinthH };
  const bW = { x: pW.x, y: pW.y - plinthH };
  const bE = { x: pE.x, y: pE.y - plinthH };
  const bN = { x: pN.x, y: pN.y - plinthH };

  // 2) Left sunlit wall face (SW)
  fctx.save();
  fctx.beginPath();
  fctx.moveTo(bW.x, bW.y);
  fctx.lineTo(bS.x, bS.y);
  fctx.lineTo(bS.x, bS.y - wallH);
  fctx.lineTo(bW.x, bW.y - wallH);
  fctx.closePath();
  fctx.fillStyle = wallLit;
  fctx.fill();
  fctx.clip();
  // Plaster/brick weathering grain
  for (let i = 0; i < (isPalace ? 240 : 120); i++) {
    const gx = bW.x + hash2d(i, 1, 17) * rx;
    const gy = bW.y - wallH + hash2d(i, 2, 17) * (wallH + ry);
    px(fctx, gx, gy, 3, 2, i % 2 === 0 ? shadeHex(wallLit, 0.88) : shadeHex(wallLit, 1.12));
  }
  // Brick/plank horizontal courses following SW isometric slope
  fctx.strokeStyle = 'rgba(18,12,8,0.28)';
  fctx.lineWidth = 1;
  for (let row = 8; row < wallH; row += 9) {
    fctx.beginPath();
    fctx.moveTo(bW.x, bW.y - row);
    fctx.lineTo(bS.x, bS.y - row);
    fctx.stroke();
  }
  fctx.restore();

  // 3) Right shaded wall face (SE)
  fctx.save();
  fctx.beginPath();
  fctx.moveTo(bS.x, bS.y);
  fctx.lineTo(bE.x, bE.y);
  fctx.lineTo(bE.x, bE.y - wallH);
  fctx.lineTo(bS.x, bS.y - wallH);
  fctx.closePath();
  fctx.fillStyle = wallShade;
  fctx.fill();
  fctx.clip();
  for (let i = 0; i < (isPalace ? 220 : 110); i++) {
    const gx = bS.x + hash2d(i, 1, 29) * rx;
    const gy = bE.y - wallH + hash2d(i, 2, 29) * (wallH + ry);
    px(fctx, gx, gy, 3, 2, i % 2 === 0 ? shadeHex(wallShade, 0.85) : shadeHex(wallShade, 1.1));
  }
  fctx.strokeStyle = 'rgba(10,7,4,0.38)';
  fctx.lineWidth = 1;
  for (let row = 8; row < wallH; row += 9) {
    fctx.beginPath();
    fctx.moveTo(bS.x, bS.y - row);
    fctx.lineTo(bE.x, bE.y - row);
    fctx.stroke();
  }
  fctx.restore();

  // 4) Timber structural pillars along both walls
  if (!isTower) {
    const bays = isPalace ? 5 : 3;
    for (let i = 0; i <= bays; i++) {
      const t = i / bays;
      // Left SW wall column
      const lx = bW.x + (bS.x - bW.x) * t;
      const ly = bW.y + (bS.y - bW.y) * t;
      px(fctx, lx - 2, ly - wallH, 5, wallH, timberCol);
      // Right SE wall column
      const rxp = bS.x + (bE.x - bS.x) * t;
      const ryp = bS.y + (bE.y - bS.y) * t;
      px(fctx, rxp - 2, ryp - wallH, 5, wallH, shadeHex(timberCol, 0.8));
    }
    // Warm-lit latticed wooden windows (木格纸窗)
    const drawIsoWindow = (x0: number, y0: number, slope: number, ww: number, wh: number, lit: boolean) => {
      fctx.fillStyle = timberCol;
      fctx.beginPath();
      fctx.moveTo(x0, y0);
      fctx.lineTo(x0 + ww, y0 + ww * slope);
      fctx.lineTo(x0 + ww, y0 + ww * slope - wh);
      fctx.lineTo(x0, y0 - wh);
      fctx.closePath();
      fctx.fill();
      fctx.fillStyle = lit ? '#d4943a' : '#8a5d24';
      fctx.beginPath();
      fctx.moveTo(x0 + 2, y0 - 2);
      fctx.lineTo(x0 + ww - 2, y0 + (ww - 2) * slope - 2);
      fctx.lineTo(x0 + ww - 2, y0 + (ww - 2) * slope - wh + 2);
      fctx.lineTo(x0 + 2, y0 - wh + 2);
      fctx.closePath();
      fctx.fill();
      // Lattice bars
      fctx.strokeStyle = timberCol;
      fctx.lineWidth = 1;
      fctx.beginPath();
      fctx.moveTo(x0 + ww / 2, y0 + (ww / 2) * slope);
      fctx.lineTo(x0 + ww / 2, y0 + (ww / 2) * slope - wh);
      fctx.moveTo(x0, y0 - wh / 2);
      fctx.lineTo(x0 + ww, y0 + ww * slope - wh / 2);
      fctx.stroke();
    };

    if (isPalace) {
      drawIsoWindow(bW.x + 22, bW.y - 12, 0.5, 22, 24, true);
      drawIsoWindow(bW.x + 114, bW.y + 34, 0.5, 22, 24, true);
      drawIsoWindow(bS.x + 28, bS.y - 26, -0.5, 22, 24, false);
      drawIsoWindow(bS.x + 112, bS.y - 68, -0.5, 22, 24, false);
    } else {
      drawIsoWindow(bW.x + 12, bW.y - 11, 0.5, 16, 17, true);
      drawIsoWindow(bS.x + 18, bS.y - 23, -0.5, 16, 17, false);
      drawIsoWindow(bS.x + 54, bS.y - 41, -0.5, 16, 17, false);
    }

    // Recessed double entrance door on sunlit SW face + entry stone steps + hanging red lanterns
    const dcx = (bW.x + bS.x) * 0.5;
    const dcy = (bW.y + bS.y) * 0.5;
    const dw = isPalace ? 44 : 26;
    const dh = isPalace ? 48 : 34;
    fctx.fillStyle = '#180d07';
    fctx.beginPath();
    fctx.moveTo(dcx - dw / 2, dcy - dw * 0.25);
    fctx.lineTo(dcx + dw / 2, dcy + dw * 0.25);
    fctx.lineTo(dcx + dw / 2, dcy + dw * 0.25 - dh);
    fctx.lineTo(dcx - dw / 2, dcy - dw * 0.25 - dh);
    fctx.closePath();
    fctx.fill();
    // Door panels
    fctx.fillStyle = isPalace ? '#4d1812' : '#342012';
    fctx.beginPath();
    fctx.moveTo(dcx - dw / 2 + 3, dcy - dw * 0.25 + 1);
    fctx.lineTo(dcx + dw / 2 - 3, dcy + dw * 0.25 - 1);
    fctx.lineTo(dcx + dw / 2 - 3, dcy + dw * 0.25 - dh + 3);
    fctx.lineTo(dcx - dw / 2 + 3, dcy - dw * 0.25 - dh + 3);
    fctx.closePath();
    fctx.fill();
    // Center seam + gold knockers
    fctx.strokeStyle = '#120804';
    fctx.beginPath();
    fctx.moveTo(dcx, dcy); fctx.lineTo(dcx, dcy - dh + 2);
    fctx.stroke();
    px(fctx, dcx - 5, dcy - dh * 0.45, 2, 2, '#d9b252');
    px(fctx, dcx + 3, dcy - dh * 0.42, 2, 2, '#d9b252');

    // Stone steps at entrance
    for (let st = 0; st < (isPalace ? 3 : 2); st++) {
      const oy = st * 4;
      fctx.fillStyle = st % 2 === 0 ? '#786f60' : '#5e564a';
      fctx.beginPath();
      fctx.moveTo(dcx - dw / 2 - 4 - st * 3, dcy - dw * 0.25 + oy + 2);
      fctx.lineTo(dcx + dw / 2 + 4 - st * 3, dcy + dw * 0.25 + oy + 2);
      fctx.lineTo(dcx + dw / 2 - 2 - st * 3, dcy + dw * 0.25 + oy + 7);
      fctx.lineTo(dcx - dw / 2 - 10 - st * 3, dcy - dw * 0.25 + oy + 7);
      fctx.closePath();
      fctx.fill();
    }

    // Hanging red silk lanterns flanking doorway
    const drawLantern = (lx: number, ly: number) => {
      px(fctx, lx - 3, ly, 6, 8, '#c92a1d');
      px(fctx, lx - 2, ly + 2, 4, 4, '#ff9a3c');
      px(fctx, lx - 1, ly + 3, 2, 2, '#fff3bf');
      px(fctx, lx - 3, ly - 1, 6, 1, '#e6be5a');
      px(fctx, lx - 3, ly + 8, 6, 1, '#e6be5a');
      px(fctx, lx, ly + 9, 1, 3, '#a61e14');
    };
    drawLantern(dcx - dw / 2 - 6, dcy - dw * 0.25 - dh + 8);
    drawLantern(dcx + dw / 2 + 6, dcy + dw * 0.25 - dh + 8);

    // Merchant shop faded cloth awning + stacked crate by side
    if (isShop) {
      fctx.fillStyle = isDesert ? '#8c4b2b' : '#6e2a20';
      fctx.beginPath();
      fctx.moveTo(dcx - dw / 2 - 12, dcy - dw * 0.25 - dh + 2);
      fctx.lineTo(dcx + dw / 2 + 12, dcy + dw * 0.25 - dh + 2);
      fctx.lineTo(dcx + dw / 2 + 4, dcy + dw * 0.25 - dh + 14);
      fctx.lineTo(dcx - dw / 2 - 20, dcy - dw * 0.25 - dh + 14);
      fctx.closePath();
      fctx.fill();
      fctx.strokeStyle = '#d4b882';
      fctx.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5;
        const ax = dcx - dw / 2 - 12 + (dw + 24) * t;
        const ay = dcy - dw * 0.25 - dh + 2 + (dw + 24) * 0.5 * t;
        fctx.beginPath(); fctx.moveTo(ax, ay); fctx.lineTo(ax - 8, ay + 12); fctx.stroke();
      }
      // Wooden shop crate near right edge of storefront
      px(fctx, bS.x - 18, bS.y - 12, 11, 10, '#664628');
      px(fctx, bS.x - 18, bS.y - 12, 11, 3, '#855f38');
    }
  } else {
    // Watchtower arrow slits & battlement parapet (箭塔)
    px(fctx, (bW.x + bS.x) / 2 - 2, (bW.y + bS.y) / 2 - 66, 4, 15, '#120d09');
    px(fctx, (bW.x + bS.x) / 2 - 2, (bW.y + bS.y) / 2 - 36, 4, 14, '#120d09');
    px(fctx, (bS.x + bE.x) / 2 - 2, (bS.y + bE.y) / 2 - 66, 4, 15, '#0e0a07');
    px(fctx, (bS.x + bE.x) / 2 - 2, (bS.y + bE.y) / 2 - 36, 4, 14, '#0e0a07');
    // Overhanging wooden/stone battlement deck
    const tS = { x: bS.x, y: bS.y - wallH };
    const tW = { x: bW.x - 8, y: bW.y - wallH - 2 };
    const tE = { x: bE.x + 8, y: bE.y - wallH - 2 };
    const tN = { x: bN.x, y: bN.y - wallH - 6 };
    fctx.fillStyle = '#7d6b52';
    fctx.beginPath();
    fctx.moveTo(tN.x, tN.y); fctx.lineTo(tE.x, tE.y);
    fctx.lineTo(tS.x, tS.y + 4); fctx.lineTo(tW.x, tW.y);
    fctx.closePath();
    fctx.fill();
    // Crenelations around perimeter
    for (let i = 0; i < 4; i++) {
      const f = i / 3;
      const mx = tW.x + (tS.x - tW.x) * f - 4;
      const my = tW.y + (tS.y - tW.y) * f - 10;
      px(fctx, mx, my, 10, 12, '#826e52');
      const mx2 = tS.x + (tE.x - tS.x) * f - 4;
      const my2 = tS.y + (tE.y - tS.y) * f - 10;
      px(fctx, mx2, my2, 10, 12, '#544634');
    }
    // Red watchtower war flag on top
    px(fctx, cx - 2, tN.y - 36, 3, 44, '#47311c');
    fctx.fillStyle = '#a8261a';
    fctx.beginPath();
    fctx.moveTo(cx + 1, tN.y - 34);
    fctx.lineTo(cx + 26, tN.y - 26);
    fctx.lineTo(cx + 1, tN.y - 16);
    fctx.closePath();
    fctx.fill();
  }

  // 5) Isometric Overhanging Eastern Tiled Roof (歇山飞檐瓦顶)
  if (!isTower) {
    const drawIsoRoof = (tierY: number, scale: number, peakH: number) => {
      const orx = rx * scale + 18;
      const ory = ry * scale + 10;
      const rS = { x: cx, y: tierY + ory };
      const rW = { x: cx - orx, y: tierY };
      const rE = { x: cx + orx, y: tierY };
      const rN = { x: cx, y: tierY - ory };
      // Ridge running along NW-SE axis (matching isometric orientation!)
      const ridgeHalfX = orx * 0.36;
      const ridgeHalfY = ory * 0.36;
      const rTopL = { x: cx - ridgeHalfX, y: tierY - peakH - ridgeHalfY * 0.55 };
      const rTopR = { x: cx + ridgeHalfX, y: tierY - peakH + ridgeHalfY * 0.55 };

      // Dark eave underside shadow band
      fctx.fillStyle = '#18110b';
      fctx.beginPath();
      fctx.moveTo(rW.x, rW.y + 4);
      fctx.lineTo(rS.x, rS.y + 5);
      fctx.lineTo(rE.x, rE.y + 4);
      fctx.lineTo(rS.x, rS.y - 2);
      fctx.closePath();
      fctx.fill();

      // Rear-left NW slope
      fctx.fillStyle = shadeHex(roofLit, 1.06);
      fctx.beginPath();
      fctx.moveTo(rW.x, rW.y);
      fctx.lineTo(rN.x, rN.y);
      fctx.lineTo(rTopL.x, rTopL.y);
      fctx.closePath();
      fctx.fill();

      // Rear-right NE slope
      fctx.fillStyle = shadeHex(roofShade, 0.92);
      fctx.beginPath();
      fctx.moveTo(rN.x, rN.y);
      fctx.lineTo(rE.x, rE.y);
      fctx.lineTo(rTopR.x, rTopR.y);
      fctx.lineTo(rTopL.x, rTopL.y);
      fctx.closePath();
      fctx.fill();

      // Front-left SW sunlit main roof slope
      fctx.fillStyle = roofLit;
      fctx.beginPath();
      fctx.moveTo(rW.x, rW.y);
      fctx.quadraticCurveTo(rW.x + orx * 0.45, rS.y - ory * 0.25, rS.x, rS.y);
      fctx.lineTo(rTopR.x, rTopR.y);
      fctx.lineTo(rTopL.x, rTopL.y);
      fctx.closePath();
      fctx.fill();

      // Corrugated roof tile ribs on SW slope
      const ribs = isPalace ? 14 : 9;
      for (let i = 1; i < ribs; i++) {
        const t = i / ribs;
        const bx = rW.x + (rS.x - rW.x) * t;
        const by = rW.y + (rS.y - rW.y) * t;
        const tx = rTopL.x + (rTopR.x - rTopL.x) * t;
        const ty = rTopL.y + (rTopR.y - rTopL.y) * t;
        fctx.strokeStyle = 'rgba(12,8,5,0.45)';
        fctx.lineWidth = 1;
        fctx.beginPath(); fctx.moveTo(tx, ty); fctx.lineTo(bx, by); fctx.stroke();
        fctx.strokeStyle = 'rgba(255,235,190,0.16)';
        fctx.beginPath(); fctx.moveTo(tx + 1, ty); fctx.lineTo(bx + 1, by); fctx.stroke();
      }

      // Front-right SE shaded hip slope
      fctx.fillStyle = roofShade;
      fctx.beginPath();
      fctx.moveTo(rS.x, rS.y);
      fctx.quadraticCurveTo(rE.x - orx * 0.4, rS.y - ory * 0.25, rE.x, rE.y);
      fctx.lineTo(rTopR.x, rTopR.y);
      fctx.closePath();
      fctx.fill();
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        const bx = rS.x + (rE.x - rS.x) * t;
        const by = rS.y + (rE.y - rS.y) * t;
        fctx.strokeStyle = 'rgba(8,6,4,0.48)';
        fctx.beginPath(); fctx.moveTo(rTopR.x, rTopR.y); fctx.lineTo(bx, by); fctx.stroke();
      }

      // Ornamental ridge beam & upturned flying-eave corner finials (正脊与飞檐)
      fctx.strokeStyle = roofRidge;
      fctx.lineWidth = isPalace ? 4 : 3;
      fctx.beginPath();
      fctx.moveTo(rTopL.x, rTopL.y);
      fctx.lineTo(rTopR.x, rTopR.y);
      fctx.stroke();
      // Hip ridge ribs
      fctx.lineWidth = 1.6;
      fctx.beginPath();
      fctx.moveTo(rTopL.x, rTopL.y); fctx.lineTo(rW.x - 3, rW.y - 3);
      fctx.moveTo(rTopR.x, rTopR.y); fctx.lineTo(rS.x, rS.y + 1);
      fctx.moveTo(rTopR.x, rTopR.y); fctx.lineTo(rE.x + 3, rE.y - 3);
      fctx.stroke();
      // Gold dragon-tail finials (鸱吻)
      px(fctx, rTopL.x - 3, rTopL.y - 6, 5, 6, roofRidge);
      px(fctx, rTopR.x - 2, rTopR.y - 6, 5, 6, roofRidge);
    };

    const eaveY = bW.y - wallH + 6;
    drawIsoRoof(eaveY, 1.0, isPalace ? 52 : 40);
    if (isPalace) {
      // Second imperial double-eave tier (重檐歇山顶)
      px(fctx, cx - 58, eaveY - 62, 116, 26, '#5c2019');
      px(fctx, cx, eaveY - 62, 58, 26, '#40140f');
      // Gold plaque beneath upper roof
      px(fctx, cx - 18, eaveY - 52, 36, 12, '#1f140a');
      fctx.strokeStyle = '#e8bd58';
      fctx.lineWidth = 1.5;
      fctx.strokeRect(cx - 18, eaveY - 52, 36, 12);
      px(fctx, cx - 10, eaveY - 48, 20, 4, '#f2cc68');
      drawIsoRoof(eaveY - 54, 0.64, 42);
    }
  }

  const outlined = applyPixelOutline(fg, 14, 10, 7, 230);
  ctx.drawImage(outlined, 0, 0);
  return c;
}

// ==================== 4. SABUK CASTLE MONUMENTAL GATEHOUSE ====================
function bakeSabukGate(state: 'intact' | 'damaged' | 'broken'): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(340, 176);
  const [fg, fctx] = makeCanvas(340, 176);

  if (state === 'broken') {
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath(); ctx.ellipse(170, 144, 142, 22, 0, 0, Math.PI * 2); ctx.fill();
    // Ruined flanking sandstone bastions
    px(fctx, 18, 42, 62, 106, '#69563c');
    px(fctx, 52, 42, 28, 106, '#473927');
    px(fctx, 260, 42, 62, 106, '#5e4c35');
    px(fctx, 294, 42, 28, 106, '#3b2f20');
    px(fctx, 14, 34, 70, 12, '#856e4d');
    px(fctx, 256, 34, 70, 12, '#735e42');
    // Charred rubble & shattered iron-studded oak planks
    for (let i = 0; i < 24; i++) {
      const rx = 80 + hash2d(i, 1, 77) * 168;
      const ry = 122 + hash2d(i, 2, 77) * 28;
      px(fctx, rx, ry, 10 + (i % 3) * 5, 5, i % 3 === 0 ? '#2e1d10' : i % 3 === 1 ? '#5c4b36' : '#3a3e42');
    }
    px(fctx, 118, 134, 7, 5, '#ff6b22');
    px(fctx, 206, 130, 6, 4, '#ffa94d');
    ctx.drawImage(applyPixelOutline(fg, 14, 10, 7, 230), 0, 0);
    return c;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.beginPath(); ctx.ellipse(170, 148, 152, 24, 0, 0, Math.PI * 2); ctx.fill();

  // Main sandstone gatehouse wall
  px(fctx, 18, 30, 304, 120, '#69563c');
  px(fctx, 170, 30, 152, 120, '#594832');
  // Ashlar masonry courses & weathering
  for (let y = 42; y < 146; y += 12) {
    fctx.strokeStyle = 'rgba(18,12,8,0.48)';
    fctx.lineWidth = 1;
    fctx.beginPath(); fctx.moveTo(18, y); fctx.lineTo(322, y); fctx.stroke();
    const off = ((y / 12) % 2) * 14;
    for (let x = 28 + off; x < 316; x += 28) {
      fctx.beginPath(); fctx.moveTo(x, y); fctx.lineTo(x, y - 12); fctx.stroke();
    }
  }
  // Overhanging parapet cornice & crenelations
  px(fctx, 12, 18, 316, 15, '#856e4d');
  px(fctx, 12, 18, 316, 3, '#a38963');
  for (let x = 18; x < 312; x += 26) {
    px(fctx, x, 5, 16, 14, '#7d6748');
    px(fctx, x + 10, 5, 6, 14, '#54442e');
  }
  // Twin flanking bastion buttresses with burning braziers
  px(fctx, 18, 34, 54, 118, '#735e42');
  px(fctx, 268, 34, 54, 118, '#4f3f2c');
  px(fctx, 36, 62, 5, 16, '#120c08');
  px(fctx, 298, 62, 5, 16, '#120c08');

  // Stone arch voussoirs (拱券石块)
  fctx.fillStyle = '#473927';
  fctx.beginPath();
  fctx.moveTo(82, 150);
  fctx.lineTo(82, 74);
  fctx.arc(170, 74, 88, Math.PI, 0, false);
  fctx.lineTo(258, 150);
  fctx.closePath();
  fctx.fill();

  // Heavy oak double gate doors
  fctx.fillStyle = '#3d2413';
  fctx.beginPath();
  fctx.moveTo(92, 150);
  fctx.lineTo(92, 78);
  fctx.arc(170, 78, 78, Math.PI, 0, false);
  fctx.lineTo(248, 150);
  fctx.closePath();
  fctx.fill();
  // Vertical oak planks
  fctx.strokeStyle = '#1f1108';
  fctx.lineWidth = 2;
  for (let x = 104; x < 244; x += 14) {
    fctx.beginPath(); fctx.moveTo(x, 22); fctx.lineTo(x, 150); fctx.stroke();
  }
  px(fctx, 168, 22, 4, 128, '#100804');
  // Iron reinforcement bands & rivets
  for (const iy of [66, 98, 128]) {
    px(fctx, 94, iy, 152, 7, '#2f3439');
    px(fctx, 94, iy, 152, 2, '#5a626b');
    for (let sx = 102; sx < 242; sx += 16) {
      px(fctx, sx, iy + 2, 4, 4, '#a6b0b8');
    }
  }
  // Ornate brass lion-head gate knockers
  for (const kx of [150, 190]) {
    px(fctx, kx - 6, 92, 12, 10, '#a67b2e');
    fctx.strokeStyle = '#e8c15a';
    fctx.lineWidth = 3;
    fctx.beginPath(); fctx.arc(kx, 106, 7, 0, Math.PI * 2); fctx.stroke();
  }
  // Sabuk carved stone plaque above arch
  px(fctx, 128, 24, 84, 16, '#261a10');
  fctx.strokeStyle = '#d9b252';
  fctx.lineWidth = 1.5;
  fctx.strokeRect(128, 24, 84, 16);
  px(fctx, 144, 30, 52, 4, '#e6be5a');

  if (state === 'damaged') {
    fctx.strokeStyle = '#090503';
    fctx.lineWidth = 5;
    fctx.beginPath();
    fctx.moveTo(118, 72); fctx.lineTo(148, 106); fctx.lineTo(136, 146);
    fctx.moveTo(216, 60); fctx.lineTo(188, 96); fctx.lineTo(208, 138);
    fctx.stroke();
    px(fctx, 144, 106, 22, 28, '#140804');
    px(fctx, 148, 122, 10, 10, '#ff521b');
    px(fctx, 151, 126, 4, 4, '#fff3bf');
    px(fctx, 194, 86, 8, 8, '#ff922b');
  }

  ctx.drawImage(applyPixelOutline(fg, 14, 10, 7, 235), 0, 0);
  return c;
}

function bakePortal(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(72, 52);
  // Ancient carved stone ring base
  ctx.strokeStyle = 'rgba(92,82,66,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(36, 28, 27, 14, 0, 0, Math.PI * 2); ctx.stroke();
  // Ethereal blue-white Mir teleport vortex
  const grad = ctx.createRadialGradient(36, 28, 2, 36, 28, 27);
  grad.addColorStop(0, 'rgba(225,248,255,0.96)');
  grad.addColorStop(0.38, 'rgba(82,182,255,0.68)');
  grad.addColorStop(0.74, 'rgba(38,98,196,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(36, 28, 29, 15, 0, 0, Math.PI * 2); ctx.fill();
  // Inner rune rings
  ctx.strokeStyle = 'rgba(215,245,255,0.82)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(36, 28, 18, 9, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(130,210,255,0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(36, 28, 10, 5, 0, 0, Math.PI * 2); ctx.stroke();
  return c;
}

function bakeFlameTongue(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(28, 40);
  const lean = frame === 0 ? -2 : frame === 1 ? 2 : 0;
  const hMul = frame === 0 ? 1 : frame === 1 ? 0.88 : 1.08;
  // Base ember pool
  ctx.fillStyle = 'rgba(180,42,10,0.48)';
  ctx.beginPath(); ctx.ellipse(14, 34, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Outer crimson-orange flame
  ctx.fillStyle = 'rgba(224,62,16,0.88)';
  ctx.beginPath();
  ctx.moveTo(5, 34);
  ctx.quadraticCurveTo(4 + lean, 20, 14 + lean * 1.4, 34 - 28 * hMul);
  ctx.quadraticCurveTo(24 + lean, 20, 23, 34);
  ctx.closePath();
  ctx.fill();
  // Mid amber flame
  ctx.fillStyle = 'rgba(255,152,44,0.92)';
  ctx.beginPath();
  ctx.moveTo(8, 34);
  ctx.quadraticCurveTo(8 + lean * 0.7, 24, 14 + lean, 34 - 20 * hMul);
  ctx.quadraticCurveTo(20 + lean * 0.7, 24, 20, 34);
  ctx.closePath();
  ctx.fill();
  // White-hot core
  ctx.fillStyle = 'rgba(255,245,195,0.95)';
  ctx.beginPath();
  ctx.moveTo(11, 34);
  ctx.lineTo(14 + lean * 0.4, 34 - 11 * hMul);
  ctx.lineTo(17, 34);
  ctx.closePath();
  ctx.fill();
  // Floating pixel spark
  px(ctx, 12 + lean * 2, 34 - 31 * hMul, 2, 2, '#ffe066');
  return c;
}

// ==================== 5. SEMI-REALISTIC CHARACTER, NPC & MONSTER SPRITE CACHING ====================
export function getCharacterTextureKey(
  scene: Phaser.Scene,
  playerClass: PlayerClass,
  gender: Gender,
  armor: ArmorVisual,
  weapon: WeaponVisual,
  dir: number,
  pose: CharPose,
  guildTint?: string,
  helmet: HelmetVisual = 'none'
): string {
  const key = `ch3_${playerClass[0]}${gender[0]}_${armor}_${weapon}_${helmet}_${dir}_${pose}_${guildTint || 'n'}`;
  if (scene.textures.exists(key)) return key;
  const canvas = renderHumanCharacterCanvas(playerClass, gender, armor, weapon, dir, pose, guildTint, helmet);
  registerCanvas(scene, key, canvas);
  return key;
}

export function getCharacterPreviewUrl(
  playerClass: PlayerClass,
  gender: Gender,
  armor: ArmorVisual,
  weapon: WeaponVisual,
  helmet: HelmetVisual = 'none',
  guildTint?: string,
  dir = 4
): string {
  if (playerClass === 'warrior') {
    preloadV2CharacterPreviewSheets();
    const isUpgraded =
      armor !== 'cloth' ||
      (weapon !== 'none' && weapon !== 'wood');
    const tier = isUpgraded ? 'armored' : 'starter';
    const sheetImg = charPreviewSheetCache.get(tier);
    if (sheetImg && sheetImg.complete && sheetImg.naturalWidth >= 1024) {
      const v2Key = `v2_preview_${tier}_${dir}`;
      const cachedV2 = charPreviewCache.get(v2Key);
      if (cachedV2) return cachedV2;
      const safeDir = ((dir % 8) + 8) % 8;
      const spec = (tier === 'armored' ? ARMORED_PREVIEW_FRAME_BY_DIR : STARTER_PREVIEW_FRAME_BY_DIR)[safeDir];
      const cellW = Math.floor(sheetImg.naturalWidth / 4);
      const cellH = Math.floor(sheetImg.naturalHeight / 4);
      const col = spec.frame % 4;
      const row = Math.floor(spec.frame / 4);
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (spec.flipX) {
        ctx.translate(256, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(sheetImg, col * cellW, row * cellH, cellW, cellH, 0, 0, 256, 256);
      const url = c.toDataURL();
      charPreviewCache.set(v2Key, url);
      return url;
    }
  }

  const key = `v3_${playerClass}_${gender}_${armor}_${weapon}_${helmet}_${guildTint || 'n'}_${dir}`;
  const cached = charPreviewCache.get(key);
  if (cached) return cached;
  const c = renderHumanCharacterCanvas(playerClass, gender, armor, weapon, dir, 'idle', guildTint, helmet);
  const url = c.toDataURL();
  charPreviewCache.set(key, url);
  return url;
}

export function getNpcTextureKey(
  scene: Phaser.Scene,
  role: NpcRole,
  npcName: string,
  pose: NpcPose = 'idle',
  dir = 4
): string {
  const isStatue = npcName.includes('雕像');
  if (!isStatue) {
    let v2Key: string | null = null;
    if (role === 'veteran') v2Key = 'v2_npc_veteran';
    else if (role === 'guard') v2Key = 'v2_npc_guard';
    else if (role === 'book' || role === 'warehouse') v2Key = 'v2_npc_scholar';
    else if (role === 'weapon' || role === 'armor' || role === 'potion' || role === 'grocer') v2Key = 'v2_npc_merchant';
    if (v2Key && scene.textures.exists(v2Key)) return v2Key;
  }
  const normDir = dir === 1 || dir === 2 || dir === 3 ? 3 : dir === 5 || dir === 6 || dir === 7 ? 5 : 4;
  const key = isStatue ? `npc3_statue` : `npc3_${role}_${pose}_${normDir}`;
  if (scene.textures.exists(key)) return key;
  const canvas = renderNpcCanvas(role, npcName, pose, normDir);
  registerCanvas(scene, key, canvas);
  return key;
}

export function getMonsterTextureKey(
  scene: Phaser.Scene,
  archetype: MonsterArchetype,
  primary: string,
  secondary: string,
  pose: MonsterPose,
  dirOrFlip: number | boolean,
  tier: MonsterConfig['tier'] = 'normal'
): string {
  if (tier === 'starter' || tier === 'normal') {
    if (archetype === 'scarecrow' && scene.textures.exists('v2_mon_scarecrow')) return 'v2_mon_scarecrow';
    if (archetype === 'cat' && scene.textures.exists('v2_mon_rakecat')) return 'v2_mon_rakecat';
    if (archetype === 'deer' && scene.textures.exists('v2_mon_deer')) return 'v2_mon_deer';
    if (archetype === 'chicken' && scene.textures.exists('v2_mon_chicken')) return 'v2_mon_chicken';
  }
  const dir = typeof dirOrFlip === 'boolean' ? (dirOrFlip ? 6 : 2) : dirOrFlip;
  const facingLeft = dir === 5 || dir === 6 || dir === 7 ? 1 : 0;
  const key = `mn3_${archetype}_${tier}_${primary}_${secondary}_${pose}_${facingLeft}`;
  if (scene.textures.exists(key)) return key;
  const canvas = renderMonsterCanvas(archetype, primary, secondary, pose, dir, tier);
  registerCanvas(scene, key, canvas);
  return key;
}

// ==================== 7. CRISP OUTLINED RETRO ITEM ICONS ====================
export function drawItemIconCanvas(iconKey: string, color: string): HTMLCanvasElement {
  const [fg, ctx] = makeCanvas(32, 32);
  const hi = shadeHex(color, 1.38);
  const lo = shadeHex(color, 0.56);

  if (iconKey.startsWith('sword_') || iconKey.startsWith('blade_') || iconKey === 'mace_judge' || iconKey === 'axe_lianyu') {
    ctx.save();
    ctx.translate(16, 16);
    ctx.rotate(-Math.PI / 4);
    px(ctx, -12, -2, 6, 4, '#5c3f24');
    px(ctx, -6, -5, 3, 10, '#d4ab4e');
    if (iconKey === 'axe_lianyu') {
      px(ctx, -3, -2, 16, 4, '#5c4028');
      px(ctx, 5, -9, 9, 18, color);
      px(ctx, 11, -8, 3, 16, hi);
    } else if (iconKey === 'blade_dragon') {
      px(ctx, -3, -4, 17, 8, color);
      px(ctx, -2, -4, 15, 3, hi);
      px(ctx, 10, -5, 5, 6, '#fff3bf');
    } else if (iconKey === 'mace_judge') {
      px(ctx, -3, -3, 17, 6, color);
      px(ctx, 4, -4, 3, 8, lo);
      px(ctx, 10, -4, 3, 8, hi);
    } else {
      const thick = iconKey.startsWith('blade_') ? 5 : 3;
      px(ctx, -3, -thick / 2, 16, thick, color);
      px(ctx, -2, -thick / 2, 14, 1, '#ffffff');
    }
    ctx.restore();
  } else if (iconKey.startsWith('staff_')) {
    ctx.save();
    ctx.translate(16, 16);
    ctx.rotate(-Math.PI / 4);
    px(ctx, -13, -1.5, 22, 3, '#6e5236');
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(10, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    px(ctx, 9, -2, 2, 2, '#ffffff');
    ctx.restore();
  } else if (iconKey === 'fan_xiaoyao') {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(16, 26); ctx.arc(16, 26, 17, -Math.PI * 0.82, -Math.PI * 0.18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7d2018'; ctx.lineWidth = 1.5; ctx.stroke();
    px(ctx, 14, 24, 4, 5, '#4a2e1a');
  } else if (iconKey.startsWith('armor_')) {
    px(ctx, 8, 7, 16, 18, color);
    px(ctx, 8, 7, 6, 18, hi);
    px(ctx, 4, 8, 5, 10, lo);
    px(ctx, 23, 8, 5, 10, lo);
    px(ctx, 11, 7, 10, 4, '#1a140e');
    px(ctx, 10, 11, 12, 3, hi);
    px(ctx, 8, 19, 16, 3, '#2b2016');
    px(ctx, 14, 19, 4, 3, '#e8c456');
  } else if (iconKey === 'helmet') {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(16, 18, 9, Math.PI, 0); ctx.lineTo(25, 24); ctx.lineTo(7, 24); ctx.closePath(); ctx.fill();
    px(ctx, 10, 17, 12, 3, '#17120e');
    px(ctx, 15, 7, 2, 12, hi);
  } else if (iconKey === 'necklace') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(16, 13, 8, 0.2, Math.PI - 0.2); ctx.stroke();
    px(ctx, 13, 19, 6, 7, hi);
    px(ctx, 15, 21, 2, 3, '#ffffff');
  } else if (iconKey === 'bracelet') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(16, 16, 8, 6, -0.3, 0, Math.PI * 2); ctx.stroke();
    px(ctx, 18, 10, 4, 3, '#ffffff');
  } else if (iconKey === 'ring' || iconKey === 'ring_special') {
    ctx.strokeStyle = iconKey === 'ring_special' ? '#e8c456' : color;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(16, 18, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(16, 11, iconKey === 'ring_special' ? 4.5 : 3.2, 0, Math.PI * 2); ctx.fill();
    px(ctx, 15, 9, 2, 2, '#ffffff');
  } else if (iconKey.startsWith('potion_') || iconKey.startsWith('oil_')) {
    px(ctx, 13, 5, 6, 4, '#8c6943');
    px(ctx, 12, 9, 8, 4, '#cbd4dc');
    ctx.fillStyle = lo;
    ctx.beginPath(); ctx.arc(16, 19, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(16, 20, 7, 0, Math.PI * 2); ctx.fill();
    px(ctx, 12, 15, 3, 4, '#ffffff');
  } else if (iconKey.startsWith('scroll_')) {
    px(ctx, 8, 7, 16, 18, color);
    px(ctx, 6, 6, 20, 4, '#6b4e2e');
    px(ctx, 6, 22, 20, 4, '#6b4e2e');
    px(ctx, 11, 13, 10, 2, '#4a3520');
    px(ctx, 11, 17, 7, 2, '#4a3520');
  } else if (iconKey.startsWith('book')) {
    px(ctx, 7, 6, 18, 20, color);
    px(ctx, 7, 6, 4, 20, lo);
    px(ctx, 13, 10, 9, 3, '#f2e4c4');
    px(ctx, 13, 16, 7, 2, hi);
    if (iconKey === 'book_rare') {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(7.5, 6.5, 17, 19);
    }
  } else if (iconKey === 'horn_woma') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(8, 22); ctx.quadraticCurveTo(18, 24, 24, 10); ctx.stroke();
    px(ctx, 21, 7, 6, 5, '#fff3bf');
  } else if (iconKey === 'gold') {
    for (const [gx, gy] of [[11, 21], [19, 21], [15, 18], [13, 15], [18, 16]]) {
      ctx.fillStyle = '#e8b838';
      ctx.beginPath(); ctx.ellipse(gx, gy, 4.5, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a5514'; ctx.lineWidth = 1; ctx.stroke();
    }
  } else {
    px(ctx, 8, 8, 16, 16, color);
  }
  return applyPixelOutline(fg, 10, 8, 6, 220);
}

export function getItemIconUrl(iconKey: string, color: string): string {
  const v2Url = V2_ICON_URL_MAP[iconKey];
  if (v2Url) return v2Url;
  const k = `${iconKey}_${color}`;
  const cached = itemIconDataUrlCache.get(k);
  if (cached) return cached;
  const url = drawItemIconCanvas(iconKey, color).toDataURL();
  itemIconDataUrlCache.set(k, url);
  return url;
}

export function getLootTextureKey(scene: Phaser.Scene, iconKey: string, color: string): string {
  const key = `loot_${iconKey}_${color}`;
  if (!scene.textures.exists(key)) {
    registerCanvas(scene, key, drawItemIconCanvas(iconKey, color));
  }
  return key;
}

// ==================== 8. CORE ATLAS REGISTRATION ====================
export function bakeCoreTextures(scene: Phaser.Scene) {
  const tileKinds = [
    TileKind.Grass, TileKind.GrassDark, TileKind.Dirt, TileKind.Stone, TileKind.SafeStone,
    TileKind.Sand, TileKind.SandStone, TileKind.CaveFloor, TileKind.CaveWall, TileKind.Water,
    TileKind.TempleFloor, TileKind.RedMoonFloor, TileKind.Carpet, TileKind.WoodFloor,
    TileKind.CityWall, TileKind.CityGate,
  ];
  for (const tk of tileKinds) {
    for (let v = 0; v < 4; v++) {
      registerCanvas(scene, `tile_${tk}_${v}`, bakeGroundTile(tk, v, 'default'));
    }
  }

  // Regional high-character overrides for our 5 signature maps!
  for (let v = 0; v < 4; v++) {
    registerCanvas(scene, `tile_tomb_floor_${v}`, bakeGroundTile(TileKind.TempleFloor, v, 'tomb'));
    registerCanvas(scene, `tile_tomb_wall_${v}`, bakeGroundTile(TileKind.CaveWall, v, 'tomb'));
    registerCanvas(scene, `tile_zuma_floor_${v}`, bakeGroundTile(TileKind.TempleFloor, v, 'zuma'));
    registerCanvas(scene, `tile_zuma_wall_${v}`, bakeGroundTile(TileKind.CaveWall, v, 'zuma'));
    registerCanvas(scene, `tile_biqi_wall_${v}`, bakeGroundTile(TileKind.CityWall, v, 'biqi_wall'));
    registerCanvas(scene, `tile_desert_wall_${v}`, bakeGroundTile(TileKind.CityWall, v, 'desert_wall'));
  }

  const propKinds = [
    'tree_pine', 'tree_ginkgo', 'tree_dead', 'rock', 'pillar', 'zuma_pillar', 'tomb_pillar',
    'statue', 'torch', 'brazier', 'lantern_post', 'well', 'anvil', 'crate', 'stall',
    'bones', 'coffin', 'cactus', 'palm',
  ];
  for (const pk of propKinds) {
    registerCanvas(scene, `prop_${pk}`, bakeProp(pk));
  }
  registerCanvas(scene, 'prop_banner_red', bakeProp('banner', '#9c2d1f'));
  registerCanvas(scene, 'prop_banner_blue', bakeProp('banner', '#2c68a6'));
  registerCanvas(scene, 'prop_banner_gold', bakeProp('banner', '#b88628'));

  for (const st of ['house', 'shop', 'palace', 'temple', 'tower', 'desert_house', 'desert_shop'] as const) {
    registerCanvas(scene, `bldg_${st}`, bakeBuilding(st));
  }

  registerCanvas(scene, 'sabuk_gate_intact', bakeSabukGate('intact'));
  registerCanvas(scene, 'sabuk_gate_damaged', bakeSabukGate('damaged'));
  registerCanvas(scene, 'sabuk_gate_broken', bakeSabukGate('broken'));
  registerCanvas(scene, 'portal_swirl', bakePortal());
  registerCanvas(scene, 'loot_gold', drawItemIconCanvas('gold', '#e8b838'));

  // Multi-frame pixel flame tongues for firewalls & animated torches
  for (let f = 0; f < 3; f++) {
    registerCanvas(scene, `flame_tongue_${f}`, bakeFlameTongue(f));
  }

  // Warm flickering torch halo
  const [lc, lctx] = makeCanvas(200, 128);
  const lg = lctx.createRadialGradient(100, 64, 4, 100, 64, 96);
  lg.addColorStop(0, 'rgba(255,178,78,0.42)');
  lg.addColorStop(0.42, 'rgba(255,118,34,0.18)');
  lg.addColorStop(0.75, 'rgba(180,62,14,0.06)');
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  lctx.fillStyle = lg;
  lctx.fillRect(0, 0, 200, 128);
  registerCanvas(scene, 'torch_glow', lc);

  // Classic 1.76 Mir player wax-candle / lantern halo in dark dungeons
  const [pc, pctx] = makeCanvas(340, 220);
  const pg = pctx.createRadialGradient(170, 110, 10, 170, 110, 165);
  pg.addColorStop(0, 'rgba(255,212,135,0.22)');
  pg.addColorStop(0.5, 'rgba(220,148,64,0.09)');
  pg.addColorStop(1, 'rgba(0,0,0,0)');
  pctx.fillStyle = pg;
  pctx.fillRect(0, 0, 340, 220);
  registerCanvas(scene, 'candle_aura', pc);
}
