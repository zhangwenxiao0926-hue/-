import Phaser from 'phaser';
import { MapConfig } from '../types';

/**
 * V2.0 Unified Lighting & Atmospheric Shadow Pass
 * Enforces cohesive top-left sunlight direction, warm radial torch/forge pools,
 * time-of-day grading, and dark-fantasy peripheral vignette.
 */
export const V2_SUN_DIRECTION = { x: -0.65, y: -0.76 }; // Light from top-left -> shadows cast bottom-right

export interface TorchLightNode {
  img: Phaser.GameObjects.Image;
  sx: number;
  sy: number;
  flame?: Phaser.GameObjects.Image;
  baseAlpha: number;
  phase: number;
}

export class LightingAndShadowPass {
  private scene: Phaser.Scene;
  private darkOverlay: Phaser.GameObjects.Rectangle;
  private candleAura: Phaser.GameObjects.Image;
  private vignetteOverlay: Phaser.GameObjects.Image | null = null;
  private lastTickAt = 0;
  private lastAmbientRatio = 0.38;
  public currentEnvTint = 0xffffff;
  public currentOverlayColor = 0x050406;
  public currentOverlayAlpha = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const camW = Math.max(320, scene.cameras.main?.width || window.innerWidth);
    const camH = Math.max(240, scene.cameras.main?.height || window.innerHeight);

    this.candleAura = scene.add
      .image(0, 0, 'candle_aura')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(45)
      .setAlpha(0);

    this.darkOverlay = scene.add
      .rectangle(0, 0, camW + 64, camH + 64, 0x050406, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(99994);

    this.ensureVignetteTexture();
    if (scene.textures.exists('v2_vignette')) {
      this.vignetteOverlay = scene.add
        .image(0, 0, 'v2_vignette')
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDisplaySize(camW, camH)
        .setAlpha(0.46)
        .setDepth(99995);
    }
  }

  private ensureVignetteTexture() {
    if (this.scene.textures.exists('v2_vignette')) return;
    const w = 256;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.34, w * 0.5, h * 0.5, w * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.68, 'rgba(6,4,3,0.18)');
    g.addColorStop(1, 'rgba(4,3,2,0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    this.scene.textures.addCanvas('v2_vignette', c);
  }

  public resize(width: number, height: number) {
    this.darkOverlay.setSize(width + 64, height + 64);
    this.vignetteOverlay?.setDisplaySize(width, height);
  }

  public updatePlayerCandlePos(sx: number, sy: number, depth: number) {
    this.candleAura.setPosition(sx, sy - 20).setDepth(depth - 1);
  }

  public updateAtmosphere(
    now: number,
    cfg: MapConfig | undefined,
    torches: TorchLightNode[],
    applyTintTargets: () => void,
    force = false
  ) {
    if (!cfg) return;
    if (!force && now - this.lastTickAt < 950) return;
    this.lastTickAt = now;

    let envTint = 0xffffff;
    let overlayColor = 0x050406;
    let overlayAlpha = 0;
    let torchBase = cfg.isDark ? 0.82 : 0.42;
    let candleAlpha = 0;

    if (cfg.isDark) {
      if (cfg.theme === 'tomb') {
        envTint = 0xd6b99c;
        overlayColor = 0x160d07;
        overlayAlpha = 0.27;
      } else if (cfg.theme === 'zuma') {
        envTint = 0xc0c9ad;
        overlayColor = 0x0b0e08;
        overlayAlpha = 0.31;
      } else if (cfg.theme === 'redmoon') {
        envTint = 0xd99ca4;
        overlayColor = 0x1b0508;
        overlayAlpha = 0.29;
      } else {
        envTint = 0xb5becb;
        overlayColor = 0x050508;
        overlayAlpha = 0.33;
      }
      torchBase = 0.88;
      candleAlpha = 0.72;
    } else {
      const phase = ((this.scene.time?.now ?? 0) / 1000 / 240) % 1;
      let r = 255;
      let g = 255;
      let b = 255;
      let nightWeight = 0;
      let duskWeight = 0;
      if (phase < 0.48) {
        if (cfg.theme === 'sabuk' || cfg.theme === 'desert' || cfg.theme === 'desert_town') {
          r = 252; g = 244; b = 230;
        }
      } else if (phase < 0.65) {
        const t = (phase - 0.48) / 0.17;
        duskWeight = Math.sin(t * Math.PI);
        r = Math.round(255 - t * 24);
        g = Math.round(255 - t * 56);
        b = Math.round(255 - t * 92);
        overlayAlpha = t * 0.1;
        overlayColor = 0x1c1008;
      } else if (phase < 0.85) {
        const t = Math.sin(((phase - 0.65) / 0.2) * Math.PI);
        nightWeight = t;
        r = Math.round(215 - t * 62);
        g = Math.round(196 - t * 24);
        b = Math.round(182 + t * 18);
        overlayAlpha = 0.08 + t * 0.12;
        overlayColor = 0x070b14;
      } else {
        const t = (phase - 0.85) / 0.15;
        r = Math.round(215 + t * 40);
        g = Math.round(196 + t * 59);
        b = Math.round(182 + t * 73);
        overlayAlpha = (1 - t) * 0.08;
        overlayColor = 0x160f0b;
      }
      if (cfg.theme === 'sabuk' && nightWeight < 0.3 && duskWeight < 0.3) {
        overlayAlpha = Math.max(overlayAlpha, 0.06);
        overlayColor = 0x1a0e06;
      } else if ((cfg.theme === 'desert_town' || cfg.theme === 'desert') && nightWeight < 0.3) {
        overlayAlpha = Math.max(overlayAlpha, 0.04);
        overlayColor = 0x24190a;
      }
      const qr = Math.min(255, (r >> 2) << 2);
      const qg = Math.min(255, (g >> 2) << 2);
      const qb = Math.min(255, (b >> 2) << 2);
      envTint = qr >= 252 && qg >= 252 && qb >= 252 ? 0xffffff : (qr << 16) | (qg << 8) | qb;
      const ambientWarmth = Math.max(duskWeight * 0.6, nightWeight);
      torchBase = 0.38 + ambientWarmth * 0.54;
      candleAlpha = nightWeight > 0.25 ? 0.16 + nightWeight * 0.3 : 0;
    }

    this.currentOverlayColor = overlayColor;
    this.currentOverlayAlpha = overlayAlpha;
    this.darkOverlay.setFillStyle(overlayColor, overlayAlpha);
    this.candleAura.setAlpha(candleAlpha);
    if (Math.abs(torchBase - this.lastAmbientRatio) > 0.04 || force) {
      this.lastAmbientRatio = torchBase;
      for (const t of torches) {
        t.baseAlpha = torchBase;
      }
    }

    if (envTint !== this.currentEnvTint || force) {
      this.currentEnvTint = envTint;
      applyTintTargets();
    }
  }

  public destroy() {
    this.darkOverlay?.destroy();
    this.candleAura?.destroy();
    this.vignetteOverlay?.destroy();
  }
}
