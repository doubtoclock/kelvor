import * as THREE from "three";
import { click } from "./sound";
import type { World } from "./world";

/**
 * The team as four carrom pieces standing on edge: a black, a queen, a white and a
 * striker, each with a photo set into its face. They roll in from the left, knock into
 * one another and settle upright. Any of them can be spun.
 */
export type Face = { src: string; crop: [x: number, y: number, size: number] };
/** Where a piece stands, in pixels of the canvas: its centre and radius. */
export type Seat = { x: number; y: number; r: number };

const KINDS: [body: string, groove: string][] = [["#2b1e1a", "#a5826c"], ["#ce1c44", "#ffb3c0"], ["#f6e3ba", "#b57f3c"], ["#fbf9f3", "#1c1311"]];
const THICK = 0.2; // of the radius
const ROLL = 1.25; // seconds
const FOV = 16;
const TURN = Math.PI * 2;

type Coin = {
  g: THREE.Group; shade: THREE.Mesh; mat: THREE.MeshBasicMaterial;
  /** Turn about the upright axis: where it is, and the move under way. */
  a: number; from: number; to: number; t: number; held: boolean;
};

/** Both sides are turned: a flat bed for the photo in front, rings behind. */
function medal([body, groove]: [string, string]) {
  const h = THICK / 2;
  const bands: [number, number, string][] = [
    [0, -h, body], [0.2, -h, body], [0.21, -h, groove], [0.25, -h + 0.02, groove], [0.29, -h, groove], [0.3, -h, body],
    [0.7, -h, body], [0.705, -h, groove], [0.735, -h + 0.02, groove], [0.765, -h, groove], [0.77, -h, body],
    [0.965, -h, body], [0.99, -h + 0.012, body], [1, -h + 0.04, body],
    [1, h - 0.04, body], [0.99, h - 0.012, body], [0.965, h, body],
    [0.925, h, body], [0.92, h, groove], [0.905, h - 0.014, groove], [0.89, h, groove], [0.885, h, body],
    [0.84, h, body], [0.825, h - 0.01, body], [0.82, h - 0.035, groove], [0.8, h - 0.036, groove], [0, h - 0.036, groove],
  ];
  const seg = 128;
  const geo = new THREE.LatheGeometry(bands.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const col = new Float32Array((seg + 1) * bands.length * 3);
  const c = new THREE.Color();
  for (let i = 0; i <= seg; i++) bands.forEach(([, , hex], j) => c.set(hex).toArray(col, (i * bands.length + j) * 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.rotateX(Math.PI / 2); // facing the viewer
  return geo;
}

/** The round part of a photo, as a square picture. Rejects if the file never arrives. */
async function portrait({ src, crop: [x, y, size] }: Face, again = true): Promise<THREE.Texture> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch (e) {
    if (again) return portrait({ src, crop: [x, y, size] }, false);
    throw e;
  }
  const side = size * img.naturalWidth;
  const c = document.createElement("canvas");
  c.width = c.height = 640;
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, x * img.naturalWidth - side / 2, y * img.naturalHeight - side / 2, side, side, 0, 0, 640, 640);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function softShadow() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, "rgba(28,19,17,.62)");
  f.addColorStop(0.45, "rgba(28,19,17,.26)");
  f.addColorStop(1, "rgba(28,19,17,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

export class Coins {
  /** Seconds since they began to roll in. */
  private t = 99;
  private last = 0;
  private going = false;
  private coins: Coin[];
  private all: THREE.Object3D[];
  /** Settles once all the photos are in. Rejects if one cannot be had. */
  readonly ready: Promise<unknown>;
  private ray = new THREE.Vector3();

  constructor(private world: World, faces: Face[], private calm: boolean) {
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });
    const dark = new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false, toneMapped: false });
    this.coins = faces.map((_, i) => {
      const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.805, 96), mat);
      face.position.z = THICK / 2 - 0.02;
      const g = new THREE.Group();
      g.rotation.order = "YXZ"; // rolls first, then turns about the upright axis
      g.add(new THREE.Mesh(medal(KINDS[i % KINDS.length]), wood), face);
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dark);
      shade.renderOrder = -1;
      return { g, shade, mat, a: 0, from: 0, to: 0, t: 1, held: false };
    });
    this.all = this.coins.flatMap((c) => [c.g, c.shade]);
    world.scene.add(...this.all);
    world.extras.push(...this.all);
    for (const o of this.all) o.visible = false;
    this.ready = Promise.all(faces.map((f) => portrait(f))).then((photos) => {
      photos.forEach((t, i) => {
        world.upload(t);
        this.coins[i].mat.map = t;
        this.coins[i].mat.needsUpdate = true;
      });
      return world.compile().catch(() => {});
    });
  }

  /** Out of sight until arrive() is called. */
  hide() {
    if (!this.calm) this.t = -1;
  }
  arrive() {
    if (this.t < 0) this.t = 0;
  }

  /** Spins a piece once, or keeps the turn it was given by hand. */
  spin(i: number, turns = 1) {
    const c = this.coins[i];
    if (this.calm || c.held || c.t < 0.6 || this.t < ROLL) return;
    this.release(i, turns);
  }
  turn(i: number, by: number) {
    const c = this.coins[i];
    if (this.calm) return;
    c.held = true;
    c.a += by;
  }
  release(i: number, turns = 0) {
    const c = this.coins[i];
    c.held = false;
    c.from = c.a;
    c.to = (Math.round(c.a / TURN) + turns) * TURN;
    c.t = 0;
  }

  tick(dt: number, now: number) {
    const real = this.going ? Math.min(0.4, Math.max(dt, (now - this.last) / 1000)) : dt;
    this.last = now;
    let busy = false;
    const n = this.coins.length;
    const end = ROLL + n * 0.16 + 1.6;
    if (this.t >= 0 && this.t < end) {
      const was = this.t;
      this.t += real;
      busy = true;
      for (let i = 0; i < n - 1; i++) {
        const hit = this.landed(i);
        if (was < hit && this.t >= hit) click("piece", 900);
      }
    }
    for (const c of this.coins) {
      if (c.held) busy = true;
      else if (c.t < 1) {
        c.t = Math.min(1, c.t + real / 1.35);
        c.a = c.from + (c.to - c.from) * (1 - (1 - c.t) ** 4);
        if (c.t === 1) c.a = 0;
        busy = true;
      }
    }
    this.going = busy;
    return busy;
  }
  /** The last seat fills first, so each new arrival bumps the one before. */
  private landed(i: number) {
    return ROLL * 0.86 + (this.coins.length - 1 - i) * 0.16;
  }

  pose(camera: THREE.PerspectiveCamera, size: { w: number; h: number }, seats: Seat[]) {
    const unit = size.w / 12;
    const dist = size.h / (2 * unit * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    this.world.lightFront();
    const n = this.coins.length;
    this.coins.forEach((c, i) => {
      const s = seats[i];
      if (!s || this.t < 0) return;
      this.ray.set((s.x / size.w) * 2 - 1, 1 - (s.y / size.h) * 2, 0.5).unproject(camera).sub(camera.position);
      const at = this.ray.multiplyScalar(-dist / this.ray.z).add(camera.position);
      const r = s.r / unit;
      const p = Math.min(1, Math.max(0, (this.t - (n - 1 - i) * 0.16) / ROLL));
      let off = -((1 - p) ** 3) * (s.x + s.r * 1.6) / unit;
      // A knock from the next one along sets it rocking.
      const near = i > 0 && Math.abs(seats[i - 1].y - s.y) < s.r;
      const since = this.t - (near ? this.landed(i - 1) : this.landed(i) + 0.08);
      if (since > 0 && since < 3) off += 0.15 * r * Math.sin(since * 8) * Math.exp(-since * 2.7) * (near ? 1 : -0.6);
      c.g.visible = c.shade.visible = true;
      c.g.scale.setScalar(r);
      c.g.position.set(at.x + off, at.y, 0);
      c.g.rotation.set(0, c.a, -off / r);
      const w = Math.abs(Math.cos(c.a)) + THICK * 1.2 * Math.abs(Math.sin(c.a));
      c.shade.position.set(at.x + off, at.y - r * 0.995, -r * 0.4);
      c.shade.scale.set(r * (0.32 + 0.72 * w), r * 0.13, 1);
    });
  }

  remove() {
    this.world.scene.remove(...this.all);
    for (const o of this.all) this.world.extras.splice(this.world.extras.indexOf(o), 1);
  }
}
