"use client";
import { useRef } from "react";
import type { PerspectiveCamera } from "three";
import type { Size } from "@/lib/engine";
import { ease, follow, mix, useScene } from "@/lib/use-scene";

function onScroll(f: () => void) {
  addEventListener("scroll", f, { passive: true });
  addEventListener("resize", f);
  return () => {
    removeEventListener("scroll", f);
    removeEventListener("resize", f);
  };
}

/** Covering the queen: a white piece slides in and settles on its mark. */
export function Cover({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  useScene(canvas, (engine, { MathUtils }) => {
    const read = () => {
      const r = root.current!.getBoundingClientRect();
      return matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : MathUtils.clamp((innerHeight - r.top) / innerHeight, 0, 1.6);
    };
    const at = follow(read);
    const view = engine.add({
      canvas: canvas.current!,
      background: "#b9163a",
      fov: 22,
      tick: (dt) => at.tick(dt),
      pose(world, camera, size) {
        const c = canvas.current!.getBoundingClientRect();
        const s = slot.current!.getBoundingClientRect();
        world.red.visible = world.rings.visible = true;
        world.lightOn(0, 0, 1.4);
        const arrive = 1 - (1 - ease(0.35, 1.02, at.value)) ** 1.6;
        world.cover.visible = true;
        world.cover.position.set(mix(1.7, 0, arrive), 0, mix(0.95, 0, arrive));
        world.queen.visible = true;
        world.queen.position.set(-0.45, 0, 0.17);
        const tilt = 0.5;
        const px = Math.min(s.width, s.height);
        const dist = (0.62 * size.h) / px / (2 * Math.tan(MathUtils.degToRad(11)));
        look(camera, size, tilt, dist, s.left - c.left + s.width / 2 - size.w / 2, s.top - c.top + s.height / 2 - size.h / 2);
      },
    });
    const off = onScroll(view.redraw);
    return () => {
      off();
      view.remove();
    };
  });
  return (
    <section className="cover" ref={root}>
      <canvas ref={canvas} className="view" aria-hidden="true" />
      <div className="cover-in">
        {children}
        <div className="slot" ref={slot} />
      </div>
    </section>
  );
}

function look(camera: PerspectiveCamera, size: Size, tilt: number, dist: number, dx: number, dy: number) {
  camera.position.set(0, Math.cos(tilt) * dist, Math.sin(tilt) * dist);
  camera.lookAt(0, 0, 0);
  camera.setViewOffset(size.w, size.h, -dx, -dy, size.w, size.h);
}
