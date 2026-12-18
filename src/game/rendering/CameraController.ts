import Phaser from 'phaser';

/**
 * V2.0 Isometric Camera Controller
 * Provides smooth damped player tracking, micro-impact shake on crits/heavy skills,
 * and fast viewport-culled world bounds calculation.
 */
export interface ViewportBounds {
  minSx: number;
  maxSx: number;
  minSy: number;
  maxSy: number;
}

export class CameraController {
  private cam: Phaser.Cameras.Scene2D.Camera;
  private followX = 0;
  private followY = 0;
  private initialized = false;
  private shakeStrength = 0;
  private shakeUntil = 0;
  private prefersReducedMotion: boolean;

  constructor(cam: Phaser.Cameras.Scene2D.Camera) {
    this.cam = cam;
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  public snapTo(sx: number, sy: number) {
    this.followX = sx;
    this.followY = sy;
    this.initialized = true;
    this.cam.centerOn(Math.round(sx), Math.round(sy));
  }

  public triggerImpulse(intensity = 3.5, durationMs = 150) {
    if (this.prefersReducedMotion) return;
    const now = Date.now();
    this.shakeStrength = Math.max(this.shakeStrength, Math.min(9, intensity));
    this.shakeUntil = Math.max(this.shakeUntil, now + durationMs);
  }

  public update(targetSx: number, targetSy: number, dt: number, now: number) {
    if (!this.initialized) {
      this.snapTo(targetSx, targetSy);
      return;
    }

    const dist = Math.hypot(targetSx - this.followX, targetSy - this.followY);
    if (dist > 340) {
      this.snapTo(targetSx, targetSy);
      return;
    }

    // Crisp responsive exponential damping without rubber-banding
    const alpha = 1 - Math.exp(-15 * Math.min(0.05, dt));
    this.followX += (targetSx - this.followX) * alpha;
    this.followY += (targetSy - this.followY) * alpha;

    let ox = 0;
    let oy = 0;
    if (now < this.shakeUntil && this.shakeStrength > 0.1) {
      const decay = (this.shakeUntil - now) / 160;
      const amp = this.shakeStrength * Math.min(1, decay);
      ox = (Math.random() - 0.5) * 2 * amp;
      oy = (Math.random() - 0.5) * 1.4 * amp;
    } else {
      this.shakeStrength = 0;
    }

    this.cam.centerOn(Math.round(this.followX + ox), Math.round(this.followY + oy));
  }

  public getViewportBounds(pad = 180): ViewportBounds {
    return {
      minSx: this.cam.scrollX - pad,
      maxSx: this.cam.scrollX + this.cam.width + pad,
      minSy: this.cam.scrollY - pad,
      maxSy: this.cam.scrollY + this.cam.height + pad,
    };
  }
}
