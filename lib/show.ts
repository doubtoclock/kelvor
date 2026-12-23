import * as THREE from "three";
import type { Shot } from "./content";
import { click } from "./sound";
import { phoneMaterial, slab, type World } from "./world";

/**
 * The work section's tabletop. Each project's screens lie on it as solid devices with
 * the project's name printed underneath. Changing project is a carrom shot: the striker
 * comes in, the devices are knocked off, the new colour spreads from where it hit and
 * the next devices slide in.
 */
export type Act = { name: string; ground: string; ink: string; shots: Shot[] };
export type Box = { x: number; y: number; w: number; h: number };
/** Where things go, in pixels of the canvas. */
export type Plan = { devices: Box; name: Box; striker: { x: number; y: number; r: number }; font: string };

type Spot = { x: number; z: number; w: number; r: number; lift: number };
type Part = Spot & { g: THREE.Group; k: number };
type Rig = { parts: Part[]; bw: number; bh: number; name: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; drawn: string };

const HIT = 0.26; // seconds until the striker arrives
const END = 1.75;
const TILT = 0.4;
const FOV = 22;

/** Lays out whatever screens a project has: [x, z, width, turn, rests on another]. */
function arrange(shots: Shot[]) {
  const wide = shots.filter((s) => s.w >= s.h);
  const tall = shots.filter((s) => s.h > s.w);
  const at = (s: Shot | undefined, x: number, z: number, w: number, r: number, lift = 0) => (s ? [{ s, x, z, w, r, lift }] : []);
  if (wide.length && tall.length)
    return { bw: 5.15, bh: 3.45, items: [...at(wide[0], 0.3, -0.42, 4.15, 0.045), ...at(tall[0], -1.8, 0.42, 1.22, 0.13, 1), ...at(tall[1], 1.95, 0.62, 1.05, -0.12, 1)] };
  if (wide.length)
    return { bw: 4.9, bh: 3.75, items: [...at(wide[0], -0.3, -0.62, 4, 0.05), ...at(wide[1], 0.72, 0.86, 3, -0.06, 1)] };
  if (tall.length < 3)
    return { bw: 3.2, bh: 2.8, items: [...at(tall[0], tall[1] ? -0.78 : 0, 0, 1.3, 0.08), ...at(tall[1], 0.78, 0.1, 1.3, -0.07)] };
  return { bw: 4.55, bh: 2.95, items: [...at(tall[0], -1.5, 0.14, 1.32, 0.1), ...at(tall[1], 0, -0.1, 1.32, -0.03), ...at(tall[2], 1.5, 0.16, 1.32, -0.12)] };
}

const out = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4;
const flat = (m: THREE.Mesh, y: number, order: number) => {
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = order;
};

export class Show {
  at = 0;
  /** Seconds into the current change; past END everything is at rest. */
  private t = END;
  private from = -1;
  private struck = true;
  private side = 1;
  private pull = 0;
  private hand: number | null = null;
  private hit = new THREE.Vector3();
  private rigs: Rig[];
  private wave: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private floor: THREE.Mesh;
  private ray = new THREE.Vector3();

