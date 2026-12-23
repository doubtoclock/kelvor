"use client";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Finale } from "@/lib/game";
import { useScene } from "@/lib/use-scene";

/** Same width as the footer's phone rule in globals.css. */
const NARROW = "(max-width: 640px)";
/** Room above the table as a share of its width, also in globals.css. */
const AIR = 0.08;
const watch = (on: () => void) => {
  const m = matchMedia(NARROW);
  m.addEventListener("change", on);
  return () => m.removeEventListener("change", on);
};

/** KELVOR in carrom pieces across the whole footer, with the queen as its full stop. Break it. */
export function FinaleBoard({ before, after }: { before: ReactNode; after: ReactNode }) {
  const two = useSyncExternalStore(watch, () => matchMedia(NARROW).matches, () => false);
  return <Board key={String(two)} two={two} before={before} after={after} />;
}

function Board({ two, before, after }: { two: boolean; before: ReactNode; after: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const lane = useRef<HTMLDivElement>(null);
  const game = useRef<Finale>(null);
  const [broken, setBroken] = useState(false);

  useScene(canvas, (engine, { Matrix4, Vector3, frame }) => {
    let stop: (() => void) | undefined;
    let gone = false;
    import("@/lib/game").then(({ Finale, LANE }) => {
      if (gone || !canvas.current) return;
      const el = canvas.current;
      setBroken(false);
      const [w, h] = two ? [690, 790] : [1270, 460];
      const f = new Finale({ grip: grip.current!, lane: lane.current!, canvas: el }, w, h, two, setBroken);
      game.current = f;
      engine.world.buildLane((w * (0.5 - LANE)) / 100, (f.line - h / 2) / 100);
      const [x, z] = [w / 200, h / 200];
      const corners = [[-x, -z], [x, -z], [x, z], [-x, z]].map(([a, b]) => new Vector3(a, 0, b));
      const m = new Matrix4();
      const detach = f.attach(engine, {
        background: "#1c1311",
        fov: 20,
        pose(world, camera, size) {
          world.shade.visible = world.lane.visible = world.letters.visible = true;
          world.ink.color.set("#f4dfb4");
          world.lightOn(0, 0, w / 200 + 1);
          // The table sits at the bottom; the space above it is for pieces still in the air.
          const air = size.w * AIR;
          frame(camera, size, { x: 0, y: air, w: size.w, h: size.h - air }, new Vector3(), new Vector3(0, Math.cos(0.24), Math.sin(0.24)), corners);
          let n = 0;
          f.paint(world, (b, _i, px, py, pz) => {
            if (b.kind === "white") world.letters.setMatrixAt(n++, m.makeTranslation(px, py, pz));
            else {
              const mesh = b.kind === "queen" ? world.queen : world.striker;
              mesh.visible = true;
              mesh.position.set(px, py, pz);
            }
          });
          world.letters.count = n;
          world.letters.instanceMatrix.needsUpdate = true;
        },
      });
      const seen = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        seen.disconnect();
        f.deal();
      }, { threshold: 0.3 });
      seen.observe(el);
      stop = () => {
        seen.disconnect();
        detach();
      };
    });
    return () => {
      gone = true;
      stop?.();
    };
  });

  return (
    <>
      <div className="finale">
        <canvas ref={canvas} className="view" aria-hidden="true" />
        <p className="flat-mark wide" aria-hidden="true">KELVOR<i /></p>
        <div ref={lane} className="grab lane" />
        <div
          ref={grip}
          className="grab grip"
          role="application"
          aria-label="Carrom striker, aimed at the name Kelvor spelled in pieces. Left and right arrows aim. Up and down change power. Space strikes."
        />
        <p className="keys" aria-hidden="true">← → aim, shift to slide, ↑ ↓ power, space to strike</p>
      </div>
      <div className="foot-base">
        {before}
        <div className="dare">
          {broken ? <button type="button" className="again" onClick={() => game.current?.reset()}>Put our name back</button> : <p>Pull the striker back and let go.</p>}
        </div>
        {after}
      </div>
    </>
  );
}
