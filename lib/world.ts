import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { PIECE_R, POCKET_R, SIZE, STRIKER_R, type Kind } from "./physics";

export const COLOR = {
  ply: "#dda85f",
  lacquer: "#1c1311",
  queen: "#ce1c44",
  pale: "#f4dfb4",
  powder: "#edefea",
} as const;

/** One world unit is 100 mm. The board's surface is y = 0 and its centre is the origin. */
export const U = 100;
export const wx = (mm: number) => (mm - SIZE / 2) / U;
const H_PIECE = 0.085;
const H_STRIKER = 0.11;

/* ------------------------------------------------------------------ textures */

function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function plywood(ctx: CanvasRenderingContext2D, w: number, h: number, seed = 7) {
  ctx.fillStyle = COLOR.ply;
  ctx.fillRect(0, 0, w, h);
  const r = random(seed);
  const unit = Math.min(w, h) / 1000;
  for (let i = 0; i < 520; i++) {
    const y = r() * h;
    const len = (0.2 + r() * 0.8) * w;
    const x = r() * w - len / 2;
    ctx.strokeStyle = r() > 0.5 ? "rgba(120,70,20,.075)" : "rgba(255,226,170,.10)";
    ctx.lineWidth = (0.5 + r() * 2.6) * unit;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 9 * unit, x + len * 0.7, y + (r() - 0.5) * 9 * unit, x + len, y);
    ctx.stroke();
  }
}

/**
 * A drawn texture with its smaller levels made here. Asking the GPU to make them from a
 * canvas came back black on some Intel hardware.
 */
function drawn(c: HTMLCanvasElement) {
  const levels = [c];
  while (levels[levels.length - 1].width > 1 || levels[levels.length - 1].height > 1) {
    const from = levels[levels.length - 1];
    const to = document.createElement("canvas");
    to.width = Math.max(1, from.width >> 1);
    to.height = Math.max(1, from.height >> 1);
    const g = to.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(from, 0, 0, to.width, to.height);
    levels.push(to);
  }
  const t = new THREE.CanvasTexture(c);
  t.mipmaps = levels as unknown as THREE.Texture["mipmaps"];
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

function markings(px: number) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const g = c.getContext("2d")!;
  plywood(g, px, px);
  g.scale(px / SIZE, px / SIZE);
  g.strokeStyle = COLOR.lacquer;
  g.lineCap = "round";
  const line = (w: number, d: string) => {
    g.lineWidth = w;
    g.stroke(new Path2D(d));
  };
  const spot = (x: number, y: number, r: number, fill: string, stroke = false) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.lineWidth = 1.5;
      g.stroke();
    }
  };
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(370, 370);
    g.rotate((i * Math.PI) / 2);
    g.translate(-370, -370);
    line(3, "M151 101.5H589");
    line(1.5, "M151 133.3H589");
    for (const x of [151, 589]) {
      spot(x, 117.4, 15.9, COLOR.ply, true);
      spot(x, 117.4, 12, COLOR.queen);
    }
    line(1.5, "M78 78 262 262M78 78l5 16M78 78l16 5M243 281a27 27 0 1 0 38-38");
    g.restore();
  }
  g.beginPath();
  g.arc(370, 370, 85, 0, Math.PI * 2);
  g.lineWidth = 1.5;
  g.stroke();
  return drawn(c);
}

/**
 * What the lacquer reflects. This is three's RoomEnvironment put through PMREMGenerator
 * (blur 0.04) once and saved, because doing it in the page costs a second of shader
 * compiling. The six faces run left to right, with one row for each level from 64 to 8
 * pixels. The two sharper levels are left black: they are only read by materials with a
 * roughness under 0.23, and there are none. Channels are on a log scale; `decode` undoes it.
 */
