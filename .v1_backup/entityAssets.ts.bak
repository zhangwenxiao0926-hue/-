import { MonsterArchetype, MonsterConfig, NpcRole } from '../types';
import {
  applySubtleCreviceEdge,
  CHAR_CANVAS_H,
  CHAR_CANVAS_W,
  CHAR_FOOT_Y,
  desaturateColor,
  drawCapsuleLimb,
  drawGroundedEntityShadow,
  getSmoothScratch,
  makeSmoothCanvas,
  shadeColor,
} from './characterAssets';

export const MONSTER_CANVAS_W = 128;
export const MONSTER_CANVAS_H = 128;
export const MONSTER_FOOT_Y = 108;
export const MONSTER_ORIGIN_Y = MONSTER_FOOT_Y / MONSTER_CANVAS_H;
export const MONSTER_BASE_WORLD_SCALE = 0.74;

export type NpcPose = 'idle' | 'idle1';
export type MonsterPose = 'idle' | 'idle1' | 'move' | 'attack' | 'hit' | 'dead';

// ==================== 1. DEDICATED SEMI-REALISTIC NPC RENDERER ====================
export function renderNpcCanvas(
  role: NpcRole,
  npcName: string,
  pose: NpcPose,
  dir: number
): HTMLCanvasElement {
  const [c, ctx] = makeSmoothCanvas(CHAR_CANVAS_W, CHAR_CANVAS_H);
  const [fg, fctx] = getSmoothScratch('npc_hr_fg', CHAR_CANVAS_W, CHAR_CANVAS_H);
  const cx = CHAR_CANVAS_W / 2;
  const footY = CHAR_FOOT_Y;

  const isStatue = npcName.includes('雕像');
  drawGroundedEntityShadow(
    ctx,
    cx,
    footY + 1,
    isStatue ? 18 : 13,
    isStatue ? 7 : 5.5,
    isStatue ? 10 : 8.5,
    3.5,
    isStatue ? 0.48 : 0.42
  );

  if (isStatue) {
    drawSabukLordStatue(fctx, cx, footY);
    ctx.drawImage(applySubtleCreviceEdge(fg, 102), 0, 0);
    return c;
  }

  // Subtle ambient motion for town NPCs (breathing, smithing hammer poise, guard breath)
  const bob = pose === 'idle1' ? 0.85 : 0;
  const facingX = dir === 1 || dir === 2 || dir === 3 ? 1 : dir === 5 || dir === 6 || dir === 7 ? -1 : 0;
  const isSide = dir === 2 || dir === 6;
  const widthFactor = isSide ? 0.72 : 0.94;

  // 7.5-head natural adult human proportions
  const isStout = role === 'weapon' || role === 'warehouse' || role === 'guard';
  const shoulderW = Math.round((isStout ? 22 : role === 'king' || role === 'sabuk_lord' ? 21 : 19) * widthFactor);
  const waistW = Math.round((isStout ? 17 : 15) * widthFactor);
  const hipW = Math.round((isStout ? 18.5 : 16.5) * widthFactor);
  const hipY = footY - 40 + bob;
  const shY = hipY - 27;

  // Role-specific historic low-saturation attire palettes
  const palettes: Record<
    NpcRole,
    { main: string; sub: string; trim: string; skin: string; robe: boolean; beard: boolean }
  > = {
    weapon: { main: '#544335', sub: '#36291e', trim: '#8f6c45', skin: '#bd926c', robe: false, beard: true },
    armor: { main: '#5c4654', sub: '#3b2b36', trim: '#a68b67', skin: '#cfb092', robe: true, beard: false },
    potion: { main: '#42594b', sub: '#2a3b31', trim: '#9c8656', skin: '#c4a483', robe: true, beard: true },
    grocer: { main: '#69583e', sub: '#453826', trim: '#967c52', skin: '#bd9974', robe: false, beard: false },
    warehouse: { main: '#4d4741', sub: '#302c28', trim: '#8f7d58', skin: '#bfa07e', robe: false, beard: true },
    veteran: { main: '#4c5446', sub: '#2f362b', trim: '#8c754d', skin: '#b58d67', robe: false, beard: true },
    book: { main: '#384661', sub: '#222b3d', trim: '#9e9072', skin: '#cfb396', robe: true, beard: true },
    king: { main: '#6b201b', sub: '#40110e', trim: '#c7a24a', skin: '#cca985', robe: true, beard: true },
    sabuk_lord: { main: '#5c2520', sub: '#361310', trim: '#bfa052', skin: '#c4a07d', robe: true, beard: true },
    guard: { main: '#4a5259', sub: '#2e3338', trim: '#949ea6', skin: '#ba9470', robe: false, beard: false },
  };
  const pal = palettes[role];
  const lit = shadeColor(pal.main, 1.22, 1);
  const dark = shadeColor(pal.sub, 0.85, -1);

  // Legs / Robes
  if (pal.robe) {
    // Boots
    fctx.fillStyle = '#1f1610';
    fctx.beginPath();
    fctx.ellipse(cx - hipW * 0.25, footY - 1.5, 3.2, 2.1, 0, 0, Math.PI * 2);
    fctx.ellipse(cx + hipW * 0.25, footY - 1.5, 3.2, 2.1, 0, 0, Math.PI * 2);
    fctx.fill();

    const hemW = hipW * 0.72;
    const hemY = footY - 4;
    const skGrad = fctx.createLinearGradient(cx - hemW, hipY, cx + hemW, hemY);
    skGrad.addColorStop(0, lit);
    skGrad.addColorStop(0.5, pal.main);
    skGrad.addColorStop(1, dark);
    fctx.fillStyle = skGrad;
    fctx.beginPath();
    fctx.moveTo(cx - hipW * 0.48, hipY - 1);
    fctx.lineTo(cx + hipW * 0.48, hipY - 1);
    fctx.lineTo(cx + hemW, hemY);
    fctx.lineTo(cx - hemW, hemY);
    fctx.closePath();
    fctx.fill();

    // Soft vertical drape folds
    fctx.strokeStyle = 'rgba(18, 12, 8, 0.34)';
    fctx.lineWidth = 1;
    for (const off of [-0.34, 0.08, 0.36]) {
      fctx.beginPath();
      fctx.moveTo(cx + hipW * 0.38 * off, hipY + 3);
      fctx.lineTo(cx + hemW * off, hemY - 1);
      fctx.stroke();
    }
    if (role === 'king' || role === 'sabuk_lord') {
      fctx.fillStyle = pal.trim;
      fctx.fillRect(cx - 2.6 + facingX, hipY + 1, 5.2, hemY - hipY - 3);
    }
  } else {
    // Trousers + boots/greaves
    for (const side of [-1, 1] as const) {
      const lx = cx + side * hipW * 0.27;
      drawCapsuleLimb(fctx, lx, hipY + 1, lx, hipY + 19, 6.2, 4.8, '#382f27', '#4a3e33', '#1c1712');
      const shinCol = role === 'guard' ? pal.trim : '#2d231b';
      drawCapsuleLimb(fctx, lx, hipY + 19, lx, footY - 4, 4.8, 3.8, shinCol, shadeColor(shinCol, 1.15), '#17110d');
      fctx.fillStyle = '#211710';
      fctx.beginPath();
      fctx.ellipse(lx + facingX * 1.3, footY - 1.5, 3.7, 2.3, 0, 0, Math.PI * 2);
      fctx.fill();
    }
  }

  // Torso
  const tGrad = fctx.createLinearGradient(cx - shoulderW * 0.5, shY, cx + shoulderW * 0.5, hipY);
  tGrad.addColorStop(0, lit);
  tGrad.addColorStop(0.5, pal.main);
  tGrad.addColorStop(1, dark);
  fctx.fillStyle = tGrad;
  fctx.beginPath();
  fctx.moveTo(cx - shoulderW * 0.5, shY + 2);
  fctx.quadraticCurveTo(cx, shY - 1.5, cx + shoulderW * 0.5, shY + 2);
  fctx.lineTo(cx + waistW * 0.5, shY + 18);
  fctx.lineTo(cx + hipW * 0.5, hipY);
  fctx.lineTo(cx - hipW * 0.5, hipY);
  fctx.lineTo(cx - waistW * 0.5, shY + 18);
  fctx.closePath();
  fctx.fill();

  // Role-distinct torso gear
  if (role === 'weapon') {
    // Heavy leather blacksmith apron + bare tanned forearms
    fctx.fillStyle = '#332216';
    fctx.fillRect(cx - waistW * 0.42, shY + 6, waistW * 0.84, 30);
    fctx.strokeStyle = '#5c4028';
    fctx.lineWidth = 1.2;
    fctx.strokeRect(cx - waistW * 0.42, shY + 6, waistW * 0.84, 30);
  } else if (role === 'guard') {
    // Lamellar plates + pauldrons + dark cape
    fctx.strokeStyle = 'rgba(20,16,12,0.45)';
    fctx.lineWidth = 1;
    for (let py = shY + 6; py < shY + 18; py += 4) {
      fctx.beginPath();
      fctx.moveTo(cx - waistW * 0.44, py);
      fctx.lineTo(cx + waistW * 0.44, py);
      fctx.stroke();
    }
    fctx.fillStyle = pal.trim;
    fctx.beginPath();
    fctx.ellipse(cx - shoulderW * 0.48, shY + 3, 4.4, 3.4, -0.3, 0, Math.PI * 2);
    fctx.ellipse(cx + shoulderW * 0.48, shY + 3, 4.4, 3.4, 0.3, 0, Math.PI * 2);
    fctx.fill();
  } else if (role === 'veteran') {
    // Weathered traveler cloak collar
    fctx.fillStyle = '#3a3024';
    fctx.beginPath();
    fctx.moveTo(cx - shoulderW * 0.54, shY + 1);
    fctx.lineTo(cx + shoulderW * 0.54, shY + 1);
    fctx.lineTo(cx + waistW * 0.35, shY + 12);
    fctx.lineTo(cx - waistW * 0.35, shY + 12);
    fctx.closePath();
    fctx.fill();
  } else if (role === 'grocer') {
    // Woven merchant vest & cross-body strap
    fctx.strokeStyle = '#3b291a';
    fctx.lineWidth = 2.4;
    fctx.beginPath();
    fctx.moveTo(cx - shoulderW * 0.35, shY + 2);
    fctx.lineTo(cx + waistW * 0.38, shY + 18);
    fctx.stroke();
  } else if (role === 'potion') {
    // Herb satchel & two waist medicine gourds (葫芦)
    fctx.fillStyle = '#996b34';
    fctx.beginPath();
    fctx.arc(cx - hipW * 0.48, hipY + 3, 3.2, 0, Math.PI * 2);
    fctx.arc(cx - hipW * 0.48, hipY - 0.5, 2.2, 0, Math.PI * 2);
    fctx.fill();
  } else if (role === 'book' || role === 'king' || role === 'sabuk_lord') {
    // Ceremonial cross-collar & brocade trim
    fctx.strokeStyle = pal.trim;
    fctx.lineWidth = 1.6;
    fctx.beginPath();
    fctx.moveTo(cx - shoulderW * 0.25, shY + 1);
    fctx.lineTo(cx + 2, shY + 13);
    fctx.moveTo(cx + shoulderW * 0.25, shY + 1);
    fctx.lineTo(cx - 1, shY + 9);
    fctx.stroke();
  }

  // Waist belt
  fctx.fillStyle = '#2d1e14';
  fctx.fillRect(cx - waistW * 0.5, shY + 16.5, waistW, 3);
  if (role === 'warehouse') {
    // Hanging brass key ring at belt
    fctx.strokeStyle = '#b59445';
    fctx.lineWidth = 1.2;
    fctx.beginPath();
    fctx.arc(cx + waistW * 0.36, shY + 20, 2.3, 0, Math.PI * 2);
    fctx.stroke();
  }

  // Arms & Role Tools
  for (const side of [-1, 1] as const) {
    const sx = cx + side * (shoulderW * 0.5);
    const sy = shY + 3.5;
    let ex = sx + side * 3;
    let ey = sy + 11;
    let hx = sx + side * 3.5;
    let hy = sy + 21;

    if (role === 'weapon' && side === 1) {
      hy = sy + (pose === 'idle1' ? 16 : 19);
      ex = sx + 4;
    } else if (role === 'guard' && side === 1) {
      ex = sx + 4;
      ey = sy + 8;
      hx = sx + 5;
      hy = sy + 12;
    } else if ((role === 'book' || role === 'king') && side === -1) {
      hx = cx - 4;
      hy = sy + 15;
    }

    const armCol = role === 'weapon' ? pal.skin : pal.main;
    drawCapsuleLimb(fctx, sx, sy, ex, ey, 4.4, 3.6, armCol, shadeColor(armCol, 1.15), shadeColor(armCol, 0.72));
    drawCapsuleLimb(fctx, ex, ey, hx, hy, 3.6, 3.0, armCol, shadeColor(armCol, 1.12), shadeColor(armCol, 0.68));
    fctx.fillStyle = pal.skin;
    fctx.beginPath();
    fctx.arc(hx, hy, 2.1, 0, Math.PI * 2);
    fctx.fill();

    // Role Props in Hand
    if (role === 'weapon' && side === 1) {
      // Blacksmith forging hammer
      fctx.fillStyle = '#47301c';
      fctx.fillRect(hx - 1, hy - 14, 2.2, 16);
      fctx.fillStyle = '#484d52';
      fctx.fillRect(hx - 5, hy - 17, 10, 5);
      fctx.fillStyle = '#737b82';
      fctx.fillRect(hx - 4, hy - 17, 8, 1.5);
    } else if (role === 'guard' && side === 1) {
      // Long grounded garrison halberd / 大刀 resting beside foot
      fctx.fillStyle = '#422c18';
      fctx.fillRect(hx - 1, shY - 22, 2.6, footY - (shY - 22));
      fctx.fillStyle = '#9aa4ad';
      fctx.beginPath();
      fctx.moveTo(hx - 1, shY - 22);
      fctx.lineTo(hx + 6, shY - 34);
      fctx.lineTo(hx + 2, shY - 40);
      fctx.lineTo(hx - 1, shY - 32);
      fctx.closePath();
      fctx.fill();
    } else if (role === 'veteran' && side === 1) {
      // Weathered traveler's iron-tipped walking spear
      fctx.fillStyle = '#4d351e';
      fctx.fillRect(hx - 1, shY - 12, 2.2, footY - (shY - 12));
      fctx.fillStyle = '#8b949c';
      fctx.beginPath();
      fctx.moveTo(hx - 2, shY - 12);
      fctx.lineTo(hx, shY - 20);
      fctx.lineTo(hx + 2, shY - 12);
      fctx.closePath();
      fctx.fill();
    } else if (role === 'book' && side === -1) {
      // Parchment scroll
      fctx.fillStyle = '#cfc2a5';
      fctx.fillRect(hx - 5, hy - 2, 9, 4);
      fctx.fillStyle = '#63482b';
      fctx.fillRect(hx - 6, hy - 2.5, 1.5, 5);
      fctx.fillRect(hx + 3.5, hy - 2.5, 1.5, 5);
    } else if (role === 'armor' && side === 1) {
      // Folded silk bolt over forearm
      fctx.fillStyle = '#8a5968';
      fctx.fillRect(hx - 4, hy - 3, 8, 5);
    }
  }

  // Head & Neck (same 11.2px adult cranium)
  fctx.fillStyle = shadeColor(pal.skin, 0.78);
  fctx.fillRect(cx - 2.1, shY - 3, 4.2, 4.5);
  const headCy = shY - 8.2;
  const hGrad = fctx.createLinearGradient(cx - 4.2, headCy - 5.4, cx + 4.2, headCy + 5.4);
  hGrad.addColorStop(0, shadeColor(pal.skin, 1.12));
  hGrad.addColorStop(0.55, pal.skin);
  hGrad.addColorStop(1, shadeColor(pal.skin, 0.78));
  fctx.fillStyle = hGrad;
  fctx.beginPath();
  fctx.ellipse(cx, headCy, 4.2, 5.4, 0, 0, Math.PI * 2);
  fctx.fill();

  // Natural facial shadow & eyes
  fctx.fillStyle = 'rgba(34, 22, 16, 0.72)';
  fctx.fillRect(cx - 2.2 + facingX * 0.6, headCy - 0.5, 1.4, 1.0);
  fctx.fillRect(cx + 0.8 + facingX * 0.6, headCy - 0.5, 1.4, 1.0);
  if (pal.beard) {
    fctx.fillStyle = role === 'veteran' || role === 'potion' ? '#6e6961' : '#261e19';
    fctx.beginPath();
    fctx.moveTo(cx - 2.5, headCy + 2.5);
    fctx.lineTo(cx + 2.5, headCy + 2.5);
    fctx.lineTo(cx, headCy + 8.5);
    fctx.closePath();
    fctx.fill();
  }

  // Role Headwear
  if (role === 'guard') {
    fctx.fillStyle = '#474f57';
    fctx.beginPath();
    fctx.ellipse(cx, headCy - 2.2, 5.0, 3.8, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = '#8f251d';
    fctx.fillRect(cx - 1, headCy - 7.5, 2, 3);
  } else if (role === 'king' || role === 'sabuk_lord') {
    // Imperial black gauze / gold coronet (束发金冠)
    fctx.fillStyle = '#1b1613';
    fctx.beginPath();
    fctx.ellipse(cx, headCy - 2.6, 4.6, 3.4, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = pal.trim;
    fctx.fillRect(cx - 3.5, headCy - 6.6, 7, 2.5);
    fctx.fillRect(cx - 1.5, headCy - 9.0, 3, 2.5);
  } else if (role === 'grocer') {
    // Woven peasant conical/wide traveler hat (斗笠)
    fctx.fillStyle = '#8c7248';
    fctx.beginPath();
    fctx.moveTo(cx - 11, headCy - 2);
    fctx.lineTo(cx, headCy - 9);
    fctx.lineTo(cx + 11, headCy - 2);
    fctx.closePath();
    fctx.fill();
    fctx.strokeStyle = '#4a391e';
    fctx.lineWidth = 1;
    fctx.stroke();
  } else if (role === 'book') {
    // Scholar gauze cap (儒巾)
    fctx.fillStyle = '#202636';
    fctx.fillRect(cx - 4.4, headCy - 7.2, 8.8, 4.8);
  } else if (role === 'weapon') {
    // Cloth headband over short dark hair
    fctx.fillStyle = '#1c1510';
    fctx.beginPath();
    fctx.ellipse(cx, headCy - 2.8, 4.5, 3.0, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = '#733126';
    fctx.fillRect(cx - 4.4, headCy - 3.5, 8.8, 1.8);
  } else {
    fctx.fillStyle = role === 'veteran' || role === 'potion' ? '#524e48' : '#1f1712';
    fctx.beginPath();
    fctx.ellipse(cx, headCy - 2.8, 4.5, 3.2, 0, Math.PI, Math.PI * 2);
    fctx.fill();
    if (role === 'armor') {
      // Classic hair bun with wooden pin
      fctx.beginPath();
      fctx.arc(cx, headCy - 6.4, 2.2, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#a6824b';
      fctx.fillRect(cx - 4.2, headCy - 6.6, 8.4, 1);
    }
  }

  ctx.drawImage(applySubtleCreviceEdge(fg, 102), 0, 0);
  return c;
}

function drawSabukLordStatue(fctx: CanvasRenderingContext2D, cx: number, footY: number) {
  // Weathered carved bronze/basalt heroic statue on stone plinth
  const stoneLit = '#6b6458';
  const stoneDark = '#403b33';
  const bronzeLit = '#7c6b47';
  const bronzeDark = '#4a3e28';

  // Stepped carved plinth
  fctx.fillStyle = stoneDark;
  fctx.fillRect(cx - 18, footY - 11, 36, 11);
  fctx.fillStyle = stoneLit;
  fctx.fillRect(cx - 18, footY - 11, 18, 10);
  fctx.fillStyle = '#7d7567';
  fctx.fillRect(cx - 15, footY - 15, 30, 5);

  // Bronze statue boots & robed lower torso
  const base = footY - 15;
  fctx.fillStyle = bronzeDark;
  fctx.fillRect(cx - 10, base - 36, 20, 36);
  fctx.fillStyle = bronzeLit;
  fctx.fillRect(cx - 10, base - 36, 10, 36);

  // Sculpted armor torso & cape
  fctx.fillStyle = bronzeLit;
  fctx.beginPath();
  fctx.moveTo(cx - 13, base - 63);
  fctx.lineTo(cx + 13, base - 63);
  fctx.lineTo(cx + 10, base - 34);
  fctx.lineTo(cx - 10, base - 34);
  fctx.closePath();
  fctx.fill();
  fctx.fillStyle = bronzeDark;
  fctx.fillRect(cx, base - 63, 12, 29);

  // Heroic sabre held upright in right hand
  fctx.fillStyle = '#8c7a52';
  fctx.fillRect(cx + 12, base - 88, 3.5, 58);
  fctx.fillRect(cx + 9, base - 44, 9, 2.5);

  // Head & coronet
  fctx.fillStyle = bronzeLit;
  fctx.beginPath();
  fctx.ellipse(cx, base - 72, 4.5, 5.6, 0, 0, Math.PI * 2);
  fctx.fill();
  fctx.fillStyle = '#998254';
  fctx.fillRect(cx - 3.5, base - 80, 7, 3);
}

// ==================== 2. SEMI-REALISTIC DARK-FANTASY MONSTER RENDERER ====================
export function renderMonsterCanvas(
  archetype: MonsterArchetype,
  primaryColor: string,
  secondaryColor: string,
  pose: MonsterPose,
  dir: number,
  tier: MonsterConfig['tier'] = 'normal'
): HTMLCanvasElement {
  const [c, ctx] = makeSmoothCanvas(MONSTER_CANVAS_W, MONSTER_CANVAS_H);
  const [fg, fctx] = getSmoothScratch('mon_hr_fg', MONSTER_CANVAS_W, MONSTER_CANVAS_H);
  const cx = MONSTER_CANVAS_W / 2;
  const footY = MONSTER_FOOT_Y;

  const isDead = pose === 'dead';
  const hitFlash = pose === 'hit';
  const isBoss = tier === 'boss';
  const isElite = tier === 'elite';

  // Muted natural retro dark-fantasy tones
  const baseCol = hitFlash ? '#c96259' : desaturateColor(primaryColor, 0.26);
  const secCol = hitFlash ? '#e0968c' : desaturateColor(secondaryColor, 0.24);
  const litCol = hitFlash ? '#ebbab0' : shadeColor(baseCol, 1.24, 1);
  const darkCol = hitFlash ? '#87332b' : shadeColor(baseCol, 0.68, -1);

  const shadowRx =
    archetype === 'chicken' ? 11 :
    archetype === 'altar_boss' || archetype === 'worm_boss' ? 32 :
    isBoss ? 25 : isElite ? 20 : 16;
  drawGroundedEntityShadow(
    ctx,
    cx,
    footY + 1,
    isDead ? shadowRx * 1.25 : shadowRx,
    isDead ? 9 : Math.max(5, shadowRx * 0.42),
    isDead ? 4 : 9,
    3.5,
    isDead ? 0.34 : 0.46
  );

  if (isDead) {
    drawDeadMonsterBody(fctx, cx, footY, baseCol, darkCol, secCol);
    ctx.drawImage(applySubtleCreviceEdge(fg, 108), 0, 0);
    return c;
  }

  const facingLeft = dir === 5 || dir === 6 || dir === 7;
  const bob =
    pose === 'move' ? -2.2 :
    pose === 'idle1' ? 0.9 :
    pose === 'attack' ? -1.4 : 0;
  const lunge = pose === 'attack' ? 7.5 : pose === 'move' ? 2.0 : 0;

  fctx.save();
  if (facingLeft) {
    fctx.translate(MONSTER_CANVAS_W, 0);
    fctx.scale(-1, 1);
  }

  switch (archetype) {
    case 'chicken': {
      // Natural wild pheasant / rooster (realistic posture, feathered tail, muted plumage)
      const by = footY - 12 + bob;
      drawCapsuleLimb(fctx, cx - 3, footY - 11, cx - 4, footY - 1, 2, 1.5, '#78623e', '#947a4f', '#4f3f26');
      drawCapsuleLimb(fctx, cx + 3, footY - 11, cx + 4, footY - 1, 2, 1.5, '#78623e', '#947a4f', '#4f3f26');
      // Tail feathers
      fctx.fillStyle = darkCol;
      fctx.beginPath();
      fctx.moveTo(cx - 8, by);
      fctx.lineTo(cx - 20, by - 10);
      fctx.lineTo(cx - 17, by - 2);
      fctx.closePath();
      fctx.fill();
      // Plump body + wing
      const bg = fctx.createLinearGradient(cx - 10, by - 8, cx + 10, by + 8);
      bg.addColorStop(0, litCol);
      bg.addColorStop(0.6, baseCol);
      bg.addColorStop(1, darkCol);
      fctx.fillStyle = bg;
      fctx.beginPath();
      fctx.ellipse(cx, by, 10, 7.5, -0.15, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = shadeColor(baseCol, 0.85);
      fctx.beginPath();
      fctx.ellipse(cx - 1, by + 1, 6.5, 4.2, -0.2, 0, Math.PI * 2);
      fctx.fill();
      // Neck & small head
      drawCapsuleLimb(fctx, cx + 6, by - 3, cx + 10 + lunge * 0.4, by - 12, 5.5, 4.2, baseCol, litCol, darkCol);
      fctx.fillStyle = '#8c2c23'; // comb
      fctx.beginPath();
      fctx.ellipse(cx + 10 + lunge * 0.4, by - 16, 3.2, 2.2, 0, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#a88943'; // beak
      fctx.beginPath();
      fctx.moveTo(cx + 12 + lunge * 0.4, by - 13);
      fctx.lineTo(cx + 17 + lunge * 0.4, by - 11.5);
      fctx.lineTo(cx + 12 + lunge * 0.4, by - 10);
      fctx.closePath();
      fctx.fill();
      break;
    }

    case 'deer': {
      // Lean forest stag / roe deer with slender jointed legs & branched antlers
      const hipY = footY - 26 + bob;
      // Back & front slender legs
      drawCapsuleLimb(fctx, cx - 12, hipY + 3, cx - 15 - (pose === 'move' ? 3 : 0), footY - 1, 4.2, 2.2, darkCol, baseCol, '#241a12');
      drawCapsuleLimb(fctx, cx + 10, hipY + 3, cx + 9 + (pose === 'move' ? 3 : 0), footY - 1, 4.0, 2.2, darkCol, baseCol, '#241a12');
      // Torso
      const dg = fctx.createLinearGradient(cx - 18, hipY - 10, cx + 16, hipY + 10);
      dg.addColorStop(0, litCol);
      dg.addColorStop(0.55, baseCol);
      dg.addColorStop(1, darkCol);
      fctx.fillStyle = dg;
      fctx.beginPath();
      fctx.ellipse(cx, hipY, 17, 9, -0.08, 0, Math.PI * 2);
      fctx.fill();
      // White-cream underbelly
      fctx.fillStyle = secCol;
      fctx.beginPath();
      fctx.ellipse(cx + 1, hipY + 5, 11, 3.5, 0, 0, Math.PI);
      fctx.fill();
      // Near legs
      drawCapsuleLimb(fctx, cx - 10, hipY + 4, cx - 8 + (pose === 'move' ? 3 : 0), footY - 1, 4.5, 2.3, baseCol, litCol, darkCol);
      drawCapsuleLimb(fctx, cx + 12, hipY + 4, cx + 15 + lunge * 0.4, footY - 1, 4.2, 2.3, baseCol, litCol, darkCol);
      // Neck & head
      const hx = cx + 19 + lunge * 0.5;
      const hy = hipY - 16;
      drawCapsuleLimb(fctx, cx + 11, hipY - 3, hx - 2, hy + 2, 7.5, 5.2, baseCol, litCol, darkCol);
      fctx.fillStyle = baseCol;
      fctx.beginPath();
      fctx.ellipse(hx + 2, hy, 6.2, 4.0, 0.25, 0, Math.PI * 2);
      fctx.fill();
      // Dark eye & antlers
      fctx.fillStyle = '#1c140e';
      fctx.fillRect(hx + 2, hy - 1.5, 1.8, 1.4);
      fctx.strokeStyle = '#735b3c';
      fctx.lineWidth = 1.8;
      fctx.beginPath();
      fctx.moveTo(hx - 1, hy - 3);
      fctx.lineTo(hx - 4, hy - 13);
      fctx.lineTo(hx - 8, hy - 16);
      fctx.moveTo(hx - 3, hy - 9);
      fctx.lineTo(hx + 2, hy - 14);
      fctx.stroke();
      break;
    }

    case 'scarecrow': {
      // Creepy animated Ginkgo Valley straw effigy (稻草人) with tilted ragged sleeves & frayed burlap coat
      const lean = pose === 'attack' ? 5 : pose === 'move' ? 2 : 0;
      // Gnarled wooden stake & splayed straw-bound legs
      drawCapsuleLimb(fctx, cx, footY - 32 + bob, cx - 2, footY - 1, 4.6, 3.4, secCol, '#6b4d2e', '#2b1c0e');
      // Slightly crooked cross-stake + ragged drooping coat sleeves
      fctx.strokeStyle = secCol;
      fctx.lineWidth = 4.0;
      fctx.beginPath();
      fctx.moveTo(cx - 19 + lean * 0.4, footY - 39 + bob);
      fctx.lineTo(cx + 19 + lean * 0.8, footY - 44 + bob);
      fctx.stroke();
      fctx.fillStyle = darkCol;
      fctx.beginPath();
      fctx.moveTo(cx - 19 + lean * 0.4, footY - 41 + bob);
      fctx.lineTo(cx - 10 + lean * 0.4, footY - 45 + bob);
      fctx.lineTo(cx - 11 + lean * 0.4, footY - 31 + bob);
      fctx.lineTo(cx - 20 + lean * 0.4, footY - 33 + bob);
      fctx.closePath();
      fctx.fill();
      fctx.beginPath();
      fctx.moveTo(cx + 10 + lean * 0.6, footY - 46 + bob);
      fctx.lineTo(cx + 19 + lean * 0.8, footY - 46 + bob);
      fctx.lineTo(cx + 21 + lean * 0.8, footY - 33 + bob);
      fctx.lineTo(cx + 12 + lean * 0.6, footY - 35 + bob);
      fctx.closePath();
      fctx.fill();
      // Straw wisps hanging from sleeves & frayed hem
      fctx.strokeStyle = litCol;
      fctx.lineWidth = 1.4;
      for (const sx of [-17, -13, 14, 18]) {
        fctx.beginPath();
        fctx.moveTo(cx + sx + lean * 0.5, footY - 35 + bob);
        fctx.lineTo(cx + sx + (sx < 0 ? -3 : 3), footY - 25 + bob);
        fctx.stroke();
      }
      // Tattered frayed burlap tunic
      const tg = fctx.createLinearGradient(cx - 11, footY - 46, cx + 11, footY - 16);
      tg.addColorStop(0, '#6e583b');
      tg.addColorStop(0.55, baseCol);
      tg.addColorStop(1, darkCol);
      fctx.fillStyle = tg;
      fctx.beginPath();
      fctx.moveTo(cx - 10 + lean * 0.4, footY - 46 + bob);
      fctx.lineTo(cx + 10 + lean * 0.4, footY - 47 + bob);
      fctx.lineTo(cx + 13, footY - 17 + bob);
      fctx.lineTo(cx + 6, footY - 14 + bob);
      fctx.lineTo(cx + 1, footY - 18 + bob);
      fctx.lineTo(cx - 5, footY - 14 + bob);
      fctx.lineTo(cx - 12, footY - 19 + bob);
      fctx.closePath();
      fctx.fill();
      // Crossed hemp rope lashing & waist cord
      fctx.strokeStyle = '#3b2b1a';
      fctx.lineWidth = 2.4;
      fctx.beginPath();
      fctx.moveTo(cx - 9 + lean * 0.3, footY - 28 + bob);
      fctx.lineTo(cx + 10 + lean * 0.3, footY - 27 + bob);
      fctx.stroke();
      // Burlap sack head with crooked neck & warm amber slit glints
      const hCx = cx + lean * 0.7;
      const hCy = footY - 56 + bob;
      fctx.fillStyle = litCol;
      fctx.beginPath();
      fctx.ellipse(hCx, hCy, 6.8, 8.2, 0.12, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#261a10';
      fctx.fillRect(hCx - 3.2, hCy - 1.5, 2.0, 1.4);
      fctx.fillRect(hCx + 1.4, hCy - 1.5, 2.0, 1.4);
      fctx.fillStyle = '#b85c24';
      fctx.fillRect(hCx - 2.6, hCy - 1.2, 1.1, 0.9);
      fctx.fillRect(hCx + 1.9, hCy - 1.2, 1.1, 0.9);
      // Weathered conical bamboo hat tilted over brow
      fctx.fillStyle = '#735833';
      fctx.beginPath();
      fctx.moveTo(hCx - 16, hCy - 3);
      fctx.lineTo(hCx + 2, hCy - 16);
      fctx.lineTo(hCx + 15, hCy - 4);
      fctx.closePath();
      fctx.fill();
      fctx.strokeStyle = '#3d2c16';
      fctx.lineWidth = 1.2;
      fctx.stroke();
      break;
    }

    case 'cat': {
      // Hunched feral half-man tiger-cat beastman (钉耙猫 / 多钩猫) with crouched posture & twin hooks/rake
      const lean = pose === 'attack' ? 7 : 4.5;
      // Crouched hind feline legs (digitigrade bend)
      drawCapsuleLimb(fctx, cx - 8, footY - 25 + bob, cx - 12, footY - 12, 6.4, 4.4, darkCol, baseCol, '#1f1610');
      drawCapsuleLimb(fctx, cx - 12, footY - 12, cx - 7, footY - 1, 4.4, 3.2, darkCol, baseCol, '#17100b');
      drawCapsuleLimb(fctx, cx + 5, footY - 25 + bob, cx + 9, footY - 12, 6.4, 4.4, baseCol, litCol, darkCol);
      drawCapsuleLimb(fctx, cx + 9, footY - 12, cx + 10 + (pose === 'move' ? 3 : 0), footY - 1, 4.4, 3.2, baseCol, litCol, darkCol);
      // Swishing S-curved feline tail
      fctx.strokeStyle = darkCol;
      fctx.lineWidth = 3.6;
      fctx.lineCap = 'round';
      fctx.beginPath();
      fctx.moveTo(cx - 10, footY - 26 + bob);
      fctx.bezierCurveTo(cx - 24, footY - 24 + bob, cx - 26, footY - 40 + bob, cx - 18, footY - 48 + bob);
      fctx.stroke();
      // Ragged leather loincloth + hunched broad feline shoulders
      fctx.fillStyle = secCol;
      fctx.fillRect(cx - 10, footY - 29 + bob, 19, 8);
      const cg = fctx.createLinearGradient(cx - 13, footY - 50, cx + 13, footY - 26);
      cg.addColorStop(0, litCol);
      cg.addColorStop(0.55, baseCol);
      cg.addColorStop(1, darkCol);
      fctx.fillStyle = cg;
      fctx.beginPath();
      fctx.ellipse(cx + lean * 0.45, footY - 37 + bob, 13, 12, 0.28, 0, Math.PI * 2);
      fctx.fill();
      // Back clawed off-hand
      drawCapsuleLimb(fctx, cx - 4, footY - 42 + bob, cx - 11 + lean * 0.4, footY - 30 + bob, 4.8, 3.4, darkCol, baseCol, '#1a130e');
      // Subtle fur tiger stripes
      fctx.strokeStyle = 'rgba(22, 14, 9, 0.48)';
      fctx.lineWidth = 1.6;
      for (const sy of [-42, -37, -32]) {
        fctx.beginPath();
        fctx.moveTo(cx - 6, footY + sy + bob);
        fctx.lineTo(cx + 5, footY + sy + 1.5 + bob);
        fctx.stroke();
      }
      // Feral feline head crouched forward with cheek ruff tufts & pointed ears
      const hx = cx + 6 + lean;
      const hy = footY - 50 + bob;
      fctx.fillStyle = baseCol;
      fctx.beginPath();
      fctx.ellipse(hx, hy, 8.6, 7.2, 0.1, 0, Math.PI * 2);
      fctx.fill();
      // Cheek fur ruff
      fctx.beginPath();
      fctx.moveTo(hx - 8, hy + 1); fctx.lineTo(hx - 11, hy + 5); fctx.lineTo(hx - 5, hy + 5); fctx.closePath();
      fctx.moveTo(hx + 7, hy + 1); fctx.lineTo(hx + 10, hy + 5); fctx.lineTo(hx + 4, hy + 5); fctx.closePath();
      fctx.fill();
      // Pointed ears
      fctx.fillStyle = darkCol;
      fctx.beginPath();
      fctx.moveTo(hx - 6, hy - 4); fctx.lineTo(hx - 8, hy - 13); fctx.lineTo(hx - 1, hy - 6); fctx.closePath();
      fctx.moveTo(hx + 2, hy - 5); fctx.lineTo(hx + 8, hy - 13); fctx.lineTo(hx + 6, hy - 3); fctx.closePath();
      fctx.fill();
      // Pale muzzle & dark nose
      fctx.fillStyle = '#baa891';
      fctx.beginPath();
      fctx.ellipse(hx + 4, hy + 2.5, 4.0, 2.6, 0, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#1f1612';
      fctx.fillRect(hx + 5, hy + 1, 2.0, 1.4);
      // Narrow predatory amber eyes
      fctx.fillStyle = '#24170c';
      fctx.fillRect(hx - 1, hy - 1.6, 2.6, 1.6);
      fctx.fillRect(hx + 3.4, hy - 1.6, 2.6, 1.6);
      fctx.fillStyle = '#c4963b';
      fctx.fillRect(hx - 0.3, hy - 1.3, 1.3, 1.1);
      fctx.fillRect(hx + 4.0, hy - 1.3, 1.3, 1.1);
      // Clawed arm & iron farmer's rake / hook (钉耙)
      const hxArm = cx + 13 + lean + lunge * 0.4;
      const hyArm = footY - 33 + bob;
      drawCapsuleLimb(fctx, cx + 7, footY - 43 + bob, hxArm, hyArm, 5.2, 3.8, baseCol, litCol, darkCol);
      fctx.strokeStyle = '#4f3720';
      fctx.lineWidth = 2.6;
      fctx.beginPath();
      fctx.moveTo(hxArm - 6, hyArm + 14);
      fctx.lineTo(hxArm + 8 + lunge * 0.5, hyArm - 22);
      fctx.stroke();
      // Iron rake head
      const rx = hxArm + 8 + lunge * 0.5;
      const ry = hyArm - 22;
      fctx.fillStyle = '#6f777d';
      fctx.fillRect(rx - 5, ry - 2, 11, 3);
      for (const tx of [-4, -1, 2, 5]) {
        fctx.fillRect(rx + tx, ry + 1, 1.8, 5.5);
      }
      break;
    }

    case 'orc': {
      // Heavy-jawed Half-Orc Warrior with leather harness, tusked snout & cleaver
      drawBipedalBrute(fctx, cx, footY, bob, lunge, baseCol, litCol, darkCol, secCol, {
        broad: 16,
        height: 58,
        tusks: true,
        axe: true,
        armored: isElite || isBoss,
      });
      break;
    }

    case 'snake': {
      // Coiled predatory serpent (红蛇 / 虎蛇 / 邪恶毒蛇)
      const isBossSnake = isBoss || isElite;
      fctx.strokeStyle = darkCol;
      fctx.lineWidth = isBossSnake ? 11 : 8.5;
      fctx.lineCap = 'round';
      fctx.beginPath();
      fctx.moveTo(cx - 17, footY - 5);
      fctx.bezierCurveTo(cx - 4, footY - 1, cx + 18, footY - 7, cx + 11, footY - 17 + bob);
      fctx.bezierCurveTo(cx - 2, footY - 27 + bob, cx - 10, footY - 38 + bob, cx + 6 + lunge, footY - 46 + bob);
      fctx.stroke();
      // Highlight dorsal stripe & markings
      fctx.strokeStyle = baseCol;
      fctx.lineWidth = isBossSnake ? 7 : 5;
      fctx.stroke();
      fctx.strokeStyle = secCol;
      fctx.setLineDash([4, 5]);
      fctx.lineWidth = isBossSnake ? 3.5 : 2.5;
      fctx.stroke();
      fctx.setLineDash([]);
      // Triangular viper head & fangs
      const hx = cx + 8 + lunge;
      const hy = footY - 47 + bob;
      fctx.fillStyle = baseCol;
      fctx.beginPath();
      fctx.moveTo(hx - 6, hy - 4);
      fctx.lineTo(hx + 10, hy - 1);
      fctx.lineTo(hx + 10, hy + 2);
      fctx.lineTo(hx - 5, hy + 5);
      fctx.closePath();
      fctx.fill();
      fctx.fillStyle = '#c94c2e';
      fctx.fillRect(hx + 3, hy - 2, 2.2, 1.4);
      // Forked tongue
      fctx.strokeStyle = '#a82a2a';
      fctx.lineWidth = 1.1;
      fctx.beginPath();
      fctx.moveTo(hx + 10, hy + 1);
      fctx.lineTo(hx + 16, hy + 2);
      fctx.stroke();
      break;
    }

    case 'skeleton':
    case 'summon_skel': {
      // Anatomically articulated undead skeleton warrior (or Yellow Spring Boss / Bone Spirit)
      const isSummon = archetype === 'summon_skel';
      const hasCrown = isBoss || isElite;
      drawSkeletonWarrior(fctx, cx, footY, bob, lunge, baseCol, litCol, darkCol, secCol, hasCrown, isSummon);
      break;
    }

    case 'zombie':
    case 'corpse_king': {
      const isKing = archetype === 'corpse_king' || isElite || isBoss;
      drawZombieHulk(fctx, cx, footY, bob, lunge, baseCol, litCol, darkCol, secCol, isKing);
      break;
    }

    case 'centipede':
    case 'maggot': {
      // Segmented chitinous crawler (蜈蚣 / 黑色恶蛆)
      const segs = archetype === 'centipede' ? 7 : 5;
      for (let i = segs - 1; i >= 0; i--) {
        const t = i / segs;
        const sx = cx - 20 + i * (archetype === 'centipede' ? 6.5 : 8) + (i === segs - 1 ? lunge * 0.5 : 0);
        const sy = footY - 8 - Math.sin(t * Math.PI) * (archetype === 'centipede' ? 12 : 6) + bob;
        const r = (archetype === 'centipede' ? 7.5 : 9) * (0.72 + (1 - Math.abs(t - 0.5)) * 0.35);
        if (archetype === 'centipede') {
          fctx.strokeStyle = '#3d2215';
          fctx.lineWidth = 1.8;
          fctx.beginPath();
          fctx.moveTo(sx, sy + 2);
          fctx.lineTo(sx - 5, footY);
          fctx.moveTo(sx + 2, sy + 2);
          fctx.lineTo(sx + 7, footY);
          fctx.stroke();
        }
        const sg = fctx.createRadialGradient(sx - 2, sy - 2, 1, sx, sy, r);
        sg.addColorStop(0, litCol);
        sg.addColorStop(0.65, i % 2 === 0 ? baseCol : secCol);
        sg.addColorStop(1, darkCol);
        fctx.fillStyle = sg;
        fctx.beginPath();
        fctx.ellipse(sx, sy, r, r * 0.8, 0, 0, Math.PI * 2);
        fctx.fill();
      }
      // Pincers at front
      const fx = cx + 19 + lunge * 0.5;
      const fy = footY - 12 + bob;
      fctx.strokeStyle = secCol;
      fctx.lineWidth = 2.2;
      fctx.beginPath();
      fctx.moveTo(fx, fy - 2); fctx.quadraticCurveTo(fx + 9, fy - 8, fx + 12, fy - 1);
      fctx.moveTo(fx, fy + 2); fctx.quadraticCurveTo(fx + 9, fy + 8, fx + 12, fy + 1);
      fctx.stroke();
      break;
    }

    case 'bug': {
      // Heavy armored scorpion-beetle (钳虫 / 邪恶钳虫) with twin articulated claws
      const bodyY = footY - 19 + bob;
      for (let i = -2; i <= 2; i += 2) {
        fctx.strokeStyle = darkCol;
        fctx.lineWidth = 2.8;
        fctx.beginPath();
        fctx.moveTo(cx + i * 5, bodyY + 4);
        fctx.lineTo(cx + i * 7 - 6, footY);
        fctx.moveTo(cx + i * 5, bodyY + 4);
        fctx.lineTo(cx + i * 7 + 8, footY);
        fctx.stroke();
      }
      const cg = fctx.createLinearGradient(cx - 18, bodyY - 12, cx + 18, bodyY + 12);
      cg.addColorStop(0, litCol);
      cg.addColorStop(0.55, baseCol);
      cg.addColorStop(1, darkCol);
      fctx.fillStyle = cg;
      fctx.beginPath();
      fctx.ellipse(cx, bodyY, 20, 12, 0, 0, Math.PI * 2);
      fctx.fill();
      // Carapace ridge plates
      fctx.strokeStyle = 'rgba(18, 12, 8, 0.48)';
      fctx.lineWidth = 1.4;
      for (const pxOff of [-6, 3]) {
        fctx.beginPath();
        fctx.arc(cx + pxOff, bodyY, 10, -1.0, 1.0);
        fctx.stroke();
      }
      // Curved stinging tail (elite has dorsal spikes)
      fctx.strokeStyle = darkCol;
      fctx.lineWidth = 5;
      fctx.beginPath();
      fctx.moveTo(cx - 16, bodyY - 3);
      fctx.quadraticCurveTo(cx - 28, bodyY - 22, cx - 10, bodyY - 32);
      fctx.stroke();
      fctx.fillStyle = secCol;
      fctx.beginPath();
      fctx.moveTo(cx - 10, bodyY - 34);
      fctx.lineTo(cx - 2, bodyY - 30);
      fctx.lineTo(cx - 10, bodyY - 27);
      fctx.closePath();
      fctx.fill();
      // Giant front pincers
      for (const pyOff of [-7, 5]) {
        const px = cx + 19 + lunge;
        const py = bodyY + pyOff;
        fctx.fillStyle = secCol;
        fctx.beginPath();
        fctx.ellipse(px, py, 8, 4.5, pyOff < 0 ? -0.3 : 0.3, 0, Math.PI * 2);
        fctx.fill();
      }
      break;
    }

    case 'bee': {
      // Hovering giant cave hornet (跳跳蜂)
      const hoverY = footY - 32 + bob * 1.5;
      // Translucent membranous wings
      fctx.fillStyle = 'rgba(205, 200, 185, 0.42)';
      fctx.beginPath();
      fctx.ellipse(cx - 7, hoverY - 12, 13, 5.5, -0.5, 0, Math.PI * 2);
      fctx.ellipse(cx + 3, hoverY - 13, 12, 5.0, 0.35, 0, Math.PI * 2);
      fctx.fill();
      // Striped abdomen
      fctx.fillStyle = baseCol;
      fctx.beginPath();
      fctx.ellipse(cx - 6, hoverY + 2, 12, 7.5, 0.25, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = darkCol;
      fctx.fillRect(cx - 11, hoverY - 4, 3, 12);
      fctx.fillRect(cx - 4, hoverY - 4, 3, 12);
      // Thorax & head
      fctx.fillStyle = secCol;
      fctx.beginPath();
      fctx.arc(cx + 8, hoverY - 2, 7, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = baseCol;
      fctx.beginPath();
      fctx.arc(cx + 15 + lunge * 0.4, hoverY, 5, 0, Math.PI * 2);
      fctx.fill();
      // Stinger
      fctx.fillStyle = '#1f1812';
      fctx.beginPath();
      fctx.moveTo(cx - 17, hoverY + 4);
      fctx.lineTo(cx - 24, hoverY + 8);
      fctx.lineTo(cx - 15, hoverY + 8);
      fctx.closePath();
      fctx.fill();
      break;
    }

    case 'boar': {
      // Heavy-shouldered Stone Tomb Pig-Demon (红野猪 / 黑野猪 / 白野猪) carrying iron mace/cleaver
      drawBipedalBrute(fctx, cx, footY, bob, lunge, baseCol, litCol, darkCol, secCol, {
        broad: isBoss || isElite ? 20 : 17,
        height: 62,
        snout: true,
        tusks: true,
        axe: true,
        armored: isElite || isBoss,
      });
      break;
    }

    case 'spider': {
      // Red Moon jointed arachnid (月魔蜘蛛)
      const bodyY = footY - 22 + bob;
      for (let i = 0; i < 4; i++) {
        const legY = bodyY - 2 + i * 2.5;
        fctx.strokeStyle = darkCol;
        fctx.lineWidth = 2.6;
        fctx.beginPath();
        fctx.moveTo(cx - 7, legY);
        fctx.lineTo(cx - 22, legY - 12);
        fctx.lineTo(cx - 27, footY);
        fctx.moveTo(cx + 7, legY);
        fctx.lineTo(cx + 22, legY - 12);
        fctx.lineTo(cx + 27, footY);
        fctx.stroke();
      }
      const ag = fctx.createRadialGradient(cx - 8, bodyY - 4, 2, cx - 5, bodyY, 15);
      ag.addColorStop(0, litCol);
      ag.addColorStop(0.65, baseCol);
      ag.addColorStop(1, darkCol);
      fctx.fillStyle = ag;
      fctx.beginPath();
      fctx.ellipse(cx - 5, bodyY, 14, 11, -0.15, 0, Math.PI * 2);
      fctx.fill();
      // Cephalothorax & small cluster eyes
      fctx.fillStyle = secCol;
      fctx.beginPath();
      fctx.ellipse(cx + 11 + lunge * 0.4, bodyY + 2, 7.5, 6, 0, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#99223d';
      fctx.fillRect(cx + 14 + lunge * 0.4, bodyY, 2, 1.5);
      fctx.fillRect(cx + 14 + lunge * 0.4, bodyY + 3, 2, 1.5);
      break;
    }

    case 'worm_boss': {
      // 触龙神 rising armored subterranean dragon-centipede
      fctx.fillStyle = '#382a1e';
      fctx.beginPath();
      fctx.ellipse(cx, footY - 4, 29, 10, 0, 0, Math.PI * 2);
      fctx.fill();
      for (let s = 0; s < 7; s++) {
        const wy = footY - 12 - s * 10 + bob * 0.5;
        const ww = 34 - s * 2.4;
        const wx = cx + Math.sin(s * 0.85) * 3.5;
        const wg = fctx.createLinearGradient(wx - ww * 0.5, wy, wx + ww * 0.5, wy);
        wg.addColorStop(0, litCol);
        wg.addColorStop(0.5, baseCol);
        wg.addColorStop(1, darkCol);
        fctx.fillStyle = wg;
        fctx.beginPath();
        fctx.ellipse(wx, wy, ww * 0.5, 7, 0, 0, Math.PI * 2);
        fctx.fill();
        // Side chitin spikes
        fctx.fillStyle = secCol;
        fctx.fillRect(wx - ww * 0.5 - 3, wy - 2, 4, 4);
        fctx.fillRect(wx + ww * 0.5 - 1, wy - 2, 4, 4);
      }
      // Armored dragon head
      const hx = cx + lunge * 0.5;
      const hy = footY - 80;
      fctx.fillStyle = baseCol;
      fctx.beginPath();
      fctx.ellipse(hx, hy, 14, 10, 0, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = secCol;
      fctx.fillRect(hx - 6, hy - 2, 3, 2);
      fctx.fillRect(hx + 3, hy - 2, 3, 2);
      break;
    }

    case 'altar_boss': {
      // 赤月恶魔 fleshy ancient demonic spire rooted in crimson veins
      const ag = fctx.createRadialGradient(cx, footY - 26, 6, cx, footY - 24, 34);
      ag.addColorStop(0, baseCol);
      ag.addColorStop(0.7, darkCol);
      ag.addColorStop(1, '#1e080c');
      fctx.fillStyle = ag;
      fctx.beginPath();
      fctx.ellipse(cx, footY - 22, 32, 22, 0, 0, Math.PI * 2);
      fctx.fill();
      // Jagged bone spines & fleshy central crest
      for (let i = -22; i <= 22; i += 9) {
        fctx.fillStyle = secCol;
        fctx.beginPath();
        fctx.moveTo(cx + i - 3, footY - 30);
        fctx.lineTo(cx + i, footY - 58 + Math.abs(i) * 0.45 + bob);
        fctx.lineTo(cx + i + 3, footY - 30);
        fctx.closePath();
        fctx.fill();
      }
      fctx.fillStyle = '#c99738';
      fctx.fillRect(cx - 10, footY - 31, 4, 2.5);
      fctx.fillRect(cx + 6, footY - 31, 4, 2.5);
      break;
    }

    case 'summon_beast': {
      // Iconic Taoist Mythic Qilin / Divine Beast (神兽) — sculpted quadruped lion-dragon, muted jade-bronze scales + ember breath
      const by = footY - 22 + bob;
      // Muscular clawed legs
      drawCapsuleLimb(fctx, cx - 15, by + 3, cx - 17, footY - 1, 6.2, 4.2, darkCol, baseCol, '#192924');
      drawCapsuleLimb(fctx, cx - 4, by + 4, cx - 5, footY - 1, 6.2, 4.2, baseCol, litCol, darkCol);
      drawCapsuleLimb(fctx, cx + 8, by + 4, cx + 9, footY - 1, 6.2, 4.2, darkCol, baseCol, '#192924');
      drawCapsuleLimb(fctx, cx + 16, by + 3, cx + 18 + lunge * 0.3, footY - 1, 6.2, 4.2, baseCol, litCol, darkCol);
      // Curved flame-tufted tail
      fctx.strokeStyle = baseCol;
      fctx.lineWidth = 4.2;
      fctx.beginPath();
      fctx.moveTo(cx - 17, by - 2);
      fctx.quadraticCurveTo(cx - 31, by - 14, cx - 25, by - 28);
      fctx.stroke();
      fctx.fillStyle = '#c96b28';
      fctx.beginPath();
      fctx.arc(cx - 25, by - 29, 4.2, 0, Math.PI * 2);
      fctx.fill();
      // Scaled beast torso
      const qg = fctx.createLinearGradient(cx - 20, by - 12, cx + 18, by + 10);
      qg.addColorStop(0, litCol);
      qg.addColorStop(0.55, baseCol);
      qg.addColorStop(1, darkCol);
      fctx.fillStyle = qg;
      fctx.beginPath();
      fctx.ellipse(cx, by, 20, 11.5, -0.08, 0, Math.PI * 2);
      fctx.fill();
      // Golden-bronze mane collar & horned lion-dragon head
      const hx = cx + 16 + lunge * 0.5;
      const hy = by - 14;
      fctx.fillStyle = '#b58d42';
      fctx.beginPath();
      fctx.ellipse(hx - 4, hy + 4, 8, 9.5, 0.2, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = baseCol;
      fctx.beginPath();
      fctx.ellipse(hx + 3, hy, 9.5, 7.5, 0.1, 0, Math.PI * 2);
      fctx.fill();
      // Curved antlers / horns
      fctx.strokeStyle = '#c9a659';
      fctx.lineWidth = 2.4;
      fctx.beginPath();
      fctx.moveTo(hx - 1, hy - 5); fctx.lineTo(hx - 5, hy - 16);
      fctx.moveTo(hx + 3, hy - 6); fctx.lineTo(hx + 2, hy - 15);
      fctx.stroke();
      fctx.fillStyle = '#cf4c28';
      fctx.fillRect(hx + 6, hy - 2, 2.5, 1.8);
      if (pose === 'attack') {
        fctx.fillStyle = 'rgba(218, 92, 28, 0.78)';
        fctx.beginPath();
        fctx.moveTo(hx + 11, hy + 2);
        fctx.lineTo(hx + 32, hy - 8);
        fctx.lineTo(hx + 32, hy + 10);
        fctx.closePath();
        fctx.fill();
      }
      break;
    }

    default: {
      // Woma / Zuma Statue / Zuma Guard / Zuma Archer / Bull King / Twin-Head Demon
      const hasTwinHead = archetype === 'demon';
      const hasBigHorns = archetype === 'bull_boss' || archetype === 'woma';
      const isArcher = archetype === 'zuma_archer';
      drawBipedalBrute(fctx, cx, footY, bob, lunge, baseCol, litCol, darkCol, secCol, {
        broad: isBoss ? 22 : 17,
        height: isBoss ? 68 : 60,
        horns: hasBigHorns,
        twinHead: hasTwinHead,
        bow: isArcher,
        axe: !isArcher,
        armored: true,
      });
      break;
    }
  }

  fctx.restore();
  ctx.drawImage(applySubtleCreviceEdge(fg, 108), 0, 0);
  return c;
}

function drawDeadMonsterBody(
  fctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  baseCol: string,
  darkCol: string,
  secCol: string
) {
  drawCapsuleLimb(fctx, cx - 22, footY - 4, cx + 14, footY - 6, 11, 9, darkCol, baseCol, '#1a120d');
  fctx.fillStyle = secCol;
  fctx.beginPath();
  fctx.ellipse(cx + 16, footY - 6, 6, 4.5, 0.1, 0, Math.PI * 2);
  fctx.fill();
}

function drawSkeletonWarrior(
  fctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  bob: number,
  lunge: number,
  boneCol: string,
  boneLit: string,
  boneDark: string,
  rustCol: string,
  hasCrown: boolean,
  isSummon: boolean
) {
  const hipY = footY - 34 + bob;
  const shY = hipY - 22;
  // Articulated femur + tibia bone legs
  for (const side of [-1, 1] as const) {
    const lx = cx + side * 5;
    drawCapsuleLimb(fctx, lx, hipY, lx, hipY + 16, 3.2, 2.5, boneCol, boneLit, boneDark);
    drawCapsuleLimb(fctx, lx, hipY + 16, lx + side * 1, footY - 2, 2.6, 2.0, boneCol, boneLit, boneDark);
  }
  // Pelvis & tattered cloth skirt
  fctx.fillStyle = rustCol;
  fctx.fillRect(cx - 7, hipY - 2, 14, 7);
  // Spine & curved ribcage
  fctx.fillStyle = boneDark;
  fctx.fillRect(cx - 1.5, shY, 3, 22);
  for (let ry = shY + 3; ry < shY + 15; ry += 3.5) {
    fctx.fillStyle = boneCol;
    fctx.fillRect(cx - 7, ry, 14, 1.8);
  }
  // Rusted pauldrons on elite/boss/summon
  if (hasCrown || isSummon) {
    fctx.fillStyle = rustCol;
    fctx.beginPath();
    fctx.ellipse(cx - 10, shY + 2, 4.5, 3.2, -0.3, 0, Math.PI * 2);
    fctx.ellipse(cx + 10, shY + 2, 4.5, 3.2, 0.3, 0, Math.PI * 2);
    fctx.fill();
  }
  // Arms & chipped bone-blade
  drawCapsuleLimb(fctx, cx - 9, shY + 2, cx - 12, shY + 20, 2.8, 2.2, boneDark, boneCol, '#211b15');
  const hx = cx + 12 + lunge;
  const hy = shY + 16;
  drawCapsuleLimb(fctx, cx + 9, shY + 2, hx, hy, 2.8, 2.2, boneCol, boneLit, boneDark);
  fctx.strokeStyle = '#696258';
  fctx.lineWidth = 2.6;
  fctx.beginPath();
  fctx.moveTo(hx - 2, hy + 2);
  fctx.lineTo(hx + 14 + lunge * 0.5, hy - 18);
  fctx.stroke();
  // Skull cranium
  const headY = shY - 7;
  fctx.fillStyle = boneCol;
  fctx.beginPath();
  fctx.ellipse(cx, headY, 4.8, 5.6, 0, 0, Math.PI * 2);
  fctx.fill();
  fctx.fillStyle = '#181410';
  fctx.fillRect(cx - 2.6, headY - 1, 1.8, 1.8);
  fctx.fillRect(cx + 0.8, headY - 1, 1.8, 1.8);
  if (hasCrown) {
    fctx.fillStyle = '#b89448';
    fctx.fillRect(cx - 5, headY - 7, 10, 2.6);
  }
}

function drawZombieHulk(
  fctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  bob: number,
  lunge: number,
  skinCol: string,
  skinLit: string,
  skinDark: string,
  robeCol: string,
  isKing: boolean
) {
  const hipY = footY - 35 + bob;
  const shY = hipY - 24;
  for (const side of [-1, 1] as const) {
    drawCapsuleLimb(fctx, cx + side * 6, hipY, cx + side * 6, footY - 2, 5.6, 4.2, skinDark, skinCol, '#1a1a16');
  }
  // Rotting burial shroud torso
  const zg = fctx.createLinearGradient(cx - 12, shY, cx + 12, hipY);
  zg.addColorStop(0, shadeColor(robeCol, 1.15));
  zg.addColorStop(0.5, robeCol);
  zg.addColorStop(1, '#1e1915');
  fctx.fillStyle = zg;
  fctx.beginPath();
  fctx.moveTo(cx - (isKing ? 15 : 11), shY);
  fctx.lineTo(cx + (isKing ? 15 : 11), shY);
  fctx.lineTo(cx + 10, hipY + 8);
  fctx.lineTo(cx - 10, hipY + 8);
  fctx.closePath();
  fctx.fill();
  // Outstretched zombie arms
  drawCapsuleLimb(fctx, cx + 8, shY + 4, cx + 22 + lunge, shY + 6, 4.8, 3.6, skinCol, skinLit, skinDark);
  if (isKing) {
    // Corpse King rusty iron chains
    fctx.strokeStyle = '#756854';
    fctx.lineWidth = 2.0;
    fctx.beginPath();
    fctx.moveTo(cx - 11, shY + 4);
    fctx.lineTo(cx + 11, shY + 14);
    fctx.stroke();
  }
  // Slumped head
  const headY = shY - 6;
  fctx.fillStyle = skinCol;
  fctx.beginPath();
  fctx.ellipse(cx + 2, headY, 5.0, 5.8, 0.15, 0, Math.PI * 2);
  fctx.fill();
  fctx.fillStyle = '#241a15';
  fctx.fillRect(cx + 2, headY - 1, 2.0, 1.4);
}

function drawBipedalBrute(
  fctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  bob: number,
  lunge: number,
  baseCol: string,
  litCol: string,
  darkCol: string,
  secCol: string,
  opts: {
    broad: number;
    height: number;
    snout?: boolean;
    tusks?: boolean;
    horns?: boolean;
    twinHead?: boolean;
    bow?: boolean;
    axe?: boolean;
    armored?: boolean;
  }
) {
  const legH = Math.round(opts.height * 0.44);
  const hipY = footY - legH + bob;
  const shY = hipY - Math.round(opts.height * 0.42);
  // Muscular legs & boots/hooves
  for (const side of [-1, 1] as const) {
    const lx = cx + side * (opts.broad * 0.45);
    drawCapsuleLimb(fctx, lx, hipY, lx, footY - 3, 7.2, 5.4, darkCol, baseCol, '#1a1410');
    fctx.fillStyle = '#211811';
    fctx.beginPath();
    fctx.ellipse(lx + 1, footY - 1.5, 4.5, 2.6, 0, 0, Math.PI * 2);
    fctx.fill();
  }
  // Heavy hunched torso & armor plate
  const tg = fctx.createLinearGradient(cx - opts.broad, shY, cx + opts.broad, hipY);
  tg.addColorStop(0, litCol);
  tg.addColorStop(0.5, baseCol);
  tg.addColorStop(1, darkCol);
  fctx.fillStyle = tg;
  fctx.beginPath();
  fctx.moveTo(cx - opts.broad * 0.72, shY);
  fctx.lineTo(cx + opts.broad * 0.72, shY);
  fctx.lineTo(cx + opts.broad * 0.56, hipY + 4);
  fctx.lineTo(cx - opts.broad * 0.56, hipY + 4);
  fctx.closePath();
  fctx.fill();

  if (opts.armored) {
    // Leather harness & shoulder plates
    fctx.fillStyle = secCol;
    fctx.fillRect(cx - opts.broad * 0.62, hipY - 4, opts.broad * 1.24, 6);
    fctx.beginPath();
    fctx.ellipse(cx - opts.broad * 0.72, shY + 4, 6, 4.5, -0.3, 0, Math.PI * 2);
    fctx.ellipse(cx + opts.broad * 0.72, shY + 4, 6, 4.5, 0.3, 0, Math.PI * 2);
    fctx.fill();
  }

  // Head(s)
  const drawHead = (hx: number, hy: number) => {
    fctx.fillStyle = baseCol;
    fctx.beginPath();
    fctx.ellipse(hx, hy, 6.2, 6.6, 0, 0, Math.PI * 2);
    fctx.fill();
    if (opts.snout) {
      fctx.fillStyle = shadeColor(baseCol, 0.86);
      fctx.beginPath();
      fctx.ellipse(hx + 3, hy + 2.5, 4.0, 2.6, 0, 0, Math.PI * 2);
      fctx.fill();
    }
    if (opts.tusks) {
      fctx.fillStyle = '#d1c7b0';
      fctx.fillRect(hx + 1, hy + 2, 1.8, 3.2);
      fctx.fillRect(hx + 4.5, hy + 2, 1.8, 3.2);
    }
    if (opts.horns) {
      fctx.strokeStyle = '#c4b89d';
      fctx.lineWidth = 3.0;
      fctx.beginPath();
      fctx.moveTo(hx - 4, hy - 3); fctx.quadraticCurveTo(hx - 14, hy - 12, hx - 10, hy - 19);
      fctx.moveTo(hx + 4, hy - 3); fctx.quadraticCurveTo(hx + 14, hy - 12, hx + 10, hy - 19);
      fctx.stroke();
    }
    // Small glowing beast eye
    fctx.fillStyle = '#c94c2e';
    fctx.fillRect(hx + 1, hy - 1.5, 2.2, 1.5);
  };

  if (opts.twinHead) {
    drawHead(cx - 6, shY - 6);
    drawHead(cx + 6, shY - 6);
  } else {
    drawHead(cx + 1, shY - 6);
  }

  // Front arm & weapon
  const handX = cx + opts.broad * 0.72 + 4 + lunge;
  const handY = shY + 14;
  drawCapsuleLimb(fctx, cx + opts.broad * 0.68, shY + 3, handX, handY, 5.8, 4.4, baseCol, litCol, darkCol);
  if (opts.bow) {
    fctx.strokeStyle = '#8a6b43';
    fctx.lineWidth = 2.6;
    fctx.beginPath();
    fctx.arc(handX + 2, handY - 6, 15, -1.1, 1.1);
    fctx.stroke();
    fctx.strokeStyle = '#c9bfa8';
    fctx.lineWidth = 1;
    fctx.beginPath();
    fctx.moveTo(handX + 9, handY - 19);
    fctx.lineTo(handX + 9, handY + 7);
    fctx.stroke();
  } else if (opts.axe) {
    fctx.fillStyle = '#47301c';
    fctx.fillRect(handX - 1, handY - 24, 3, 28);
    fctx.fillStyle = secCol;
    fctx.beginPath();
    fctx.moveTo(handX + 1, handY - 24);
    fctx.lineTo(handX + 13, handY - 28);
    fctx.lineTo(handX + 11, handY - 12);
    fctx.lineTo(handX + 1, handY - 15);
    fctx.closePath();
    fctx.fill();
  }
}
