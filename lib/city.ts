/** A made-up street network and the search that finds the fairest place between two people. */
export const KINDS = ["Café", "Restaurant", "Park", "Quick bite"] as const;
export type Kind = (typeof KINDS)[number];
export type Area = { x: number; y: number; w: number; h: number };
export type City = {
  x: number[];
  y: number[];
  links: { to: number; cost: number }[][];
  edges: { a: number; b: number; main: boolean }[];
  places: { node: number; kind: Kind }[];
  area: Area;
};

function random(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Streets on a bent grid, with faster main roads and a river that only a few bridges cross. */
export function buildCity(w: number, h: number, gap: number, area: Area): City {
  const r = random(4211);
  const cols = Math.ceil(w / gap) + 4;
  const rows = Math.ceil(h / gap) + 4;
  const x: number[] = [];
  const y: number[] = [];
  const wet: boolean[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const px = (i - 1.5 + Math.sin(j * 0.21 + 1.1) * 1.3 + Math.sin(i * 0.19 + j * 0.13) * 0.9 + (r() - 0.5) * 0.5) * gap;
      const py = (j - 1.5 + Math.sin(i * 0.17 + 0.4) * 1.4 + Math.sin(j * 0.23 - i * 0.07) * 0.7 + (r() - 0.5) * 0.5) * gap;
      const river = area.x + area.w * (0.52 + 0.13 * Math.sin((py / h) * 4.4 + 0.5));
      x.push(px);
      y.push(py);
      wet.push(Math.abs(px - river) < gap * 0.95);
    }
  }
  const links: City["links"] = x.map(() => []);
  const edges: City["edges"] = [];
  const join = (a: number, b: number, main: boolean) => {
    const cost = Math.hypot(x[a] - x[b], y[a] - y[b]) / gap / (main ? 1.8 : 1);
    links[a].push({ to: b, cost });
    links[b].push({ to: a, cost });
    edges.push({ a, b, main });
  };
  for (let j = 0; j < rows; j++) {
    let last = -1;
    for (let i = 0; i < cols; i++) {
      const n = j * cols + i;
      if (wet[n]) continue;
      const main = j % 5 === 2;
      const bridge = last >= 0 && last !== n - 1;
      if (last >= 0 && (bridge ? main : main || r() > 0.17)) join(last, n, main);
      last = n;
      if (j > 0 && !wet[n - cols]) {
        const tall = i % 6 === 1;
        if (tall || r() > 0.17) join(n, n - cols, tall);
        if (i > 0 && !wet[n - cols - 1] && r() < 0.07) join(n, n - cols - 1, false);
      }
    }
  }
  // Keep only the largest connected part of town, so everywhere can be reached.
  const part = new Int32Array(x.length).fill(-1);
  const sizes: number[] = [];
  for (let s = 0; s < x.length; s++) {
    if (part[s] >= 0) continue;
    const todo = [s];
    part[s] = sizes.length;
    let n = 0;
    while (todo.length) {
      const a = todo.pop()!;
      n++;
      for (const { to } of links[a]) if (part[to] < 0) todo.push(((part[to] = sizes.length), to));
    }
    sizes.push(n);
  }
  const town = sizes.indexOf(Math.max(...sizes));
  links.forEach((_, n) => part[n] !== town && (links[n] = []));

  const places: City["places"] = [];
  for (let tries = 0; tries < 4000 && places.length < 16; tries++) {
    const n = Math.floor(r() * x.length);
    const inside = x[n] > area.x && x[n] < area.x + area.w && y[n] > area.y && y[n] < area.y + area.h;
    if (inside && !wet[n] && links[n].length > 2 && places.every((p) => Math.hypot(x[p.node] - x[n], y[p.node] - y[n]) > gap * 2.6))
      places.push({ node: n, kind: KINDS[places.length % KINDS.length] });
  }
  return { x, y, links, edges: edges.filter((e) => part[e.a] === town), places, area };
}

export function nearest(c: City, px: number, py: number) {
  let best = 0;
  let d = Infinity;
  for (let i = 0; i < c.x.length; i++) {
    if (c.links[i].length < 2) continue;
    const q = (c.x[i] - px) ** 2 + (c.y[i] - py) ** 2;
    if (q < d) [d, best] = [q, i];
  }
  return best;
}

export type Trip = { time: Float64Array; from: Int32Array };

/** Dijkstra's shortest paths from one corner to every other, in minutes. */
export function travel(c: City, start: number): Trip {
  const time = new Float64Array(c.x.length).fill(Infinity);
  const from = new Int32Array(c.x.length).fill(-1);
  const heap: [number, number][] = [[0, start]];
  time[start] = 0;
  while (heap.length) {
    const [t, n] = heap[0];
    const end = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let k = i * 2 + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
        if (heap[k][0] >= end[0]) break;
        heap[i] = heap[k];
        i = k;
      }
      heap[i] = end;
    }
    if (t > time[n]) continue;
    for (const { to, cost } of c.links[n]) {
      const next = t + cost * 1.7;
      if (next >= time[to]) continue;
      time[to] = next;
      from[to] = n;
      let i = heap.length;
      heap.push([next, to]);
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (heap[up][0] <= next) break;
        heap[i] = heap[up];
        i = up;
      }
      heap[i] = [next, to];
    }
  }
  return { time, from };
}

/** The place where the longer journey is short and the two are close to equal. */
export function fairest(c: City, a: Trip, b: Trip, kind: Kind | null) {
  let best = -1;
  let low = Infinity;
  c.places.forEach((p, i) => {
    if (kind && p.kind !== kind) return;
    const [s, t] = [a.time[p.node], b.time[p.node]];
    const score = Math.max(s, t) + 0.9 * Math.abs(s - t);
    if (score < low) [low, best] = [score, i];
  });
  return best;
}

export function route(t: Trip, to: number) {
  const out = [to];
  while (t.from[out[out.length - 1]] >= 0) out.push(t.from[out[out.length - 1]]);
  return out.reverse();
}
