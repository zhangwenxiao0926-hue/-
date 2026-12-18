import Phaser from 'phaser';
import { ArmorVisual, Gender, MonsterArchetype, PlayerClass, WeaponVisual } from '../types';
import { TileKind } from '../config/maps';

export const TILE_W = 64;
export const TILE_H = 32;
export const WALL_TILE_H = 92; // Taller 2.5D extruded fortress & cave walls

export type HelmetVisual = 'none' | 'bronze' | 'skull' | 'blackiron' | 'god';
export type CharPose = 'idle' | 'walk0' | 'walk1' | 'walk2' | 'walk3' | 'attack' | 'cast' | 'hit' | 'dead';

const itemIconDataUrlCache = new Map<string, string>();
const charPreviewCache = new Map<string, string>();
const shadeHexCache = new Map<string, string>();
const scratchCanvasPool = new Map<string, [HTMLCanvasElement, CanvasRenderingContext2D]>();
const outlineImgDataPool = new Map<string, ImageData>();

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

function registerCanvas(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement) {
  if (!scene.textures.exists(key)) {
    scene.textures.addCanvas(key, canvas);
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

  const outlined = applyPixelOutline(fg, 12, 9, 7, 210);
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

// ==================== 5. ANATOMICAL 8-DIRECTION RETRO PIXEL CHARACTER SPRITES ====================
function renderCharacterCanvas(
  playerClass: PlayerClass,
  gender: Gender,
  armor: ArmorVisual,
  weapon: WeaponVisual,
  dir: number,
  pose: CharPose,
  guildTint?: string,
  helmet: HelmetVisual = 'none'
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(80, 88);
  const [fg, fctx] = getScratchCanvas('char_fg', 80, 88);
  const cx = 40;
  const footY = 74;

  // Ground cast shadow (drawn directly on output canvas before outlined body)
  drawCastShadow(
    ctx,
    cx,
    footY + 1,
    pose === 'dead' ? 22 : 13,
    pose === 'dead' ? 8 : 5.5,
    pose === 'dead' ? 2 : 7,
    0.46
  );

  // Authentic 2003 1.76 Armor Palettes (布衣/轻盔/中盔/重盔-长袍-战衣/战神-恶魔-幽灵/天魔-法神-天尊)
  const armorPalettes: Record<
    PlayerClass,
    Record<ArmorVisual, { body: string; hi: string; lo: string; trim: string; cape?: string; shoulder?: boolean; aura?: string }>
  > = {
    warrior: {
      cloth: { body: '#736550', hi: '#8f7f66', lo: '#4d4233', trim: '#524432' },
      light: { body: '#4d5f6e', hi: '#6d8496', lo: '#313e48', trim: '#9caab5' },
      medium: { body: '#665642', hi: '#857056', lo: '#423628', trim: '#b39972' },
      heavy: { body: '#525e6b', hi: '#788899', lo: '#323a42', trim: '#c7d3de', cape: '#6b1f18', shoulder: true },
      epic: { body: '#6b532b', hi: '#96763f', lo: '#423218', trim: '#e0b854', cape: '#821c15', shoulder: true },
      god: { body: '#9e281d', hi: '#c94032', lo: '#5e140d', trim: '#ffd25a', cape: '#7d1410', shoulder: true, aura: 'rgba(255,190,72,0.22)' },
    },
    mage: {
      cloth: { body: '#736550', hi: '#8f7f66', lo: '#4d4233', trim: '#524432' },
      light: { body: '#415275', hi: '#5f749e', lo: '#28344c', trim: '#92a8d1' },
      medium: { body: '#543f66', hi: '#73598a', lo: '#342642', trim: '#b395c9' },
      heavy: { body: '#5c2648', hi: '#823b68', lo: '#38142b', trim: '#d494bd', cape: '#341540', shoulder: true },
      epic: { body: '#6e1e26', hi: '#99303b', lo: '#420f14', trim: '#e8a27c', cape: '#471018', shoulder: true },
      god: { body: '#7a1f44', hi: '#ab3262', lo: '#470f26', trim: '#f2c85b', cape: '#4c1030', shoulder: true, aura: 'rgba(235,140,210,0.2)' },
    },
    taoist: {
      cloth: { body: '#736550', hi: '#8f7f66', lo: '#4d4233', trim: '#524432' },
      light: { body: '#41635a', hi: '#5c877c', lo: '#273d38', trim: '#8ec2b4' },
      medium: { body: '#4c6150', hi: '#6b8570', lo: '#2e3d31', trim: '#b2c7a8' },
      heavy: { body: '#2b5950', hi: '#418073', lo: '#193630', trim: '#94dbc7', cape: '#1f3d38', shoulder: true },
      epic: { body: '#264b5e', hi: '#3c718c', lo: '#162d38', trim: '#a8e3d6', cape: '#18303d', shoulder: true },
      god: { body: '#bccbc5', hi: '#e3eee9', lo: '#7e918a', trim: '#3dc496', cape: '#236152', shoulder: true, aura: 'rgba(110,235,190,0.2)' },
    },
  };
  const pal = armorPalettes[playerClass][armor];

  if (pal.aura && pose !== 'dead') {
    const ag = ctx.createRadialGradient(cx, footY - 26, 2, cx, footY - 26, 22);
    ag.addColorStop(0, pal.aura);
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.fillRect(cx - 24, footY - 50, 48, 48);
  }

  if (pose === 'dead') {
    // Fallen armored hero silhouette
    px(fctx, cx - 18, footY - 6, 28, 9, pal.body);
    px(fctx, cx - 15, footY - 6, 20, 3, pal.hi);
    px(fctx, cx - 6, footY - 5, 4, 8, pal.trim);
    px(fctx, cx - 23, footY - 3, 7, 5, '#2b2017');
    px(fctx, cx + 10, footY - 6, 8, 8, '#d9b592');
    px(fctx, cx + 12, footY - 7, 6, 4, '#241a14');
    ctx.drawImage(applyPixelOutline(fg, 12, 9, 7, 235), 0, 0);
    return c;
  }

  // 8-direction geometry: 0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW
  const facingBack = dir === 0 || dir === 1 || dir === 7;
  const isSide = dir === 2 || dir === 6;
  const isDiag = dir === 1 || dir === 3 || dir === 5 || dir === 7;
  const facingX = dir === 1 || dir === 2 || dir === 3 ? 1 : dir === 5 || dir === 6 || dir === 7 ? -1 : 0;

  // Smooth 4-phase walk/run stride
  const stride =
    pose === 'walk0' ? 4 :
    pose === 'walk1' ? 1 :
    pose === 'walk2' ? -4 :
    pose === 'walk3' ? -1 : 0;
  const bob =
    pose === 'walk0' || pose === 'walk2' ? -2 :
    pose === 'attack' ? -1 :
    pose === 'cast' ? -1 : 0;
  const leanX = pose === 'attack' ? facingX * 3 : 0;

  const isFemale = gender === 'female';
  const baseTorsoW = isFemale ? 12 : playerClass === 'warrior' ? 16 : 14;
  const torsoW = isSide ? Math.round(baseTorsoW * 0.72) : isDiag ? Math.round(baseTorsoW * 0.9) : baseTorsoW;
  const torsoH = playerClass === 'warrior' ? 19 : 21;
  const bx = cx + leanX;
  const ty = footY - 35 + bob;
  const hitFlash = pose === 'hit';

  const bodyCol = hitFlash ? '#ff7c7c' : pal.body;
  const hiCol = hitFlash ? '#ffb8b8' : pal.hi;
  const loCol = hitFlash ? '#c94040' : pal.lo;
  const capeCol = guildTint || pal.cape;

  // Flowing back cape (drawn behind body when facing camera)
  if (capeCol && !facingBack) {
    const sway = stride * 0.6;
    fctx.fillStyle = shadeHex(capeCol, 0.78);
    fctx.beginPath();
    fctx.moveTo(bx - torsoW / 2 - 2, ty + 2);
    fctx.lineTo(bx + torsoW / 2 + 2, ty + 2);
    fctx.lineTo(bx + torsoW / 2 + 5 - sway, footY - 4);
    fctx.lineTo(bx - torsoW / 2 - 5 - sway, footY - 4);
    fctx.closePath();
    fctx.fill();
  }

  // Weapon renderer (all 16 iconic 1.76 silhouettes!)
  const drawWeapon = () => {
    if (weapon === 'none') return;
    const wSpecs: Record<
      WeaponVisual,
      { blade: string; hi: string; hilt: string; len: number; thick: number; glow?: string }
    > = {
      none: { blade: '', hi: '', hilt: '', len: 0, thick: 0 },
      wood: { blade: '#8f653b', hi: '#b58656', hilt: '#4a3019', len: 22, thick: 3 },
      iron: { blade: '#96a0a8', hi: '#d4dce3', hilt: '#5c4028', len: 25, thick: 3 },
      blade: { blade: '#c2ced6', hi: '#f2f7fa', hilt: '#8a5d32', len: 29, thick: 5 }, // 井中月弧刀
      heavy: { blade: '#8f4732', hi: '#d67858', hilt: '#4f3822', len: 31, thick: 4 }, // 炼狱巨斧
      judge: { blade: '#b89642', hi: '#ffe285', hilt: '#473018', len: 33, thick: 5, glow: 'rgba(245,198,84,0.42)' }, // 裁决之杖
      dragon: { blade: '#d99e26', hi: '#fff0a8', hilt: '#8c2218', len: 37, thick: 8, glow: 'rgba(255,175,45,0.58)' }, // 屠龙宝刀
      wand: { blade: '#5897bf', hi: '#b8e3ff', hilt: '#4a3220', len: 26, thick: 3 }, // 海魂叉
      staff: { blade: '#8a6642', hi: '#c99c6b', hilt: '#e0a23b', len: 30, thick: 3 }, // 魔杖
      bone: { blade: '#dfd9cc', hi: '#ffffff', hilt: '#5cd6ff', len: 33, thick: 3, glow: 'rgba(110,220,255,0.48)' }, // 骨玉权杖
      blood: { blade: '#c92e2e', hi: '#ff9696', hilt: '#2b1414', len: 29, thick: 3, glow: 'rgba(235,60,60,0.52)' }, // 血饮
      soul: { blade: '#9952e6', hi: '#e3c4ff', hilt: '#4a206b', len: 34, thick: 4, glow: 'rgba(180,102,255,0.58)' }, // 嗜魂法杖
      tao_sword: { blade: '#9eb5ab', hi: '#deede6', hilt: '#8f6e38', len: 25, thick: 3 },
      silver_snake: { blade: '#cfe8e2', hi: '#ffffff', hilt: '#4f8272', len: 27, thick: 3 },
      wuji: { blade: '#87643e', hi: '#c9a473', hilt: '#f0e2be', len: 30, thick: 3 },
      dragon_sword: { blade: '#45bf91', hi: '#b8ffdf', hilt: '#d9b24c', len: 31, thick: 3, glow: 'rgba(72,224,158,0.48)' }, // 龙纹剑
      fan: { blade: '#f0c456', hi: '#fff4bd', hilt: '#96281f', len: 20, thick: 11, glow: 'rgba(255,212,102,0.52)' }, // 逍遥扇
    };
    const ws = wSpecs[weapon];
    const side = facingX !== 0 ? facingX : 1;
    const hx = bx + side * (torsoW / 2 + 2);
    const hy = ty + (pose === 'cast' ? 1 : pose === 'attack' ? 8 : 11);

    fctx.save();
    fctx.translate(hx, hy);
    let ang = side > 0 ? -0.62 : Math.PI + 0.62;
    if (pose === 'attack') ang = side > 0 ? 0.68 : Math.PI - 0.68;
    else if (pose === 'cast') ang = -Math.PI / 2 + side * 0.22;
    else if (pose === 'walk0') ang += side * 0.16;
    else if (pose === 'walk2') ang -= side * 0.16;
    fctx.rotate(ang);

    if (ws.glow) {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(ang);
      ctx.fillStyle = ws.glow;
      ctx.fillRect(0, -ws.thick - 1, ws.len + 4, ws.thick * 2 + 3);
      ctx.restore();
    }

    if (weapon === 'fan') {
      fctx.fillStyle = ws.blade;
      fctx.beginPath();
      fctx.moveTo(0, 0);
      fctx.arc(0, 0, 17, -0.78, 0.78);
      fctx.closePath();
      fctx.fill();
      fctx.strokeStyle = ws.hilt;
      fctx.lineWidth = 1.6;
      fctx.stroke();
      fctx.strokeStyle = ws.hi;
      fctx.lineWidth = 1;
      for (let r = -0.45; r <= 0.45; r += 0.3) {
        fctx.beginPath(); fctx.moveTo(0, 0); fctx.lineTo(Math.cos(r) * 15, Math.sin(r) * 15); fctx.stroke();
      }
    } else if (weapon === 'heavy') {
      // 炼狱 double-bitted heavy battleaxe
      px(fctx, -4, -2, ws.len, 4, ws.hilt);
      fctx.fillStyle = ws.blade;
      fctx.beginPath();
      fctx.moveTo(ws.len - 12, -2);
      fctx.lineTo(ws.len - 2, -10);
      fctx.lineTo(ws.len + 3, -4);
      fctx.lineTo(ws.len + 3, 4);
      fctx.lineTo(ws.len - 2, 10);
      fctx.lineTo(ws.len - 12, 2);
      fctx.closePath();
      fctx.fill();
      px(fctx, ws.len - 2, -9, 3, 18, ws.hi);
    } else if (weapon === 'dragon') {
      // 屠龙宝刀 massive curved broadblade
      px(fctx, -5, -2, 8, 4, ws.hilt);
      px(fctx, 2, -6, 3, 12, '#ffd452');
      fctx.fillStyle = ws.blade;
      fctx.beginPath();
      fctx.moveTo(4, -3);
      fctx.lineTo(ws.len - 6, -5);
      fctx.lineTo(ws.len + 2, -1);
      fctx.lineTo(ws.len - 4, 5);
      fctx.lineTo(4, 3);
      fctx.closePath();
      fctx.fill();
      px(fctx, 6, -4, ws.len - 12, 2, ws.hi);
      px(fctx, 10, 0, ws.len - 18, 2, '#6e450c');
    } else if (weapon === 'judge') {
      // 裁决之杖 heavy segmented golden mace
      px(fctx, -4, -2, 8, 4, ws.hilt);
      px(fctx, 3, -3, ws.len - 2, 6, ws.blade);
      for (let s = 8; s < ws.len - 2; s += 7) {
        px(fctx, s, -4, 3, 8, ws.hi);
      }
    } else if (weapon === 'blade') {
      // 井中月 broad curved sabre
      px(fctx, -4, -2, 7, 4, ws.hilt);
      px(fctx, 2, -5, 2, 10, '#c9a24b');
      fctx.fillStyle = ws.blade;
      fctx.beginPath();
      fctx.moveTo(4, -2); fctx.lineTo(ws.len, -4); fctx.lineTo(ws.len + 2, 1); fctx.lineTo(ws.len - 6, 4); fctx.lineTo(4, 2);
      fctx.closePath();
      fctx.fill();
      px(fctx, 5, -3, ws.len - 6, 1.5, ws.hi);
    } else if (weapon === 'staff' || weapon === 'bone' || weapon === 'soul' || weapon === 'wuji') {
      px(fctx, -4, -1.5, ws.len, 3, ws.blade);
      px(fctx, -2, -1.5, ws.len - 4, 1, ws.hi);
      fctx.fillStyle = ws.hilt;
      fctx.beginPath(); fctx.arc(ws.len, 0, weapon === 'soul' ? 5 : 4, 0, Math.PI * 2); fctx.fill();
      px(fctx, ws.len - 1, -2, 2, 2, '#ffffff');
    } else if (weapon === 'wand') {
      // 海魂 trident
      px(fctx, -4, -1.5, ws.len - 4, 3, ws.hilt);
      px(fctx, ws.len - 6, -5, 2, 10, ws.blade);
      px(fctx, ws.len - 4, -5, 7, 2, ws.hi);
      px(fctx, ws.len - 4, -1, 9, 2, ws.hi);
      px(fctx, ws.len - 4, 3, 7, 2, ws.hi);
    } else {
      // Swords (木剑/铁剑/血饮/银蛇/龙纹)
      px(fctx, -4, -1.5, 6, 3, ws.hilt);
      px(fctx, 1, -4, 2, 8, '#c9a24b');
      px(fctx, 3, -ws.thick / 2, ws.len - 2, ws.thick, ws.blade);
      px(fctx, 4, -ws.thick / 2, ws.len - 4, 1, ws.hi);
    }
    fctx.restore();

    // Subtle metallic attack swing arc smear on melee attack frame
    if (pose === 'attack' && playerClass === 'warrior') {
      ctx.save();
      ctx.strokeStyle = weapon === 'dragon' ? 'rgba(255,212,102,0.58)' : 'rgba(235,242,250,0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, ty + 10, 26, side > 0 ? -0.9 : Math.PI - 0.5, side > 0 ? 0.65 : Math.PI + 0.9);
      ctx.stroke();
      ctx.restore();
    }
    // Cast sparkle at weapon tip
    if (pose === 'cast') {
      ctx.fillStyle = playerClass === 'mage' ? 'rgba(120,210,255,0.68)' : 'rgba(130,245,190,0.68)';
      ctx.beginPath();
      ctx.arc(hx + side * 6, hy - 22, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (facingBack) drawWeapon();

  // Legs / Armored Greaves / Flowing Mage-Taoist Robe Skirt
  if (playerClass === 'mage' || playerClass === 'taoist') {
    const skirtSway = stride * 0.45;
    fctx.fillStyle = loCol;
    fctx.beginPath();
    fctx.moveTo(bx - torsoW / 2, ty + 14);
    fctx.lineTo(bx + torsoW / 2, ty + 14);
    fctx.lineTo(bx + torsoW / 2 + 3 + skirtSway, footY - 3);
    fctx.lineTo(bx - torsoW / 2 - 3 + skirtSway, footY - 3);
    fctx.closePath();
    fctx.fill();
    // Lit fold on left of skirt + center embroidered sash panel
    fctx.fillStyle = bodyCol;
    fctx.beginPath();
    fctx.moveTo(bx - torsoW / 2, ty + 14);
    fctx.lineTo(bx + 1, ty + 14);
    fctx.lineTo(bx + skirtSway, footY - 3);
    fctx.lineTo(bx - torsoW / 2 - 2 + skirtSway, footY - 3);
    fctx.closePath();
    fctx.fill();
    if (!facingBack) {
      px(fctx, bx - 2 + facingX, ty + 15, 4, 16, pal.trim);
      px(fctx, bx - 1 + facingX, ty + 16, 2, 13, shadeHex(pal.trim, 0.72));
    }
    // Boots peeking beneath hem
    px(fctx, bx - 4 + stride * 0.5, footY - 4, 4, 4, '#241a12');
    px(fctx, bx + 1 - stride * 0.5, footY - 4, 4, 4, '#1b130d');
  } else {
    // Warrior articulated legs & knee-guard greaves
    const lLegX = isSide ? bx - 2 + stride : bx - 5 + Math.round(stride * 0.6);
    const rLegX = isSide ? bx - 2 - stride : bx + 1 - Math.round(stride * 0.6);
    const lFootY = footY - (pose === 'walk0' ? 2 : 0);
    const rFootY = footY - (pose === 'walk2' ? 2 : 0);
    // Thighs
    px(fctx, lLegX, ty + 17, 5, 10, '#362d26');
    px(fctx, rLegX, ty + 17, 5, 10, '#26201b');
    // Greaves & boots
    px(fctx, lLegX, lFootY - 10, 5, 10, pal.trim);
    px(fctx, lLegX, lFootY - 10, 2, 9, shadeHex(pal.trim, 1.2));
    px(fctx, lLegX, lFootY - 4, 6, 4, '#241a12');
    px(fctx, rLegX, rFootY - 10, 5, 10, shadeHex(pal.trim, 0.78));
    px(fctx, rLegX, rFootY - 4, 6, 4, '#1a120c');
    // Armored tasset loincloth flap
    px(fctx, bx - torsoW / 2 + 1, ty + 16, torsoW - 2, 5, bodyCol);
    px(fctx, bx - 2, ty + 16, 4, 6, pal.trim);
  }

  // Sculpted Torso / Cuirass / Robe Chest
  px(fctx, bx - torsoW / 2, ty, torsoW, torsoH, bodyCol);
  // Left sunlit bevel & right shaded bevel
  px(fctx, bx - torsoW / 2, ty, Math.max(2, Math.floor(torsoW * 0.3)), torsoH, hiCol);
  px(fctx, bx + torsoW / 2 - Math.max(2, Math.floor(torsoW * 0.28)), ty, Math.max(2, Math.floor(torsoW * 0.28)), torsoH, loCol);
  // Tapered waist for female silhouette
  if (isFemale && !isSide) {
    fctx.clearRect(Math.round(bx - torsoW / 2), Math.round(ty + 10), 1, 5);
    fctx.clearRect(Math.round(bx + torsoW / 2 - 1), Math.round(ty + 10), 1, 5);
  }
  // Ornate breastplate trim / collar / Taoist-Mage lapel
  px(fctx, bx - torsoW / 2 + 2, ty + 2, torsoW - 4, 3, pal.trim);
  if (armor === 'epic' || armor === 'god') {
    px(fctx, bx - 3, ty + 5, 6, 5, pal.trim);
    px(fctx, bx - 1, ty + 6, 2, 3, '#fff0b3');
  }
  // Leather belt & bronze/gold buckle
  px(fctx, bx - torsoW / 2, ty + 13, torsoW, 3, '#261b12');
  if (!facingBack) {
    px(fctx, bx - 2 + facingX, ty + 13, 4, 3, '#e0b854');
  }

  // Broad armored pauldrons (护肩) on heavy/epic/god armors
  if (pal.shoulder) {
    px(fctx, bx - torsoW / 2 - 4, ty - 1, 6, 7, pal.trim);
    px(fctx, bx - torsoW / 2 - 4, ty - 1, 4, 2, '#fff4cf');
    px(fctx, bx + torsoW / 2 - 2, ty - 1, 6, 7, shadeHex(pal.trim, 0.8));
  }

  // Arms & gauntlets
  const armY = pose === 'cast' ? ty - 4 : ty + 3;
  const armLOff = stride * 0.5;
  px(fctx, bx - torsoW / 2 - 3, armY + armLOff, 4, 11, hiCol);
  px(fctx, bx - torsoW / 2 - 3, armY + armLOff + 8, 4, 3, '#d9b592');
  px(fctx, bx + torsoW / 2 - 1, armY - armLOff, 4, 11, loCol);
  px(fctx, bx + torsoW / 2 - 1, armY - armLOff + 8, 4, 3, '#c49e7a');

  // Back-facing cape draped over shoulders
  if (capeCol && facingBack) {
    const sway = stride * 0.5;
    fctx.fillStyle = capeCol;
    fctx.beginPath();
    fctx.moveTo(bx - torsoW / 2 - 2, ty + 2);
    fctx.lineTo(bx + torsoW / 2 + 2, ty + 2);
    fctx.lineTo(bx + torsoW / 2 + 4 - sway, footY - 6);
    fctx.lineTo(bx - torsoW / 2 - 4 - sway, footY - 6);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = shadeHex(capeCol, 0.72);
    fctx.fillRect(Math.round(bx + 1), Math.round(ty + 3), Math.round(torsoW / 2), Math.round(footY - ty - 11));
    px(fctx, bx - torsoW / 2 - 1, footY - 9, torsoW + 2, 2, pal.trim);
  }

  // Neck & Head
  const hy = ty - 12;
  px(fctx, bx - 2, ty - 2, 4, 3, '#bfa07e'); // neck
  px(fctx, bx - 5, hy, 10, 11, hitFlash ? '#ffaaaa' : '#dbb894');
  px(fctx, bx - 5, hy, 3, 10, hitFlash ? '#ffd0d0' : '#ebd0b0'); // sunlit cheek
  px(fctx, bx + 3, hy, 2, 10, '#bd9772'); // shaded cheek

  // Helmet / Hair based on equipped helmet OR epic/god armor!
  const effHelmet: HelmetVisual =
    helmet !== 'none' ? helmet : armor === 'god' ? 'god' : armor === 'epic' ? 'blackiron' : 'none';

  const hairCol = isFemale ? '#241812' : '#1b1512';
  if (effHelmet === 'god') {
    px(fctx, bx - 6, hy - 3, 12, 6, pal.trim);
    px(fctx, bx - 5, hy - 5, 10, 3, '#ffe58f');
    px(fctx, bx - 2, hy - 8, 4, 4, '#c92a1d'); // crimson helmet plume
    px(fctx, bx - 6, hy + 2, 2, 6, pal.trim);
    px(fctx, bx + 4, hy + 2, 2, 6, pal.trim);
  } else if (effHelmet === 'blackiron') {
    px(fctx, bx - 6, hy - 2, 12, 6, '#383e45');
    px(fctx, bx - 6, hy - 2, 5, 3, '#6b7580');
    px(fctx, bx - 1, hy - 5, 2, 4, '#b8c4cf');
    px(fctx, bx - 6, hy + 2, 2, 6, '#2b3036');
    px(fctx, bx + 4, hy + 2, 2, 6, '#2b3036');
  } else if (effHelmet === 'skull') {
    px(fctx, bx - 6, hy - 2, 12, 6, '#d9d2c3');
    px(fctx, bx - 7, hy - 4, 3, 4, '#f0eadc');
    px(fctx, bx + 4, hy - 4, 3, 4, '#bdb5a4');
  } else if (effHelmet === 'bronze') {
    px(fctx, bx - 6, hy - 2, 12, 5, '#8c6b3f');
    px(fctx, bx - 5, hy - 3, 10, 2, '#b89158');
  } else {
    px(fctx, bx - 5, hy - 2, 10, 5, hairCol);
    if (!isFemale && playerClass === 'taoist') {
      px(fctx, bx - 2, hy - 5, 4, 3, hairCol); // Taoist topknot
      px(fctx, bx - 1, hy - 5, 2, 1, '#c9a24b');
    }
  }

  // Female long flowing hair / back-facing hair coverage
  if (isFemale) {
    px(fctx, bx - 6, hy + 1, 2, 10, hairCol);
    px(fctx, bx + 4, hy + 1, 2, 10, hairCol);
  }
  if (facingBack) {
    px(fctx, bx - 5, hy + 2, 10, isFemale ? 12 : 8, hairCol);
  } else {
    const ex = facingX * 2;
    px(fctx, bx - 3 + Math.min(1, ex), hy + 5, 2, 2, '#17100c');
    if (!isSide) {
      px(fctx, bx + 1 + Math.max(-1, ex), hy + 5, 2, 2, '#17100c');
    }
    // Subtle mouth/chin line
    px(fctx, bx - 1 + facingX, hy + 9, 2, 1, '#a67b5b');
  }

  if (!facingBack) drawWeapon();

  const outlined = applyPixelOutline(fg, 12, 9, 7, 238);
  ctx.drawImage(outlined, 0, 0);
  return c;
}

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
  const key = `ch2_${playerClass[0]}${gender[0]}_${armor}_${weapon}_${helmet}_${dir}_${pose}_${guildTint || 'n'}`;
  if (scene.textures.exists(key)) return key;
  const canvas = renderCharacterCanvas(playerClass, gender, armor, weapon, dir, pose, guildTint, helmet);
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
  const key = `${playerClass}_${gender}_${armor}_${weapon}_${helmet}_${guildTint || 'n'}_${dir}`;
  const cached = charPreviewCache.get(key);
  if (cached) return cached;
  const c = renderCharacterCanvas(playerClass, gender, armor, weapon, dir, 'idle', guildTint, helmet);
  const url = c.toDataURL();
  charPreviewCache.set(key, url);
  return url;
}

// ==================== 6. RETRO PIXEL MONSTERS, BOSSES & ICONIC QILIN BEAST ====================
export function getMonsterTextureKey(
  scene: Phaser.Scene,
  archetype: MonsterArchetype,
  primary: string,
  secondary: string,
  pose: 'idle' | 'move' | 'attack' | 'hit' | 'dead',
  flipX: boolean
): string {
  const key = `mn2_${archetype}_${primary}_${secondary}_${pose}_${flipX ? 1 : 0}`;
  if (scene.textures.exists(key)) return key;

  const [c, ctx] = makeCanvas(92, 92);
  const [fg, fctx] = getScratchCanvas('mon_fg', 92, 92);
  const cx = 46;
  const baseY = 78;
  const col = pose === 'hit' ? '#ff8888' : primary;
  const hi = pose === 'hit' ? '#ffd0d0' : shadeHex(primary, 1.3);
  const dark = shadeHex(primary, 0.56);
  const sec = secondary;

  drawCastShadow(
    ctx,
    cx,
    baseY + 2,
    pose === 'dead' ? 24 : 18,
    pose === 'dead' ? 9 : 7,
    pose === 'dead' ? 2 : 7,
    0.45
  );

  if (pose === 'dead') {
    fctx.fillStyle = dark;
    fctx.beginPath(); fctx.ellipse(cx, baseY - 2, 20, 7, 0, 0, Math.PI * 2); fctx.fill();
    px(fctx, cx - 12, baseY - 6, 18, 5, col);
    px(fctx, cx + 6, baseY - 5, 7, 5, sec);
    ctx.drawImage(applyPixelOutline(fg, 12, 9, 7, 225), 0, 0);
    registerCanvas(scene, key, c);
    return key;
  }

  const bob = pose === 'move' ? -3 : pose === 'attack' ? -2 : 0;
  const lunge = pose === 'attack' ? 7 : 0;

  fctx.save();
  if (flipX) {
    fctx.translate(92, 0);
    fctx.scale(-1, 1);
  }

  switch (archetype) {
    case 'chicken':
      px(fctx, cx - 8, baseY - 14 + bob, 16, 10, col);
      px(fctx, cx - 6, baseY - 14 + bob, 10, 4, hi);
      px(fctx, cx - 11, baseY - 18 + bob, 5, 6, dark);
      px(fctx, cx + 5 + lunge * 0.4, baseY - 21 + bob, 7, 8, hi);
      px(fctx, cx + 7 + lunge * 0.4, baseY - 24 + bob, 4, 3, '#c93226');
      px(fctx, cx + 12 + lunge * 0.4, baseY - 18 + bob, 4, 2, '#e0a238');
      px(fctx, cx + 9 + lunge * 0.4, baseY - 19 + bob, 2, 2, '#140e0a');
      px(fctx, cx - 4, baseY - 5, 2, 6, '#b88628');
      px(fctx, cx + 2, baseY - 5, 2, 6, '#b88628');
      break;

    case 'deer':
      px(fctx, cx - 14, baseY - 24 + bob, 28, 12, col);
      px(fctx, cx - 11, baseY - 24 + bob, 20, 4, hi);
      px(fctx, cx + 8 + lunge * 0.4, baseY - 36 + bob, 7, 14, col);
      px(fctx, cx + 10 + lunge * 0.4, baseY - 40 + bob, 11, 7, hi);
      px(fctx, cx + 15 + lunge * 0.4, baseY - 38 + bob, 2, 2, '#1a120c');
      // Antlers
      px(fctx, cx + 10 + lunge * 0.4, baseY - 48 + bob, 2, 8, sec);
      px(fctx, cx + 7 + lunge * 0.4, baseY - 46 + bob, 6, 2, sec);
      px(fctx, cx + 14 + lunge * 0.4, baseY - 49 + bob, 2, 7, sec);
      px(fctx, cx - 11, baseY - 12, 3, 13, dark);
      px(fctx, cx - 5, baseY - 12, 3, 13, col);
      px(fctx, cx + 6, baseY - 12, 3, 13, dark);
      px(fctx, cx + 11, baseY - 12, 3, 13, col);
      break;

    case 'scarecrow':
      px(fctx, cx - 2, baseY - 42, 4, 42, '#4a351e');
      px(fctx, cx - 16, baseY - 30 + bob, 32, 4, '#4a351e');
      px(fctx, cx - 10, baseY - 34 + bob, 20, 18, col);
      px(fctx, cx - 10, baseY - 34 + bob, 8, 18, hi);
      px(fctx, cx - 15, baseY - 28 + bob, 6, 8, sec);
      px(fctx, cx + 9, baseY - 28 + bob, 6, 8, sec);
      px(fctx, cx - 6, baseY - 46 + bob, 12, 12, '#c7a465');
      px(fctx, cx - 3, baseY - 41 + bob, 2, 2, '#1a0e08');
      px(fctx, cx + 1, baseY - 41 + bob, 2, 2, '#1a0e08');
      // Pointed straw hat
      fctx.fillStyle = '#7a5c2e';
      fctx.beginPath();
      fctx.moveTo(cx - 12, baseY - 45 + bob);
      fctx.lineTo(cx, baseY - 58 + bob);
      fctx.lineTo(cx + 12, baseY - 45 + bob);
      fctx.closePath();
      fctx.fill();
      break;

    case 'cat':
      // 钉耙猫 / 多钩猫
      px(fctx, cx - 9, baseY - 30 + bob, 18, 19, col);
      px(fctx, cx - 7, baseY - 29 + bob, 8, 14, hi);
      px(fctx, cx - 7, baseY - 42 + bob, 14, 12, col);
      px(fctx, cx - 7, baseY - 47 + bob, 4, 5, dark);
      px(fctx, cx + 3, baseY - 47 + bob, 4, 5, dark);
      px(fctx, cx - 4, baseY - 37 + bob, 2, 2, '#ffe066');
      px(fctx, cx + 2, baseY - 37 + bob, 2, 2, '#ffe066');
      px(fctx, cx - 8, baseY - 12, 5, 12, dark);
      px(fctx, cx + 3, baseY - 12, 5, 12, dark);
      // Curved tail
      fctx.strokeStyle = col; fctx.lineWidth = 3;
      fctx.beginPath(); fctx.moveTo(cx - 9, baseY - 14); fctx.quadraticCurveTo(cx - 20, baseY - 20, cx - 16, baseY - 32); fctx.stroke();
      // Iron rake / hook
      px(fctx, cx + 9 + lunge, baseY - 42 + bob, 3, 30, '#593e22');
      px(fctx, cx + 5 + lunge, baseY - 45 + bob, 11, 3, sec);
      px(fctx, cx + 5 + lunge, baseY - 49 + bob, 2, 5, '#dce3e8');
      px(fctx, cx + 9 + lunge, baseY - 49 + bob, 2, 5, '#dce3e8');
      px(fctx, cx + 14 + lunge, baseY - 49 + bob, 2, 5, '#dce3e8');
      break;

    case 'orc':
      px(fctx, cx - 11, baseY - 34 + bob, 22, 22, col);
      px(fctx, cx - 9, baseY - 32 + bob, 10, 14, hi);
      px(fctx, cx - 11, baseY - 18 + bob, 22, 4, '#3d2817');
      px(fctx, cx - 8, baseY - 47 + bob, 16, 13, col);
      px(fctx, cx - 4, baseY - 42 + bob, 3, 2, '#ff4d3b');
      px(fctx, cx + 2, baseY - 42 + bob, 3, 2, '#ff4d3b');
      px(fctx, cx - 5, baseY - 37 + bob, 2, 3, '#f0ead8');
      px(fctx, cx + 3, baseY - 37 + bob, 2, 3, '#f0ead8');
      px(fctx, cx - 9, baseY - 12, 6, 13, dark);
      px(fctx, cx + 3, baseY - 12, 6, 13, dark);
      // Heavy axe
      px(fctx, cx + 11 + lunge, baseY - 44 + bob, 4, 30, '#4a321d');
      px(fctx, cx + 13 + lunge, baseY - 46 + bob, 10, 12, sec);
      break;

    case 'snake':
      fctx.strokeStyle = col;
      fctx.lineWidth = 7;
      fctx.lineCap = 'round';
      fctx.beginPath();
      fctx.moveTo(cx - 18, baseY - 4);
      fctx.quadraticCurveTo(cx - 4, baseY - 12, cx + 2, baseY - 6);
      fctx.quadraticCurveTo(cx + 10, baseY - 20, cx + 6 + lunge, baseY - 32 + bob);
      fctx.stroke();
      fctx.strokeStyle = sec;
      fctx.lineWidth = 2;
      fctx.beginPath();
      fctx.moveTo(cx - 12, baseY - 6); fctx.lineTo(cx + 4, baseY - 14);
      fctx.stroke();
      px(fctx, cx + 2 + lunge, baseY - 36 + bob, 10, 6, hi);
      px(fctx, cx + 9 + lunge, baseY - 35 + bob, 2, 2, '#ff3b30');
      px(fctx, cx + 12 + lunge, baseY - 33 + bob, 5, 1, '#e03131'); // forked tongue
      break;

    case 'skeleton':
    case 'summon_skel':
      // Ribcage & spine
      px(fctx, cx - 2, baseY - 36 + bob, 4, 22, col);
      for (let ry = 0; ry < 4; ry++) {
        px(fctx, cx - 8, baseY - 34 + ry * 4 + bob, 16, 2, ry % 2 === 0 ? hi : col);
      }
      px(fctx, cx - 7, baseY - 17 + bob, 14, 4, dark); // pelvis
      px(fctx, cx - 6, baseY - 13, 3, 13, col);
      px(fctx, cx + 3, baseY - 13, 3, 13, col);
      // Skull
      px(fctx, cx - 6, baseY - 48 + bob, 12, 11, hi);
      px(fctx, cx - 4, baseY - 44 + bob, 3, 3, '#140c08');
      px(fctx, cx + 1, baseY - 44 + bob, 3, 3, '#140c08');
      px(fctx, cx - 3, baseY - 39 + bob, 6, 2, '#241c14');
      // Bone battle axe
      px(fctx, cx + 8 + lunge, baseY - 48 + bob, 3, 32, '#594228');
      px(fctx, cx + 10 + lunge, baseY - 50 + bob, 10, 12, archetype === 'summon_skel' ? '#7ce8c8' : sec);
      break;

    case 'zombie':
    case 'corpse_king': {
      const isKing = archetype === 'corpse_king';
      const w = isKing ? 24 : 18;
      px(fctx, cx - w / 2, baseY - 34 + bob, w, 22, col);
      px(fctx, cx - w / 2 + 2, baseY - 32 + bob, w / 2, 16, hi);
      // Tattered priest/miner robe strips
      px(fctx, cx - w / 2, baseY - 16 + bob, w, 5, sec);
      px(fctx, cx - 7, baseY - 47 + bob, 14, 13, isKing ? '#8ab096' : '#85947c');
      px(fctx, cx - 4, baseY - 42 + bob, 3, 2, isKing ? '#ffd43b' : '#d9382e');
      px(fctx, cx + 1, baseY - 42 + bob, 3, 2, isKing ? '#ffd43b' : '#d9382e');
      px(fctx, cx - 7, baseY - 12, 5, 12, dark);
      px(fctx, cx + 2, baseY - 12, 5, 12, dark);
      if (isKing) {
        // Heavy iron chain wrapped around corpse king
        px(fctx, cx + w / 2 + lunge, baseY - 42 + bob, 4, 28, '#69727a');
        px(fctx, cx + w / 2 + 2 + lunge, baseY - 20 + bob, 8, 8, '#9ea8b0');
        px(fctx, cx - 8, baseY - 50 + bob, 16, 4, '#c9a24b');
      } else {
        // Outstretched arms
        px(fctx, cx + 7 + lunge * 0.6, baseY - 30 + bob, 11, 4, '#85947c');
      }
      break;
    }

    case 'centipede':
    case 'maggot': {
      const segs = archetype === 'centipede' ? 6 : 4;
      for (let s = 0; s < segs; s++) {
        const sx = cx - 22 + s * 8;
        const sy = baseY - 14 + Math.sin(s * 1.1 + (pose === 'move' ? 1 : 0)) * 3;
        px(fctx, sx, sy, 10, 10, s % 2 === 0 ? col : dark);
        px(fctx, sx + 2, sy + 1, 6, 3, hi);
        if (archetype === 'centipede') px(fctx, sx + 3, sy + 9, 2, 5, sec);
      }
      px(fctx, cx + 20 + lunge, baseY - 16, 6, 4, sec);
      break;
    }

    case 'bug':
    case 'bee':
      px(fctx, cx - 15, baseY - 26 + bob, 30, 17, col);
      px(fctx, cx - 11, baseY - 30 + bob, 22, 8, hi);
      if (archetype === 'bee') {
        ctx.fillStyle = 'rgba(220,238,248,0.45)';
        ctx.beginPath(); ctx.ellipse(cx - 7, baseY - 36 + bob, 13, 5, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 7, baseY - 36 + bob, 13, 5, 0.4, 0, Math.PI * 2); ctx.fill();
      } else {
        px(fctx, cx + 11 + lunge, baseY - 22 + bob, 15, 6, sec);
        px(fctx, cx + 20 + lunge, baseY - 28 + bob, 6, 7, hi);
        px(fctx, cx + 13 + lunge, baseY - 13 + bob, 13, 5, dark);
      }
      for (let l = -11; l <= 11; l += 6) px(fctx, cx + l, baseY - 10, 3, 10, dark);
      break;

    case 'boar':
      // Iconic Stone Tomb Red/Black/White Boar (红/黑/白野猪) wielding iron mace!
      px(fctx, cx - 15, baseY - 38 + bob, 30, 26, col);
      px(fctx, cx - 13, baseY - 36 + bob, 14, 18, hi);
      px(fctx, cx - 15, baseY - 20 + bob, 30, 5, '#3b2516'); // spiked leather belt
      px(fctx, cx - 4, baseY - 20 + bob, 8, 5, '#c9a24b');
      // Boar head, snout, tusks, mane
      px(fctx, cx - 11, baseY - 52 + bob, 22, 15, col);
      px(fctx, cx - 12, baseY - 55 + bob, 16, 4, dark);
      px(fctx, cx + 3, baseY - 46 + bob, 11, 7, sec);
      px(fctx, cx + 9, baseY - 49 + bob, 3, 6, '#f7f2e8'); // tusk
      px(fctx, cx + 13, baseY - 47 + bob, 2, 4, '#f7f2e8');
      px(fctx, cx - 2, baseY - 48 + bob, 4, 2, '#ff3b30');
      px(fctx, cx - 11, baseY - 13, 7, 13, dark);
      px(fctx, cx + 4, baseY - 13, 7, 13, dark);
      // Giant spiked iron hammer/mace
      px(fctx, cx + 14 + lunge, baseY - 52 + bob, 4, 38, '#4a321c');
      px(fctx, cx + 8 + lunge, baseY - 58 + bob, 16, 12, '#69727a');
      px(fctx, cx + 10 + lunge, baseY - 58 + bob, 8, 4, '#adb7bf');
      break;

    case 'spider':
      for (let i = 0; i < 4; i++) {
        const ly = baseY - 19 + i * 3 + bob;
        fctx.strokeStyle = dark;
        fctx.lineWidth = 3.2;
        fctx.beginPath();
        fctx.moveTo(cx - 8, ly); fctx.lineTo(cx - 24, ly - 10); fctx.lineTo(cx - 28, baseY + 1);
        fctx.moveTo(cx + 8, ly); fctx.lineTo(cx + 24, ly - 10); fctx.lineTo(cx + 28, baseY + 1);
        fctx.stroke();
      }
      fctx.fillStyle = col;
      fctx.beginPath(); fctx.ellipse(cx - 4, baseY - 23 + bob, 15, 12, 0, 0, Math.PI * 2); fctx.fill();
      fctx.fillStyle = hi;
      fctx.beginPath(); fctx.ellipse(cx - 7, baseY - 27 + bob, 7, 5, 0, 0, Math.PI * 2); fctx.fill();
      px(fctx, cx + 5 + lunge * 0.5, baseY - 25 + bob, 12, 10, sec);
      px(fctx, cx + 12 + lunge * 0.5, baseY - 23 + bob, 3, 2, '#ff3366');
      px(fctx, cx + 12 + lunge * 0.5, baseY - 19 + bob, 3, 2, '#ff3366');
      break;

    case 'worm_boss':
      // 触龙神 rising armored subterranean dragon-centipede
      px(fctx, cx - 28, baseY - 9, 56, 12, '#3d2e20');
      for (let s = 0; s < 6; s++) {
        const wy = baseY - 16 - s * 9 + bob * 0.5;
        const ww = 34 - s * 2.2;
        px(fctx, cx - ww / 2 + Math.sin(s * 0.8) * 3, wy, ww, 11, s % 2 === 0 ? col : dark);
        px(fctx, cx - ww / 2 + 4, wy + 2, ww - 10, 3, hi);
      }
      px(fctx, cx - 14 + lunge, baseY - 68, 28, 16, col);
      px(fctx, cx - 20 + lunge, baseY - 62, 7, 10, sec);
      px(fctx, cx + 13 + lunge, baseY - 62, 7, 10, sec);
      px(fctx, cx - 6 + lunge, baseY - 63, 4, 3, '#a3ff57');
      px(fctx, cx + 3 + lunge, baseY - 63, 4, 3, '#a3ff57');
      break;

    case 'altar_boss':
      // 赤月恶魔 fleshy ancient demonic spire
      fctx.fillStyle = dark;
      fctx.beginPath(); fctx.ellipse(cx, baseY - 20, 32, 24, 0, 0, Math.PI * 2); fctx.fill();
      fctx.fillStyle = col;
      fctx.beginPath(); fctx.ellipse(cx, baseY - 26 + bob * 0.5, 25, 20, 0, 0, Math.PI * 2); fctx.fill();
      for (let i = -22; i <= 22; i += 8) {
        px(fctx, cx + i - 2, baseY - 50 + Math.abs(i) * 0.35, 5, 16, sec);
      }
      px(fctx, cx - 12, baseY - 30, 7, 4, '#ffd43b');
      px(fctx, cx + 5, baseY - 30, 7, 4, '#ffd43b');
      px(fctx, cx - 8, baseY - 19, 16, 6, '#1a0406');
      break;

    case 'summon_beast':
      // Iconic 1.76 Taoist Divine Beast (麒麟神兽 - 青麟金鬃喷火瑞兽!)
      // Subtle cyan-gold spirit halo behind beast
      {
        const g = ctx.createRadialGradient(cx, baseY - 24, 4, cx, baseY - 24, 28);
        g.addColorStop(0, 'rgba(90,235,195,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - 32, baseY - 56, 64, 60);
      }
      // Curved flame-tipped tail
      fctx.strokeStyle = col; fctx.lineWidth = 5;
      fctx.beginPath(); fctx.moveTo(cx - 18, baseY - 24 + bob); fctx.quadraticCurveTo(cx - 32, baseY - 34, cx - 26, baseY - 46 + bob); fctx.stroke();
      px(fctx, cx - 30, baseY - 50 + bob, 7, 7, '#ff922b');
      px(fctx, cx - 28, baseY - 48 + bob, 3, 3, '#fff3bf');
      // Muscular scaled torso
      px(fctx, cx - 19, baseY - 32 + bob, 38, 20, col);
      px(fctx, cx - 15, baseY - 35 + bob, 28, 10, hi);
      // Scaled dorsal ridge & fiery golden mane
      for (let mx = -16; mx <= 12; mx += 6) {
        px(fctx, cx + mx, baseY - 40 + bob, 5, 6, mx > 2 ? '#ff922b' : sec);
      }
      // Lion-dragon head, curved golden horns & blazing mane collar
      px(fctx, cx + 8 + lunge * 0.5, baseY - 47 + bob, 18, 17, col);
      px(fctx, cx + 10 + lunge * 0.5, baseY - 47 + bob, 10, 7, hi);
      px(fctx, cx + 4 + lunge * 0.5, baseY - 48 + bob, 7, 16, '#ffd43b');
      px(fctx, cx + 11 + lunge * 0.5, baseY - 56 + bob, 3, 10, '#ffe066'); // horn 1
      px(fctx, cx + 16 + lunge * 0.5, baseY - 54 + bob, 3, 8, '#f59f00');  // horn 2
      px(fctx, cx + 19 + lunge * 0.5, baseY - 42 + bob, 4, 3, '#ff4d22');  // glowing eye
      px(fctx, cx + 22 + lunge * 0.5, baseY - 36 + bob, 5, 4, '#fff3bf');  // fangs
      if (pose === 'attack') {
        fctx.fillStyle = 'rgba(255,95,20,0.92)';
        fctx.beginPath(); fctx.moveTo(cx + 26, baseY - 37); fctx.lineTo(cx + 45, baseY - 48); fctx.lineTo(cx + 45, baseY - 24); fctx.closePath(); fctx.fill();
        fctx.fillStyle = 'rgba(255,224,102,0.92)';
        fctx.beginPath(); fctx.moveTo(cx + 26, baseY - 37); fctx.lineTo(cx + 39, baseY - 42); fctx.lineTo(cx + 39, baseY - 31); fctx.closePath(); fctx.fill();
      }
      // Heavy clawed legs with golden ankle tufts
      px(fctx, cx - 17, baseY - 14, 7, 14, dark);
      px(fctx, cx - 6, baseY - 14, 7, 14, col);
      px(fctx, cx + 6, baseY - 14, 7, 14, dark);
      px(fctx, cx + 14, baseY - 14, 7, 14, col);
      px(fctx, cx - 17, baseY - 5, 7, 3, sec);
      px(fctx, cx + 14, baseY - 5, 7, 3, sec);
      break;

    default: {
      // Zuma Statue / Zuma Guard / Zuma Archer / Zuma Leader / Woma / Bull King / Twin-Head Demon
      const isBossHorn = archetype === 'bull_boss' || archetype === 'woma' || archetype === 'demon';
      const isArcher = archetype === 'zuma_archer';
      const bw = isBossHorn ? 32 : 23;
      px(fctx, cx - bw / 2, baseY - 40 + bob, bw, 27, col);
      px(fctx, cx - bw / 2 + 2, baseY - 38 + bob, bw * 0.5, 19, hi);
      px(fctx, cx - bw / 2, baseY - 20 + bob, bw, 5, sec);
      px(fctx, cx - bw / 2 - 5, baseY - 40 + bob, 7, 12, sec);
      px(fctx, cx + bw / 2 - 2, baseY - 40 + bob, 7, 12, shadeHex(sec, 0.78));
      if (archetype === 'demon') {
        px(fctx, cx - 14, baseY - 56 + bob, 12, 14, col);
        px(fctx, cx + 2, baseY - 56 + bob, 12, 14, col);
        px(fctx, cx - 10, baseY - 51 + bob, 3, 2, '#ffd43b');
        px(fctx, cx + 6, baseY - 51 + bob, 3, 2, '#ffd43b');
      } else {
        px(fctx, cx - 9, baseY - 55 + bob, 18, 15, col);
        px(fctx, cx - 7, baseY - 54 + bob, 8, 10, hi);
        px(fctx, cx - 5, baseY - 49 + bob, 3, 2, '#ff4d3b');
        px(fctx, cx + 2, baseY - 49 + bob, 3, 2, '#ff4d3b');
      }
      if (isBossHorn) {
        px(fctx, cx - 18, baseY - 64 + bob, 7, 12, '#efe5ce');
        px(fctx, cx + 11, baseY - 64 + bob, 7, 12, '#d4c9b2');
      }
      px(fctx, cx - 10, baseY - 14, 8, 14, dark);
      px(fctx, cx + 2, baseY - 14, 8, 14, dark);
      if (isArcher) {
        fctx.strokeStyle = '#c9a66b';
        fctx.lineWidth = 3;
        fctx.beginPath(); fctx.arc(cx + 13 + lunge, baseY - 31 + bob, 15, -1.1, 1.1); fctx.stroke();
        fctx.strokeStyle = '#efe5ce'; fctx.lineWidth = 1;
        fctx.beginPath(); fctx.moveTo(cx + 18 + lunge, baseY - 44 + bob); fctx.lineTo(cx + 18 + lunge, baseY - 18 + bob); fctx.stroke();
      } else {
        px(fctx, cx + bw / 2 + 2 + lunge, baseY - 56 + bob, 4, 42, '#4a321d');
        px(fctx, cx + bw / 2 + 4 + lunge, baseY - 60 + bob, 14, 16, sec);
        px(fctx, cx + bw / 2 + 5 + lunge, baseY - 60 + bob, 4, 14, '#fff2c2');
      }
      break;
    }
  }

  fctx.restore();
  const outlined = applyPixelOutline(fg, 12, 9, 7, 238);
  ctx.drawImage(outlined, 0, 0);
  registerCanvas(scene, key, c);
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
