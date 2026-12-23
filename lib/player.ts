import * as THREE from "three";
import { FEEL, PIECE_R, STRIKER_R, moving, step, type Body, type Table } from "./physics";
import type { Engine, Handle, Size } from "./engine";
import type { World } from "./world";
import { click } from "./sound";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Controls = { grip: HTMLElement; lane: HTMLElement; canvas: HTMLCanvasElement };
type Move = { b: Body; x: number; y: number; wait: number; fx: number; fy: number; hop: number; drop: number };
type Aim = "none" | "line" | "drag" | "keys";

/**
 * A table somebody can play on: physics, aiming by mouse, touch or keyboard, and
 * lifting pieces back into place. Rules live in the subclasses.
 */
export abstract class Player {
  mode: "wait" | "ready" | "run" | "done" = "wait";
  angle = -Math.PI / 2;
  power = 0.8;
  aim: Aim = "none";
  /** Height of each body above the board, in world units. */
  lift = new Map<Body, number>();
  fell = new Map<Body, number>();
  striker: Body;
  touched = false;

  protected handle!: Handle;
  private pullX = 0;
  private pullY = 0;
  private acc = 0;
  private moves: { list: Move[]; t: number; ms: number; done?: () => void } | null = null;
  private drag: null | { id: number; el: HTMLElement; dx: number; oy: number; sx: number; sy: number; moved: boolean; aim: boolean } = null;
  private view = new THREE.PerspectiveCamera();
  private size: Size = { w: 1, h: 1 };
  private hint: { t: number } | null = null;
  private tug = 0;
  private dustLeft = 0;
  private prev = new Map<Body, [number, number]>();
  private abort = new AbortController();

  constructor(
    readonly bodies: Body[],
    readonly table: Table,
    readonly line: number,
    readonly lo: number,
    readonly hi: number,
    protected ui: Controls,
  ) {
    this.striker = bodies[bodies.length - 1];
    this.listen();
  }

  attach(engine: Engine, view: Omit<Parameters<Engine["add"]>[0], "canvas" | "tick" | "after">) {
    this.handle = engine.add({ ...view, canvas: this.ui.canvas, tick: (dt) => this.tick(dt), after: (c, s) => this.after(c, s) });
    return () => {
      this.abort.abort();
      this.handle.remove();
    };
  }

  redraw() {
    this.handle?.redraw();
  }

  /* ---------------------------------------------------------------- rules */

  protected abstract settle(): void;
  protected onPocket(_b: Body) {}
  protected onStrike() {}

  /* ----------------------------------------------------------------- time */

  tick(dt: number): boolean {
    let busy = false;
    if (this.mode === "run") {
      busy = true;
      this.acc += dt;
      while (this.acc >= 0.001) {
        step(this.bodies, this.table, 0.001, (k, v) => click(k, v));
        this.acc -= 0.001;
      }
      let falling = false;
      for (const b of this.bodies) {
        if (!b.out) continue;
        const t = (this.fell.get(b) ?? 0) + dt;
        if (!this.fell.has(b) && b !== this.striker) this.onPocket(b);
        this.fell.set(b, t);
        const [px, py] = this.table.pockets[b.hole];
        b.x += (px - b.x) * 0.3;
        b.y += (py - b.y) * 0.3;
        this.lift.set(b, -16 * t * t);
        if (t < 0.25) falling = true;
      }
      if (!falling && !moving(this.bodies)) {
        this.mode = "wait";
        this.settle();
      }
    }
    if (this.moves) {
      busy = true;
      const m = this.moves;
      m.t += dt * 1000;
      let left = false;
      for (const o of m.list) {
        const p = Math.min(1, Math.max(0, (m.t - o.wait) / m.ms));
        const q = 1 - (1 - p) ** 3;
        o.b.x = o.fx + (o.x - o.fx) * q;
        o.b.y = o.fy + (o.y - o.fy) * q;
        if (o.drop) this.lift.set(o.b, m.t < o.wait ? 60 : p < 0.72 ? o.drop * (1 - (p / 0.72) ** 2) : 0.07 * Math.sin((Math.PI * (p - 0.72)) / 0.28));
        else this.lift.set(o.b, Math.sin(Math.PI * q) * o.hop);
        if (p < 1) left = true;
      }
      if (!left) {
        this.moves = null;
        m.done?.();
      }
    }
    if (this.hint) {
      if (this.touched || this.mode !== "ready") this.stopHint();
      else {
        busy = true;
        this.hint.t += dt;
        const c = this.hint.t % 3.4;
        this.tug = 26 * (c < 1 ? 1 - (1 - c) ** 3 : c < 1.22 ? 1 - (c - 1) / 0.22 : 0);
        if (this.hint.t > 10.2) this.stopHint();
      }
    }
    if (this.dustLeft > 0) busy = true;
    return busy;
  }

