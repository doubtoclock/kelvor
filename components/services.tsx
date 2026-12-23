"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PROJECTS, SERVICES } from "@/lib/content";
import { ease, follow, through } from "@/lib/use-scene";
import { FlatBoard } from "./flat-board";

/** Drops "#services" from the address, so that Back returns to this service and not to the first. */
const forget = () => {
  if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
};

/** Links the project names inside a "where to see it" line. */
function Seen({ text }: { text: string }) {
  const parts = text.split(", ");
  return (
    <span className="seen">
      {parts.map((t, i) => {
        const p = PROJECTS.find((x) => x.name === t);
        return <span key={t}>{i ? ", " : ""}{p ? <Link href={`/work/${p.slug}`} onClick={forget}>{t}</Link> : t}</span>;
      })}
    </span>
  );
}

/* The five layers, in the order of SERVICES. Each is a drawing, so all of it is hidden from screen readers. */

const Plan = () => (
  <div className="sheet s-plan">
    <svg viewBox="0 0 300 600" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 62c50-5 96 6 142-2s74 3 118-2" opacity=".35" />
      <path d="M22 92c80-3 170 3 257-1 2 62-2 124 1 187-86 3-172-2-257 1-3-62 2-124-1-187Z" />
      <path d="M70 232c22-34 48-20 72-46s34-46 84-50" strokeDasharray="1 9" strokeWidth="5" />
      <circle cx="70" cy="234" r="11" /><circle cx="228" cy="134" r="11" />
      <circle cx="146" cy="184" r="14" fill="var(--queen)" stroke="var(--queen)" />
      <path d="M24 430h112c3 12 2 24 0 35-38 2-75 1-112 0-3-12-2-23 0-35ZM162 430h114c3 12 2 24 0 35-40 2-76 1-114 0-3-12-2-23 0-35ZM24 492c84-3 168 2 252-1 3 24 2 46 0 70-84 3-168-1-252 1-3-24-2-46 0-70Z" />
      <path d="M44 447h50M182 447h58M120 527c22-3 42 2 62-1" />
    </svg>
    <b>Where’s the fair middle?</b>
    <i>show the place first</i>
  </div>
);

const Stack = () => (
  <div className="sheet s-stack">
    <div><b>App</b><p className="chip">Place order</p></div>
    <div><b>Server</b><p>Check the menu</p><p>Add it up: ₹250</p><p>Tell the counter</p></div>
    <div>
      <b>Database</b>
      <p className="row"><span>No.</span><span>Table</span><span>Total</span></p>
      <p className="row"><span>66</span><span>3</span><span>₹300</span></p>
      <p className="row"><span>67</span><span>1</span><span>₹422</span></p>
      <p className="row new"><span>68</span><span>1</span><span>₹250</span></p>
    </div>
  </div>
);

const Tutor = () => (
  <div className="sheet s-ai">
    <p className="me">Can you explain Newton’s third law?</p>
    <p className="it">Push on a wall and it pushes back on you, just as hard.</p>
    <p className="me">Give me one to try.</p>
    <div>
      <b>Added to today’s plan</b>
      <p>Forces, five questions</p>
      <p>Revise on Thursday</p>
    </div>
  </div>
);

const Site = () => (
  <div className="sheet s-site">
    <b className="wide">We design and build <em>software.</em></b>
    <FlatBoard id="layer-side" />
  </div>
);

const Phone = () => (
  <div className="sheet s-phone">
    <Image src="/work/medio-3.webp" width={490} height={935} alt="" sizes="22rem" draggable={false} />
  </div>
);

const LAYERS = [Plan, Stack, Tutor, Phone, Site];

const N = SERVICES.length;
/** Scroll through the pinned part, in steps. The last one needs no time to hand over. */
const RUN = N - 0.4;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Where layer `i` is when service `s` (a fraction while changing) is in front. The next
 * layer always leaves from the bottom of the pile and the last one goes back on top, and
 * each turns only while it is clear, so no two sheets ever cut through each other.
 */