export async function reflections() {
  const img = new Image();
  img.src = "/reflections.webp";
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const decode = Uint16Array.from({ length: 256 }, (_, b) => THREE.DataUtils.toHalfFloat((2 ** ((b / 255) * 12) - 1) / 64));
  const black = [256, 128].map((n) => ({ width: n, height: n, data: new Uint16Array(n * n * 4) }));
  const faces = Array.from({ length: 6 }, (_, face) => {
    let y = 0;
    const levels = [64, 32, 16, 8].map((n) => {
      const data = Uint16Array.from(g.getImageData(face * n, y, n, n).data, (b) => decode[b]);
      y += n;
      return { width: n, height: n, data };
    });
    return { width: 256, height: 256, format: THREE.RGBAFormat, mipmaps: [...black, ...levels] };
  });
  const t = new THREE.CompressedCubeTexture(
    faces as unknown as THREE.CompressedTexture[],
    THREE.RGBAFormat as unknown as THREE.CompressedPixelFormat,
    THREE.HalfFloatType,
  );
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  (t as THREE.Texture & { isPMREMTexture: boolean }).isPMREMTexture = true;
  t.needsUpdate = true;
  return t;
}

/* -------------------------------------------------------------------- pieces */

/** A turned piece: bevelled rim, two grooves and a slightly dished centre. */
function turned(r: number, h: number, base: string, groove: string, heart?: string) {
  const bands: [number, number, string][] = [
    [0, 0, base], [r - 0.014, 0, base], [r, 0.014, base], [r, h - 0.018, base], [r - 0.005, h - 0.006, base], [r - 0.018, h, base],
    [r * 0.815, h, base], [r * 0.81, h, groove], [r * 0.785, h - 0.007, groove], [r * 0.76, h, groove], [r * 0.755, h, base],
    [r * 0.525, h, base], [r * 0.52, h, groove], [r * 0.495, h - 0.007, groove], [r * 0.47, h, groove], [r * 0.465, h, base],
    [r * 0.43, h, base], [r * 0.425, h, groove], [r * 0.39, h - 0.005, groove], [r * 0.385, h - 0.005, base],
    [r * 0.21, h - 0.006, base], [r * 0.205, h - 0.006, heart ?? base], [0, h - 0.006, heart ?? base],
  ];
  const seg = 64;
  const geo = new THREE.LatheGeometry(bands.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const col = new Float32Array((seg + 1) * bands.length * 3);
  const c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    bands.forEach(([, , hex], j) => {
      c.set(hex).toArray(col, (i * bands.length + j) * 3);
    });
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

/* ------------------------------------------------------------------- devices */

function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** A phone or tablet lying flat on the board. `aspect` is height over width of the screen. */
export function slab(w: number, aspect: number, radius: number, body: THREE.Material) {
  const rim = w > 1.2 ? 0.07 : 0.035;
  const h = w * aspect;
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.ExtrudeGeometry(rounded(w + rim * 2, h + rim * 2, radius + rim), {
      depth: 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 10,
    }),
    body,
  );
  shell.rotation.x = -Math.PI / 2;
  shell.castShadow = true;
  const geo = new THREE.ShapeGeometry(rounded(w, h, radius), 10);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  // A one-pixel texture stands in until the screenshot arrives, so the shader never changes.
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.colorSpace = THREE.SRGBColorSpace;
  blank.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ color: "#2a211e", map: blank, toneMapped: false });
  const screen = new THREE.Mesh(geo, mat);
  screen.rotation.x = -Math.PI / 2;
  screen.position.y = 0.086;
  g.add(shell, screen);
  return { group: g, mat };
}

/** Device bodies: dark on a dark-lettered table would vanish into the letters, so those are aluminium. */
const bodies = new Map<boolean, THREE.MeshStandardMaterial>();
export function phoneMaterial(dark: boolean) {
  if (!bodies.has(dark)) bodies.set(dark, new THREE.MeshStandardMaterial(dark ? { color: "#191312", roughness: 0.3 } : { color: "#d9d4cb", roughness: 0.32, metalness: 0.25 }));
  return bodies.get(dark)!;
}

/* --------------------------------------------------------------------- world */

export type World = ReturnType<typeof createWorld>;

