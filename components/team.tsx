"use client";
import Image from "next/image";
import { useRef } from "react";
import type { Coins, Seat } from "@/lib/coins";
import type { Founder } from "@/lib/content";
import { useScene } from "@/lib/use-scene";

/**
 * Each founder is a carrom piece (lib/coins.ts). The photos are ordinary images in round
 * frames until the 3D pieces are drawn, and stay that way without WebGL or JavaScript.
 */
export function Team({ people }: { people: Founder[] }) {
  const list = useRef<HTMLUListElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const kit = useRef<{ it: Coins; redraw: () => void }>(null);
  const hold = useRef<{ x: number; moved: number; speed: number } | null>(null);

  useScene(canvas, (engine, { Coins }) => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const it = new Coins(engine.world, people.map((p) => ({ src: p.img, crop: p.crop })), calm);
    const frames = [...list.current!.querySelectorAll<HTMLElement>(".photo")];
    const seats = (): Seat[] => {
      const c = canvas.current!.getBoundingClientRect();
      return frames.map((f) => {
        const r = f.getBoundingClientRect();
        return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height / 2, r: r.width / 2 };
      });
    };
    let gone = false;
    let view: { redraw: () => void; remove: () => void } | undefined;
    const redraw = () => view?.redraw();
    const io = new IntersectionObserver((seen) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      io.disconnect();
      it.arrive();
      redraw();
    }, { threshold: 0.6 });
    it.ready.then(() => {
      if (gone) return;
      // Still below the window: wait there, then roll in. Otherwise swap in place.
      if (frames[0].getBoundingClientRect().top > innerHeight * 0.8) {
        it.hide();
        for (const f of frames) io.observe(f);
      }
      view = engine.add({
        canvas: canvas.current!,
        background: getComputedStyle(list.current!.closest("section")!).backgroundColor,
        fov: 16,
        tick: (dt, now) => it.tick(dt, now),
        pose: (_, camera, size) => it.pose(camera, size, seats()),
      });
      kit.current = { it, redraw };
    }).catch(() => {}); // a photo is missing: the flat ones stay
    return () => {
      gone = true;
      io.disconnect();
      kit.current = null;
      view?.remove();
      it.remove();
    };
  });

  const act = (f: (it: Coins) => void) => {
    if (!kit.current) return;
    f(kit.current.it);
    kit.current.redraw();
  };
  const drop = (i: number) => {
    const h = hold.current;
    if (!h) return;
    hold.current = null;
    act((it) => (h.moved < 6 ? it.spin(i) : it.release(i, Math.max(-2, Math.min(2, Math.round(h.speed / 9))))));
  };

  return (
    <div className="four">
      <canvas ref={canvas} className="view" aria-hidden="true" />
      <ul ref={list}>
        {people.map((p, i) => {
          const [x, y, size] = p.crop;
          return (
            <li key={p.name}>
              <div
                className="photo"
                onPointerEnter={(e) => e.pointerType === "mouse" && !e.buttons && act((it) => it.spin(i))}
                onPointerDown={(e) => {
                  if (e.button) return;
                  hold.current = { x: e.clientX, moved: 0, speed: 0 };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const h = hold.current;
                  if (!h) return;
                  const by = e.clientX - h.x;
                  h.x = e.clientX;
                  h.moved += Math.abs(by);
                  h.speed = h.speed * 0.6 + by * 0.4;
                  if (h.moved >= 6) act((it) => it.turn(i, (by / e.currentTarget.clientWidth) * Math.PI));
                }}
                onPointerUp={() => drop(i)}
                onPointerCancel={() => drop(i)}
              >
                <span>
                  <Image
                    src={p.img} alt={`Portrait of ${p.name}`} width={p.size[0]} height={p.size[1]} draggable={false} sizes="(max-width: 860px) 60vw, 30vw"
                    style={{ width: `${100 / size}%`, left: `${50 - (x / size) * 100}%`, top: `${50 - ((y * p.size[1]) / p.size[0] / size) * 100}%` }}
                  />
                </span>
              </div>
              <h3 className="wide">{p.name}</h3>
              <p>
                <a href={p.linkedin} aria-label={`${p.name} on LinkedIn`}>LinkedIn</a>
                <a href={p.github} aria-label={`${p.name} on GitHub`}>GitHub</a>
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