  /** The striker tugs itself back a few times to show what it does. */
  invite() {
    if (this.touched || calm()) {
      this.aim = "line";
      this.redraw();
      return;
    }
    this.angle = this.toPack();
    this.aim = "line";
    this.hint = { t: 0 };
    this.redraw();
  }
  private stopHint() {
    this.hint = null;
    this.tug = 0;
  }

  /** Lifts pieces to new places. */
  carry(list: { b: Body; x: number; y: number; wait?: number; hop?: number; drop?: number }[], ms: number, done?: () => void) {
    for (const { b } of list) this.prev.delete(b);
    if (calm()) {
      for (const { b, x, y } of list) {
        b.x = x;
        b.y = y;
        this.lift.set(b, 0);
      }
      done?.();
      this.redraw();
      return;
    }
    this.moves = { list: list.map((o) => ({ ...o, wait: o.wait ?? 0, hop: o.hop ?? 0.5, drop: o.drop ?? 0, fx: o.b.x, fy: o.b.y })), t: 0, ms, done };
    this.redraw();
  }

  /** The opening: pieces fall onto the board one after another. */
  arrive(done: () => void, list = this.bodies) {
    if (!calm()) for (const b of list) this.lift.set(b, 60);
    this.carry(list.map((b, i) => ({ b, x: b.x, y: b.y, wait: (list.length > 1 ? 150 : 700) + i * 34, drop: 5 })), 620, () => {
      this.ready();
      done();
    });
  }

  strike() {
    if (this.mode !== "ready") return;
    this.mode = "run";
    this.touched = true;
    this.stopHint();
    this.aim = "none";
    this.onStrike();
    const v = FEEL.min + (FEEL.max - FEEL.min) * this.power ** 1.25;
    const s = this.striker;
    s.x = Math.min(this.hi, Math.max(this.lo, s.x));
    s.y = this.line;
    s.vx = Math.cos(this.angle) * v;
    s.vy = Math.sin(this.angle) * v;
    this.acc = 0;
    click("piece", v * 0.5);
    if (calm()) {
      for (let i = 0; i < 20000 && moving(this.bodies); i++) step(this.bodies, this.table, 0.001);
      for (const b of this.bodies) {
        if (b.out && !this.fell.has(b)) {
          this.fell.set(b, 1);
          this.lift.set(b, -1);
          if (b !== s) this.onPocket(b);
        }
      }
      this.mode = "wait";
      this.settle();
    }
    this.redraw();
  }

  /* --------------------------------------------------------------- places */

