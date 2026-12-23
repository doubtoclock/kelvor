import { BASELINE, BASE_MAX, BASE_MIN, CARROM, PIECE_R, SIZE, body, pack, type Block, type Body, type Kind } from "./physics";
import { Player, calm, type Controls } from "./player";

/** `hole` is the pocket the last piece of this shot went into. */
export type Score = { say: string; hole: number | null; down: Kind[]; covered: boolean; canReset: boolean };

const praise = (n: number) =>
  ["", "One down.", "Two in one shot. Want a job?", "Three in one shot. Seriously, want a job?"][n] ?? `${n} in one shot. We should talk.`;

/** Our own products, lying on the hero board. Pieces bounce off them. */
export const PRODUCTS: { device: "tutor" | "menu" | "medio"; scale: number; block: Block }[] = [
  { device: "menu", scale: 1.1, block: { x: 60, y: 226, w: 109, h: 226 } },
  { device: "tutor", scale: 0.9, block: { x: 228.7, y: 42, w: 282.6, h: 145.7 } },
  { device: "medio", scale: 1.1, block: { x: 571, y: 226, w: 109, h: 200.8 } },
];

/** The hero board: a solo game with carrom's own rules for fouls and the queen. */
export class Game extends Player {
  private men: Body[];
  private home: [number, number][];
  private down: Body[] = [];
  private got: Body[] = [];
  private owed = false;
  private shots = 0;
  private covered = false;

  constructor(ui: Controls, private report: (s: Score) => void) {
    super([...pack(), body("striker", 300, BASELINE)], { ...CARROM, blocks: PRODUCTS.map((p) => p.block) }, BASELINE, BASE_MIN, BASE_MAX, ui);
    this.men = this.bodies.slice(0, -1);
    this.home = this.men.map((b) => [b.x, b.y]);
  }

  private tell(say: string) {
    this.report({ say, hole: this.got.at(-1)?.hole ?? null, down: this.down.map((b) => b.kind), covered: this.covered, canReset: this.shots > 0 });
  }

  protected onStrike() {
    this.got = [];
    this.covered = false;
    this.tell("");
  }

  protected onPocket(b: Body) {
    this.got.push(b);
    this.down.push(b);
    this.tell("");
  }

  /** Finds room near the middle and returns the journey back from the pocket. */
  private bringBack(list: Body[]) {
    const trips = list.map((b, i) => {
      const [px, py] = this.table.pockets[b.hole];
      let to: [number, number] = [SIZE / 2, SIZE / 2];
      search: for (let d = 0; d < 300; d += 4) {
        for (let a = 0; a < 12; a++) {
          const x = SIZE / 2 + d * Math.cos((a * Math.PI) / 6);
          const y = SIZE / 2 + d * Math.sin((a * Math.PI) / 6);
          if (this.free(x, y, PIECE_R, b)) {
            to = [x, y];
            break search;
          }
        }
      }
      b.out = false;
      b.hole = -1;
      b.vx = b.vy = 0;
      this.fell.delete(b);
      [b.x, b.y] = to;
      return { b, x: to[0], y: to[1], wait: i * 90, px, py };
    });
    this.down = this.down.filter((b) => !list.includes(b));
    return trips;
  }

  protected settle() {
    const n = this.got.length;
    const queen = this.got.some((b) => b.kind === "queen");
    const left = this.men.some((b) => !b.out);
    const s = this.striker;
    let trips: ReturnType<Game["bringBack"]> = [];
    let say: string;
    this.shots++;

    if (s.out) {
      const back = n ? [...this.got] : this.down.slice(-1);
      const q = this.owed ? this.down.find((b) => b.kind === "queen") : undefined;
      if (q && !back.includes(q)) back.push(q);
      this.owed = false;
      trips = this.bringBack(back);
      say = !back.length
        ? "The striker went in. That’s a foul, so try again."
        : `The striker went in. That’s a foul, so ${back.length > 1 ? `${back.length} pieces come` : "a piece comes"} back.`;
    } else if (!left) {
      this.owed = false;
      this.covered = true;
      say = "Board’s clear. Now let’s build something.";
    } else if (queen && n === 1) {
      this.owed = true;
      say = "The queen’s down, but it doesn’t count yet. Cover it with your next shot.";
    } else if (queen || (this.owed && n)) {
      this.owed = false;
      this.covered = true;
      say = "Queen covered. That’s how we treat a launch.";
    } else if (this.owed) {
      this.owed = false;
      trips = this.bringBack(this.down.filter((b) => b.kind === "queen"));
      say = "Not covered, so the queen comes back.";
    } else if (n) say = praise(n);
    else if (this.shots === 1) say = "Good break. Your turn again.";
    else say = ["Nothing in. Have another go.", "Close. Try sliding the striker along its line.", "Nothing in. Aim for the piece nearest a pocket."][this.shots % 3];

    const lost = s.out;
    s.out = false;
    s.hole = -1;
    s.vx = s.vy = 0;
    this.fell.delete(s);
    this.lift.set(s, 0);
    const x = this.freeX(lost ? 300 : s.x);
    if (lost) [s.x, s.y] = [SIZE / 2, SIZE + 90];
    for (const t of trips) [t.b.x, t.b.y] = [t.px, t.py];
    if (lost) this.got = [];
    this.tell(say);
    this.got = [];
    this.carry([...trips.map((t) => ({ ...t, hop: 1.1 })), { b: s, x, y: this.line, wait: trips.length * 90, hop: 0.55 }], 520, () => {
      if (left || trips.length) this.ready();
      else this.mode = "done";
    });
  }

