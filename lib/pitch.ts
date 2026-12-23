import * as THREE from "three";
import { PIECE_R, STRIKER_R } from "./physics";
import { click } from "./sound";
import { U, type World } from "./world";

/**
 * The shot beside the contact form: a striker, three pieces in line and a pocket. A piece
 * slides in for each answer given. shoot() sends them all down the pocket.
 */
export type Spot = { x: number; y: number; r: number };
/** In pixels of the canvas. `seats` run from the striker towards the pocket. */
export type Marks = { tee: Spot; hole: Spot; seats: Spot[] };

const TILT = 0.3;
const FOV = 20;
const HIT = [0.2, 0.28, 0.36]; // when each piece is struck, in seconds
const IN = [1.12, 0.88, 0.62]; // when each reaches the pocket
const END = 1.45;
const out3 = (t: number) => 1 - (1 - t) ** 3;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

export class Pitch {
  private floor = new THREE.Group();
  /** Per piece: 0 is off the table, 1 is on its mark. */
  private on = [0, 0, 0];
  private want = [false, false, false];
  /** Seconds into the shot, or -1. */
  private t = -1;
  private sunk = false;
  /** The striker coming back to its place, 0 to 1. */
  private back = 1;
  private last = 0;
  private going = false;
  private done: (() => void) | null = null;
  private men: THREE.Mesh[];
  private ray = new THREE.Vector3();

