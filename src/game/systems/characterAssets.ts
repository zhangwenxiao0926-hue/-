import { ArmorVisual, Gender, PlayerClass, WeaponVisual } from '../types';

export type HelmetVisual = 'none' | 'bronze' | 'skull' | 'blackiron' | 'god';
export type CharPose = 'idle' | 'idle1' | 'walk0' | 'walk1' | 'walk2' | 'walk3' | 'run0' | 'run1' | 'run2' | 'run3' | 'attack' | 'cast' | 'hit' | 'dead';

// Unified human sprite canvas spec: 7.5-heads tall semi-realistic anatomy.
// Rendered at 112x136 and displayed in-world at ~0.68 scale (~59px standing human height harmonizing with V2 buildings).
export const CHAR_CANVAS_W = 112;
export const CHAR_CANVAS_H = 136;
export const CHAR_FOOT_Y = 122;
export const CHAR_ORIGIN_Y = CHAR_FOOT_Y / CHAR_CANVAS_H;
export const CHAR_WORLD_SCALE = 0.68;

const shadeCache = new Map<string, string>();
const desatCache = new Map<string, string>();
const scratchPool = new Map<string, [HTMLCanvasElement, CanvasRenderingContext2D]>();
const edgeBufPool = new Map<string, ImageData>();

export function makeSmoothCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

export function getSmoothScratch(tag: string, w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const key = `${tag}_${w}x${h}`;
  let pair = scratchPool.get(key);
  if (!pair) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    pair = [c, ctx];
    scratchPool.set(key, pair);
  } else {
    pair[1].clearRect(0, 0, w, h);
  }
  return pair;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [120, 110, 96];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbStr(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a >= 0.999 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
}

export function shadeColor(hex: string, factor: number, warmShift = 0): string {
  const k = `${hex}_${factor.toFixed(2)}_${warmShift}`;
  const cached = shadeCache.get(k);
  if (cached) return cached;
  const [r, g, b] = hexToRgb(hex);
  const out = rgbStr(
    r * factor + warmShift * 12,
    g * factor + warmShift * 4,
    b * factor - warmShift * 8
  );
  shadeCache.set(k, out);
  return out;
}

export function desaturateColor(hex: string, amount = 0.28): string {
  const k = `${hex}_d_${amount.toFixed(2)}`;
  const cached = desatCache.get(k);
  if (cached) return cached;
  const [r, g, b] = hexToRgb(hex);
  const lum = r * 0.299 + g * 0.587 + b * 0.114;
  const out = rgbStr(
    r + (lum - r) * amount,
    g + (lum - g) * amount,
    b + (lum - b) * amount
  );
  desatCache.set(k, out);
  return out;
}

/**
 * Replaces harsh opaque cartoon black outlines with a subtle, value-matched dark-warm crevice fringe
 * so sprites sit naturally in the 2.5D ground & architecture without sticker edges.
 */
export function applySubtleCreviceEdge(
  fg: HTMLCanvasElement,
  edgeAlpha = 108,
  tintR = 18,
  tintG = 14,
  tintB = 11
): HTMLCanvasElement {
  const w = fg.width;
  const h = fg.height;
  const sizeKey = `edge_${w}x${h}`;
  const srcCtx = fg.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [out, outCtx] = getSmoothScratch('crevice_out', w, h);
  let dstImg = edgeBufPool.get(sizeKey);
  if (!dstImg) {
    dstImg = outCtx.createImageData(w, h);
    edgeBufPool.set(sizeKey, dstImg);
  }
  const dst = dstImg.data;
  dst.fill(0);

  const rowStride = w * 4;
  for (let y = 0; y < h; y++) {
    const rowOff = y * rowStride;
    for (let x = 0; x < w; x++) {
      const i = rowOff + x * 4;
      const a = src[i + 3];
      if (a > 24) {
        dst[i] = src[i];
        dst[i + 1] = src[i + 1];
        dst[i + 2] = src[i + 2];
        dst[i + 3] = a;
      } else {
        // Sample adjacent pixel opacity for soft directional ambient occlusion fringe
        const nL = x > 0 ? src[i - 1] : 0;
        const nR = x < w - 1 ? src[i + 7] : 0;
        const nU = y > 0 ? src[i - rowStride + 3] : 0;
        const nD = y < h - 1 ? src[i + rowStride + 3] : 0;
        const maxN = Math.max(nL, nR, nU, nD);
        if (maxN > 95) {
          // Slightly stronger crevice anchor on bottom/right (away from top-left light)
          const bias = (nU > 95 || nL > 95) ? 1.15 : 0.72;
          dst[i] = tintR;
          dst[i + 1] = tintG;
          dst[i + 2] = tintB;
          dst[i + 3] = Math.min(145, Math.round(edgeAlpha * bias * (maxN / 255)));
        }
      }
    }
  }
  outCtx.putImageData(dstImg, 0, 0);
  return out;
}

/**
 * Shared two-layer shadow (tight foot-contact AO + directional bottom-right cast shadow matching buildings/trees).
 */