  reset() {
    if (this.mode === "run" || this.mode === "wait") return;
    this.mode = "wait";
    this.aim = "none";
    this.down = [];
    this.got = [];
    this.owed = this.covered = false;
    this.shots = 0;
    for (const b of this.bodies) {
      if (b.out) [b.x, b.y] = this.table.pockets[b.hole];
      b.out = false;
      b.hole = -1;
      b.vx = b.vy = 0;
    }
    this.fell.clear();
    this.tell("All square. Your break.");
    this.ui.grip.focus({ preventScroll: true });
    this.carry(
      [...this.men.map((b, i) => ({ b, x: this.home[i][0], y: this.home[i][1], wait: i * 22, hop: 0.7 })), { b: this.striker, x: 300, y: this.line, hop: 0.3 }],
      620,
      () => this.ready(),
    );
  }
}

/* ------------------------------------------------------------------- finale */

type Pt = [number, number];
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Pt[] =>
  Array.from({ length: 41 }, (_, i) => {
    const a = ((from + ((to - from) * i) / 40) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });

/** Letters as strokes in a box 7 pieces tall. Pieces are laid along each stroke, touching. */
const LETTERS: { w: number; strokes: Pt[][] }[] = [
  { w: 4.25, strokes: [[[0, 0], [0, 7]], [[1, 3.2], [3.4, 0]], [[1.6, 4], [4.25, 7]]] },
  { w: 4, strokes: [[[0, 0], [0, 7]], [[1, 0], [4, 0]], [[1, 3.5], [3, 3.5]], [[1, 7], [4, 7]]] },
  { w: 3, strokes: [[[0, 0], [0, 7]], [[1, 7], [3, 7]]] },
  { w: 4.9, strokes: [[[0, 0], [2.45, 7]], [[4.9, 0], [2.78, 6.05]]] },
  { w: 5.3, strokes: [arc(2.65, 3.5, 2.65, 3.5, -90, 270)] },
  { w: 4.1, strokes: [[[0, 0], [0, 7]], [[1, 0], [2.1, 0], ...arc(2.1, 1.75, 1.95, 1.75, -90, 90), [1, 3.5]], [[2.2, 4.5], [4.1, 7]]] },
];

/** KELVOR spelled in white pieces, with the queen as the full stop. On a narrow table it breaks into two lines. */
export function wordmark(w: number, top: number, two: boolean): Body[] {
  const unit = PIECE_R * 2 * 1.03;
  const gap = 1.75;
  const total = LETTERS.slice(two ? 3 : 0).reduce((n, l) => n + l.w + gap, 0) - 0.25;
  const left = w / 2 - (total * unit) / 2;
  let x0 = left;
  const out: Body[] = [];
  const lay = (kind: Kind, x: number, y: number) => {
    const [px, py] = [x0 + x * unit, top + y * unit];
    if (out.every((b) => Math.hypot(b.x - px, b.y - py) > PIECE_R * 2 * 0.995)) out.push(body(kind, px, py));
  };
  LETTERS.forEach(({ w: lw, strokes }, at) => {
    if (two && at === 3) {
      x0 = left;
      top += 8.9 * unit;
    }
    for (const s of strokes) {
      const len = s.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0);
      const closed = Math.hypot(s[0][0] - s[s.length - 1][0], s[0][1] - s[s.length - 1][1]) < 0.01;
      const count = Math.max(1, Math.floor(len + 0.02));
      for (let i = 0; i <= (closed ? count - 1 : count); i++) {
        let left = (len * i) / count;
        for (let j = 1; j < s.length; j++) {
          const d = Math.hypot(s[j][0] - s[j - 1][0], s[j][1] - s[j - 1][1]);
          if (left <= d + 1e-6) {
            const k = left / d;
            lay("white", s[j - 1][0] + (s[j][0] - s[j - 1][0]) * k, s[j - 1][1] + (s[j][1] - s[j - 1][1]) * k);
            break;
          }
          left -= d;
        }
      }
    }
    x0 += (lw + gap) * unit;
  });
  lay("queen", -0.25, 7);
  return out;
}

/** Where the striker's lane starts and ends, as a share of the table. */
export const LANE = 0.2;

export class Finale extends Player {
  private home: [number, number][];

  constructor(ui: Controls, readonly w: number, readonly h: number, two: boolean, private report: (canReset: boolean) => void) {
    const line = h - 64;
    super([...wordmark(w, 46, two), body("striker", w * 0.4, line)], { w, h, pockets: [] }, line, w * LANE + 6, w * (1 - LANE) - 6, ui);
    this.home = this.bodies.map((b) => [b.x, b.y]);
    if (!calm()) for (const b of this.bodies) this.lift.set(b, 60);
  }

  /** The name rains onto the table, left to right. */
  deal() {
    this.carry(this.bodies.map((b) => ({ b, x: b.x, y: b.y, wait: (b.x / this.w) * 900 + (b.y / this.h) * 260, drop: 1.6 })), 520, () => {
      this.ready();
      this.invite();
    });
  }

  protected settle() {
    const s = this.striker;
    this.report(true);
    this.carry([{ b: s, x: this.freeX(s.x), y: this.line, hop: 0.4 }], 480, () => this.ready());
  }

  reset() {
    if (this.mode !== "ready") return;
    this.mode = "wait";
    this.aim = "none";
    this.report(false);
    this.ui.grip.focus({ preventScroll: true });
    this.carry(this.bodies.map((b, i) => ({ b, x: this.home[i][0], y: this.home[i][1], wait: (i % 37) * 9, hop: 0.6 })), 700, () => this.ready());
  }
}
