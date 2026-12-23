import * as THREE from "three";
import { createWorld, reflections, type World } from "./world";

/**
 * One WebGL renderer serves every section. Each section owns an ordinary 2D canvas in
 * the page; the renderer draws that section's view and copies it across. The picture
 * therefore scrolls with the page exactly, and the browser holds a single GL context.
 */
export type Size = { w: number; h: number };
export type View = {
  canvas: HTMLCanvasElement;
  background: string | (() => string);
  fov?: number;
  /** Most pixels to draw while moving. A view that fills the window is softer in motion and sharp at rest. */
  moving?: number;
  /** Advance animation. Return true to be called again next frame. */
  tick?: (dt: number, now: number) => boolean;
  /** Arrange the world and camera for this view. */
  pose: (world: World, camera: THREE.PerspectiveCamera, size: Size) => void;
  /** Called after drawing, for example to place DOM handles over the board. */
  after?: (camera: THREE.PerspectiveCamera, size: Size) => void;
};

export type Handle = { redraw: () => void; remove: () => void };

type Entry = View & { ctx: CanvasRenderingContext2D; seen: boolean; dirty: boolean; w: number; h: number; ready: boolean; soft: boolean };

export class Engine {
  readonly world: World;
  private gl: THREE.WebGLRenderer;
  private views = new Set<Entry>();
  private raf = 0;
  private warm = false;
  private last = 0;
  private bufW = 0;
  private bufH = 0;
  private camera = new THREE.PerspectiveCamera(30, 1, 0.05, 120);
  private bg = new THREE.Color();
  private cap = 3_400_000;
  private slow = 0;
  /** Frames handed to the graphics chip that it has not finished. */
  private pending: WebGLSync[] = [];
  private io: IntersectionObserver;
  private ro: ResizeObserver;

  constructor() {
    this.gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.setPixelRatio(1);
    // Asking for a shader's log makes the page wait for the driver to finish compiling it.
    this.gl.debug.checkShaderErrors = false;
    this.world = createWorld(this.gl, () => this.redrawAll());
    const find = (el: Element) => [...this.views].find((v) => v.canvas === el);
    this.io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          const v = find(e.target);
          if (v) {
            v.seen = e.isIntersecting;
            if (v.seen) v.dirty = true;
          }
        }
        this.wake();
      },
      { rootMargin: "15% 0px" },
    );
    this.ro = new ResizeObserver((es) => {
      for (const e of es) {
        const v = find(e.target);
        if (v) v.dirty = true;
      }
      this.wake();
    });
    this.gl.domElement.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.pending = [];
      document.documentElement.classList.add("no-gl");
    });
    this.gl.domElement.addEventListener("webglcontextrestored", () => {
      document.documentElement.classList.remove("no-gl");
      this.redrawAll();
    });
    this.warmUp();
  }

  /** Lets the driver compile every shader in the background, so the first picture does not freeze the page. */
  private async warmUp() {
    this.world.scene.environment = await reflections().catch(() => null);
    this.gl.compile(this.world.scene, this.camera);
    const waiting = () => this.gl.info.programs!.some((p) => !(p as unknown as { isReady(): boolean }).isReady());
    for (let i = 0; i < 200 && waiting(); i++) await new Promise((r) => setTimeout(r, 16));
    this.warm = true;
    this.redrawAll();
  }

  add(view: View): Handle {
    const entry: Entry = { ...view, ctx: view.canvas.getContext("2d", { alpha: false })!, seen: false, dirty: true, w: 0, h: 0, ready: false, soft: false };
    this.views.add(entry);
    this.io.observe(view.canvas);
    this.ro.observe(view.canvas);
    return {
      redraw: () => {
        entry.dirty = true;
        this.wake();
      },
      remove: () => {
        this.io.unobserve(view.canvas);
        this.ro.unobserve(view.canvas);
        this.views.delete(entry);
      },
    };
  }

  redrawAll() {
    for (const v of this.views) v.dirty = true;
    this.wake();
  }

  private wake() {
    if (this.raf || !this.warm) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  /** A chip waking from rest is slow. Queueing more frames than it can finish freezes the page, so wait for it. */
  private behind() {
    const gl = this.gl.getContext() as WebGL2RenderingContext;
    while (this.pending.length) {
      const state = gl.clientWaitSync(this.pending[0], gl.SYNC_FLUSH_COMMANDS_BIT, 0);
      if (state === gl.TIMEOUT_EXPIRED) break;
      gl.deleteSync(this.pending.shift()!);
    }
    return this.pending.length > 1;
  }

  private loop = (now: number) => {
    if (this.behind()) {
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    const gap = now - this.last;
    const dt = Math.min(0.034, Math.max(0.001, gap / 1000));
    this.last = now;
    let again = false;
    for (const v of this.views) {
      // Next keeps the page you left mounted but hidden; its scenes must not run.
      if (!v.seen || !v.canvas.clientWidth) continue;
      const busy = v.tick?.(dt, now) ?? false;
      if (busy || v.dirty || v.soft) this.draw(v, busy ? v.moving : undefined);
      again ||= busy;
    }
    // Drop resolution once if the machine cannot keep up.
    if (again && gap > 26 && gap < 200) {
      if (++this.slow > 40 && this.cap > 1_200_000) {
        this.cap *= 0.55;
        this.slow = 0;
        this.redrawAll();
      }
    } else if (this.slow) this.slow -= 0.5;
    this.raf = again ? requestAnimationFrame(this.loop) : 0;
  };

  private draw(v: Entry, most = this.cap) {
    v.dirty = false;
    v.soft = most < this.cap;
    const cw = v.canvas.clientWidth;
    const ch = v.canvas.clientHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(Math.min(this.cap, most) / (cw * ch)));
    const w = Math.round(cw * dpr);
    const h = Math.round(ch * dpr);
    if (v.w !== w || v.h !== h) {
      v.canvas.width = v.w = w;
      v.canvas.height = v.h = h;
    }
    if (w > this.bufW || h > this.bufH) {
      this.bufW = Math.max(w, this.bufW);
      this.bufH = Math.max(h, this.bufH);
      this.gl.setSize(this.bufW, this.bufH, false);
    }
    const size = { w: cw, h: ch };
    this.camera.clearViewOffset();
    this.camera.up.set(0, 1, 0);
    this.camera.fov = v.fov ?? 28;
    this.camera.aspect = cw / ch;
    this.camera.updateProjectionMatrix();
    this.world.clear();
    v.pose(this.world, this.camera, size);
    this.gl.setViewport(0, 0, w, h);
    this.gl.setScissor(0, 0, w, h);
    this.gl.setScissorTest(true);
    this.gl.setClearColor(this.bg.set(typeof v.background === "string" ? v.background : v.background()), 1);
    this.gl.render(this.world.scene, this.camera);
    v.ctx.drawImage(this.gl.domElement, 0, this.bufH - h, w, h, 0, 0, w, h);
    const gl = this.gl.getContext() as WebGL2RenderingContext;
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (done) this.pending.push(done);
    v.after?.(this.camera, size);
    if (!v.ready) {
      v.ready = true;
      v.canvas.dataset.ready = "";
    }
  }
}