function place(i: number, s: number, open = 1, sway = 0) {
  const gone = s - i; // above 0 on the way back
  const f = (gone > 0 ? 1 - ease(0, 0.7, gone) : ease(0.3, 1, 1 + gone)) * ease(0.45, 1, open);
  const slot = gone > 0 ? N - 1 - gone : -gone - 1;
  return {
    "--f": f,
    "--q": ease(gone > 0 ? 0.3 : 0.82, 1, f),
    "--p": 1.5 + (slot - 1.5) * (0.14 + 0.86 * open), // closed, the layers lie on one another
    "--r": sway,
  };
}
const START = SERVICES.map((_, i) => place(i, 0) as React.CSSProperties);

/**
 * What we do, as one product pulled apart. The section holds still while scrolling brings
 * each service's layer out of the stack and puts it back. Without JavaScript, or with
 * reduced motion, it is a plain list with every description showing.
 */
export function Services({ title }: { title: React.ReactNode }) {
  const [at, setAt] = useState(0);
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const tower = useRef<HTMLDivElement>(null);

  const paint = (step: number, u: number, open: number) => {
    const s = Math.floor(step) + ease(0, 1, step % 1);
    const put = (el: Element, v: object) => {
      for (const [k, x] of Object.entries(v)) (el as HTMLElement).style.setProperty(k, x.toFixed(4));
    };
    [...tower.current!.children].forEach((el, i) => put(el, place(i, step, open, i === Math.round(s) ? u - i - 0.4 : 0)));
    [...list.current!.children].forEach((el, i) =>
      put(el, { "--d": clamp(i - s), "--f": clamp(1 - Math.abs(s - i)), "--g": clamp((u - i) / (i === N - 1 ? RUN - i : 1)) }));
    list.current!.style.setProperty("--all", String(u / RUN));
    setAt(Math.round(s));
  };

  useEffect(() => {
    const el = root.current!;
    const calm = still();
    const rows = [...list.current!.querySelectorAll<HTMLElement>(".what")];
    // The rows below an open one move down by the tallest description.
    const ro = new ResizeObserver(() => list.current?.style.setProperty("--t", `${Math.max(...rows.map((r) => r.offsetHeight))}px`));
    rows.forEach((r) => ro.observe(r));
    if (calm) return () => ro.disconnect();
    const u = follow(() => through(el) * RUN);
    const open = follow(() => clamp(1 - el.getBoundingClientRect().top / innerHeight));
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      if (!tower.current) return; // leaving the page
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const a = u.tick(dt);
      const b = open.tick(dt);
      const i = Math.min(N - 1, Math.floor(u.value));
      paint(i === N - 1 ? i : i + clamp((u.value - i - 0.45) / 0.55), u.value, open.value);
      frame = a || b ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    wake();
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", wake);
      removeEventListener("resize", wake);
      ro.disconnect();
    };
  }, []);

  /** Scrolls to a service, or simply shows its layer where nothing is pinned. */
  const go = (i: number) => {
    const el = root.current!;
    if (still()) return paint(i, i, 1);
    const top = el.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + ((i ? i + 0.24 : 0) / RUN) * (el.offsetHeight - innerHeight) });
  };

  return (
    <section className="services" id="services" ref={root} aria-labelledby="services-title">
      <div className="bench">
        {title}
        <ul className="names" ref={list}>
          {SERVICES.map(([name, text, seen], i) => (
            <li key={name} data-on={i === at ? "" : undefined} style={{ "--d": i ? 1 : 0, "--f": i ? 0 : 1, "--g": 0 } as React.CSSProperties}>
              <h3 className="wide"><button type="button" aria-current={i === at ? "step" : undefined} onClick={() => go(i)}>{name}</button></h3>
              <div className="what">
                <p>{text}</p>
                <p className="where">See it in <Seen text={seen} /></p>
              </div>
            </li>
          ))}
        </ul>
        <div className="stack" aria-hidden="true">
          <div className="tower" ref={tower}>
            {LAYERS.map((L, i) => (
              <div className="layer" key={i} data-on={i === at ? "" : undefined} style={START[i]} onClick={() => go(i)}>
                <L />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