export function drawGroundedEntityShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  rx: number,
  ry: number,
  castShiftX = 8,
  castShiftY = 3,
  opacity = 0.44
) {
  // 1. Directional cast shadow (top-left light -> bottom-right cast)
  ctx.save();
  const cg = ctx.createRadialGradient(
    cx + castShiftX * 0.55,
    footY + castShiftY * 0.55,
    Math.max(1, rx * 0.15),
    cx + castShiftX * 0.55,
    footY + castShiftY * 0.55,
    rx * 1.18
  );
  cg.addColorStop(0, `rgba(6, 4, 3, ${opacity})`);
  cg.addColorStop(0.65, `rgba(8, 5, 3, ${(opacity * 0.48).toFixed(3)})`);
  cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(cx + castShiftX * 0.55, footY + castShiftY * 0.55, rx * 1.18, ry * 1.12, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // 2. Tight dark ground-contact occlusion directly beneath soles/hooves/paws (stops "floating")
  const fg = ctx.createRadialGradient(cx, footY, 1, cx, footY, rx * 0.68);
  fg.addColorStop(0, `rgba(4, 3, 2, ${Math.min(0.68, opacity + 0.18).toFixed(3)})`);
  fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(cx, footY, rx * 0.72, ry * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawCapsuleLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w1: number,
  w2: number,
  baseHex: string,
  litHex: string,
  darkHex: string
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const grad = ctx.createLinearGradient(x1 - nx * w1, y1 - ny * w1, x1 + nx * w1, y1 + ny * w1);
  grad.addColorStop(0, litHex);
  grad.addColorStop(0.45, baseHex);
  grad.addColorStop(1, darkHex);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x1 + nx * (w1 * 0.5), y1 + ny * (w1 * 0.5));
  ctx.lineTo(x2 + nx * (w2 * 0.5), y2 + ny * (w2 * 0.5));
  ctx.arc(x2, y2, w2 * 0.5, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(x1 - nx * (w1 * 0.5), y1 - ny * (w1 * 0.5));
  ctx.arc(x1, y1, w1 * 0.5, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();
  ctx.fill();
}

// Low-saturation aged historical palettes per class and armor tier (zero neon plastic colors)
interface ArmorSpec {
  primary: string;
  secondary: string;
  trim: string;
  leather: string;
  cloak?: string;
  pauldron: boolean;
  lamellar: boolean;
}

const ARMOR_SPECS: Record<PlayerClass, Record<ArmorVisual, ArmorSpec>> = {
  warrior: {
    cloth: { primary: '#635645', secondary: '#4d4234', trim: '#7a6b56', leather: '#3e2d1f', pauldron: false, lamellar: false },
    light: { primary: '#495661', secondary: '#363f47', trim: '#828e96', leather: '#422f20', pauldron: false, lamellar: false },
    medium: { primary: '#5c4e3e', secondary: '#40362b', trim: '#968262', leather: '#38281c', pauldron: false, lamellar: true },
    heavy: { primary: '#4c545c', secondary: '#32383e', trim: '#9ea8b0', leather: '#3d2a1e', cloak: '#5e231c', pauldron: true, lamellar: true },
    epic: { primary: '#5e4b2d', secondary: '#3b2e1b', trim: '#b89448', leather: '#332216', cloak: '#691f18', pauldron: true, lamellar: true },
    god: { primary: '#6e261e', secondary: '#421510', trim: '#c7a048', leather: '#2b1b12', cloak: '#591611', pauldron: true, lamellar: true },
  },
  mage: {
    cloth: { primary: '#615443', secondary: '#473c2f', trim: '#756652', leather: '#3d2d1f', pauldron: false, lamellar: false },
    light: { primary: '#3d4c66', secondary: '#2a3547', trim: '#7b8aa6', leather: '#38291d', pauldron: false, lamellar: false },
    medium: { primary: '#4c3b59', secondary: '#32263b', trim: '#9480a6', leather: '#36261b', pauldron: false, lamellar: false },
    heavy: { primary: '#522943', secondary: '#331729', trim: '#ad7f9c', leather: '#332218', cloak: '#321b3b', pauldron: true, lamellar: false },
    epic: { primary: '#5e2228', secondary: '#3b1317', trim: '#bd8a68', leather: '#301f16', cloak: '#3d1419', pauldron: true, lamellar: false },
    god: { primary: '#63223a', secondary: '#3d1222', trim: '#c4a254', leather: '#2b1a14', cloak: '#40142a', pauldron: true, lamellar: false },
  },
  taoist: {
    cloth: { primary: '#635645', secondary: '#4a3f32', trim: '#7a6b56', leather: '#3e2d1f', pauldron: false, lamellar: false },
    light: { primary: '#3d5750', secondary: '#283b36', trim: '#7ca398', leather: '#3b2c1e', pauldron: false, lamellar: false },
    medium: { primary: '#475749', secondary: '#2f3b31', trim: '#96a68d', leather: '#38281c', pauldron: false, lamellar: false },
    heavy: { primary: '#2b4d46', secondary: '#1b332e', trim: '#79ad9d', leather: '#332419', cloak: '#213833', pauldron: true, lamellar: false },
    epic: { primary: '#284552', secondary: '#182b33', trim: '#8ab3ad', leather: '#2f2117', cloak: '#1d3038', pauldron: true, lamellar: false },
    god: { primary: '#96a19b', secondary: '#68736d', trim: '#3f8c71', leather: '#33261b', cloak: '#2b5749', pauldron: true, lamellar: false },
  },
};

export function renderHumanCharacterCanvas(
  playerClass: PlayerClass,
  gender: Gender,
  armor: ArmorVisual,
  weapon: WeaponVisual,
  dir: number,
  pose: CharPose,
  guildTint?: string,
  helmet: HelmetVisual = 'none'
): HTMLCanvasElement {
  const [c, ctx] = makeSmoothCanvas(CHAR_CANVAS_W, CHAR_CANVAS_H);
  const [fg, fctx] = getSmoothScratch('char_hr_fg', CHAR_CANVAS_W, CHAR_CANVAS_H);
  const cx = CHAR_CANVAS_W / 2;
  const footY = CHAR_FOOT_Y;

  const spec = ARMOR_SPECS[playerClass][armor];
  const isDead = pose === 'dead';
  const hitFlash = pose === 'hit';

  // Grounded contact + directional cast shadow (matches top-left light -> bottom-right shadow)
  drawGroundedEntityShadow(
    ctx,
    cx,
    footY + 1,
    isDead ? 24 : 13,
    isDead ? 8 : 5.5,
    isDead ? 4 : 9,
    isDead ? 2 : 3.5,
    isDead ? 0.38 : 0.48
  );

  if (isDead) {
    drawFallenHero(fctx, cx, footY, spec, gender);
    ctx.drawImage(applySubtleCreviceEdge(fg, 108), 0, 0);
    return c;
  }

  // 8-direction geometry: 0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW
  const facingBack = dir === 0 || dir === 1 || dir === 7;
  const isSide = dir === 2 || dir === 6;
  const isDiag = dir === 1 || dir === 3 || dir === 5 || dir === 7;
  const facingX = dir === 1 || dir === 2 || dir === 3 ? 1 : dir === 5 || dir === 6 || dir === 7 ? -1 : 0;
  // Subtle perspective yaw scaling
  const widthFactor = isSide ? 0.64 : isDiag ? 0.86 : 1.0;

  // Stride kinematics: 4-phase walk & energetic 4-phase run gait with natural weight drop & torso counter-twist
  const phaseAngle =
    pose === 'walk0' || pose === 'run0' ? 0 :
    pose === 'walk1' || pose === 'run1' ? Math.PI * 0.5 :
    pose === 'walk2' || pose === 'run2' ? Math.PI :
    pose === 'walk3' || pose === 'run3' ? Math.PI * 1.5 : 0;
  const isRunning = pose === 'run0' || pose === 'run1' || pose === 'run2' || pose === 'run3';
  const isWalking = isRunning || pose === 'walk0' || pose === 'walk1' || pose === 'walk2' || pose === 'walk3';
  const strideAmp = isRunning ? 1.38 : 1.0;
  const strideSin = isWalking ? Math.sin(phaseAngle) * strideAmp : 0;
  const strideCos = isWalking ? Math.cos(phaseAngle) * strideAmp : 0;
  const idleBreath = pose === 'idle1' ? 0.8 : 0;

  const bob =
    isRunning ? -Math.abs(strideCos) * 2.5 + 0.6 :
    isWalking ? -Math.abs(strideCos) * 1.8 :
    pose === 'attack' ? 1.2 :
    pose === 'cast' ? -1.0 :
    idleBreath;

  const torsoLeanX =
    pose === 'attack' ? facingX * 3.5 :
    pose === 'cast' ? -facingX * 1.2 :
    isRunning ? facingX * 2.6 :
    isWalking ? facingX * 1.0 : 0;

  const isFemale = gender === 'female';
  // 7.5 heads tall: total ~86px (head ~11.2px, torso ~27px, legs ~41px)
  const shoulderW = Math.round((isFemale ? 17 : playerClass === 'warrior' ? 23 : 19.5) * widthFactor);
  const waistW = Math.round((isFemale ? 11.5 : playerClass === 'warrior' ? 16.5 : 14.5) * widthFactor);
  const hipW = Math.round((isFemale ? 15.5 : playerClass === 'warrior' ? 18 : 16) * widthFactor);
  const torsoH = 27;

  const hipY = footY - 40 + bob;
  const shY = hipY - torsoH;
  const bx = cx + torsoLeanX;

  const baseTone = hitFlash ? '#cc665c' : spec.primary;
  const litTone = hitFlash ? '#e3968c' : shadeColor(spec.primary, 1.24, 1);
  const darkTone = hitFlash ? '#8c352d' : shadeColor(spec.secondary, 0.82, -1);
  const trimTone = hitFlash ? '#e0b89c' : spec.trim;
  const leatherTone = spec.leather;
  const skinTone = hitFlash ? '#de9a8a' : '#c7a483';
  const skinLit = hitFlash ? '#ebbab0' : '#d6b798';
  const skinDark = hitFlash ? '#a66558' : '#9c7b5c';
  const cloakColor = guildTint ? shadeColor(desaturateColor(guildTint, 0.54), 0.7) : spec.cloak;

  // Back-view / Front-view cape layer behind body
  if (cloakColor && !facingBack) {
    drawCloakLayer(fctx, bx, shY + 2, footY - 5, shoulderW, strideSin, cloakColor, trimTone, false);
  }

  // Weapon behind torso when facing away (N, NE, NW)
  const drawHeldWeapon = () => {
    if (weapon === 'none') return;
    drawSemiRealisticWeapon(
      fctx,
      weapon,
      playerClass,
      bx,
      shY,
      shoulderW,
      facingX,
      facingBack,
      pose,
      strideSin
    );
  };
  if (facingBack) drawHeldWeapon();

  // Back arm (drawn behind torso in side/diagonal views)
  const backSide = facingX >= 0 ? -1 : 1;
  const frontSide = -backSide;
  const drawArm = (side: -1 | 1, isBackArm: boolean) => {
    const sx = bx + side * (shoulderW * 0.52);
    const sy = shY + 3.5;
    let elbowX = sx + side * (isSide ? 1.5 : 3.2);
    let elbowY = sy + 11;
    let handX = sx + side * (isSide ? 2 : 3.5) + (isBackArm ? -strideSin : strideSin) * 3.5;
    let handY = sy + 22;

    if (pose === 'cast') {
      if (!isBackArm) {
        elbowX = sx + facingX * 5 + side * 3;
        elbowY = sy + 3;
        handX = sx + facingX * 8 + side * 4;
        handY = sy - 7;
      } else {
        elbowX = sx + side * 3;
        elbowY = sy + 8;
        handX = bx + facingX * 4;
        handY = sy + 7;
      }
    } else if (pose === 'attack') {
      if (!isBackArm) {
        elbowX = sx + facingX * 6 + side * 2;
        elbowY = sy + 7;
        handX = sx + facingX * 11 + side * 3;
        handY = sy + 13;
      } else {
        handX = sx - facingX * 4;
        handY = sy + 17;
      }
    } else if (isWalking) {
      const swing = (side === -1 ? strideSin : -strideSin) * 4.5;
      elbowX += facingX * swing * 0.35;
      handX += (isSide ? swing : facingX * swing * 0.5);
      handY -= Math.abs(swing) * 0.4;
    }

    const sleeveCol = isBackArm ? darkTone : baseTone;
    const sleeveLit = isBackArm ? baseTone : litTone;
    const sleeveDark = shadeColor(spec.secondary, isBackArm ? 0.65 : 0.78);
    drawCapsuleLimb(fctx, sx, sy, elbowX, elbowY, 4.6, 3.8, sleeveCol, sleeveLit, sleeveDark);
    // Forearm / bracer
    const bracerCol = playerClass === 'warrior' ? spec.trim : sleeveCol;
    drawCapsuleLimb(fctx, elbowX, elbowY, handX, handY, 3.8, 3.2, bracerCol, shadeColor(bracerCol, 1.18), sleeveDark);
    // Hand
    fctx.fillStyle = isBackArm ? skinDark : skinTone;
    fctx.beginPath();
    fctx.arc(handX, handY, 2.2, 0, Math.PI * 2);
    fctx.fill();
  };

  if (!isSide) {
    drawArm(backSide as -1 | 1, true);
  } else {
    drawArm(backSide as -1 | 1, true);
  }

  // Lower body: Legs & Greaves (Warrior) OR Draped Multi-fold Robe Skirt (Mage / Taoist)
  drawLowerBody(
    fctx,
    playerClass,
    isFemale,
    bx,
    hipY,
    footY,
    hipW,
    facingX,
    facingBack,
    isSide,
    pose,
    strideSin,
    strideCos,
    baseTone,
    litTone,
    darkTone,
    trimTone,
    leatherTone
  );

  // Sculpted Torso / Layered Tunic / Lamellar Cuirass
  drawTorso(
    fctx,
    playerClass,
    armor,
    isFemale,
    bx,
    shY,
    hipY,
    shoulderW,
    waistW,
    hipW,
    facingX,
    facingBack,
    isSide,
    spec,
    baseTone,
    litTone,
    darkTone,
    trimTone,
    leatherTone
  );

  // Head & Neck (7.5-head natural adult skull ~11.2px height, ~8.4px width)
  drawHeadAndHelm(
    fctx,
    playerClass,
    gender,
    armor,
    helmet,
    bx,
    shY,
    facingX,
    facingBack,
    isSide,
    skinTone,
    skinLit,
    skinDark,
    trimTone
  );

  // Front arm (drawn cleanly over torso shoulder)
  drawArm(frontSide as -1 | 1, false);

  // Back-facing cloak over shoulders when facing away (0, 1, 7)
  if (cloakColor && facingBack) {
    drawCloakLayer(fctx, bx, shY + 2, footY - 8, shoulderW, strideSin, cloakColor, trimTone, true);
  }

  // Weapon in front when facing camera / side (2, 3, 4, 5, 6)
  if (!facingBack) drawHeldWeapon();

  // Subtle melee swing motion arc (muted steel/ember trail, zero cartoon glow)
  if (pose === 'attack' && playerClass === 'warrior') {
    const side = facingX !== 0 ? facingX : 1;
    ctx.save();
    const arcCol = weapon === 'dragon' ? 'rgba(222, 168, 72, 0.36)' : 'rgba(210, 218, 226, 0.28)';
    ctx.strokeStyle = arcCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(bx + side * 6, shY + 13, 24, side > 0 ? -0.95 : Math.PI - 0.55, side > 0 ? 0.6 : Math.PI + 0.95);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle spell convergence at staff/talisman tip ONLY during cast frame
  if (pose === 'cast') {
    const side = facingX !== 0 ? facingX : 1;
    const tipX = bx + side * (shoulderW * 0.5 + 8);
    const tipY = shY - 12;
    const cg = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, 11);
    cg.addColorStop(0, playerClass === 'mage' ? 'rgba(130, 195, 240, 0.55)' : 'rgba(120, 215, 175, 0.55)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(tipX - 12, tipY - 12, 24, 24);
  }

  ctx.drawImage(applySubtleCreviceEdge(fg, 108), 0, 0);
  return c;
}

function drawFallenHero(
  fctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  spec: ArmorSpec,
  gender: Gender
) {
  // Grounded fallen warrior/mage/taoist silhouette lying horizontally in perspective
  drawCapsuleLimb(fctx, cx - 22, footY - 4, cx - 4, footY - 5, 5, 6, spec.secondary, spec.primary, '#1c1510');
  drawCapsuleLimb(fctx, cx - 21, footY - 1, cx - 4, footY - 2, 4.5, 5.5, '#2b2017', '#3b2d21', '#17100b');
  drawCapsuleLimb(fctx, cx - 4, footY - 4, cx + 11, footY - 5, 10, 9, spec.primary, shadeColor(spec.primary, 1.18), spec.secondary);
  fctx.fillStyle = spec.leather;
  fctx.fillRect(cx - 4, footY - 9, 4, 9);
  fctx.fillStyle = '#c29e7d';
  fctx.beginPath();
  fctx.ellipse(cx + 15, footY - 6, 5.2, 4.4, 0.15, 0, Math.PI * 2);
  fctx.fill();
  fctx.fillStyle = gender === 'female' ? '#241913' : '#1b1410';
  fctx.beginPath();
  fctx.ellipse(cx + 17, footY - 7, 4.2, 3.6, 0.1, -Math.PI * 0.6, Math.PI * 0.6);
  fctx.fill();
}

function drawCloakLayer(
  fctx: CanvasRenderingContext2D,
  bx: number,
  topY: number,
  botY: number,
  shoulderW: number,
  strideSin: number,
  cloakColor: string,
  trimTone: string,
  inFront: boolean
) {
  const sway = strideSin * 2.8;
  const topHalf = shoulderW * 0.52;
  const botHalf = topHalf + 4.5;
  const grad = fctx.createLinearGradient(bx - botHalf, topY, bx + botHalf, botY);
  grad.addColorStop(0, inFront ? cloakColor : shadeColor(cloakColor, 0.72));
  grad.addColorStop(1, shadeColor(cloakColor, inFront ? 0.66 : 0.48));
  fctx.fillStyle = grad;
  fctx.beginPath();
  fctx.moveTo(bx - topHalf, topY);
  fctx.lineTo(bx + topHalf, topY);
  fctx.quadraticCurveTo(bx + botHalf - sway * 0.4, (topY + botY) * 0.55, bx + botHalf - sway, botY);
  fctx.lineTo(bx - botHalf - sway, botY);
  fctx.quadraticCurveTo(bx - botHalf - sway * 0.4, (topY + botY) * 0.55, bx - topHalf, topY);
  fctx.closePath();
  fctx.fill();
  if (inFront) {
    // Draped wool cloak folds & shoulder clasps
    fctx.strokeStyle = 'rgba(18, 12, 8, 0.36)';
    fctx.lineWidth = 1.2;
    for (const f of [-0.42, 0.02, 0.42]) {
      fctx.beginPath();
      fctx.moveTo(bx + topHalf * f, topY + 2);
      fctx.lineTo(bx + botHalf * f - sway * 0.9, botY - 2);
      fctx.stroke();
    }
    fctx.fillStyle = trimTone;
    fctx.fillRect(bx - topHalf + 1, topY, 2.5, 2.5);
    fctx.fillRect(bx + topHalf - 3.5, topY, 2.5, 2.5);
    fctx.strokeStyle = trimTone;
    fctx.lineWidth = 1.3;
    fctx.beginPath();
    fctx.moveTo(bx - botHalf - sway + 1, botY - 1.5);
    fctx.lineTo(bx + botHalf - sway - 1, botY - 1.5);
    fctx.stroke();
  }
}

function drawLowerBody(
  fctx: CanvasRenderingContext2D,
  playerClass: PlayerClass,
  isFemale: boolean,
  bx: number,
  hipY: number,
  footY: number,
  hipW: number,
  facingX: number,
  facingBack: boolean,
  isSide: boolean,
  pose: CharPose,
  strideSin: number,
  strideCos: number,
  baseTone: string,
  litTone: string,
  darkTone: string,
  trimTone: string,
  leatherTone: string
) {
  const isRobeClass = playerClass === 'mage' || playerClass === 'taoist';
  const lStepX = isSide ? strideSin * 6.5 : -hipW * 0.28 + facingX * strideSin * 2.5;
  const rStepX = isSide ? -strideSin * 6.5 : hipW * 0.28 - facingX * strideSin * 2.5;
  const lLift = pose === 'walk0' || pose === 'walk1' || pose === 'run0' || pose === 'run1' ? Math.max(0, strideCos) * 2.6 : 0;
  const rLift = pose === 'walk2' || pose === 'walk3' || pose === 'run2' || pose === 'run3' ? Math.max(0, -strideCos) * 2.6 : 0;

  if (!isRobeClass) {
    // Warrior articulated legs: thigh -> knee -> shin greave -> grounded boot
    const drawLeg = (offsetX: number, strideOffset: number, lift: number, isBackLeg: boolean) => {
      const lx = bx + offsetX;
      const kneeX = lx + (isSide ? strideOffset * 0.55 : facingX * 1.2 + strideOffset * 0.2);
      const kneeY = hipY + 18 - lift * 0.5;
      const ankleX = lx + strideOffset;
      const ankleY = footY - 4 - lift;

      const trouserCol = isBackLeg ? '#29221c' : '#3a3027';
      drawCapsuleLimb(fctx, lx, hipY + 1, kneeX, kneeY, 6.2, 4.8, trouserCol, shadeColor('#473b30', isBackLeg ? 0.78 : 1.0), '#1b1511');
      // Armored greaves
      const greaveCol = isBackLeg ? shadeColor(trimTone, 0.74) : trimTone;
      drawCapsuleLimb(fctx, kneeX, kneeY, ankleX, ankleY, 4.8, 3.8, greaveCol, shadeColor(greaveCol, 1.18), '#211b15');
      // Boot with toe cap
      fctx.fillStyle = isBackLeg ? '#1a130e' : '#261c14';
      fctx.beginPath();
      fctx.ellipse(ankleX + facingX * 1.6, ankleY + 2.5, 3.8, 2.4, 0, 0, Math.PI * 2);
      fctx.fill();
    };

    if (facingX >= 0) {
      drawLeg(-hipW * 0.26, lStepX * 0.55, lLift, true);
      drawLeg(hipW * 0.26, rStepX * 0.55, rLift, false);
    } else {
      drawLeg(hipW * 0.26, rStepX * 0.55, rLift, true);
      drawLeg(-hipW * 0.26, lStepX * 0.55, lLift, false);
    }

    // Armored waist tasset / battle skirt flap
    fctx.fillStyle = darkTone;
    fctx.beginPath();
    fctx.moveTo(bx - hipW * 0.52, hipY - 1);
    fctx.lineTo(bx + hipW * 0.52, hipY - 1);
    fctx.lineTo(bx + hipW * 0.58, hipY + 10);
    fctx.lineTo(bx - hipW * 0.58, hipY + 10);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = trimTone;
    fctx.fillRect(bx - 2 + facingX * 1.5, hipY, 4, 11);
  } else {
    // Mage & Taoist: boots peeking beneath multi-layered flowing Eastern robe skirt
    fctx.fillStyle = '#1f1610';
    fctx.beginPath();
    fctx.ellipse(bx + lStepX * 0.65, footY - 1.5 - lLift * 0.5, 3.3, 2.2, 0, 0, Math.PI * 2);
    fctx.ellipse(bx + rStepX * 0.65, footY - 1.5 - rLift * 0.5, 3.3, 2.2, 0, 0, Math.PI * 2);
    fctx.fill();

    const sway = strideSin * 2.2;
    const hemW = hipW * (isFemale ? 0.68 : 0.72) + (pose === 'attack' ? 2 : 0);
    const hemY = footY - 4;

    const skGrad = fctx.createLinearGradient(bx - hemW, hipY, bx + hemW, hemY);
    skGrad.addColorStop(0, litTone);
    skGrad.addColorStop(0.45, baseTone);
    skGrad.addColorStop(1, darkTone);
    fctx.fillStyle = skGrad;
    fctx.beginPath();
    fctx.moveTo(bx - hipW * 0.48, hipY - 1);
    fctx.lineTo(bx + hipW * 0.48, hipY - 1);
    fctx.quadraticCurveTo(bx + hemW + 1, (hipY + hemY) * 0.55, bx + hemW + sway, hemY);
    fctx.lineTo(bx - hemW + sway, hemY);
    fctx.quadraticCurveTo(bx - hemW - 1, (hipY + hemY) * 0.55, bx - hipW * 0.48, hipY - 1);
    fctx.closePath();
    fctx.fill();

    // Vertical cloth drape folds
    fctx.strokeStyle = 'rgba(18, 12, 8, 0.34)';
    fctx.lineWidth = 1;
    for (const fOff of [-0.36, 0.05, 0.38]) {
      fctx.beginPath();
      fctx.moveTo(bx + hipW * 0.42 * fOff, hipY + 3);
      fctx.lineTo(bx + hemW * fOff + sway * 0.85, hemY - 1);
      fctx.stroke();
    }

    // Center embroidered sash/apron panel (Taoist features twin vertical talisman ribbon)
    if (!facingBack) {
      fctx.fillStyle = playerClass === 'taoist' ? shadeColor(trimTone, 0.86) : darkTone;
      fctx.fillRect(bx - 2.2 + facingX * 1.6, hipY + 1, 4.4, hemY - hipY - 4);
      if (playerClass === 'taoist') {
        fctx.fillStyle = '#a88c48';
        fctx.fillRect(bx + facingX * 2 - 4, hipY + 3, 2, 14);
      }
    }
    // Lower hem trim
    fctx.strokeStyle = leatherTone;
    fctx.lineWidth = 1.4;
    fctx.beginPath();
    fctx.moveTo(bx - hemW + sway, hemY - 0.5);
    fctx.lineTo(bx + hemW + sway, hemY - 0.5);
    fctx.stroke();
  }
}

function drawTorso(
  fctx: CanvasRenderingContext2D,
  playerClass: PlayerClass,
  armor: ArmorVisual,
  isFemale: boolean,
  bx: number,
  shY: number,
  hipY: number,
  shoulderW: number,
  waistW: number,
  hipW: number,
  facingX: number,
  facingBack: boolean,
  isSide: boolean,
  spec: ArmorSpec,
  baseTone: string,
  litTone: string,
  darkTone: string,
  trimTone: string,
  leatherTone: string
) {
  const waistY = shY + 18;
  const grad = fctx.createLinearGradient(bx - shoulderW * 0.5, shY, bx + shoulderW * 0.5, hipY);
  grad.addColorStop(0, litTone);
  grad.addColorStop(0.5, baseTone);
  grad.addColorStop(1, darkTone);

  fctx.fillStyle = grad;
  fctx.beginPath();
  fctx.moveTo(bx - shoulderW * 0.5, shY + 2);
  fctx.quadraticCurveTo(bx, shY - 1.5, bx + shoulderW * 0.5, shY + 2);
  fctx.lineTo(bx + waistW * 0.5, waistY);
  fctx.lineTo(bx + hipW * 0.5, hipY);
  fctx.lineTo(bx - hipW * 0.5, hipY);
  fctx.lineTo(bx - waistW * 0.5, waistY);
  fctx.closePath();
  fctx.fill();

  // Class-distinct collar & armor construction
  if (playerClass === 'taoist' && !facingBack) {
    // Classic Eastern Taoist cross-collar (交领右衽)
    fctx.strokeStyle = trimTone;
    fctx.lineWidth = 1.8;
    fctx.beginPath();
    fctx.moveTo(bx - shoulderW * 0.25, shY + 1);
    fctx.lineTo(bx + facingX * 2 + 2.5, shY + 13);
    fctx.moveTo(bx + shoulderW * 0.25, shY + 1);
    fctx.lineTo(bx + facingX * 2 - 1.5, shY + 9);
    fctx.stroke();
  } else if (playerClass === 'mage' && !facingBack) {
    // Layered scholar collar + vertical lapel
    fctx.fillStyle = darkTone;
    fctx.beginPath();
    fctx.moveTo(bx - 4 + facingX, shY + 1);
    fctx.lineTo(bx + 4 + facingX, shY + 1);
    fctx.lineTo(bx + facingX * 1.5, shY + 10);
    fctx.closePath();
    fctx.fill();
    fctx.strokeStyle = trimTone;
    fctx.lineWidth = 1.3;
    fctx.stroke();
  } else if (playerClass === 'warrior') {
    // Cloth starter tunic wears rugged leather chest baldric + collar V-seam; armored tiers show lamellar plates
    if (armor === 'cloth' && !facingBack) {
      fctx.strokeStyle = leatherTone;
      fctx.lineWidth = 2.6;
      fctx.beginPath();
      fctx.moveTo(bx - shoulderW * 0.36, shY + 2);
      fctx.lineTo(bx + waistW * 0.38, waistY - 2);
      fctx.stroke();
      fctx.strokeStyle = 'rgba(22, 16, 11, 0.45)';
      fctx.lineWidth = 1;
      fctx.beginPath();
      fctx.moveTo(bx - 3, shY + 1);
      fctx.lineTo(bx + facingX * 1.2, shY + 8);
      fctx.lineTo(bx + 3, shY + 1);
      fctx.stroke();
    }
    if (spec.lamellar && !facingBack) {
      fctx.strokeStyle = 'rgba(20, 15, 11, 0.45)';
      fctx.lineWidth = 1;
      for (let py = shY + 6; py < waistY; py += 4) {
        fctx.beginPath();
        fctx.moveTo(bx - waistW * 0.44, py);
        fctx.lineTo(bx + waistW * 0.44, py);
        fctx.stroke();
      }
    }
    if ((armor === 'heavy' || armor === 'epic' || armor === 'god') && !facingBack) {
      // Subtle pectoral plate highlight & breastplate medallion
      fctx.fillStyle = trimTone;
      fctx.fillRect(bx - 2.5 + facingX * 1.5, shY + 5, 5, 4);
    }
  }

  // Leather belt & tarnished bronze buckle at anatomical waist
  fctx.fillStyle = leatherTone;
  fctx.fillRect(bx - waistW * 0.52, waistY - 1.5, waistW * 1.04, 3.2);
  if (!facingBack) {
    fctx.fillStyle = armor === 'god' || armor === 'epic' ? '#b89444' : '#85704a';
    fctx.fillRect(bx - 2 + facingX * 1.6, waistY - 1.5, 4, 3.2);
  }

  // Fitted layered shoulder guards (anatomical curve—never giant blocky cartoons!)
  if (spec.pauldron) {
    const pw = isSide ? 5.5 : isFemale ? 5.5 : 6.8;
    const ph = 6.2;
    fctx.fillStyle = trimTone;
    fctx.beginPath();
    fctx.ellipse(bx - shoulderW * 0.5 + 1, shY + 3, pw * 0.65, ph * 0.52, -0.35, 0, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = shadeColor(trimTone, 0.72);
    fctx.beginPath();
    fctx.ellipse(bx + shoulderW * 0.5 - 1, shY + 3, pw * 0.65, ph * 0.52, 0.35, 0, Math.PI * 2);
    fctx.fill();
  }
}

function drawHeadAndHelm(
  fctx: CanvasRenderingContext2D,
  playerClass: PlayerClass,
  gender: Gender,
  armor: ArmorVisual,
  helmet: HelmetVisual,
  bx: number,
  shY: number,
  facingX: number,
  facingBack: boolean,
  isSide: boolean,
  skinTone: string,
  skinLit: string,
  skinDark: string,
  trimTone: string
) {
  // Anatomical neck + ~11.2px tall oval cranium (7.5-head ratio!)
  fctx.fillStyle = skinDark;
  fctx.fillRect(bx - 2.1, shY - 3, 4.2, 4.5);

  const headCy = shY - 8.2;
  const headRx = isSide ? 3.8 : 4.2;
  const headRy = 5.4;

  // Cranium + tapered jaw
  const hGrad = fctx.createLinearGradient(bx - headRx, headCy - headRy, bx + headRx, headCy + headRy);
  hGrad.addColorStop(0, skinLit);
  hGrad.addColorStop(0.55, skinTone);
  hGrad.addColorStop(1, skinDark);
  fctx.fillStyle = hGrad;
  fctx.beginPath();
  fctx.ellipse(bx, headCy, headRx, headRy, 0, 0, Math.PI * 2);
  fctx.fill();

  const effHelmet: HelmetVisual =
    helmet !== 'none' ? helmet : armor === 'god' ? 'god' : armor === 'epic' ? 'blackiron' : 'none';
  const isFemale = gender === 'female';
  const hairCol = isFemale ? '#1f1611' : '#1a1410';
  const hairHi = '#362920';

  if (facingBack) {
    // Back of hair covering cranium
    fctx.fillStyle = hairCol;
    fctx.beginPath();
    fctx.ellipse(bx, headCy - 0.5, headRx + 0.5, headRy + 0.3, 0, 0, Math.PI * 2);
    fctx.fill();
    if (isFemale) {
      fctx.fillStyle = hairCol;
      fctx.beginPath();
      fctx.moveTo(bx - 4, headCy + 2);
      fctx.lineTo(bx + 4, headCy + 2);
      fctx.lineTo(bx + 5, shY + 8);
      fctx.lineTo(bx - 5, shY + 8);
      fctx.closePath();
      fctx.fill();
    }
  } else {
    // Subtle natural brow shadow & muted eyes (zero giant cartoon black/white eye blocks)
    const ex = facingX * 1.4;
    fctx.fillStyle = 'rgba(34, 22, 16, 0.72)';
    if (!isSide) {
      fctx.fillRect(bx - 2.4 + ex * 0.5, headCy - 0.4, 1.5, 1.1);
      fctx.fillRect(bx + 0.9 + ex * 0.5, headCy - 0.4, 1.5, 1.1);
    } else {
      fctx.fillRect(bx + facingX * 1.4, headCy - 0.4, 1.6, 1.1);
    }
    // Subtle nose/chin shadow
    fctx.fillStyle = 'rgba(72, 46, 32, 0.45)';
    fctx.fillRect(bx - 0.5 + facingX * 0.9, headCy + 1.8, 1.2, 1.0);
  }

  // Hair or Helmet fitted naturally to head contour
  if (effHelmet === 'god') {
    fctx.fillStyle = trimTone;
    fctx.beginPath();
    fctx.ellipse(bx, headCy - 2.5, headRx + 1.2, 4.0, 0, Math.PI, Math.PI * 2);
    fctx.lineTo(bx + headRx + 1, headCy + 1);
    fctx.lineTo(bx - headRx - 1, headCy + 1);
    fctx.closePath();
    fctx.fill();
    // Cheek guards & muted crimson horsehair crest
    fctx.fillStyle = shadeColor(trimTone, 0.78);
    fctx.fillRect(bx - headRx - 0.8, headCy - 1, 1.8, 5);
    fctx.fillRect(bx + headRx - 1.0, headCy - 1, 1.8, 5);
    fctx.fillStyle = '#8f241c';
    fctx.beginPath();
    fctx.ellipse(bx, headCy - 7.2, 1.6, 2.4, 0, 0, Math.PI * 2);
    fctx.fill();
  } else if (effHelmet === 'blackiron') {
    fctx.fillStyle = '#383e45';
    fctx.beginPath();
    fctx.ellipse(bx, headCy - 2.3, headRx + 1.1, 3.8, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = '#626c75';
    fctx.fillRect(bx - 1, headCy - 6.6, 2, 3.5);
    fctx.fillStyle = '#2a2f35';
    fctx.fillRect(bx - headRx - 0.7, headCy - 1.2, 1.6, 4.5);
    fctx.fillRect(bx + headRx - 0.9, headCy - 1.2, 1.6, 4.5);
  } else if (effHelmet === 'skull') {
    fctx.fillStyle = '#bfb6a4';
    fctx.beginPath();
    fctx.ellipse(bx, headCy - 2.2, headRx + 1.0, 3.8, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    // Subtle bone horn stubs
    fctx.fillStyle = '#cfc7b6';
    fctx.fillRect(bx - headRx - 1.6, headCy - 4.5, 2, 3);
    fctx.fillRect(bx + headRx - 0.4, headCy - 4.5, 2, 3);
  } else if (effHelmet === 'bronze') {
    fctx.fillStyle = '#7c603a';
    fctx.beginPath();
    fctx.ellipse(bx, headCy - 2.4, headRx + 0.9, 3.5, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = '#9e7e4f';
    fctx.fillRect(bx - headRx, headCy - 2.5, headRx * 2, 1.4);
  } else {
    // Natural hairstyle
    fctx.fillStyle = hairCol;
    fctx.beginPath();
    fctx.ellipse(bx, headCy - 2.8, headRx + 0.5, 3.2, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = hairHi;
    fctx.fillRect(bx - 2, headCy - 5.2, 3, 1.2);
    if (!isFemale && playerClass === 'taoist') {
      // Classic Taoist topknot & jade hairpin
      fctx.fillStyle = hairCol;
      fctx.beginPath();
      fctx.ellipse(bx, headCy - 6.6, 1.9, 2.0, 0, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#998249';
      fctx.fillRect(bx - 2.6, headCy - 6.8, 5.2, 1.0);
    }
    if (isFemale && !facingBack) {
      fctx.fillStyle = hairCol;
      fctx.fillRect(bx - headRx - 0.6, headCy - 1, 1.6, 8.5);
      fctx.fillRect(bx + headRx - 1.0, headCy - 1, 1.6, 8.5);
    }
  }
}

function drawSemiRealisticWeapon(
  fctx: CanvasRenderingContext2D,
  weapon: WeaponVisual,
  playerClass: PlayerClass,
  bx: number,
  shY: number,
  shoulderW: number,
  facingX: number,
  facingBack: boolean,
  pose: CharPose,
  strideSin: number
) {
  // Grounded realistic proportions: weapons ~24-37px long on 112x136 canvas (~15-23px in world, slender blades/staves)
  const wSpecs: Record<
    WeaponVisual,
    { blade: string; hi: string; hilt: string; len: number; thick: number }
  > = {
    none: { blade: '', hi: '', hilt: '', len: 0, thick: 0 },
    wood: { blade: '#7d5b3a', hi: '#a17a52', hilt: '#452e19', len: 24, thick: 2.2 },
    iron: { blade: '#889199', hi: '#bcc4cc', hilt: '#523a25', len: 27, thick: 2.4 },
    blade: { blade: '#9ca8b3', hi: '#cfd8e0', hilt: '#6e4e2d', len: 31, thick: 3.6 }, // 井中月
    heavy: { blade: '#784839', hi: '#a86b56', hilt: '#473320', len: 32, thick: 3.2 }, // 炼狱
    judge: { blade: '#997d42', hi: '#c9aa63', hilt: '#402c18', len: 34, thick: 3.8 }, // 裁决
    dragon: { blade: '#a88134', hi: '#d4ae58', hilt: '#6b2219', len: 37, thick: 5.2 }, // 屠龙
    wand: { blade: '#547b96', hi: '#8ab4cf', hilt: '#422e1d', len: 29, thick: 2.2 }, // 海魂
    staff: { blade: '#75583c', hi: '#a6825d', hilt: '#9c7532', len: 33, thick: 2.4 }, // 魔杖
    bone: { blade: '#b8b2a6', hi: '#ded8cc', hilt: '#5490a8', len: 35, thick: 2.6 }, // 骨玉
    blood: { blade: '#8f3030', hi: '#c25b5b', hilt: '#2b1616', len: 30, thick: 2.4 }, // 血饮
    soul: { blade: '#6b4794', hi: '#a17ec7', hilt: '#3b1e54', len: 36, thick: 3.0 }, // 嗜魂
    tao_sword: { blade: '#8da199', hi: '#c2d4cd', hilt: '#785e34', len: 27, thick: 2.2 },
    silver_snake: { blade: '#a6bdb7', hi: '#d7e6e2', hilt: '#43695d', len: 29, thick: 2.3 },
    wuji: { blade: '#75593b', hi: '#a8865f', hilt: '#b5a684', len: 32, thick: 2.4 },
    dragon_sword: { blade: '#4c8f73', hi: '#8cc7ae', hilt: '#9c8241', len: 32, thick: 2.5 },
    fan: { blade: '#b59247', hi: '#d6ba78', hilt: '#6e231c', len: 20, thick: 9 },
  };
  const ws = wSpecs[weapon];
  const side = facingX !== 0 ? facingX : 1;
  const handX = bx + side * (shoulderW * 0.52 + (facingX === 0 ? 3.5 : 4.5)) + (pose === 'attack' ? facingX * 8 : 0);
  const handY =
    pose === 'cast'
      ? shY - 3
      : pose === 'attack'
      ? shY + 15
      : shY + 23;

  fctx.save();
  fctx.translate(handX, handY);

  let ang = side > 0 ? -0.52 : Math.PI + 0.52;
  if (playerClass === 'mage' && (weapon === 'staff' || weapon === 'bone' || weapon === 'soul' || weapon === 'wand')) {
    // Mages hold staves more upright like a traveler's staff
    ang = side > 0 ? -1.18 : -Math.PI + 1.18;
  }
  if (pose === 'attack') ang = side > 0 ? 0.56 : Math.PI - 0.56;
  else if (pose === 'cast') ang = -Math.PI / 2 + side * 0.18;
  else if (!facingBack) ang += side * strideSin * 0.14;
  fctx.rotate(ang);

  if (weapon === 'fan') {
    fctx.fillStyle = ws.blade;
    fctx.beginPath();
    fctx.moveTo(0, 0);
    fctx.arc(0, 0, 15, -0.72, 0.72);
    fctx.closePath();
    fctx.fill();
    fctx.strokeStyle = ws.hilt;
    fctx.lineWidth = 1.4;
    fctx.stroke();
    fctx.strokeStyle = ws.hi;
    fctx.lineWidth = 0.8;
    for (let r = -0.4; r <= 0.4; r += 0.27) {
      fctx.beginPath();
      fctx.moveTo(0, 0);
      fctx.lineTo(Math.cos(r) * 14, Math.sin(r) * 14);
      fctx.stroke();
    }
  } else if (weapon === 'heavy') {
    // Balanced double-bitted battleaxe
    fctx.fillStyle = ws.hilt;
    fctx.fillRect(-5, -1.2, ws.len, 2.4);
    fctx.fillStyle = ws.blade;
    fctx.beginPath();
    fctx.moveTo(ws.len - 11, -1.5);
    fctx.lineTo(ws.len - 3, -7.5);
    fctx.lineTo(ws.len + 2, -3);
    fctx.lineTo(ws.len + 2, 3);
    fctx.lineTo(ws.len - 3, 7.5);
    fctx.lineTo(ws.len - 11, 1.5);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = ws.hi;
    fctx.fillRect(ws.len - 2, -6.5, 2, 13);
  } else if (weapon === 'dragon') {
    // Grounded broad-backed war-sabre (realistic dark bronze/steel blade, zero toy brick glow)
    fctx.fillStyle = ws.hilt;
    fctx.fillRect(-6, -1.4, 8, 2.8);
    fctx.fillStyle = '#9c7c3e';
    fctx.fillRect(1, -4.2, 2.2, 8.4);
    fctx.fillStyle = ws.blade;
    fctx.beginPath();
    fctx.moveTo(3.2, -2.2);
    fctx.lineTo(ws.len - 6, -3.8);
    fctx.lineTo(ws.len + 1, -0.5);
    fctx.lineTo(ws.len - 4, 3.2);
    fctx.lineTo(3.2, 2.2);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = ws.hi;
    fctx.fillRect(4, -2.8, ws.len - 11, 1.2);
    fctx.fillStyle = '#4f3a18';
    fctx.fillRect(7, 0.2, ws.len - 16, 1.2);
  } else if (weapon === 'judge') {
    fctx.fillStyle = ws.hilt;
    fctx.fillRect(-5, -1.3, 8, 2.6);
    fctx.fillStyle = ws.blade;
    fctx.fillRect(3, -2.1, ws.len - 4, 4.2);
    fctx.fillStyle = ws.hi;
    for (let s = 8; s < ws.len - 2; s += 7) {
      fctx.fillRect(s, -2.8, 2.5, 5.6);
    }
  } else if (weapon === 'blade') {
    fctx.fillStyle = ws.hilt;
    fctx.fillRect(-5, -1.2, 7, 2.4);
    fctx.fillStyle = '#8f723b';
    fctx.fillRect(1.5, -3.5, 2, 7);
    fctx.fillStyle = ws.blade;
    fctx.beginPath();
    fctx.moveTo(3.5, -1.6);
    fctx.lineTo(ws.len - 2, -3.0);
    fctx.lineTo(ws.len + 1, 0.5);
    fctx.lineTo(ws.len - 5, 2.6);
    fctx.lineTo(3.5, 1.6);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = ws.hi;
    fctx.fillRect(4.5, -2.1, ws.len - 7, 1.0);
  } else if (weapon === 'staff' || weapon === 'bone' || weapon === 'soul' || weapon === 'wuji') {
    fctx.fillStyle = ws.blade;
    fctx.fillRect(-10, -1.2, ws.len, 2.4);
    fctx.fillStyle = ws.hi;
    fctx.fillRect(-8, -1.2, ws.len - 4, 0.9);
    // Carved finial head
    fctx.fillStyle = ws.hilt;
    fctx.beginPath();
    fctx.arc(ws.len - 10, 0, weapon === 'soul' ? 3.8 : 3.0, 0, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = ws.hi;
    fctx.fillRect(ws.len - 11.5, -1.5, 1.6, 1.6);
  } else if (weapon === 'wand') {
    fctx.fillStyle = ws.hilt;
    fctx.fillRect(-8, -1.2, ws.len - 4, 2.4);
    fctx.fillStyle = ws.blade;
    fctx.fillRect(ws.len - 14, -4, 1.8, 8);
    fctx.fillStyle = ws.hi;
    fctx.fillRect(ws.len - 12, -4, 6, 1.4);
    fctx.fillRect(ws.len - 12, -0.7, 7.5, 1.4);
    fctx.fillRect(ws.len - 12, 2.6, 6, 1.4);
  } else {
    // Slender straight swords (木剑/铁剑/血饮/银蛇/龙纹)
    fctx.fillStyle = ws.hilt;
    fctx.fillRect(-5, -1.1, 6.5, 2.2);
    fctx.fillStyle = '#8a6f3d';
    fctx.fillRect(1, -3.2, 1.8, 6.4);
    fctx.fillStyle = ws.blade;
    fctx.beginPath();
    fctx.moveTo(2.8, -ws.thick * 0.5);
    fctx.lineTo(ws.len - 3, -ws.thick * 0.42);
    fctx.lineTo(ws.len + 1, 0);
    fctx.lineTo(ws.len - 3, ws.thick * 0.42);
    fctx.lineTo(2.8, ws.thick * 0.5);
    fctx.closePath();
    fctx.fill();
    fctx.fillStyle = ws.hi;
    fctx.fillRect(3.2, -ws.thick * 0.46, ws.len - 6, 0.9);
  }
  fctx.restore();
}