/* ------------------------------------------------------------ camera framing */

const p = new THREE.Vector3();

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Puts the camera along `dir` from `target` at whatever distance makes `points` fill
 * `rect` (pixels), then shifts the picture so they sit in the middle of it.
 */
export function frame(
  camera: THREE.PerspectiveCamera,
  size: Size,
  rect: Rect,
  target: THREE.Vector3,
  dir: THREE.Vector3,
  points: THREE.Vector3[],
) {
  const box = (d: number) => {
    camera.position.copy(target).addScaledVector(dir, d);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const q of points) {
      p.copy(q).project(camera);
      const x = (p.x * 0.5 + 0.5) * size.w;
      const y = (0.5 - p.y * 0.5) * size.h;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    return { x0, x1, y0, y1 };
  };
  let lo = 6;
  let hi = 90;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    const b = box(mid);
    if ((b.x1 - b.x0) / rect.w > 1 || (b.y1 - b.y0) / rect.h > 1) lo = mid;
    else hi = mid;
  }
  const b = box(hi);
  shift(camera, size, rect.x + rect.w / 2 - (b.x0 + b.x1) / 2, rect.y + rect.h / 2 - (b.y0 + b.y1) / 2);
}

/** Moves the picture by whole pixels without changing its perspective. */
export function shift(camera: THREE.PerspectiveCamera, size: Size, dx: number, dy: number) {
  camera.setViewOffset(size.w, size.h, -dx, -dy, size.w, size.h);
}

/** Handed to scenes so that no page component imports three directly. */
export { Vector3, Matrix4, MathUtils } from "three";
export { Show } from "./show";
export { Coins } from "./coins";
export { Pitch } from "./pitch";

let shared: Engine | null | undefined;

/** The shared engine, or null when the browser cannot provide WebGL. */
export function getEngine(): Engine | null {
  if (shared === undefined) {
    try {
      shared = new Engine();
    } catch {
      shared = null;
      document.documentElement.classList.add("no-gl");
    }
  }
  return shared;
}
