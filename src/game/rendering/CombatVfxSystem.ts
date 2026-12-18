import Phaser from 'phaser';

/**
 * V2.0 Combat VFX System
 * Replaces primitive geometric line/circle flashes with animated raster sprite-sheet VFX
 * (slash arcs, fiery sword pillars, forked lightning + shock ring, ice cyclone, venom cloud,
 * spirit talisman, dragon breath, and point-light flashes) synchronized to impact timing.
 */
export class CombatVfxSystem {
  private scene: Phaser.Scene;
  private gridToScreen: (gx: number, gy: number) => { sx: number; sy: number };
  private gfxPool: Phaser.GameObjects.Graphics[] = [];
  private sprPool: Phaser.GameObjects.Sprite[] = [];
  public activeCount = 0;

  constructor(
    scene: Phaser.Scene,
    gridToScreen: (gx: number, gy: number) => { sx: number; sy: number }
  ) {
    this.scene = scene;
    this.gridToScreen = gridToScreen;
  }

  private acquireGfx(depth: number, x = 0, y = 0, additive = false): Phaser.GameObjects.Graphics {
    let g = this.gfxPool.pop();
    if (!g) {
      g = this.scene.add.graphics();
    }
    g.clear();
    g.setPosition(x, y);
    g.setScale(1, 1);
    g.setAlpha(1);
    g.setRotation(0);
    g.setDepth(depth);
    g.setBlendMode(additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    g.setVisible(true);
    return g;
  }

  private releaseGfx(g: Phaser.GameObjects.Graphics) {
    this.activeCount = Math.max(0, this.activeCount - 1);
    if (this.gfxPool.length < 44) {
      g.clear();
      g.setVisible(false);
      this.gfxPool.push(g);
    } else {
      g.destroy();
    }
  }

  private spawnSpriteBurst(
    texKey: string,
    frameOrAnim: number | string,
    x: number,
    y: number,
    depth: number,
    scaleFrom: number,
    scaleTo: number,
    duration: number,
    opts?: {
      additive?: boolean;
      tint?: number;
      rotation?: number;
      alphaFrom?: number;
      toX?: number;
      toY?: number;
      scaleYMul?: number;
    }
  ): boolean {
    if (!this.scene.textures.exists(texKey)) return false;
    let spr = this.sprPool.pop();
    if (!spr) {
      spr = this.scene.add.sprite(x, y, texKey);
    }
    spr.setTexture(texKey);
    spr.setPosition(x, y);
    spr.setRotation(opts?.rotation ?? 0);
    spr.setDepth(depth);
    spr.setAlpha(opts?.alphaFrom ?? 1);
    const yMul = opts?.scaleYMul ?? 1;
    spr.setScale(scaleFrom, scaleFrom * yMul);
    spr.setBlendMode(opts?.additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    if (opts?.tint !== undefined) spr.setTint(opts.tint);
    else spr.clearTint();
    spr.setVisible(true);

    if (typeof frameOrAnim === 'number') {
      spr.stop();
      spr.setFrame(frameOrAnim);
    } else if (this.scene.anims.exists(frameOrAnim)) {
      spr.play(frameOrAnim);
    } else {
      spr.stop();
      spr.setFrame(0);
    }

    this.activeCount++;
    this.scene.tweens.add({
      targets: spr,
      x: opts?.toX ?? x,
      y: opts?.toY ?? y,
      scaleX: scaleTo,
      scaleY: scaleTo * yMul,
      alpha: 0,
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.activeCount = Math.max(0, this.activeCount - 1);
        spr!.stop();
        if (this.sprPool.length < 48) {
          spr!.setVisible(false);
          this.sprPool.push(spr!);
        } else {
          spr!.destroy();
        }
      },
    });
    return true;
  }

  public spawnSlash(x1: number, y1: number, x2: number, y2: number, color: number, width: number) {
    const p1 = this.gridToScreen(x1, y1);
    const p2 = this.gridToScreen(x2, y2);
    const ang = Math.atan2(p2.sy - p1.sy, p2.sx - p1.sx);
    const midX = (p1.sx + p2.sx) * 0.5;
    const midY = (p1.sy + p2.sy) * 0.5 - 24;

    // 1. Directional raster slash arc wave from V2 VFX sheet
    this.spawnSpriteBurst('v2_magic_slash_waves', Math.floor(Math.random() * 6), midX, midY, 95400, 0.55, 1.05, 220, {
      additive: true,
      tint: color,
      rotation: ang,
      alphaFrom: 0.92,
    });
    // 2. Crisp steel/crimson hit spark flare at impact point
    const burstFrame = width >= 6 ? 0 : 1;
    this.spawnSpriteBurst('v2_combat_bursts', burstFrame, p2.sx, p2.sy - 24, 95600, 0.24, 0.42, 230, {
      additive: true,
      tint: color === 0xe8d5b0 ? 0xffffff : color,
      rotation: ang + 0.4,
      alphaFrom: 0.95,
    });
  }

  public spawnFireSlash(x1: number, y1: number, x2: number, y2: number) {
    const p1 = this.gridToScreen(x1, y1);
    const p2 = this.gridToScreen(x2, y2);
    const ang = Math.atan2(p2.sy - p1.sy, p2.sx - p1.sx);

    // 1. Animated scorched fire ring ground burst at target
    this.spawnSpriteBurst('v2_combat_bursts', 14, p2.sx, p2.sy - 6, 96100, 0.34, 0.62, 420, {
      additive: true,
      alphaFrom: 0.95,
    });
    this.spawnSpriteBurst('v2_magic_fire_ring', 'vfx_fire_ring_play', p2.sx, p2.sy - 10, 96150, 0.55, 1.05, 440, {
      additive: true,
      tint: 0xffae42,
      scaleYMul: 0.55,
      alphaFrom: 0.92,
    });
    // 2. Sweeping fiery sword wave & ember flare
    this.spawnSpriteBurst('v2_magic_slash_waves', 2, (p1.sx + p2.sx) * 0.5, (p1.sy + p2.sy) * 0.5 - 26, 96250, 0.72, 1.32, 290, {
      additive: true,
      tint: 0xff7b29,
      rotation: ang,
      alphaFrom: 1,
    });

    // 3. Blazing sword-spirit pillar + flying embers
    const g = this.acquireGfx(96300, 0, 0, true);
    for (const pt of [p1, p2]) {
      g.fillStyle(0xd9380f, 0.44);
      g.fillTriangle(pt.sx, pt.sy - 96, pt.sx - 16, pt.sy, pt.sx + 16, pt.sy);
      g.fillStyle(0xffa94d, 0.72);
      g.fillTriangle(pt.sx, pt.sy - 72, pt.sx - 9, pt.sy - 2, pt.sx + 9, pt.sy - 2);
      g.fillStyle(0xfff3bf, 0.92);
      g.fillTriangle(pt.sx, pt.sy - 44, pt.sx - 4, pt.sy - 6, pt.sx + 4, pt.sy - 6);
    }
    this.activeCount++;
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      y: -12,
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseGfx(g),
    });
  }

  public spawnHalfMoon(gx: number, gy: number, dir: number) {
    const p = this.gridToScreen(gx, gy);
    const baseAng = ((dir - 2) / 8) * Math.PI * 2;
    this.spawnSpriteBurst('v2_magic_slash_waves', 4, p.sx, p.sy - 20, 95300, 0.75, 1.45, 300, {
      additive: true,
      tint: 0x74d8ff,
      rotation: baseAng,
      scaleYMul: 0.65,
      alphaFrom: 0.95,
    });
    this.spawnSpriteBurst('v2_combat_bursts', 1, p.sx + Math.cos(baseAng) * 28, p.sy - 20 + Math.sin(baseAng) * 14, 95350, 0.25, 0.48, 250, {
      additive: true,
      tint: 0xa5f3fc,
    });
  }

  public spawnRing(gx: number, gy: number, color: number, maxR: number) {
    const p = this.gridToScreen(gx, gy);
    const sc = Math.max(0.35, maxR / 78);
    this.spawnSpriteBurst('v2_magic_blood_ring', 'vfx_blood_ring_play', p.sx, p.sy - 8, 94200, sc * 0.45, sc * 1.15, 380, {
      additive: true,
      tint: color,
      scaleYMul: 0.54,
      alphaFrom: 0.88,
    });
  }

  public spawnLightning(gx: number, gy: number) {
    const p = this.gridToScreen(gx, gy);

    // 1. Animated electric plasma orb + blue shock burst at ground impact
    this.spawnSpriteBurst('v2_magic_lightning_orb', 'vfx_lightning_orb_play', p.sx, p.sy - 16, 96550, 0.45, 0.82, 340, {
      additive: true,
      tint: 0xa5d8ff,
      alphaFrom: 0.95,
    });
    this.spawnSpriteBurst('v2_combat_bursts', 6, p.sx, p.sy - 26, 96520, 0.34, 0.52, 320, {
      additive: true,
      alphaFrom: 0.95,
    });

    // 2. Jagged celestial sky bolt with forked arcs
    const g = this.acquireGfx(96580, 0, 0, true);
    let prevX = p.sx;
    let prevY = p.sy - 250;
    let f3X = prevX;
    let f3Y = prevY;
    let f6X = prevX;
    let f6Y = prevY;
    const ptsX = [prevX];
    const ptsY = [prevY];
    for (let i = 1; i <= 9; i++) {
      const px = p.sx + (i === 9 ? 0 : (Math.random() - 0.5) * 28);
      const py = p.sy - 250 + (i / 9) * 240;
      ptsX.push(px);
      ptsY.push(py);
      if (i === 3) { f3X = px; f3Y = py; }
      if (i === 6) { f6X = px; f6Y = py; }
    }
    g.lineStyle(10, 0x5c7cfa, 0.36);
    g.beginPath(); g.moveTo(ptsX[0], ptsY[0]);
    for (let i = 1; i < ptsX.length; i++) g.lineTo(ptsX[i], ptsY[i]);
    g.strokePath();

    g.lineStyle(4.5, 0x74c0fc, 0.94);
    g.beginPath(); g.moveTo(ptsX[0], ptsY[0]);
    for (let i = 1; i < ptsX.length; i++) g.lineTo(ptsX[i], ptsY[i]);
    g.strokePath();

    g.lineStyle(2, 0xffffff, 1);
    g.beginPath(); g.moveTo(ptsX[0], ptsY[0]);
    for (let i = 1; i < ptsX.length; i++) g.lineTo(ptsX[i], ptsY[i]);
    g.strokePath();

    g.lineStyle(2, 0xa5d8ff, 0.85);
    g.beginPath();
    g.moveTo(f3X, f3Y); g.lineTo(f3X - 18, f3Y + 20); g.lineTo(f3X - 28, f3Y + 42);
    g.moveTo(f6X, f6Y); g.lineTo(f6X + 18, f6Y + 20); g.lineTo(f6X + 28, f6Y + 42);
    g.strokePath();

    this.activeCount++;
    this.scene.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0 },
      duration: 290,
      ease: 'Quad.easeOut',
      onComplete: () => this.releaseGfx(g),
    });
  }

  public spawnIceRoar(gx: number, gy: number, radius: number) {
    const p = this.gridToScreen(gx, gy);
    const sc = Math.max(0.75, radius * 0.45);
    // Multi-tier animated ice cyclone + crystal frost flare
    this.spawnSpriteBurst('v2_magic_ice_vortex', 'vfx_ice_vortex_play', p.sx, p.sy - 8, 95800, sc * 0.72, sc * 1.48, 560, {
      additive: true,
      scaleYMul: 0.56,
      alphaFrom: 0.92,
    });
    this.spawnSpriteBurst('v2_magic_ice_flame', 'vfx_ice_flame_play', p.sx, p.sy - 32, 95850, sc * 0.65, sc * 1.15, 520, {
      additive: true,
      toY: p.sy - 52,
      alphaFrom: 0.9,
    });
    this.spawnSpriteBurst('v2_combat_bursts', 9, p.sx, p.sy - 20, 95860, sc * 0.45, sc * 0.75, 420, {
      additive: true,
      tint: 0xd0ebff,
      alphaFrom: 0.8,
    });
  }

  public spawnPoisonCloud(gx: number, gy: number) {
    const p = this.gridToScreen(gx, gy);
    this.spawnSpriteBurst('v2_magic_poison_splash', 'vfx_poison_splash_play', p.sx, p.sy - 18, 95600, 0.58, 1.08, 600, {
      additive: true,
      tint: 0x69db7c,
      toY: p.sy - 36,
      alphaFrom: 0.9,
    });
    this.spawnSpriteBurst('v2_combat_bursts', 11, p.sx, p.sy - 18, 95620, 0.34, 0.56, 560, {
      additive: false,
      toY: p.sy - 34,
      alphaFrom: 0.92,
    });
  }

  public spawnTalisman(x1: number, y1: number, x2: number, y2: number) {
    const p1 = this.gridToScreen(x1, y1);
    const p2 = this.gridToScreen(x2, y2);
    this.spawnSpriteBurst('v2_magic_arcane_orb', 'vfx_arcane_orb_play', p1.sx, p1.sy - 26, 95600, 0.24, 0.36, 250, {
      additive: true,
      tint: 0xffe066,
      toX: p2.sx,
      toY: p2.sy - 22,
      alphaFrom: 0.95,
    });
    const g = this.acquireGfx(95620, p1.sx, p1.sy - 28, false);
    g.fillStyle(0xf2c94c, 1);
    g.fillRect(-4, -7, 8, 14);
    g.lineStyle(1, 0x8c5a14, 1);
    g.strokeRect(-4, -7, 8, 14);
    g.fillStyle(0xc92a2a, 0.95);
    g.fillRect(-1.5, -4, 3, 8);
    this.activeCount++;
    this.scene.tweens.add({
      targets: g,
      x: p2.sx,
      y: p2.sy - 22,
      rotation: Math.PI * 3,
      duration: 240,
      onComplete: () => this.releaseGfx(g),
    });
  }

  public spawnSummonSeal(gx: number, gy: number, isBeast: boolean) {
    const p = this.gridToScreen(gx, gy);
    const col = isBeast ? 0x38d9a9 : 0xdee2e6;
    const gold = isBeast ? 0xffd43b : 0xa5d8ff;
    this.spawnSpriteBurst(
      isBeast ? 'v2_magic_fire_ring' : 'v2_magic_arcane_orb',
      isBeast ? 'vfx_fire_ring_play' : 'vfx_arcane_orb_play',
      p.sx,
      p.sy - 6,
      95900,
      0.55,
      1.12,
      680,
      { additive: true, tint: col, scaleYMul: 0.55, alphaFrom: 0.95 }
    );
    const g = this.acquireGfx(95920, p.sx, p.sy - 4, true);
    g.fillStyle(col, 0.28);
    g.fillRect(-22, -120, 44, 120);
    g.fillStyle(gold, 0.36);
    g.fillRect(-10, -138, 20, 138);
    g.lineStyle(2.5, gold, 0.92);
    g.strokeEllipse(0, 0, 86, 43);
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = Math.cos(a) * 42;
      const sy = Math.sin(a) * 21;
      if (i === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
    }
    g.closePath();
    g.strokePath();
    this.activeCount++;
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      scaleX: 1.22,
      scaleY: 1.1,
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => this.releaseGfx(g),
    });
  }

  public spawnDragonBreath(x1: number, y1: number, x2: number, y2: number) {
    const p1 = this.gridToScreen(x1, y1);
    const p2 = this.gridToScreen(x2, y2);
    const ang = Math.atan2(p2.sy - 18 - (p1.sy - 28), p2.sx - p1.sx);
    this.spawnSpriteBurst('v2_magic_fire_orb', 'vfx_fire_orb_play', p1.sx, p1.sy - 28, 95650, 0.38, 0.78, 260, {
      additive: true,
      tint: 0xff922b,
      toX: p2.sx,
      toY: p2.sy - 18,
      rotation: ang,
      alphaFrom: 0.95,
    });
    this.spawnSpriteBurst('v2_combat_bursts', 14, p2.sx, p2.sy - 10, 95680, 0.28, 0.48, 290, {
      additive: true,
      alphaFrom: 0.85,
    });
  }

  public spawnProjectile(x1: number, y1: number, x2: number, y2: number, color: number, size: number) {
    const p1 = this.gridToScreen(x1, y1);
    const p2 = this.gridToScreen(x2, y2);
    const isFire = color === 0xff6b2b || color === 0xff922b;
    const sc = Math.max(0.24, size * 0.06);
    this.spawnSpriteBurst(
      isFire ? 'v2_magic_fire_orb' : 'v2_magic_arcane_orb',
      isFire ? 'vfx_fire_orb_play' : 'vfx_arcane_orb_play',
      p1.sx,
      p1.sy - 26,
      95500,
      sc,
      sc * 1.45,
      220,
      {
        additive: true,
        tint: color,
        toX: p2.sx,
        toY: p2.sy - 22,
        alphaFrom: 0.98,
      }
    );
  }

  public destroy() {
    this.gfxPool.forEach((g) => g.destroy());
    this.gfxPool.length = 0;
    this.sprPool.forEach((s) => s.destroy());
    this.sprPool.length = 0;
    this.activeCount = 0;
  }
}