  constructor(private world: World, private acts: Act[], private calm: boolean) {
    this.wave = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false, transparent: true }));
    flat(this.wave, 0.001, 2);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.34, depthWrite: false }));
    flat(this.floor, 0.003, 4);
    this.floor.receiveShadow = true;
    this.rigs = acts.map((a) => {
      const { bw, bh, items } = arrange(a.shots);
      const light = new THREE.Color(a.ink).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
      const parts = items.map(({ s, ...spot }, k) => {
        const tall = s.h > s.w;
        const d = slab(spot.w, tall ? s.h / s.w : 0.5625, tall ? 0.12 : 0.06, phoneMaterial(light));
        d.group.userData.load = () => world.showImage(d.mat, s.src, true);
        return { ...spot, g: d.group, k };
      });
      const name = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, map: new THREE.CanvasTexture(document.createElement("canvas")) }));
      flat(name, 0.002, 3);
      return { parts, bw, bh, name, drawn: "" };
    });
    this.all = [this.wave, this.floor, ...this.rigs.flatMap((r) => [r.name, ...r.parts.map((p) => p.g)])];
    world.scene.add(...this.all);
    world.extras.push(...this.all);
    for (const o of this.all) o.visible = false;
    this.load(0);
    this.ready = world.compile().catch(() => {});
  }
  private all: THREE.Object3D[];

  /** Resolves once the driver has built every shader, so the first shot does not freeze the page. */
  readonly ready: Promise<unknown>;

  private load(i: number) {
    for (const p of this.rigs[i]?.parts ?? []) {
      p.g.userData.load?.();
      p.g.userData.load = undefined;
    }
  }

  /** The table's colour before the new one has spread over it. */
  get ground() {
    return this.acts[this.t < END && this.from >= 0 ? this.from : this.at].ground;
  }

  /** The first devices slide in when the section is reached. */
  arrive() {
    if (this.calm) return;
    this.from = -1;
    this.side = -1; // from the right, clear of the text
    this.struck = true;
    this.t = HIT;
  }

  /** `thrown` is the side the visitor threw the devices to, when no striker is needed. */
  go(i: number, thrown = 0) {
    if (i === this.at) return;
    this.load(i);
    this.from = this.at;
    this.at = i;
    this.side = thrown || -1;
    this.struck = thrown !== 0;
    this.t = this.calm ? END : thrown ? HIT : 0;
    if (!thrown || this.calm) this.pull = 0;
  }

  /** Gets the other projects ready, one each call. Returns false when all are. */
  private readied = 0;
  prepare() {
    const i = this.readied++;
    const rig = this.rigs[i >> 1];
    if (!rig) return false;
    if (i % 2 === 0) this.load(i >> 1);
    else this.world.rehearse([rig.name, this.wave, this.floor, this.world.striker, ...rig.parts.map((p) => p.g)]);
    return true;
  }

  drag(px: number | null) {
    this.hand = px;
  }

  private last = 0;
  private moved = false;
  tick(dt: number, now: number) {
    let busy = false;
    // Real time, so the devices arrive on schedule even where few frames are drawn.
    const real = Math.min(0.5, Math.max(dt, (now - this.last) / 1000));
    this.last = now;
    if (this.t < END) {
      this.t += this.moved ? real : dt;
      this.moved = true;
      busy = true;
      if (!this.struck && this.t >= HIT) {
        this.struck = true;
        click("piece", 1800);
      }
    }
    if (this.t >= END) this.moved = false;
    const to = this.hand ?? 0;
    if (Math.abs(to - this.pull) > 0.3 && !(this.from >= 0 && this.t < END && this.hand === null)) {
      this.pull += (to - this.pull) * (1 - Math.exp(-dt * (this.hand === null ? 9 : 30)));
      busy = true;
    }
    return busy;
  }

  pose(camera: THREE.PerspectiveCamera, size: { w: number; h: number }, plan: Plan, dpr: number) {
    const { world, t } = this;
    // One unit is always about a thirteenth of the picture, so shadows stay sharp.
    const unit = Math.max(size.w, size.h * 1.1) / 13;
    const dist = size.h / (2 * unit * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    camera.position.set(0, Math.cos(TILT) * dist, Math.sin(TILT) * dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const on = (px: number, py: number, to = new THREE.Vector3()) => {
      this.ray.set((px / size.w) * 2 - 1, 1 - (py / size.h) * 2, 0.5).unproject(camera).sub(camera.position);
      return to.copy(camera.position).addScaledVector(this.ray, -camera.position.y / this.ray.y);
    };
    world.lightOn(0, 0, 8.2);

    const d = plan.devices;
    const mid = on(d.x + d.w / 2, d.y + d.h / 2);
    const home = on(plan.striker.x, plan.striker.y);
    const moving = t < END;
    const old = moving && this.from >= 0 ? this.rigs[this.from] : null;
    const after = t - HIT;
    const pull = this.pull / unit;

    /* Names, printed flat on the table */
    this.print(this.at, plan, on, dpr).material.opacity = old ? out((after - 0.42) / 0.45) : 1;
    if (old) {
      const n = this.print(this.from, plan, on, dpr);
      n.material.opacity = 1;
      n.renderOrder = 1;
      n.position.y = 0;
    }
    const now = this.rigs[this.at].name;
    now.renderOrder = 3;
    now.position.y = 0.002;

    // The next name is made while nothing moves.
    if (!moving) this.print((this.at + 1) % this.acts.length, plan, on, dpr).visible = this.acts.length < 2;

    /* Devices */
    const lay = (rig: Rig, leaving: boolean) => {
      const s = Math.min(d.w / (rig.bw * unit), d.h / (rig.bh * unit * Math.cos(TILT)));
      for (const p of rig.parts) {
        let [x, z, r] = [mid.x + p.x * s, mid.z + p.z * s, p.r];
        const wild = [0.35, -0.6, 0.85][p.k % 3];
        if (leaving) {
          x += pull;
          if (after > 0) {
            x += this.side * after * (21 + p.k * 3);
            z -= after * (this.pull ? 1 : 7) * (0.7 + wild);
            r += -this.side * after * (1.5 + wild) * 2.4;
          }
          if (after > 0.75) continue;
        } else if (moving) {
          const far = 1 - out((after - 0.14 - p.k * 0.085) / 1.15);
          x -= this.side * far * 15;
          z += far * (1.6 + wild * 2);
          r += this.side * far * (1.3 + wild);
        } else {
          x += pull;
          r -= pull * 0.02 * (1 + wild);
        }
        p.g.visible = true;
        p.g.scale.setScalar(s);
        // In flight each one keeps its own height, so they pass over and never through each other.
        const air = moving ? Math.min(1, Math.abs(r - p.r) * 8) * p.k * 0.11 : 0;
        p.g.position.set(x, (Math.max(p.lift * 0.1, air)) * s, z);
        p.g.rotation.y = r;
      }
      return s;
    };
    if (old) lay(old, true);
    const s = lay(this.rigs[this.at], false);
    this.floor.visible = true;

    /* The striker waits on its button, takes the shot and comes back */
    const r = plan.striker.r / unit / 0.206;
    const st = world.striker;
    st.visible = plan.striker.r > 0;
    st.scale.setScalar(Math.max(0.01, r));
    st.position.copy(home);
    this.hit.set(mid.x + this.rigs[this.at].bw * s * 0.2, 0, mid.z + this.rigs[this.at].bh * s * 0.42);
    if (old && !this.pull) {
      if (t < HIT) st.position.lerpVectors(home, this.hit, (t / HIT) ** 1.4);
      else if (after < 0.6) st.position.set(this.hit.x + after * 15, 0, this.hit.z + after * 9);
      else st.position.set(home.x + (1 - out((after - 0.6) / 0.8)) * 5, 0, home.z);
    }

    /* The new colour spreads from where the striker hit */
    if (old && after > 0) {
      this.wave.visible = true;
      this.wave.material.color.set(this.acts[this.at].ground);
      this.wave.position.set(this.pull ? mid.x : this.hit.x, 0.001, this.pull ? mid.z : this.hit.z);
      const q = Math.min(1, after / 0.62);
      this.wave.scale.setScalar(0.01 + 17 * (1 - (1 - q) ** 1.7));
    }
  }

  /** Draws a name at the size it will be seen, and only again when that changes. */
  private print(i: number, plan: Plan, on: (x: number, y: number) => THREE.Vector3, dpr: number) {
    const { name } = this.rigs[i];
    const act = this.acts[i];
    const key = [plan.name.w, plan.name.h, dpr, plan.font].join();
    const c = (name.userData.canvas ??= document.createElement("canvas")) as HTMLCanvasElement;
    if (this.rigs[i].drawn !== key) {
      this.rigs[i].drawn = key;
      const g = c.getContext("2d")!;
      const face = (px: number) => `800 expanded ${px}px ${plan.font}`;
      const tight = -0.05;
      const advance = (upTo: number) => g.measureText(act.name.slice(0, upTo)).width + upTo * tight * 100;
      g.font = face(100);
      const em = (advance(act.name.length) + 4) / 100;
      const px = Math.min(plan.name.w / em, plan.name.h / 0.98);
      const q = Math.min(dpr, 3200 / (px * em));
      c.width = Math.ceil(px * em * q);
      c.height = Math.ceil(px * 0.98 * q);
      g.font = face(100);
      g.scale((px * q) / 100, (px * q) / 100);
      g.fillStyle = act.ink;
      for (let n = 0; n < act.name.length; n++) g.fillText(act.name[n], advance(n) + 1, 79);
      name.userData.size = [px * em, px * 0.98];
      name.material.map?.dispose();
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.generateMipmaps = false;
      map.minFilter = THREE.LinearFilter;
      map.anisotropy = 16;
      name.material.map = map;
      this.world.upload(map);
    }
    const [w, h] = name.userData.size as number[];
    const { x, y } = plan.name;
    const l = on(x, y + h / 2), r = on(x + w, y + h / 2);
    const top = on(x + w / 2, y), foot = on(x + w / 2, y + h);
    name.position.set((l.x + r.x) / 2, name.position.y, (top.z + foot.z) / 2);
    name.scale.set(r.x - l.x, foot.z - top.z, 1);
    name.visible = true;
    return name;
  }

  remove() {
    this.world.scene.remove(...this.all);
    for (const o of this.all) this.world.extras.splice(this.world.extras.indexOf(o), 1);
  }
}
