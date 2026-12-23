"use client";
import { useEffect, useRef, useState } from "react";
import { KINDS, buildCity, fairest, nearest, route, travel, type City, type Kind, type Trip } from "@/lib/city";

type Found = { kind: string; a: number; b: number };
const INK = ["255,255,255", "240,190,60"];

/**
 * A small working Medio. Every street is coloured by who gets there first, white for
 * you and yellow for your friend, and the routes run to the fairest place.
 */
export function MedioDemo({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pins = [useRef<HTMLButtonElement>(null), useRef<HTMLButtonElement>(null)];
  const card = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [said, setSaid] = useState("");
  const api = useRef<{ kind: (k: Kind | null) => void }>(null);

  useEffect(() => {
    const el = canvas.current!;
    const box = root.current!;
    const g = el.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const heads = pins.map((p) => p.current!);
    // Pins are kept as fractions of the free part of the map, so they survive a resize.
    const at = [[0.12, 0.8], [0.86, 0.2]];
    let city: City;
    let trips: Trip[] = [];
    let best = -1;
    let only: Kind | null = null;
    let paths: number[][] = [[], []];
    let [w, h, scale] = [0, 0, 1];
    let wave = calm ? 99 : 0;
    let grow = 1;
    let raf = 0;
    let last = 0;
    let seen = false;
    let quiet = 0;
    let wide = true;

    const spot = (i: number) => [city.area.x + at[i][0] * city.area.w, city.area.y + at[i][1] * city.area.h];

    const solve = () => {
      trips = [0, 1].map((i) => {
        const [x, y] = spot(i);
        heads[i].style.transform = `translate(${x}px,${y}px)`;
        return travel(city, nearest(city, x, y));
      });
      const now = fairest(city, trips[0], trips[1], only);
      if (now < 0) return void (card.current!.style.visibility = "hidden"); // no place of this kind on a tiny map
      card.current!.style.visibility = "";
      if (now !== best) grow = calm ? 1 : 0;
      best = now;
      const p = city.places[best];
      paths = trips.map((t) => route(t, p.node));
      card.current!.style.transform = `translate(${city.x[p.node]}px,${city.y[p.node]}px)`;
      const f = { kind: p.kind, a: Math.max(1, Math.round(trips[0].time[p.node])), b: Math.max(1, Math.round(trips[1].time[p.node])) };
      setFound(f);
      clearTimeout(quiet);
      quiet = window.setTimeout(() => setSaid(`${f.kind}. You ${f.a} minutes, your friend ${f.b} minutes.`), 700);
      wake();
    };

    const size = () => {
      const r = el.getBoundingClientRect();
      if (!r.width || (r.width === w && r.height === h)) return;
      [w, h] = [r.width, r.height];
      scale = Math.min(devicePixelRatio || 1, 2);
      el.width = Math.round(w * scale);
      el.height = Math.round(h * scale);
      wide = matchMedia("(min-width: 861px)").matches;
      const area = wide ? { x: w * 0.42, y: h * 0.13, w: w * 0.52, h: h * 0.74 } : { x: w * 0.09, y: h * 0.12, w: w * 0.82, h: h * 0.74 };
      city = buildCity(w, h, wide ? Math.max(30, w / 42) : 27, area);
      best = -1;
      solve();
    };

    const line = (path: number[], upTo: number, i: number) => {
      const n = Math.max(1, Math.ceil((path.length - 1) * upTo));
      g.beginPath();
      const [x, y] = spot(i);
      g.moveTo(x, y);
      for (let j = 0; j <= Math.min(n, path.length - 1); j++) g.lineTo(city.x[path[j]], city.y[path[j]]);
      g.stroke();
    };

    const draw = () => {
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.fillStyle = "#0c0c0d";
      g.fillRect(0, 0, w, h);
      g.lineCap = g.lineJoin = "round";
      // Streets in batches: who is nearer, how near, and whether it is a main road.
      const batches = new Map<string, Path2D>();
      for (const e of city.edges) {
        const a = Math.max(trips[0].time[e.a], trips[0].time[e.b]);
        const b = Math.max(trips[1].time[e.a], trips[1].time[e.b]);
        const t = Math.min(a, b);
        const level = t > wave || t === Infinity ? 0 : Math.max(1, Math.ceil(7 * (1 - t / 30)));
        const key = `${a <= b ? 0 : 1}${level}${e.main ? 1 : 0}`;
        let p = batches.get(key);
        if (!p) batches.set(key, (p = new Path2D()));
        p.moveTo(city.x[e.a], city.y[e.a]);
        p.lineTo(city.x[e.b], city.y[e.b]);
      }
      for (const [key, p] of batches) {
        const level = +key[1];
        g.strokeStyle = level ? `rgba(${INK[+key[0]]},${0.13 + 0.5 * (level / 7) ** 1.7})` : "rgba(255,255,255,.075)";
        g.lineWidth = key[2] === "1" ? 2.4 : 1.1;
        g.stroke(p);
      }
      const met = Math.min(1, Math.max(0, (wave - 14) / 6));
      if (met > 0) {
        for (let i = 0; i < 2; i++) {
          g.strokeStyle = "#0c0c0d";
          g.lineWidth = 11;
          line(paths[i], grow * met, i);
          g.strokeStyle = `rgb(${INK[i]})`;
          g.lineWidth = 4.5;
          line(paths[i], grow * met, i);
        }
      }
      city.places.forEach((p, i) => {
        const off = only && p.kind !== only;
        const [x, y] = [city.x[p.node], city.y[p.node]];
        g.beginPath();
        g.arc(x, y, i === best ? 9 : 5, 0, 7);
        g.fillStyle = off ? "#3a3a3c" : "#fff";
        g.strokeStyle = "#0c0c0d";
        g.lineWidth = 5;
        g.stroke();
        g.fill();
      });
      if (wide) {
        const fade = g.createLinearGradient(w * 0.2, 0, w * 0.46, 0);
        fade.addColorStop(0, "rgba(12,12,13,1)");
        fade.addColorStop(1, "rgba(12,12,13,0)");
        g.fillStyle = fade;
        g.fillRect(0, 0, w * 0.46, h);
      }
      box.classList.toggle("met", met > 0.9);
    };

    const loop = (now: number) => {
      raf = 0;
      if (!w || !el.clientWidth || best < 0) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (seen && wave < 60) wave += dt * 15;
      if (wave > 14 && grow < 1) grow = Math.min(1, grow + dt * 2.6);
      draw();
      if (seen && (wave < 60 || grow < 1)) raf = requestAnimationFrame(loop);
    };
    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };

    const place = (i: number, px: number, py: number) => {
      at[i] = [Math.min(1, Math.max(0, (px - city.area.x) / city.area.w)), Math.min(1, Math.max(0, (py - city.area.y) / city.area.h))];
      wave = Math.max(wave, 60);
      solve();
    };

    const off = new AbortController();
    const o = { signal: off.signal };
    heads.forEach((p, i) => {
      let held: [number, number] | null = null;
      p.addEventListener("pointerdown", (e) => {
        const [x, y] = spot(i);
        held = [x - e.clientX, y - e.clientY];
        p.setPointerCapture(e.pointerId);
        box.classList.add("moved");
      }, o);
      p.addEventListener("pointermove", (e) => held && place(i, e.clientX + held[0], e.clientY + held[1]), o);
      for (const end of ["pointerup", "pointercancel"]) p.addEventListener(end, () => (held = null), o);
      p.addEventListener("keydown", (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        const [x, y] = spot(i);
        box.classList.add("moved");
        place(i, x + d[0] * 22, y + d[1] * 22);
      }, o);
    });
    // Tapping the map moves whichever person is closer.
    el.addEventListener("click", (e) => {
      const r = el.getBoundingClientRect();
      const [px, py] = [e.clientX - r.left, e.clientY - r.top];
      if (px < city.area.x - 40) return;
      const d = [0, 1].map((i) => Math.hypot(spot(i)[0] - px, spot(i)[1] - py));
      place(d[0] < d[1] ? 0 : 1, px, py);
    }, o);
    api.current = {
      kind(k) {
        only = k;
        solve();
      },
    };

    const ro = new ResizeObserver(size);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) wake();
    }, { threshold: 0.35 });
    io.observe(el);
    return () => {
      off.abort();
      ro.disconnect();
      io.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(quiet);
    };
    // The refs never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const most = found ? Math.max(found.a, found.b, 20) : 20;
  const gap = found ? Math.abs(found.a - found.b) : 0;
  return (
    <div className="medio" ref={root}>
      <div className="m-map">
        <canvas ref={canvas} aria-hidden="true" />
        <div className="m-card" ref={card} aria-hidden="true"><b>{found?.kind}</b></div>
        <button ref={pins[0]} type="button" className="m-pin a" aria-label="You. Arrow keys move you on the map."><span>You</span></button>
        <button ref={pins[1]} type="button" className="m-pin b" aria-label="Your friend. Arrow keys move them on the map."><span>Friend</span></button>
        <p className="m-hint">Drag either person</p>
      </div>
      <div className="m-text">
        {children}
        <div className="m-read" hidden={!found}>
          {found && ([["You", found.a], ["Friend", found.b]] as const).map(([who, t], i) => (
            <p key={who} className={i ? "b" : "a"}>
              <span>{who}</span>
              <i style={{ transform: `scaleX(${t / most})` }} />
              <b>{t} min</b>
            </p>
          ))}
          <p className="m-gap">{gap === 0 ? "Dead even." : `${gap} ${gap === 1 ? "minute" : "minutes"} apart.`}</p>
          <div className="m-kinds" role="group" aria-label="Kind of place">
            {[null, ...KINDS].map((k) => (
              <button key={k ?? "all"} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); api.current?.kind(k); }}>{k ?? "Anywhere"}</button>
            ))}
          </div>
          <p className="sr" role="status">{said}</p>
        </div>
      </div>
    </div>
  );
}