  protected free(x: number, y: number, r: number, skip?: Body) {
    if (this.table.blocks?.some((k) => x > k.x - r && x < k.x + k.w + r && y > k.y - r && y < k.y + k.h + r)) return false;
    return this.bodies.every((b) => b === skip || b === this.striker || b.out || Math.hypot(b.x - x, b.y - y) > r + b.r + 0.5);
  }
  protected freeX(want: number) {
    const x = Math.min(this.hi, Math.max(this.lo, want));
    for (let d = 0; d < this.hi - this.lo; d += 2) {
      for (const c of [x + d, x - d]) if (c >= this.lo && c <= this.hi && this.free(c, this.line, STRIKER_R)) return c;
    }
    return x;
  }
  /** Direction from the striker to whichever piece sits nearest the middle. */
  toPack() {
    const live = this.bodies.filter((b) => b !== this.striker && !b.out);
    if (!live.length) return -Math.PI / 2;
    const [cx, cy] = [this.table.w / 2, this.table.h * 0.45];
    const t = live.reduce((a, b) => (Math.hypot(b.x - cx, b.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? b : a));
    return Math.atan2(t.y - this.line, t.x - this.striker.x);
  }

  /* -------------------------------------------------------------- drawing */

  /** Puts meshes where the bodies are and draws the aiming lines. */
  paint(world: World, place: (b: Body, i: number, x: number, y: number, z: number) => void) {
    const [ox, oy] = [this.table.w / 2, this.table.h / 2];
    const X = (mm: number) => (mm - ox) / 100;
    const Z = (mm: number) => (mm - oy) / 100;
    const tx = -Math.cos(this.angle) * this.tug;
    const ty = -Math.sin(this.angle) * this.tug;
    this.bodies.forEach((b, i) => {
      const s = b === this.striker;
      place(b, i, X(b.x + (s ? tx : 0)), this.lift.get(b) ?? 0, Z(b.y + (s ? ty : 0)));
    });
    if (this.aim === "none") return;

    const s = this.striker;
    const dx = Math.cos(this.angle);
    const dy = Math.sin(this.angle);
    let t = 1e9;
    let hit: Body | null = null;
    for (const b of this.bodies) {
      if (b === s || b.out) continue;
      const ex = b.x - s.x;
      const ey = b.y - this.line;
      const along = ex * dx + ey * dy;
      const off = ex * ex + ey * ey - along * along;
      const rr = (b.r + s.r) ** 2;
      if (along > 0 && off < rr) {
        const q = along - Math.sqrt(rr - off);
        if (q < t) {
          t = q;
          hit = b;
        }
      }
    }
    const wall = Math.min(
      dx > 0 ? (this.table.w - s.r - s.x) / dx : dx < 0 ? (s.r - s.x) / dx : 1e9,
      dy > 0 ? (this.table.h - s.r - this.line) / dy : dy < 0 ? (s.r - this.line) / dy : 1e9,
    );
    if (wall < t) {
      t = wall;
      hit = null;
    }
    for (const k of this.table.blocks ?? []) {
      // Where the striker's centre would enter the block grown by its own radius.
      const [a, b] = [(k.x - s.r - s.x) / dx, (k.x + k.w + s.r - s.x) / dx];
      const [c, d] = [(k.y - s.r - this.line) / dy, (k.y + k.h + s.r - this.line) / dy];
      const enter = Math.max(Math.min(a, b), Math.min(c, d));
      if (enter > 0 && enter < Math.min(Math.max(a, b), Math.max(c, d)) && enter < t) {
        t = enter;
        hit = null;
      }
    }
    const gx = s.x + dx * t;
    const gy = this.line + dy * t;
    const from = s.r + 12;
    const to = Math.max(from, t - s.r - 4);
    world.dots.count = world.dotted(X(s.x + dx * from), Z(this.line + dy * from), X(s.x + dx * to), Z(this.line + dy * to));
    world.dots.visible = true;
    world.ghost.position.set(X(gx), 0.005, Z(gy));
    world.ghost.visible = true;
    if (hit) {
      const l = Math.hypot(hit.x - gx, hit.y - gy);
      const ux = (hit.x - gx) / l;
      const uy = (hit.y - gy) / l;
      world.lay(world.next, X(hit.x + ux * 21), Z(hit.y + uy * 21), X(hit.x + ux * 56), Z(hit.y + uy * 56), 0.016);
      world.next.visible = true;
    }
    if (this.aim === "drag" || this.aim === "keys") {
      world.setPower(this.power);
      world.power.position.set(X(s.x), 0.007, Z(this.line));
      world.power.visible = true;
    }
    if (this.aim === "drag") {
      world.lay(world.pull, X(s.x), Z(this.line), X(s.x + this.pullX), Z(this.line + this.pullY), 0.03);
      world.pull.visible = true;
    }
  }

  /** Pieces sweep the powder and leave a pale trail. */
  sweep(world: World) {
    const g = world.dustCtx;
    const k = world.dustTex.image.width / this.table.w;
    if (this.mode === "run") this.dustLeft = 80;
    if (this.dustLeft <= 0) return;
    this.dustLeft--;
    g.setTransform(k, 0, 0, k, 0, 0);
    if (this.dustLeft === 0) g.clearRect(0, 0, this.table.w, this.table.h);
    else {
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "rgba(0,0,0,.045)";
      g.fillRect(0, 0, this.table.w, this.table.h);
      g.globalCompositeOperation = "source-over";
      for (const b of this.bodies) {
        const [px, py] = this.prev.get(b) ?? [b.x, b.y];
        const v = Math.hypot(b.x - px, b.y - py);
        if (!b.out && this.mode === "run" && v > 1.2 && v < 200) {
          g.strokeStyle = `rgba(250,232,192,${Math.min(0.38, v * 0.022)})`;
          g.lineWidth = b.r * 1.7;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(b.x, b.y);
          g.stroke();
        }
        this.prev.set(b, [b.x, b.y]);
      }
    }
    world.dustTex.needsUpdate = true;
  }

  /* ----------------------------------------------------- hands on the board */

  private after(camera: THREE.PerspectiveCamera, size: Size) {
    this.view.copy(camera);
    this.size = size;
    const put = (x: number, y: number) => {
      const v = new THREE.Vector3((x - this.table.w / 2) / 100, 0, (y - this.table.h / 2) / 100).project(camera);
      return [(v.x * 0.5 + 0.5) * size.w, (0.5 - v.y * 0.5) * size.h];
    };
    const [sx, sy] = put(this.striker.out ? this.table.w / 2 : this.striker.x, this.line);
    const [ex] = put((this.striker.out ? this.table.w / 2 : this.striker.x) + STRIKER_R, this.line);
    const d = Math.max(56, (ex - sx) * 2.6);
    Object.assign(this.ui.grip.style, { left: `${sx}px`, top: `${sy}px`, width: `${d}px`, height: `${d}px` });
    const [ax, ay] = put(this.lo - STRIKER_R, this.line - 28);
    const [bx, by] = put(this.hi + STRIKER_R, this.line + 28);
    Object.assign(this.ui.lane.style, { left: `${ax}px`, top: `${ay}px`, width: `${bx - ax}px`, height: `${by - ay}px` });
  }

  /** Page position to millimetres on the table, plus how many millimetres a pixel covers there. */
  private at(e: PointerEvent): [number, number] {
    const box = this.ui.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.view);
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return p ? [p.x * 100 + this.table.w / 2, p.z * 100 + this.table.h / 2] : [this.striker.x, this.line];
  }

