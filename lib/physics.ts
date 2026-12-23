/**
 * Carrom physics. Millimetres and seconds, seen from above: x runs right, y runs
 * towards the player. Only + - * / and sqrt are used inside step(), so the same shot
 * replays identically in every browser. The Process section depends on that.
 */
export type Kind = "white" | "black" | "queen" | "striker";

export type Body = {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
  /** In a pocket. */
  out: boolean;
  /** Index of the pocket it fell into, or -1. */
  hole: number;
};

/** Something solid lying on the table, by its top left corner. */
export type Block = { x: number; y: number; w: number; h: number };
export type Table = { w: number; h: number; pockets: readonly (readonly [number, number])[]; blocks?: readonly Block[] };
export type Hit = "piece" | "wall" | "pocket";
export type Listener = (kind: Hit, speed: number, body: Body) => void;

export const SIZE = 740;
export const PIECE_R = 15.9;
export const STRIKER_R = 20.65;
export const POCKET_R = 22.25;
/** Centre of the player's baseline, and how far along it the striker may sit. */
export const BASELINE = 622.6;
export const BASE_MIN = 172;
export const BASE_MAX = 568;

const INSET = 23;
const CATCH = 22;
const FAR = SIZE - INSET;

export const CARROM: Table = {
  w: SIZE,
  h: SIZE,
  pockets: [
    [INSET, INSET],
    [FAR, INSET],
    [FAR, FAR],
    [INSET, FAR],
  ],
};

export const FEEL = { drag: 560, wall: 0.76, hit: 0.94, min: 420, max: 3300 };

export function body(kind: Kind, x: number, y: number): Body {
  const striker = kind === "striker";
  return { kind, x, y, vx: 0, vy: 0, r: striker ? STRIKER_R : PIECE_R, m: striker ? 2.8 : 1, out: false, hole: -1 };
}

/** Pushes a piece out of a block and turns it round. */
function bounce(b: Body, k: Block, on?: Listener) {
  let dx = b.x - Math.min(k.x + k.w, Math.max(k.x, b.x));
  let dy = b.y - Math.min(k.y + k.h, Math.max(k.y, b.y));
  let d = Math.sqrt(dx * dx + dy * dy);
  if (d >= b.r) return;
  if (d === 0) {
    // The centre is inside: leave by the nearest side.
    const [l, r, t, u] = [b.x - k.x, k.x + k.w - b.x, b.y - k.y, k.y + k.h - b.y];
    const min = Math.min(l, r, t, u);
    dx = min === l ? -1 : min === r ? 1 : 0;
    dy = dx ? 0 : min === t ? -1 : 1;
    d = -min;
  } else {
    dx /= d;
    dy /= d;
  }
  b.x += dx * (b.r - d);
  b.y += dy * (b.r - d);
  const v = b.vx * dx + b.vy * dy;
  if (v >= 0) return;
  b.vx -= (1 + FEEL.wall) * v * dx;
  b.vy -= (1 + FEEL.wall) * v * dy;
  if (v < -40) on?.("wall", -v, b);
}

export function step(bodies: Body[], table: Table, dt: number, on?: Listener) {
  for (const b of bodies) {
    if (b.out) continue;
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (v > 0) {
      const k = Math.max(0, v - FEEL.drag * dt) / v;
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    for (let i = 0; i < table.pockets.length; i++) {
      const dx = b.x - table.pockets[i][0];
      const dy = b.y - table.pockets[i][1];
      if (dx * dx + dy * dy < CATCH * CATCH) {
        b.out = true;
        b.hole = i;
        on?.("pocket", v, b);
        break;
      }
    }
    if (b.out) continue;
    let bump = 0;
    if (b.x < b.r) {
      b.x = b.r;
      bump = Math.abs(b.vx);
      b.vx = bump * FEEL.wall;
    } else if (b.x > table.w - b.r) {
      b.x = table.w - b.r;
      bump = Math.abs(b.vx);
      b.vx = -bump * FEEL.wall;
    }
    if (b.y < b.r) {
      b.y = b.r;
      bump = Math.abs(b.vy);
      b.vy = bump * FEEL.wall;
    } else if (b.y > table.h - b.r) {
      b.y = table.h - b.r;
      bump = Math.abs(b.vy);
      b.vy = -bump * FEEL.wall;
    }
    if (bump > 40) on?.("wall", bump, b);
    if (table.blocks) for (const k of table.blocks) bounce(b, k, on);
  }

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.out) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.out) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        if (dx > min || dx < -min || dy > min || dy < -min) continue;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        if (d >= min) continue;
        const nx = dx / d;
        const ny = dy / d;
        const ia = 1 / a.m;
        const ib = 1 / b.m;
        const push = (min - d) / (ia + ib);
        a.x -= nx * push * ia;
        a.y -= ny * push * ia;
        b.x += nx * push * ib;
        b.y += ny * push * ib;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn >= 0) continue;
        const p = (-(1 + (vn < -30 ? FEEL.hit : 0)) * vn) / (ia + ib);
        a.vx -= p * nx * ia;
        a.vy -= p * ny * ia;
        b.vx += p * nx * ib;
        b.vy += p * ny * ib;
        if (vn < -40) on?.("piece", -vn, a);
      }
    }
  }
}

export const moving = (bodies: Body[]) => bodies.some((b) => !b.out && (b.vx !== 0 || b.vy !== 0));

/** The opening pack: the queen, then two alternating rings. */
export function pack(cx = SIZE / 2, cy = SIZE / 2): Body[] {
  const out = [body("queen", cx, cy)];
  const d = 2 * PIECE_R * 1.008;
  const h = Math.sqrt(3) / 2;
  // Unit vectors every 30 degrees, written out so no trigonometry is needed.
  const u = [
    [0, -1], [0.5, -h], [h, -0.5], [1, 0], [h, 0.5], [0.5, h],
    [0, 1], [-0.5, h], [-h, 0.5], [-1, 0], [-h, -0.5], [-0.5, -h],
  ];
  for (let i = 0; i < 6; i++) {
    const a = u[i * 2];
    const c = u[i * 2 + 1];
    const near: Kind = i % 2 ? "black" : "white";
    const other: Kind = i % 2 ? "white" : "black";
    out.push(body(near, cx + d * a[0], cy + d * a[1]));
    out.push(body(near, cx + 2 * d * a[0], cy + 2 * d * a[1]));
    out.push(body(other, cx + d * Math.sqrt(3) * c[0], cy + d * Math.sqrt(3) * c[1]));
  }
  return out;
}

/** A shot simulated ahead of time, so scrolling can play it at any speed and backwards. */
export type Recording = { frames: Float32Array[]; bodies: Body[]; dt: number };

/** Each frame stores x, y and the time since falling into a pocket (or -1) per body. */
export function record(bodies: Body[], seconds: number, every = 4): Recording {
  const live = bodies.map((b) => ({ ...b }));
  const frames: Float32Array[] = [];
  const fell = live.map(() => -1);
  const steps = Math.round(seconds * 1000);
  for (let i = 0; i <= steps; i++) {
    if (i % every === 0) {
      const f = new Float32Array(live.length * 3);
      live.forEach((b, n) => {
        f[n * 3] = b.x;
        f[n * 3 + 1] = b.y;
        f[n * 3 + 2] = fell[n] < 0 ? -1 : (i - fell[n]) / 1000;
      });
      frames.push(f);
    }
    step(live, CARROM, 0.001);
    live.forEach((b, n) => {
      if (b.out && fell[n] < 0) fell[n] = i;
    });
  }
  return { frames, bodies: live, dt: every / 1000 };
}