export function createWorld(renderer: THREE.WebGLRenderer, onAsset: () => void) {
  const scene = new THREE.Scene();
  scene.environmentIntensity = 0.17;

  const sun = new THREE.DirectionalLight("#fff6e8", 2.3);
  sun.position.set(-4.5, 9, -3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  const cam = sun.shadow.camera;
  cam.near = 2;
  cam.far = 20;
  scene.add(sun, sun.target);
  /** Tightens the shadow map around what a view shows. */
  const lightOn = (x: number, z: number, reach: number) => {
    sun.target.position.set(x, 0, z);
    sun.position.set(x - 4.5, 9, z - 3.4);
    cam.left = cam.bottom = -reach;
    cam.right = cam.top = reach;
    cam.updateProjectionMatrix();
    sun.target.updateMatrixWorld();
  };

  /** For things standing up and facing the viewer. */
  const lightFront = () => {
    sun.target.position.set(0, 0, 0);
    sun.position.set(-4, 7, 8);
    sun.target.updateMatrixWorld();
  };

  const lacquer = new THREE.MeshStandardMaterial({ color: "#221714", roughness: 0.5 });
  const matte = new THREE.MeshStandardMaterial({ color: "#0b0706", roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0 });

  /* Board */
  const big = renderer.capabilities.maxTextureSize >= 8192 && Math.min(innerWidth, innerHeight) > 600;
  const board = new THREE.Group();
  const half = SIZE / 2 / U;
  const top = new THREE.Shape();
  top.moveTo(-half, -half).lineTo(half, -half).lineTo(half, half).lineTo(-half, half).closePath();
  const pr = POCKET_R / U;
  const pc = half - 0.23;
  for (const [x, y] of [[-pc, -pc], [pc, -pc], [pc, pc], [-pc, pc]]) {
    const hole = new THREE.Path();
    hole.absarc(x, y, pr, 0, Math.PI * 2, true);
    top.holes.push(hole);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 0.9, 0.7, 40, 1, true), matte);
    well.position.set(x, -0.351, y);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(pr, 32), matte);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x, -0.69, y);
    board.add(well, floor);
  }
  const topGeo = new THREE.ShapeGeometry(top, 40);
  {
    const p = topGeo.attributes.position;
    const uv = topGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (half * 2) + 0.5, p.getY(i) / (half * 2) + 0.5);
  }
  const surface = new THREE.Mesh(
    topGeo,
    new THREE.MeshStandardMaterial({ map: markings(big ? 4096 : 2048), roughness: 0.62, envMapIntensity: 0.55 }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.receiveShadow = true;
  board.add(surface);
  const fw = 0.56;
  const fh = 0.62;
  for (let i = 0; i < 4; i++) {
    const long = i % 2 === 0;
    const bar = new THREE.Mesh(
      new RoundedBoxGeometry(long ? half * 2 + fw * 2 : fw, fh, long ? fw : half * 2 + 0.02, 5, 0.07),
      lacquer,
    );
    const off = half + fw / 2;
    bar.position.set(long ? 0 : i === 1 ? off : -off, 0.2 - fh / 2, long ? (i === 0 ? -off : off) : 0);
    bar.castShadow = bar.receiveShadow = true;
    board.add(bar);
  }
  scene.add(board);

  /* Light in the pockets, for the hero: each one is a kind of work, in its project's colour */
  const lights = new THREE.Group();
  const pockets = [[-pc, -pc], [pc, -pc], [pc, pc], [-pc, pc]].map(([x, z]) => {
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(pr * 0.97, 40), mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x, -0.09, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(pr, pr + 0.05, 56), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.004, z);
    lights.add(floor, ring);
    return { x, z, mat, floor, ring };
  });
  scene.add(lights);

  /* Powder swept by moving pieces */
  const dustCanvas = document.createElement("canvas");
  dustCanvas.width = dustCanvas.height = 1024;
  const dustCtx = dustCanvas.getContext("2d", { willReadFrequently: true })!;
  const dustTex = new THREE.CanvasTexture(dustCanvas);
  dustTex.colorSpace = THREE.SRGBColorSpace;
  dustTex.generateMipmaps = false;
  dustTex.minFilter = THREE.LinearFilter;
  const dust = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2, half * 2),
    new THREE.MeshBasicMaterial({ map: dustTex, transparent: true, depthWrite: false }),
  );
  dust.rotation.x = -Math.PI / 2;
  dust.position.y = 0.003;
  dust.renderOrder = 1;
  scene.add(dust);

  /* Pieces */
  const r = PIECE_R / U;
  const geos: Record<Kind, THREE.BufferGeometry> = {
    white: turned(r, H_PIECE, "#f6e3ba", "#c08d4a"),
    black: turned(r, H_PIECE, "#2b1e1a", "#8a6b58"),
    queen: turned(r, H_PIECE, COLOR.queen, "#ff9fb0"),
    striker: turned(STRIKER_R / U, H_STRIKER, "#f7f4ec", COLOR.lacquer, COLOR.queen),
  };
  const pieceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const make = (k: Kind) => {
    const m = new THREE.Mesh(geos[k], pieceMat);
    m.castShadow = m.receiveShadow = true;
    m.userData.kind = k;
    scene.add(m);
    return m;
  };
  /** Same order as pack(): queen first, then the rings, then the striker last. */
  const men: THREE.Mesh[] = [make("queen")];
  for (let i = 0; i < 6; i++) {
    const near: Kind = i % 2 ? "black" : "white";
    men.push(make(near), make(near), make(i % 2 ? "white" : "black"));
  }
  const striker = make("striker");
  const queen = men[0];
  const cover = make("white");

  /* The wordmark laid out in pieces on the footer itself, which only shows their shadows */
  const letters = new THREE.InstancedMesh(geos.white, pieceMat, 120);
  letters.castShadow = letters.receiveShadow = true;
  letters.frustumCulled = false;
  scene.add(letters);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.62 }));
  shade.rotation.x = -Math.PI / 2;
  shade.receiveShadow = true;
  scene.add(shade);
  const lane = new THREE.Group();
  scene.add(lane);
  /** The two lines the striker slides between, in world units. */
  const buildLane = (reach: number, z: number) => {
    for (const o of lane.children) (o as THREE.Mesh).geometry.dispose();
    lane.clear();
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, dz: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.002, z + dz);
      lane.add(m);
    };
    const end = 0.159;
    for (const side of [-1, 1]) {
      put(new THREE.PlaneGeometry(reach * 2, 0.014), laneMat, 0, side * end);
      put(new THREE.RingGeometry(end - 0.007, end + 0.007, 48, 1, (side * -Math.PI) / 2, Math.PI), laneMat, side * reach, 0);
      put(new THREE.CircleGeometry(0.1, 40), laneEnd, side * reach, 0);
    }
  };
  const laneMat = new THREE.MeshBasicMaterial({ color: "#7d6249" });
  const laneEnd = new THREE.MeshBasicMaterial({ color: COLOR.queen });

  /* A plain red ground for the queen's promise */
  const red = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: "#c91a42", roughness: 0.9, envMapIntensity: 0.35 }),
  );
  red.rotation.x = -Math.PI / 2;
  red.receiveShadow = true;
  scene.add(red);
  const ringMat = new THREE.MeshBasicMaterial({ color: COLOR.pale });
  const rings = new THREE.Group();
  for (const [a, b] of [[0.283, 0.2855], [0.263, 0.2655]]) {
    const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 128), ringMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.002;
    rings.add(m);
  }
  scene.add(rings);

  /* Lines drawn on the board: aim, path, power */
  const ink = new THREE.MeshBasicMaterial({ color: COLOR.lacquer });
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.019, 12), ink, 160);
  dots.frustumCulled = false;
  const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const tmp = new THREE.Matrix4();
  scene.add(dots);
  /** Dotted line between two points in world units. Returns the next free dot. */
  const dotted = (x0: number, y0: number, x1: number, y1: number, gap = 0.095, from = 0) => {
    const len = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2);
    const n = Math.max(0, Math.min(160 - from, Math.floor(len / gap)));
    for (let i = 0; i < n; i++) {
      const p = (i * gap) / (len || 1);
      tmp.copy(flat).setPosition(x0 + (x1 - x0) * p, 0.006, y0 + (y1 - y0) * p);
      dots.setMatrixAt(from + i, tmp);
    }
    dots.instanceMatrix.needsUpdate = true;
    return from + n;
  };
  const strip = (mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.rotation.order = "YXZ";
    scene.add(m);
    return m;
  };
  const pull = strip(ink);
  const next = strip(ink);
  /** Lays a strip between two points given in world units. */
  const lay = (m: THREE.Mesh, x0: number, z0: number, x1: number, z1: number, w: number) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.sqrt(dx * dx + dz * dz);
    m.position.set((x0 + x1) / 2, 0.005, (z0 + z1) / 2);
    m.rotation.set(-Math.PI / 2, -Math.atan2(dz, dx), 0);
    m.scale.set(Math.max(len, 1e-4), w, 1);
  };
  const ghost = new THREE.Mesh(new THREE.RingGeometry(STRIKER_R / U - 0.008, STRIKER_R / U + 0.008, 48), ink);
  ghost.rotation.x = -Math.PI / 2;
  ghost.position.y = 0.005;
  scene.add(ghost);
  const power = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: COLOR.queen, side: THREE.DoubleSide }));
  power.rotation.x = -Math.PI / 2;
  power.position.y = 0.007;
  power.userData.at = -1;
  scene.add(power);
  const setPower = (p: number) => {
    const q = Math.round(p * 60);
    if (power.userData.at === q) return;
    power.userData.at = q;
    power.geometry.dispose();
    power.geometry = new THREE.RingGeometry(0.262, 0.305, 60, 1, Math.PI / 2, -Math.max(0.02, q / 60) * Math.PI * 2);
  };

  /* Products */
  const loader = new THREE.TextureLoader();
  const show = (mat: THREE.MeshBasicMaterial, src: string, crop = false) =>
    loader.load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16;
      if (crop) {
        // The recordings these come from have a scrollbar down the edge.
        t.repeat.set(0.955, 0.975);
        t.offset.set(0.006, 0.013);
      }
      renderer.initTexture(t);
      mat.map = t;
      mat.color.set("#ffffff");
      onAsset();
    });
  let loaded = false;
  const phoneBody = new THREE.MeshStandardMaterial({ color: "#191312", roughness: 0.3 });
  const medio = slab(0.92, 935 / 490, 0.09, phoneBody);
  const menu = slab(0.92, 836 / 387, 0.09, phoneBody);
  const counter = slab(2.7, 900 / 1600, 0.05, phoneBody);
  const tutor = slab(3.0, 789 / 1600, 0.05, phoneBody);
  const devices = { medio, menu, counter, tutor };
  for (const d of Object.values(devices)) scene.add(d.group);
  const loadDevices = () => {
    if (loaded) return;
    loaded = true;
    show(medio.mat, "/work/medio-3.webp");
    show(menu.mat, "/work/cafe-1.webp");
    show(counter.mat, "/work/cafe-5.webp");
    show(tutor.mat, "/work/boost-1.webp");
  };

  const extras: THREE.Object3D[] = [
    board, lights, dust, letters, shade, lane, red, rings, dots, pull, next, ghost, power, cover, striker, ...men,
    ...Object.values(devices).map((d) => d.group),
  ];
  /** Every view starts from an empty stage and shows only what it needs. */
  const clear = () => {
    for (const o of extras) o.visible = false;
    for (const m of [...men, striker, cover]) {
      m.scale.setScalar(1);
      m.rotation.set(0, 0, 0);
    }
    board.rotation.y = 0;
    ink.color.set(COLOR.lacquer);
    lightOn(0, 0, 5.4);
  };

  return {
    scene, board, lights, pockets, dust, dustCtx, dustTex, men, queen, striker, cover, letters, geos, shade, lane, buildLane, ink, red, rings,
    dots, dotted, pull, next, lay, ghost, power, setPower, devices, loadDevices, clear, lightOn, lightFront, extras, showImage: show,
    compile: () => renderer.compileAsync(scene, new THREE.PerspectiveCamera()),
    upload: (t: THREE.Texture) => renderer.initTexture(t),
    /** Draws a few objects very small where nobody sees them: drivers put off much of their work until something is first drawn. */
    rehearse: (objects: THREE.Object3D[]) => {
      clear();
      for (const o of objects) o.visible = true;
      const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
      cam.position.set(0, 22, 0.01);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      renderer.setViewport(0, 0, 16, 16);
      renderer.setScissor(0, 0, 16, 16);
      renderer.setScissorTest(true);
      renderer.render(scene, cam);
      clear();
    },
  };
}