  private listen() {
    const o = { signal: this.abort.signal };
    const { grip, lane } = this.ui;
    const root = document.documentElement;
    grip.tabIndex = 0;
    addEventListener("keydown", () => (root.dataset.keys = ""), { ...o, capture: true });
    addEventListener("pointerdown", () => delete root.dataset.keys, { ...o, capture: true });
    for (const el of [grip, lane]) {
      el.addEventListener("pointerdown", (e) => this.press(e, el), o);
      el.addEventListener("pointermove", (e) => this.move(e), o);
      el.addEventListener("pointerup", (e) => this.up(e), o);
      el.addEventListener("pointercancel", (e) => this.up(e), o);
    }
    grip.addEventListener("keydown", (e) => this.key(e), o);
    grip.addEventListener("focus", () => setTimeout(() => {
      if (this.mode === "ready" && !this.drag && "keys" in root.dataset && document.activeElement === grip) {
        this.stopHint();
        this.aim = "keys";
        this.redraw();
      }
    }), o);
    grip.addEventListener("blur", () => {
      if (this.aim === "keys") {
        this.aim = "none";
        this.redraw();
      }
    }, o);
  }

  private press(e: PointerEvent, el: HTMLElement) {
    if (e.button > 0 || this.mode !== "ready") return;
    e.preventDefault();
    this.touched = true;
    this.stopHint();
    this.aim = "none";
    const on = el === this.ui.grip;
    const [x, y] = this.at(e);
    if (!on) this.striker.x = this.freeX(x);
    this.drag = { id: e.pointerId, el, dx: on ? this.striker.x - x : 0, oy: on ? this.line - y : 0, sx: e.clientX, sy: e.clientY, moved: !on, aim: false };
    el.setPointerCapture(e.pointerId);
    this.ui.grip.focus({ preventScroll: true });
    this.redraw();
  }

