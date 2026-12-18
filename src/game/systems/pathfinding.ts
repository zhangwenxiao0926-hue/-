/**
 * Fast bounded 8-direction A* grid pathfinder for isometric MMORPG maps.
 * Designed to stay silky-smooth at 60 FPS even during 60+ AI Sabuk siege battles.
 */

export interface GridPoint {
  x: number;
  y: number;
}

const DIRS = [
  { dx: 0, dy: -1, cost: 1 },
  { dx: 1, dy: -1, cost: 1.414 },
  { dx: 1, dy: 0, cost: 1 },
  { dx: 1, dy: 1, cost: 1.414 },
  { dx: 0, dy: 1, cost: 1 },
  { dx: -1, dy: 1, cost: 1.414 },
  { dx: -1, dy: 0, cost: 1 },
  { dx: -1, dy: -1, cost: 1.414 },
];

// Reusable module-level buffers to avoid per-call 40KB+ TypedArray GC churn during siege/chase
let bufCap = 0;
let gScoreBuf = new Float32Array(0);
let fScoreBuf = new Float32Array(0);
let cameFromBuf = new Int32Array(0);
let stateStampBuf = new Uint32Array(0); // 0=unseen, curStamp=open, curStamp+1=closed
let curStamp = 1;
const heapBuf: number[] = [];

function ensureBuffers(size: number) {
  if (size > bufCap) {
    bufCap = Math.max(size, 8192);
    gScoreBuf = new Float32Array(bufCap);
    fScoreBuf = new Float32Array(bufCap);
    cameFromBuf = new Int32Array(bufCap);
    stateStampBuf = new Uint32Array(bufCap);
    curStamp = 1;
  }
  curStamp += 2;
  if (curStamp >= 0xfffffffe) {
    stateStampBuf.fill(0);
    curStamp = 1;
  }
}

export function findPath(
  width: number,
  height: number,
  solid: Uint8Array,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  maxNodes = 420
): GridPoint[] {
  const sx = Math.max(0, Math.min(width - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(startY)));
  let gx = Math.max(0, Math.min(width - 1, Math.round(goalX)));
  let gy = Math.max(0, Math.min(height - 1, Math.round(goalY)));

  if (sx === gx && sy === gy) return [];

  const isBlocked = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height || solid[y * width + x] === 1;

  // If goal tile is blocked, find closest walkable tile around goal (radius up to 3)
  if (isBlocked(gx, gy)) {
    let bestDist = Infinity;
    let found = false;
    for (let r = 1; r <= 3 && !found; r++) {
      for (let oy = -r; oy <= r; oy++) {
        for (let ox = -r; ox <= r; ox++) {
          const nx = gx + ox;
          const ny = gy + oy;
          if (!isBlocked(nx, ny)) {
            const d = Math.hypot(nx - sx, ny - sy);
            if (d < bestDist) {
              bestDist = d;
              gx = nx;
              gy = ny;
              found = true;
            }
          }
        }
      }
    }
    if (!found) return [];
  }

  const size = width * height;
  ensureBuffers(size);
  const openStamp = curStamp;
  const closedStamp = curStamp + 1;

  const gScore = gScoreBuf;
  const fScore = fScoreBuf;
  const cameFrom = cameFromBuf;
  const stamp = stateStampBuf;

  const startIdx = sy * width + sx;
  const goalIdx = gy * width + gx;

  const heuristic = (x: number, y: number) => {
    const dx = Math.abs(x - gx);
    const dy = Math.abs(y - gy);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };

  // Compact binary min-heap on tile indices (reused module array)
  heapBuf.length = 0;
  heapBuf.push(startIdx);
  const pushHeap = (node: number) => {
    heapBuf.push(node);
    let i = heapBuf.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fScore[heapBuf[p]] <= fScore[heapBuf[i]]) break;
      const tmp = heapBuf[p];
      heapBuf[p] = heapBuf[i];
      heapBuf[i] = tmp;
      i = p;
    }
  };
  const popHeap = (): number => {
    const top = heapBuf[0];
    const last = heapBuf.pop()!;
    if (heapBuf.length > 0) {
      heapBuf[0] = last;
      let i = 0;
      const n = heapBuf.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = i * 2 + 2;
        if (l < n && fScore[heapBuf[l]] < fScore[heapBuf[best]]) best = l;
        if (r < n && fScore[heapBuf[r]] < fScore[heapBuf[best]]) best = r;
        if (best === i) break;
        const tmp = heapBuf[i];
        heapBuf[i] = heapBuf[best];
        heapBuf[best] = tmp;
        i = best;
      }
    }
    return top;
  };

  gScore[startIdx] = 0;
  fScore[startIdx] = heuristic(sx, sy);
  cameFrom[startIdx] = -1;
  stamp[startIdx] = openStamp;

  let visited = 0;
  let closestIdx = startIdx;
  let closestH = heuristic(sx, sy);

  while (heapBuf.length > 0 && visited < maxNodes) {
    const cur = popHeap();
    if (stamp[cur] === closedStamp) continue;
    stamp[cur] = closedStamp;
    visited++;

    if (cur === goalIdx) {
      closestIdx = cur;
      break;
    }

    const cx = cur % width;
    const cy = (cur / width) | 0;
    const h = heuristic(cx, cy);
    if (h < closestH) {
      closestH = h;
      closestIdx = cur;
    }

    for (let i = 0; i < 8; i++) {
      const d = DIRS[i];
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (isBlocked(nx, ny)) continue;
      // Prevent diagonal squeezing through tight wall corners
      if (d.dx !== 0 && d.dy !== 0) {
        if (isBlocked(cx + d.dx, cy) && isBlocked(cx, cy + d.dy)) continue;
      }
      const nIdx = ny * width + nx;
      const st = stamp[nIdx];
      if (st === closedStamp) continue;

      const tentativeG = gScore[cur] + d.cost;
      if (st < openStamp || tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + heuristic(nx, ny);
        stamp[nIdx] = openStamp;
        pushHeap(nIdx);
      }
    }
  }

  // Reconstruct path to goal or closest reachable node
  const path: GridPoint[] = [];
  let trace = closestIdx;
  while (trace !== -1 && trace !== startIdx) {
    path.push({ x: trace % width, y: (trace / width) | 0 });
    trace = cameFrom[trace];
  }
  path.reverse();
  return path;
}

/**
 * Compute 8-direction index (0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW)
 * in screen/isometric visual coordinates.
 */
export function getIsoDirection(dx: number, dy: number): number {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return 4;
  // Convert grid delta into isometric screen delta: sx = dx - dy, sy = (dx + dy) * 0.5
  const sx = dx - dy;
  const sy = dx + dy;
  const angle = Math.atan2(sy, sx); // -PI..PI, 0 is East
  const sector = Math.round(angle / (Math.PI / 4));
  // Map sector (-4..4) to 0=N,1=NE,2=E,3=SE,4=S,5=SW,6=W,7=NW
  const map: Record<number, number> = {
    [-2]: 0,
    [-1]: 1,
    [0]: 2,
    [1]: 3,
    [2]: 4,
    [3]: 5,
    [4]: 6,
    [-4]: 6,
    [-3]: 7,
  };
  return map[sector] ?? 4;
}
