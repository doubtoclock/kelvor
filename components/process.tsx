"use client";
import { useRef, useState } from "react";
import type { Mesh, Vector3 as V3 } from "three";
import type { Size } from "@/lib/engine";
import type { World } from "@/lib/world";
import { PIECE_R, SIZE, STRIKER_R, record, type Recording } from "@/lib/physics";
import { SHOT, queenShot } from "@/lib/shots";
import { ease, follow, mix, through, useScene } from "@/lib/use-scene";

const X = (mm: number) => (mm - SIZE / 2) / 100;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Puts the nineteen pieces and the striker where a recording says they are at `time`. */
function replay(world: World, rec: Recording, time: number) {
  const at = Math.min(rec.frames.length - 1.001, Math.max(0, time / rec.dt));
  const a = rec.frames[Math.floor(at)];
  const b = rec.frames[Math.floor(at) + 1];
  const k = at % 1;
  const all: Mesh[] = [...world.men, world.striker];
  all.forEach((m, i) => {
    const fell = a[i * 3 + 2];
    const y = fell < 0 ? 0 : Math.max(-0.34, -16 * fell * fell); // comes to rest inside the pocket
    m.visible = true;
    let x = mix(a[i * 3], b[i * 3], k);
    let z = mix(a[i * 3 + 1], b[i * 3 + 1], k);
    if (fell >= 0) {
      const q = Math.min(1, fell * 12);
      x = mix(x, rec.bodies[i].hole < 0 ? x : SHOT.pocket[0], q);
      z = mix(z, rec.bodies[i].hole < 0 ? z : SHOT.pocket[1], q);
    }
    m.position.set(X(x), y, X(z));
  });
}

function onScroll(f: () => void) {
  addEventListener("scroll", f, { passive: true });
  addEventListener("resize", f);
  return () => {
    removeEventListener("scroll", f);
    removeEventListener("resize", f);
  };
}

type Pose = { p: V3; t: V3 };

/** One shot from first look to pocket. The simulation is real; scrolling plays it. */
export function Process({ steps, title }: { steps: [string, string, string][]; title: string }) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(0);
  useScene(canvas, (engine, { Vector3 }) => {
    const rec = record(queenShot(), 1.6);
    const read = () => (still() ? 4.7 : through(root.current!) * 5);
    const at = follow(read);
    const qx = X(367);
    const qz = X(199);
    const poses = (size: Size): Pose[] => {
      const wide = size.w / size.h;
      const far = 19.2 * Math.max(1, 1.05 / wide);
      const k = Math.max(1, 1.15 / wide);
      return [
        { p: new Vector3(0, far * 0.96, far * 0.3), t: new Vector3(0, 0, 0.1) },
        { p: new Vector3(-0.4, 9.6 * k, 6.4 * k), t: new Vector3(-0.7, 0, -0.35) },
        { p: new Vector3(0.95, 2.1 * k, 6.6 * k), t: new Vector3(0.15, 0, 0.4) },
        { p: new Vector3(0.75, 1.7 * k, 3.0 * k), t: new Vector3(-0.2, 0, -1.4) },
        { p: new Vector3(-2.3, 2.5 * k, -1.75 + 0.3 * k), t: new Vector3(-3.0, 0, -3.02) },
      ];
    };
    const view = engine.add({
      canvas: canvas.current!,
      background: "#1c1311",
      fov: 26,
      tick: (dt) => {
        const busy = at.tick(dt);
        setNow(Math.min(4, Math.floor(at.value)));
        bar.current?.style.setProperty("--at", String(at.value / 5));
        return busy;
      },
      pose(world, camera, size) {
        const u = at.value;
        world.board.visible = true;
        const ps = poses(size);
        const i = Math.min(4, Math.floor(u));
        const from = ps[Math.max(0, i - 1)];
        const to = ps[i];
        const k = i === 0 ? 1 : ease(0, 0.6, u - i);
        camera.position.lerpVectors(from.p, to.p, k);
        const look = from.t.clone().lerp(to.t, k);
        camera.lookAt(look);
        world.lightOn(look.x, look.z, i === 0 ? 5.4 : 4.4);

        // Contact comes at 0.286 s and the queen drops at 0.773 s.
        const time = u < 3.12 ? 0 : u < 4 ? ((u - 3.12) / 0.88) * 0.5 : 0.5 + (u - 4) * 0.42;
        replay(world, rec, time);

        // The line, drawn while it is being chosen.
        const [sx, sz] = [X(SHOT.x), X(622.6)];
        const [cx, cz] = [X(SHOT.contact[0]), X(SHOT.contact[1])];
        const draw = ease(1.15, 1.85, u);
        let n = 0;
        if (draw > 0 && u < 4.4) {
          const first = Math.min(1, draw / 0.6);
          const z0 = sz - (STRIKER_R + 12) / 100;
          n = world.dotted(sx, z0, mix(sx, cx, first), mix(z0, cz + 0.24, first), 0.095, n);
          const second = Math.max(0, (draw - 0.6) / 0.4);
          const [hx, hz] = [X(SHOT.pocket[0]), X(SHOT.pocket[1])];
          const l = Math.hypot(hx - qx, hz - qz);
          const [a, b] = [qx + ((hx - qx) / l) * ((PIECE_R + 8) / 100), qz + ((hz - qz) / l) * ((PIECE_R + 8) / 100)];
          if (second > 0) n = world.dotted(a, b, mix(a, hx, second * 0.93), mix(b, hz, second * 0.93), 0.095, n);
          if (first >= 1) {
            world.ghost.visible = u < 3.6;
            world.ghost.position.set(cx, 0.005, cz);
          }
        }
        world.dots.count = n;
        world.dots.visible = n > 0;

        // The pull, as the angle is set.
        const load = ease(2.35, 2.95, u);
        if (load > 0 && u < 3.12) {
          world.setPower(load * 0.82);
          world.power.position.set(sx, 0.007, sz);
          world.power.visible = true;
          world.lay(world.pull, sx, sz, sx + 0.012 * load, sz + 0.86 * load, 0.03);
          world.pull.visible = true;
        }
      },
    });
    const off = onScroll(view.redraw);
    return () => {
      off();
      view.remove();
    };
  });
  return (
    <section className="process" id="process" ref={root} aria-labelledby="process-title">
      <div className="pin">
        <div className="process-view">
          <canvas ref={canvas} className="view" aria-hidden="true" />
        </div>
        <div className="process-bar" ref={bar}>
          <h2 id="process-title" className="wide">{title}</h2>
          <ol>
            {steps.map(([name, move, text], i) => (
              <li key={name} data-on={i === now ? "" : undefined}>
                <h3>{name}</h3>
                <p className="move wide">{move}</p>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
