import Phaser from 'phaser';
import { GeneratedMapData, TileKind } from '../config/maps';
import { MapConfig } from '../types';
import { AssetAtlasManager, V2_BUILDING_TEXTURE_MAP } from './AssetAtlasManager';
import { TILE_H, TILE_W, WALL_TILE_H } from '../systems/textures';

export interface OccluderRecord {
  img: Phaser.GameObjects.Image;
  minSx: number;
  maxSx: number;
  minSy: number;
  maxSy: number;
  depth: number;
}

export interface RenderedMapArtifacts {
  floorSprites: Phaser.GameObjects.Image[];
  groundChunkKeys: string[];
  staticObjects: (Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Graphics)[];
  occluders: OccluderRecord[];
}

/**
 * V2.0 Isometric Map & Architecture Renderer
 * Projects real raster materials onto continuous world-space isometric patterns
 * with soft biome edge blending, ambient occlusion under buildings, and
 * illustrated 2.5D buildings + grounded directional cast shadows.
 */
export class IsoMapRenderer {
  private scene: Phaser.Scene;
  private atlas: AssetAtlasManager;
  private chunkSerial = 0;

  constructor(scene: Phaser.Scene, atlas: AssetAtlasManager) {
    this.scene = scene;
    this.atlas = atlas;
  }