  constructor(private world: World, private calm: boolean) {
    this.men = [world.cover, world.queen, world.men.find((m) => m.userData.kind === "black")!];
    // An unseen floor with a hole in it: it takes shadows and hides whatever is below.
    // Many small rings, because shadows break up on long thin triangles.
    const flat = new THREE.RingGeometry(1, 40, 96, 60);
    const mask = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ colorWrite: false }));
    mask.renderOrder = -3;
    mask.position.z = -0.012;
    const shade = new THREE.Mesh(flat, new THREE.ShadowMaterial({ color: "#3a1d08", opacity: 0.42, depthWrite: false }));
    shade.receiveShadow = true;
    shade.position.z = 0.002;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1.5, 96, 1, true),
      new THREE.MeshBasicMaterial({ color: "#120a08", side: THREE.BackSide, toneMapped: false }),
    );
    wall.rotation.x = Math.PI / 2;
    wall.position.z = -0.75;
    const base = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: "#7d0c25", toneMapped: false }));
    base.position.z = -1.5;
    const rim = new THREE.Mesh(new THREE.RingGeometry(1, 1.09, 128), new THREE.MeshBasicMaterial({ color: "#1c1311", toneMapped: false }));
    rim.position.z = 0.004;
    this.floor.add(mask, shade, wall, base, rim);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.visible = false;
    world.scene.add(this.floor);
    world.extras.push(this.floor);
  }

  /** Puts a piece on its mark, or takes it away. */
  fill(i: number, yes: boolean) {
    this.want[i] = yes;
    if (this.calm) this.on[i] = yes ? 1 : 0;
  }
  /** Fires. Settles when the last piece has dropped. */
  shoot() {
    if (this.t >= 0) return Promise.resolve();
    this.t = this.calm ? END : 0;
    return new Promise<void>((r) => (this.done = r));
  }
  /** The table after a shot: empty, or with the pieces coming back if it did not count. */
  settle(counted: boolean) {
    this.t = -1;
    this.sunk = false;
    this.on = this.on.map((_, i) => (this.calm && !counted && this.want[i] ? 1 : 0));
    if (counted) this.want = [false, false, false];
    this.back = this.calm ? 1 : 0;
  }

  tick(dt: number, now: number) {
    const real = this.going ? Math.min(0.4, Math.max(dt, (now - this.last) / 1000)) : dt;
    this.last = now;
    let busy = false;
    if (this.t >= 0 && !this.sunk) {
      const was = this.t;
      this.t += real;
      for (const h of HIT) if (was < h && this.t >= h) click("piece", 1400);
      for (const h of IN) if (was < h && this.t >= h) click("pocket", 500);
      busy = true;
      if (this.t >= END) {
        this.sunk = true;
        this.done?.();
        this.done = null;
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const to = this.want[i] ? 1 : 0;
        if (this.on[i] === to) continue;
        const step = real / 0.75;
        this.on[i] = to ? Math.min(1, this.on[i] + step) : Math.max(0, this.on[i] - step * 1.4);
        busy = true;
      }
      if (this.t < 0 && this.back < 1) {
        this.back = Math.min(1, this.back + real / 0.8);
        busy = true;
      }
    }
    this.going = busy;
    return busy;
  }

  pose(camera: THREE.PerspectiveCamera, size: { w: number; h: number }, m: Marks) {
    const dist = size.h / (2 * U * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    camera.position.set(0, Math.cos(TILT) * dist, Math.sin(TILT) * dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    this.world.lightOn(0, 0, Math.max(size.w, size.h) / U / 1.7);
    /** A spot on screen as a place on the table, with its radius there. */
    const at = (s: Spot) => {
      this.ray.set((s.x / size.w) * 2 - 1, 1 - (s.y / size.h) * 2, 0.5).unproject(camera).sub(camera.position);
      const k = -camera.position.y / this.ray.y;
      const p = this.ray.multiplyScalar(k).add(camera.position).clone();
      const depth = -p.clone().applyMatrix4(camera.matrixWorldInverse).z;
      return { p, r: (s.r / U) * (depth / dist) };
    };
    const tee = at(m.tee);
    const hole = at(m.hole);
    this.floor.visible = true;
    this.floor.position.copy(hole.p);
    this.floor.scale.setScalar(hole.r);

    const line = hole.p.clone().sub(tee.p);
    const len = line.length();
    const { t } = this;
    const right = size.w / U;
    // From the pocket end back, so that nobody overtakes: each stays a width behind the next.
    let ahead = Infinity;
    for (let i = 2; i >= 0; i--) {
      const mesh = this.men[i];
      const seat = at(m.seats[i]);
      mesh.scale.setScalar(seat.r / (PIECE_R / U));
      mesh.position.copy(seat.p);
      mesh.visible = this.on[i] > 0;
      if (t < 0) {
        mesh.position.x += (1 - out3(this.on[i])) * right;
        continue;
      }
      const start = seat.p.distanceTo(tee.p);
      const run = clamp((t - HIT[i]) / (IN[i] - HIT[i]));
      const gone = Math.min(start + (len - start) * run, Math.max(start, ahead));
      mesh.position.copy(tee.p).addScaledVector(line, gone / len);
      const fell = t - IN[i];
      if (fell > 0) mesh.position.y = -14 * fell * fell;
      if (fell > 0.32) mesh.visible = false;
      ahead = fell > 0.08 ? Infinity : gone - seat.r * 2.02;
    }

    const s = tee.r / (STRIKER_R / U);
    const { striker } = this.world;
    striker.visible = true;
    striker.scale.setScalar(s);
    striker.position.copy(tee.p);
    if (t >= 0) {
      // Stops where it met the first piece, then drifts on a little.
      const first = at(m.seats[0]);
      const meet = Math.max(0, first.p.distanceTo(tee.p) - first.r - tee.r) / len;
      const gone = t < HIT[0] ? (t / HIT[0]) * meet : meet + 0.09 * out3(clamp((t - HIT[0]) / 0.7));
      striker.position.addScaledVector(line, gone);
    } else if (this.back < 1) striker.position.x -= (1 - out3(this.back)) * right;

    // Loaded: a dotted line shows where they will go.
    if (t < 0 && this.on.every((v) => v === 1)) {
      const d = line.clone().normalize();
      const a = tee.p.clone().addScaledVector(d, tee.r * 1.35);
      const b = hole.p.clone().addScaledVector(d, -hole.r * 1.25);
      this.world.dots.count = this.world.dotted(a.x, a.z, b.x, b.z, 0.13, 0);
      this.world.dots.visible = true;
    }
  }

  remove() {
    this.world.scene.remove(this.floor);
    this.world.extras.splice(this.world.extras.indexOf(this.floor), 1);
  }
}
