"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Game, Score } from "@/lib/game";
import { POCKETS, PROJECTS } from "@/lib/content";
import { opening } from "@/lib/opening";
import { ease, mix, useScene } from "@/lib/use-scene";
import { soundOn, subscribeSound, toggleSound } from "@/lib/sound";
import { FlatBoard } from "./flat-board";

const E = 4.32;
/** Which project each device on the board opens. */
const OPENS = { menu: "cafemitra", tutor: "boost-ai", medio: "medio" };
const LINKS = Object.values(OPENS);
const EMPTY: Score = { say: "", hole: null, down: [], covered: false, canReset: false };
const nameOf = (slug: string) => PROJECTS.find((p) => p.slug === slug)!.name;
const leadsTo = (slug?: string) => (slug ? `#work-${slug}` : "#contact");

export function HeroBoard({ children }: { children: React.ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const lane = useRef<HTMLDivElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const tags = useRef<(HTMLAnchorElement | null)[]>([]);
  const game = useRef<Game>(null);
  const [score, setScore] = useState<Score>(EMPTY);
  const [live, setLive] = useState(false);
  const sound = useSyncExternalStore(subscribeSound, soundOn, () => false);

  useScene(canvas, (engine, { Vector3, frame }) => {
    const corners = [[-E, -E], [E, -E], [E, E], [-E, E]].map(([x, z]) => new Vector3(x, 0.2, z));
    let stop: (() => void) | undefined;
    let gone = false;
    opening.engine = true;
    import("@/lib/game").then(({ Game, PRODUCTS }) => {
      if (gone || !canvas.current) return;
      engine.world.loadDevices();
      const spot = new Vector3();
      const el = canvas.current;
      setScore(EMPTY);
      const g = new Game({ grip: grip.current!, lane: lane.current!, canvas: el }, (s) => {
        if (s.hole !== null) light(s.hole);
        setScore((old) => ({ ...s, say: s.say || (s.hole === null ? old.say : "") }));
      });
      // A pocket flares when a piece drops into it.
      const hits = [-1e4, -1e4, -1e4, -1e4];
      let lit = -1e4;
      const flare = () => {
        if (gone) return;
        g.redraw();
        if (performance.now() - lit < 900) requestAnimationFrame(flare);
      };
      const light = (i: number) => {
        if (performance.now() - hits[i] < 900) return;
        const idle = performance.now() - lit > 900;
        lit = hits[i] = performance.now();
        if (idle) flare();
      };
      engine.world.pockets.forEach((p, i) => p.mat.color.set(POCKETS[i].color));
      game.current = g;
      // After the preloader the pieces are already down: wait for it, then only the striker drops.
      const html = document.documentElement;
      const laid = html.classList.contains("loading") || html.classList.contains("laid");
      if (laid) g.lift.set(g.striker, 60);
      let t0 = laid ? Infinity : performance.now();
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      stop = g.attach(engine, {
        background: "#1c1311",
        fov: 24,
        pose(world, camera, size) {
          const c = el.getBoundingClientRect();
          const s = slot.current!.getBoundingClientRect();
          const settle = calm ? 1 : ease(200, 1900, performance.now() - t0);
          const tilt = mix(0.001, size.w < 860 ? 0.36 : 0.46, settle);
          world.board.visible = world.dust.visible = true;
          const target = new Vector3(0, 0, 0);
          frame(camera, size, { x: s.left - c.left, y: s.top - c.top, w: s.width, h: s.height }, target, new Vector3(0, Math.cos(tilt), Math.sin(tilt)), corners);
          opening.drawn = true;
          // The pockets light up once the board has settled, each with its name on the frame.
          const glow = calm ? 1 : ease(1500, 2100, performance.now() - t0);
          world.lights.visible = glow > 0;
          world.pockets.forEach((p, i) => {
            const flash = calm ? 0 : Math.max(0, 1 - (performance.now() - hits[i]) / 900) ** 2;
            p.floor.scale.setScalar(Math.max(0.001, glow));
            p.ring.scale.setScalar(Math.max(0.001, glow) * (1 + flash * 0.55));
            const tag = tags.current[i];
            if (!tag) return;
            const px = (x: number) => {
              spot.set(x, 0.2, Math.sign(p.z) * 3.98).project(camera);
              return [((spot.x + 1) / 2) * size.w + c.left - s.left, ((1 - spot.y) / 2) * size.h + c.top - s.top];
            };
            const [x, y] = px(p.x + Math.sign(p.x) * 0.23);
            tag.style.cssText = `left:${x}px;top:${y}px;bottom:auto;right:auto;opacity:${glow};font-size:${Math.min(20, Math.max(14, Math.abs(px(1)[0] - px(0)[0]) * 0.29))}px;transform:translate(${p.x > 0 ? "-100%" : "0"},-50%)`;
          });
          // The products are set down one after another, then stay put.
          PRODUCTS.forEach(({ device, scale, block }, i) => {
            const p = calm ? 1 : Math.min(1, Math.max(0, (performance.now() - t0 - 250 - i * 170) / 480));
            const d = world.devices[device].group;
            d.visible = p > 0;
            const [x, z] = [(block.x + block.w / 2 - 370) / 100, (block.y + block.h / 2 - 370) / 100];
            d.scale.setScalar(scale);
            d.position.set(x, 5 * (1 - p * p), z);
            const a = links.current[i];
            if (!a || settle < 1) return;
            const px = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
              spot.set(x + (u * block.w) / 200, 0.09, z + (v * block.h) / 200).project(camera);
              return [((spot.x + 1) / 2) * size.w, ((1 - spot.y) / 2) * size.h];
            });
            const [xs, ys] = [px.map((q) => q[0]), px.map((q) => q[1])];
            const [l, t] = [Math.min(...xs), Math.min(...ys)];
            a.style.cssText = `left:${l}px;top:${t}px;width:${Math.max(...xs) - l}px;height:${Math.max(...ys) - t}px`;
          });
          g.sweep(world);
          g.paint(world, (b, i, x, y, z) => {
            const m = i === g.bodies.length - 1 ? world.striker : world.men[i];
            m.visible = y > -0.6 && y < 12;
            m.position.set(x, y, z);
          });
        },
      });
      setLive(true);
      const tilt = () => {
        if (gone) return;
        g.redraw();
        if (performance.now() - t0 < 2300) requestAnimationFrame(tilt);
      };
      const begin = () => {
        if (gone) return;
        if (laid && !opening.drawn) return void requestAnimationFrame(begin); // keep the flat pieces until the 3D ones exist
        setTimeout(() => html.classList.remove("laid"), 600);
        if (laid) t0 = performance.now();
        tilt();
        g.arrive(() => {
          setScore((o) => (o.say ? o : { ...o, say: "Each pocket is something we make. Pull back the striker and sink a piece." }));
          setTimeout(() => g.invite(), 500);
        }, laid ? [g.striker] : g.bodies);
      };
      if (laid) opening.done.then(begin);
      else begin();
    });
    return () => {
      gone = true;
      stop?.();
    };
  });

  const hit = score.hole === null ? null : POCKETS[score.hole];

  return (
    <section className={score.covered ? "hero covered" : "hero"} id="top">
      <canvas ref={canvas} className="view" aria-hidden="true" />
      <div className="hero-in">
        {children}
        <div className="slot" ref={slot}>
          <FlatBoard />
          <ul className="tags" aria-label="What we make">
            {POCKETS.map((p, i) => (
              <li key={p.label} style={{ "--g": p.color } as React.CSSProperties}>
                <a
                  ref={(el) => { tags.current[i] = el; }}
                  href={leadsTo(p.slug)}
                  data-hit={score.hole === i ? "" : undefined}
                  aria-label={p.slug ? `${p.label}, see ${nameOf(p.slug)}` : `${p.label}, tell us about it`}
                >
                  {p.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="play" hidden={!live} data-started={score.canReset ? "" : undefined}>
          <p className="say" role="status">
            <span>
              {score.say}{" "}
              {hit && <a href={leadsTo(hit.slug)}>{hit.slug ? `${hit.label}: see ${nameOf(hit.slug)}` : `${hit.label}: tell us about it`}</a>}
            </span>
          </p>
          <div className="rack" aria-hidden="true">
            {Array.from({ length: 19 }, (_, i) => (
              <i key={i} className={score.down[i] ? `in ${score.down[i]}` : undefined} />
            ))}
          </div>
          <div className="tools">
            <button type="button" aria-pressed={sound} onClick={toggleSound}>{sound ? "Turn sound off" : "Turn sound on"}</button>
            {score.canReset && <button type="button" onClick={() => game.current?.reset()}>Set the board again</button>}
          </div>
        </div>
      </div>
      {live && LINKS.map((slug, i) => {
        const name = nameOf(slug);
        return <Link key={slug} ref={(el) => { links.current[i] = el; }} className="on-board" href={`/work/${slug}`} aria-label={`${name}, see the project`}><span>{name}</span></Link>;
      })}
      <div ref={lane} className="grab lane" />
      <div
        ref={grip}
        className="grab grip"
        role="application"
        aria-label="Carrom striker. Left and right arrows aim. Hold shift with them to slide. Up and down change power. Space strikes."
      />
      <p className="keys" aria-hidden="true">← → aim, shift to slide, ↑ ↓ power, space to strike</p>
    </section>
  );
}