  /**
   * Builds a world-space seamless 256x128 isometric surface swatch from a raster material
   * (or rich procedural turf/earth fallback when raster material is absent).
   */
  private buildIsoSurfaceCanvas(
    kind: 'cobble' | 'moss_stone' | 'plank' | 'sand_dirt' | 'grass' | 'grass_dark' | 'dirt'
  ): HTMLCanvasElement {
    const w = 256;
    const h = 128;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    const texMap: Partial<Record<typeof kind, string>> = {
      cobble: 'v2_ter_cobble',
      moss_stone: 'v2_mat_moss_stone',
      plank: 'v2_ter_plank',
      sand_dirt: 'v2_mat_sand_dirt',
      grass: 'v2_ter_grass',
      grass_dark: 'v2_ter_grass',
      dirt: 'v2_ter_dirt',
    };

    const rasterKey = texMap[kind];
    const src = rasterKey ? this.atlas.getSourceImage(rasterKey) : null;

    if (src) {
      // Draw tiled 2x2 in isometric shear so grass blades, stones & planks match 2:1 ground plane
      const patCanvas = document.createElement('canvas');
      patCanvas.width = 256;
      patCanvas.height = 256;
      const pctx = patCanvas.getContext('2d')!;
      const scale = kind === 'cobble' ? 0.54 : kind === 'grass' || kind === 'grass_dark' ? 0.62 : 0.68;
      const sw = ((src as HTMLImageElement).width || 128) * scale;
      const sh = ((src as HTMLImageElement).height || 128) * scale;
      for (let py = 0; py < 256; py += sh) {
        for (let px = 0; px < 256; px += sw) {
          pctx.drawImage(src, px, py, sw, sh);
        }
      }
      ctx.save();
      ctx.fillStyle =
        kind === 'cobble'
          ? '#322d26'
          : kind === 'moss_stone'
          ? '#464a3a'
          : kind === 'grass_dark'
          ? '#1e2715'
          : kind === 'grass'
          ? '#2a361d'
          : '#433423';
      ctx.fillRect(0, 0, w, h);
      ctx.scale(1, 0.5);
      ctx.globalAlpha = kind === 'sand_dirt' ? 0.58 : kind === 'grass_dark' ? 0.78 : 0.94;
      ctx.drawImage(patCanvas, 0, 0);
      ctx.restore();

      if (kind === 'sand_dirt') {
        ctx.fillStyle = 'rgba(68, 52, 34, 0.42)';
        ctx.fillRect(0, 0, w, h);
      } else if (kind === 'moss_stone') {
        ctx.fillStyle = 'rgba(42, 46, 32, 0.34)';
        ctx.fillRect(0, 0, w, h);
      } else if (kind === 'cobble') {
        ctx.fillStyle = 'rgba(26, 22, 18, 0.16)';
        ctx.fillRect(0, 0, w, h);
      } else if (kind === 'grass_dark') {
        ctx.fillStyle = 'rgba(12, 18, 9, 0.28)';
        ctx.fillRect(0, 0, w, h);
      } else if (kind === 'dirt') {
        ctx.fillStyle = 'rgba(44, 32, 20, 0.18)';
        ctx.fillRect(0, 0, w, h);
      }
      return c;
    }

    // Continuous organic dark-fantasy turf / earth (zero checkerboard seams!)
    let seed = kind === 'grass' ? 711 : kind === 'grass_dark' ? 919 : 503;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    if (kind === 'grass' || kind === 'grass_dark') {
      const dark = kind === 'grass_dark';
      ctx.fillStyle = dark ? '#243018' : '#2e3c1f';
      ctx.fillRect(0, 0, w, h);
      // Soft mottled moss & clover patches wrapping across edges
      for (let i = 0; i < 240; i++) {
        const px = rng() * w;
        const py = rng() * h;
        const rx = 8 + rng() * 18;
        const ry = rx * 0.52;
        const tone = rng();
        const col =
          tone < 0.35
            ? dark
              ? 'rgba(26, 35, 16, 0.36)'
              : 'rgba(34, 46, 20, 0.34)'
            : tone < 0.72
            ? dark
              ? 'rgba(44, 58, 27, 0.3)'
              : 'rgba(56, 72, 34, 0.3)'
            : 'rgba(72, 64, 34, 0.22)';
        ctx.fillStyle = col;
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            if (px + ox < -rx || px + ox > w + rx || py + oy < -ry || py + oy > h + ry) continue;
            ctx.beginPath();
            ctx.ellipse(px + ox, py + oy, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // Subtle blade tufts and fallen dry needles (top-left lit)
      for (let i = 0; i < 420; i++) {
        const bx = rng() * w;
        const by = rng() * h;
        const len = 2 + rng() * 3.5;
        ctx.strokeStyle =
          rng() < 0.55
            ? dark
              ? 'rgba(54, 70, 32, 0.55)'
              : 'rgba(74, 94, 44, 0.52)'
            : 'rgba(18, 24, 12, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + (rng() - 0.5) * 2.5, by - len);
        ctx.stroke();
      }
    } else {
      // Packed weathered village dirt road
      ctx.fillStyle = '#4c3b28';
      ctx.fillRect(0, 0, w, h);
      const dirtSrc = this.atlas.getSourceImage('v2_mat_sand_dirt');
      if (dirtSrc) {
        ctx.save();
        ctx.globalAlpha = 0.26;
        ctx.drawImage(dirtSrc, 0, 0, w, h);
        ctx.restore();
      }
      for (let i = 0; i < 220; i++) {
        const px = rng() * w;
        const py = rng() * h;
        const rx = 6 + rng() * 14;
        const ry = rx * 0.5;
        ctx.fillStyle =
          rng() < 0.5 ? 'rgba(60, 44, 28, 0.28)' : 'rgba(94, 75, 50, 0.24)';
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            ctx.beginPath();
            ctx.ellipse(px + ox, py + oy, rx, ry, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // Small embedded pebbles
      for (let i = 0; i < 65; i++) {
        const px = rng() * w;
        const py = rng() * h;
        ctx.fillStyle = rng() < 0.5 ? 'rgba(116, 102, 82, 0.45)' : 'rgba(42, 32, 22, 0.5)';
        ctx.beginPath();
        ctx.ellipse(px, py, 2.2, 1.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return c;
  }

  public renderMap(
    cfg: MapConfig,
    mapData: GeneratedMapData,
    originX: number,
    originY: number,
    gridToScreen: (gx: number, gy: number) => { sx: number; sy: number },
    depthFor: (gx: number, gy: number, bias?: number) => number,
    ownerGuildId: string
  ): RenderedMapArtifacts {
    const { width, height, tiles, props } = mapData;
    const floorSprites: Phaser.GameObjects.Image[] = [];
    const groundChunkKeys: string[] = [];
    const staticObjects: (Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Graphics)[] = [];
    const occluders: OccluderRecord[] = [];

    const CHUNK_SIZE = 768;
    const chunkCanvases = new Map<string, { cx: number; cy: number; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }>();
    const getChunk = (cx: number, cy: number) => {
      const ck = `${cx}_${cy}`;
      let rec = chunkCanvases.get(ck);
      if (!rec) {
        const canvas = document.createElement('canvas');
        canvas.width = CHUNK_SIZE;
        canvas.height = CHUNK_SIZE;
        const ctx = canvas.getContext('2d')!;
        rec = { cx, cy, canvas, ctx };
        chunkCanvases.set(ck, rec);
      }
      return rec;
    };

    // Build continuous world-space material canvases
    const useV2Surface = cfg.theme === 'village' || cfg.theme === 'town' || cfg.theme === 'forest';
    const surfCobble = useV2Surface ? this.buildIsoSurfaceCanvas('cobble') : null;
    const surfMoss = useV2Surface ? this.buildIsoSurfaceCanvas('moss_stone') : null;
    const surfGrass = useV2Surface ? this.buildIsoSurfaceCanvas('grass') : null;
    const surfGrassDark = useV2Surface ? this.buildIsoSurfaceCanvas('grass_dark') : null;
    const surfDirt = useV2Surface ? this.buildIsoSurfaceCanvas('dirt') : null;
    const surfPlank = useV2Surface ? this.buildIsoSurfaceCanvas('plank') : null;

    const patternCache = new WeakMap<CanvasRenderingContext2D, Record<string, CanvasPattern | null>>();
    const getPatterns = (ctx: CanvasRenderingContext2D) => {
      let rec = patternCache.get(ctx);
      if (!rec) {
        rec = {
          cobble: surfCobble ? ctx.createPattern(surfCobble, 'repeat') : null,
          moss: surfMoss ? ctx.createPattern(surfMoss, 'repeat') : null,
          grass: surfGrass ? ctx.createPattern(surfGrass, 'repeat') : null,
          grassDark: surfGrassDark ? ctx.createPattern(surfGrassDark, 'repeat') : null,
          dirt: surfDirt ? ctx.createPattern(surfDirt, 'repeat') : null,
          plank: surfPlank ? ctx.createPattern(surfPlank, 'repeat') : null,
        };
        patternCache.set(ctx, rec);
      }
      return rec;
    };

    const texSourceCache = new Map<string, { src: CanvasImageSource; w: number; h: number }>();
    const wallOriginY = (WALL_TILE_H - TILE_H / 2 - 2) / WALL_TILE_H;

    // Pass 1: Continuous seamless ground chunks (plus V1 fallback for non-V2 specialized themes)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const tk = tiles[y * width + x] as TileKind;
        const { sx, sy } = gridToScreen(x, y);
        const isWall = tk === TileKind.CityWall || tk === TileKind.CaveWall;

        if (isWall) {
          const v = Math.abs(x * 7 + y * 13 + x * y * 3) % 4;
          let texKey = `tile_${tk}_${v}`;
          if (cfg.theme === 'tomb') texKey = `tile_tomb_wall_${v}`;
          else if (cfg.theme === 'zuma') texKey = `tile_zuma_wall_${v}`;
          else if (cfg.theme === 'town') texKey = `tile_biqi_wall_${v}`;
          else if (cfg.theme === 'desert_town' || cfg.theme === 'sabuk') texKey = `tile_desert_wall_${v}`;

          const img = this.scene.add.image(sx, sy, texKey);
          img.setOrigin(0.5, wallOriginY);
          img.setDepth(depthFor(x, y, 2));
          floorSprites.push(img);
          continue;
        }

        const hw = TILE_W * 0.5;
        const hh = TILE_H * 0.5;
        const canUseWorldPattern =
          useV2Surface &&
          (tk === TileKind.Grass ||
            tk === TileKind.GrassDark ||
            tk === TileKind.Dirt ||
            tk === TileKind.Stone ||
            tk === TileKind.SafeStone ||
            tk === TileKind.WoodFloor);

        if (canUseWorldPattern) {
          // Slight +1.5px overlap removes subpixel hairline cracks between isometric tiles
          const padW = hw + 2.2;
          const padH = hh + 1.4;
          const cMinX = Math.floor((sx - padW) / CHUNK_SIZE);
          const cMaxX = Math.floor((sx + padW) / CHUNK_SIZE);
          const cMinY = Math.floor((sy - padH) / CHUNK_SIZE);
          const cMaxY = Math.floor((sy + padH) / CHUNK_SIZE);

          for (let cy = cMinY; cy <= cMaxY; cy++) {
            for (let cx = cMinX; cx <= cMaxX; cx++) {
              const chunk = getChunk(cx, cy);
              const ctx = chunk.ctx;
              const pats = getPatterns(ctx);
              let pat: CanvasPattern | null = pats.grass;
              if (tk === TileKind.GrassDark) pat = pats.grassDark;
              else if (tk === TileKind.Dirt) pat = pats.dirt;
              else if (tk === TileKind.Stone) pat = (x + y) % 5 === 0 ? pats.moss : pats.cobble;
              else if (tk === TileKind.SafeStone) pat = pats.cobble;
              else if (tk === TileKind.WoodFloor) pat = pats.plank;

              if (!pat) continue;
              const lx = sx - cx * CHUNK_SIZE;
              const ly = sy - cy * CHUNK_SIZE;
              ctx.save();
              // Anchor pattern to chunk origin so adjoining tiles share 1 continuous seamless texture!
              ctx.translate(-cx * CHUNK_SIZE, -cy * CHUNK_SIZE);
              ctx.fillStyle = pat;
              ctx.beginPath();
              ctx.moveTo(sx, sy - padH);
              ctx.lineTo(sx + padW, sy);
              ctx.lineTo(sx, sy + padH);
              ctx.lineTo(sx - padW, sy);
              ctx.closePath();
              ctx.fill();
              ctx.restore();

              // Subtle cobblestone plaza curb border against non-stone neighbors
              if (tk === TileKind.SafeStone || tk === TileKind.Stone) {
                const nN = y > 0 ? tiles[(y - 1) * width + x] : tk;
                const nS = y < height - 1 ? tiles[(y + 1) * width + x] : tk;
                const nW = x > 0 ? tiles[y * width + (x - 1)] : tk;
                const nE = x < width - 1 ? tiles[y * width + (x + 1)] : tk;
                const isStoneLike = (t: TileKind) => t === TileKind.SafeStone || t === TileKind.Stone;
                ctx.strokeStyle = 'rgba(24, 18, 12, 0.45)';
                ctx.lineWidth = 2;
                if (!isStoneLike(nN)) {
                  ctx.beginPath(); ctx.moveTo(lx, ly - hh); ctx.lineTo(lx + hw, ly); ctx.stroke();
                }
                if (!isStoneLike(nE)) {
                  ctx.beginPath(); ctx.moveTo(lx + hw, ly); ctx.lineTo(lx, ly + hh); ctx.stroke();
                }
                if (!isStoneLike(nS)) {
                  ctx.beginPath(); ctx.moveTo(lx, ly + hh); ctx.lineTo(lx - hw, ly); ctx.stroke();
                }
                if (!isStoneLike(nW)) {
                  ctx.beginPath(); ctx.moveTo(lx - hw, ly); ctx.lineTo(lx, ly - hh); ctx.stroke();
                }
              }
            }
          }
          continue;
        }

        // Legacy specialized theme tile stamping (tomb, zuma, desert, water, etc.)
        const v = Math.abs(x * 7 + y * 13 + x * y * 3) % 4;
        let texKey = `tile_${tk}_${v}`;
        if (cfg.theme === 'tomb' && tk === TileKind.TempleFloor) texKey = `tile_tomb_floor_${v}`;
        else if (cfg.theme === 'zuma' && tk === TileKind.TempleFloor) texKey = `tile_zuma_floor_${v}`;

        let texInfo = texSourceCache.get(texKey);
        if (!texInfo) {
          const phTex = this.scene.textures.get(texKey);
          const src = phTex?.getSourceImage() as HTMLCanvasElement | HTMLImageElement | undefined;
          if (src) {
            texInfo = {
              src,
              w: (src as HTMLCanvasElement).width || TILE_W,
              h: (src as HTMLCanvasElement).height || TILE_H,
            };
            texSourceCache.set(texKey, texInfo);
          }
        }
        if (texInfo) {
          const left = sx - texInfo.w * 0.5;
          const top = sy - texInfo.h * 0.5;
          const cMinX = Math.floor(left / CHUNK_SIZE);
          const cMaxX = Math.floor((left + texInfo.w - 0.01) / CHUNK_SIZE);
          const cMinY = Math.floor(top / CHUNK_SIZE);
          const cMaxY = Math.floor((top + texInfo.h - 0.01) / CHUNK_SIZE);
          for (let cy = cMinY; cy <= cMaxY; cy++) {
            for (let cx = cMinX; cx <= cMaxX; cx++) {
              const chunk = getChunk(cx, cy);
              chunk.ctx.drawImage(texInfo.src, left - cx * CHUNK_SIZE, top - cy * CHUNK_SIZE);
            }
          }
        }
      }
    }

    // Pass 1.5: Bake ground-level ambient occlusion ellipses under buildings & trees into chunks
    const paintGroundAo = (sx: number, sy: number, rx: number, ry: number, alpha: number) => {
      const cMinX = Math.floor((sx - rx) / CHUNK_SIZE);
      const cMaxX = Math.floor((sx + rx) / CHUNK_SIZE);
      const cMinY = Math.floor((sy - ry) / CHUNK_SIZE);
      const cMaxY = Math.floor((sy + ry) / CHUNK_SIZE);
      for (let cy = cMinY; cy <= cMaxY; cy++) {
        for (let cx = cMinX; cx <= cMaxX; cx++) {
          const chunk = chunkCanvases.get(`${cx}_${cy}`);
          if (!chunk) continue;
          const lx = sx - cx * CHUNK_SIZE;
          const ly = sy - cy * CHUNK_SIZE;
          const g = chunk.ctx.createRadialGradient(lx, ly, rx * 0.25, lx, ly, rx);
          g.addColorStop(0, `rgba(10, 8, 5, ${alpha})`);
          g.addColorStop(1, 'rgba(10, 8, 5, 0)');
          chunk.ctx.save();
          chunk.ctx.translate(lx, ly);
          chunk.ctx.scale(1, ry / rx);
          chunk.ctx.translate(-lx, -ly);
          chunk.ctx.fillStyle = g;
          chunk.ctx.beginPath();
          chunk.ctx.arc(lx, ly, rx, 0, Math.PI * 2);
          chunk.ctx.fill();
          chunk.ctx.restore();
        }
      }
    };

    for (const b of cfg.buildings) {
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      const { sx, sy } = gridToScreen(cx, cy);
      // Ground ambient occlusion & southeast directional shadow matching top-left sun
      paintGroundAo(sx + 16, sy + 16, b.style === 'palace' ? 190 : 128, b.style === 'palace' ? 92 : 64, 0.42);
    }

    if (useV2Surface) {
      for (const pr of props) {
        const { sx, sy } = gridToScreen(pr.x, pr.y);
        if (pr.kind === 'tree_ginkgo' || pr.kind === 'tree_pine') {
          const isGiant = pr.kind === 'tree_ginkgo' && cfg.id === 'ginkgo_valley' && pr.x === 26 && pr.y === 21;
          paintGroundAo(sx + 14, sy + 8, isGiant ? 74 : 44, isGiant ? 34 : 20, 0.44);
        } else if (pr.kind === 'rock' || pr.kind === 'stall' || pr.kind === 'well' || pr.kind === 'anvil' || pr.kind === 'crate') {
          paintGroundAo(sx + 8, sy + 6, 32, 15, 0.38);
        } else if (pr.kind === 'lantern_post' || pr.kind === 'torch') {
          paintGroundAo(sx + 6, sy + 4, 18, 8, 0.32);
        }
      }
    }

    const batchId = ++this.chunkSerial;
    for (const chunk of chunkCanvases.values()) {
      const key = `gchunk_${cfg.id}_${batchId}_${chunk.cx}_${chunk.cy}`;
      this.scene.textures.addCanvas(key, chunk.canvas);
      if (useV2Surface && this.scene.textures.exists(key)) {
        this.scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
      groundChunkKeys.push(key);
      const img = this.scene.add
        .image(chunk.cx * CHUNK_SIZE, chunk.cy * CHUNK_SIZE, key)
        .setOrigin(0, 0)
        .setDepth(1);
      floorSprites.push(img);
    }

    // Pass 2: 2.5D Buildings (upgrade village/town buildings to extracted V2 illustrated assets!)
    const isDesertRegion = cfg.theme === 'desert_town' || cfg.theme === 'sabuk' || cfg.theme === 'desert';
    for (const b of cfg.buildings) {
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      const { sx, sy } = gridToScreen(cx, cy);
      const bDepth = depthFor(b.x + b.w - 1.1, b.y + b.h - 1.1, 4);

      const v2CandidateKey =
        !isDesertRegion && b.style !== 'palace'
          ? V2_BUILDING_TEXTURE_MAP[b.label] || V2_BUILDING_TEXTURE_MAP[b.style]
          : undefined;
      const hasV2Bldg = Boolean(v2CandidateKey && this.atlas.hasTexture(v2CandidateKey));

      let img: Phaser.GameObjects.Image;
      let halfW = 108;
      let topH = 138;
      let labelOffsetY = 102;

      if (hasV2Bldg && v2CandidateKey) {
        const targetW =
          v2CandidateKey === 'bldg_v2_armor_shop' || v2CandidateKey === 'bldg_v2_forge_hall'
            ? 292
            : v2CandidateKey === 'bldg_v2_book_tower'
            ? 226
            : 256;
        img = this.scene.add.image(sx, sy + 42, v2CandidateKey).setOrigin(0.5, 0.88).setDepth(bDepth);
        const aspect = img.height / Math.max(1, img.width);
        img.setDisplaySize(targetW, Math.round(targetW * aspect));
        halfW = Math.round(targetW * 0.44);
        topH = Math.round(targetW * aspect * 0.72);
        labelOffsetY = Math.round(topH * 0.82);

        occluders.push({
          img,
          minSx: sx - halfW,
          maxSx: sx + halfW,
          minSy: sy + 42 - topH,
          maxSy: sy + 24,
          depth: bDepth,
        });
      } else {
        let bldgKey = `bldg_${b.style}`;
        if (isDesertRegion && (b.style === 'house' || b.style === 'shop')) {
          bldgKey = `bldg_desert_${b.style}`;
        }
        const yOff = b.style === 'palace' ? 46 : b.style === 'tower' ? 22 : 34;
        img = this.scene.add.image(sx, sy + yOff, bldgKey).setOrigin(0.5, 0.91).setDepth(bDepth);
        halfW = b.style === 'palace' ? 185 : b.style === 'tower' ? 62 : 108;
        topH = b.style === 'palace' ? 220 : b.style === 'tower' ? 155 : 138;
        labelOffsetY = b.style === 'palace' ? 174 : b.style === 'tower' ? 128 : 102;
        occluders.push({
          img,
          minSx: sx - halfW,
          maxSx: sx + halfW,
          minSy: sy + yOff - topH,
          maxSy: sy + yOff - 12,
          depth: bDepth,
        });
      }

      const lbl = this.scene.add
        .text(sx, sy - labelOffsetY, b.label, {
          fontFamily: 'SimSun, "Noto Serif SC", serif',
          fontSize: b.style === 'palace' ? '15px' : '12px',
          fontStyle: 'bold',
          color: b.style === 'palace' ? '#ffd43b' : '#f2dfba',
          backgroundColor: 'rgba(18,12,8,0.82)',
          padding: { x: 7, y: 2 },
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5, 1)
        .setDepth(8500);
      staticObjects.push(img, lbl);
    }

    // Pass 3: Props (upgrade central plaza well in ginkgo_valley to V2 stone fountain!)
    for (const pr of props) {
      const { sx, sy } = gridToScreen(pr.x, pr.y);
      let key = `prop_${pr.kind}`;
      if (pr.kind === 'banner') {
        key = cfg.isSiegeMap
          ? ownerGuildId === 'guild_kings'
            ? 'prop_banner_blue'
            : ownerGuildId === 'guild_wargod'
            ? 'prop_banner_gold'
            : 'prop_banner_red'
          : pr.bannerColor === '#b88628'
          ? 'prop_banner_gold'
          : 'prop_banner_red';
      }

      const pDepth = pr.kind === 'bones' ? 12 : depthFor(pr.x, pr.y, 1.5);
      if (useV2Surface) {
        let v2PropKey: string | null = null;
        let dispW = 84;
        let originY = 0.9;
        let yShift = 6;
        let isOccluder = false;
        const isGiantGinkgo = pr.kind === 'tree_ginkgo' && cfg.id === 'ginkgo_valley' && pr.x === 26 && pr.y === 21;

        if (pr.kind === 'well' && this.atlas.hasTexture('prop_v2_fountain')) {
          v2PropKey = 'prop_v2_fountain'; dispW = 104; originY = 0.78; yShift = 14;
        } else if (pr.kind === 'tree_ginkgo' && this.atlas.hasTexture('v2_prop_tree_ginkgo')) {
          v2PropKey = 'v2_prop_tree_ginkgo';
          dispW = isGiantGinkgo ? 196 : 114;
          originY = 0.91; yShift = 8; isOccluder = true;
        } else if (pr.kind === 'tree_pine' && this.atlas.hasTexture('v2_prop_tree_pine')) {
          v2PropKey = 'v2_prop_tree_pine'; dispW = 94; originY = 0.93; yShift = 6; isOccluder = true;
        } else if (pr.kind === 'rock') {
          const rockKey = (pr.x + pr.y) % 2 === 0 ? 'v2_prop_rock_1' : 'v2_prop_rock_2';
          if (this.atlas.hasTexture(rockKey)) {
            v2PropKey = rockKey; dispW = 74; originY = 0.88; yShift = 6;
          }
        } else if (pr.kind === 'stall' && this.atlas.hasTexture('v2_prop_stall')) {
          v2PropKey = 'v2_prop_stall'; dispW = 92; originY = 0.88; yShift = 8; isOccluder = true;
        } else if (pr.kind === 'lantern_post' && this.atlas.hasTexture('v2_prop_lantern')) {
          v2PropKey = 'v2_prop_lantern'; dispW = 48; originY = 0.92; yShift = 6;
        } else if ((pr.kind === 'anvil' || pr.kind === 'crate') && this.atlas.hasTexture('v2_prop_anvil_crates')) {
          v2PropKey = 'v2_prop_anvil_crates'; dispW = 76; originY = 0.86; yShift = 6;
        }

        if (v2PropKey) {
          const img = this.scene.add.image(sx, sy + yShift, v2PropKey).setOrigin(0.5, originY).setDepth(pDepth);
          const aspect = img.height / Math.max(1, img.width);
          img.setDisplaySize(dispW, Math.round(dispW * aspect));
          if (isOccluder) {
            const sc = isGiantGinkgo ? 1.65 : 1;
            occluders.push({
              img,
              minSx: sx - 36 * sc,
              maxSx: sx + 36 * sc,
              minSy: sy - 86 * sc,
              maxSy: sy - 3,
              depth: pDepth,
            });
          }
          staticObjects.push(img);
          continue;
        }
      }

      const img = this.scene.add.image(sx, sy + 6, key).setOrigin(0.5, 92 / 108).setDepth(pDepth);
      const isGiantGinkgo = pr.kind === 'tree_ginkgo' && cfg.id === 'ginkgo_valley' && pr.x === 26 && pr.y === 21;
      if (isGiantGinkgo) {
        img.setScale(1.92);
      }
      if (
        pr.kind === 'tree_pine' ||
        pr.kind === 'tree_ginkgo' ||
        pr.kind === 'tree_dead' ||
        pr.kind === 'palm' ||
        pr.kind === 'pillar' ||
        pr.kind === 'zuma_pillar' ||
        pr.kind === 'tomb_pillar' ||
        pr.kind === 'statue'
      ) {
        const sc = isGiantGinkgo ? 1.92 : 1;
        occluders.push({
          img,
          minSx: sx - 32 * sc,
          maxSx: sx + 32 * sc,
          minSy: sy - 78 * sc,
          maxSy: sy - 3,
          depth: pDepth,
        });
      }
      staticObjects.push(img);
    }

    return { floorSprites, groundChunkKeys, staticObjects, occluders };
  }
}