  private move(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) d.moved = true;
    if (!d.moved) return;
    const k = this.scale();
    let [x, y] = this.at(e);
    x += d.dx;
    y += d.oy;
    const px = x - this.striker.x;
    const py = y - this.line;
    const len = Math.hypot(px, py) / k; // length of the pull in screen pixels
    if (!d.aim && Math.abs(py) / k > 16) d.aim = true;
    else if (d.aim && len < 13) d.aim = false;
    d.el.classList.toggle("aiming", d.aim);
    if (d.aim) {
      const max = Math.min(135, Math.max(84, this.size.w * 0.1));
      this.power = Math.min(1, Math.max(0, (len - 13) / (max - 13)));
      this.angle = Math.atan2(-py, -px);
      const l = Math.min(len, max) * k;
      this.pullX = -Math.cos(this.angle) * l;
      this.pullY = -Math.sin(this.angle) * l;
      this.aim = "drag";
    } else {
      this.striker.x = this.freeX(x);
      this.aim = "none";
    }
    this.redraw();
  }

  /** Millimetres per screen pixel at the baseline. */
  private scale() {
    const a = new THREE.Vector3(-1, 0, (this.line - this.table.h / 2) / 100).project(this.view);
    const b = new THREE.Vector3(1, 0, (this.line - this.table.h / 2) / 100).project(this.view);
    return 200 / Math.max(1, ((b.x - a.x) / 2) * this.size.w);
  }

  private up(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    d.el.classList.remove("aiming");
    if (e.type === "pointercancel") this.aim = "none";
    else if (d.aim) this.strike();
    else if (!d.moved) {
      // A plain tap plays a shot for you.
      this.angle = this.toPack();
      this.power = 0.9;
      this.strike();
    } else this.aim = "none";
    this.redraw();
  }

  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const side = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const lift = e.key === "ArrowUp" ? 0.05 : e.key === "ArrowDown" ? -0.05 : 0;
    if (!side && !lift && !["Enter", " ", "Escape"].includes(e.key)) return;
    e.preventDefault();
    if (this.mode !== "ready") return;
    this.stopHint();
    this.touched = true;
    if (e.key === "Escape") {
      this.aim = "none";
      this.redraw();
      return;
    }
    if (side && e.shiftKey) {
      let x = this.striker.x + side * 8;
      for (let i = 0; i < 90 && !this.free(x, this.line, STRIKER_R); i++) x += side * 8;
      if (x >= this.lo && x <= this.hi) this.striker.x = x;
    } else if (side) this.angle = Math.min(-0.12, Math.max(-Math.PI + 0.12, this.angle + side * 0.025));
    else if (lift) this.power = Math.min(1, Math.max(0.05, this.power + lift));
    else return this.strike();
    this.aim = "keys";
    this.redraw();
  }

  /** Aim again after a shot, keeping the guide up for keyboard players. */
  protected ready() {
    this.mode = "ready";
    this.angle = this.toPack();
    if (document.activeElement === this.ui.grip && "keys" in document.documentElement.dataset) this.aim = "keys";
    this.redraw();
  }
}

export { PIECE_R };
