"use client";
import { useEffect, useRef, type RefObject } from "react";
import type { Engine } from "./engine";

export type Kit = typeof import("./engine");

/**
 * Runs `setup` once its canvas is within a screen or so of the window. The 3D engine is
 * a separate download that never holds up the text.
 */
export function useScene(canvas: RefObject<HTMLCanvasElement | null>, setup: (engine: Engine, kit: Kit) => (() => void) | void) {
  const fn = useRef(setup);
  useEffect(() => {
    let off: (() => void) | void;
    let gone = false;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        import("./engine").then((kit) => {
          const engine = gone ? null : kit.getEngine();
          if (engine) off = fn.current(engine, kit);
        });
      },
      { rootMargin: "120% 0px" },
    );
    io.observe(canvas.current!);
    return () => {
      gone = true;
      io.disconnect();
      off?.();
    };
  }, [canvas]);
}

/** How far a tall section has been scrolled through its sticky part, 0 to 1. */
export function through(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const run = r.height - innerHeight;
  return run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0;
}

/** Follows a scroll value smoothly, so a mouse wheel does not make the picture jump. */
export function follow(read: () => number) {
  let v = read();
  return {
    get value() {
      return v;
    },
    tick(dt: number) {
      const to = read();
      const d = to - v;
      if (Math.abs(d) < 0.0004) {
        v = to;
        return false;
      }
      v += d * (1 - Math.exp(-dt * 11));
      return true;
    },
  };
}

export const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
