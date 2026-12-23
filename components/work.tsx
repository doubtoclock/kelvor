"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/content";
import type { Plan, Show } from "@/lib/show";
import { useScene } from "@/lib/use-scene";
import { Tiles } from "./tiles";

const MOST = 6; // projects on the home page; the rest are on /work
const FAR = 90; // pixels a drag must cover to throw the devices off

/**
 * One project at a time on a 3D tabletop (lib/show.ts), one screen tall however many
 * there are. Without JavaScript or WebGL it is a plain grid of projects instead.
 */
export function Work({ projects }: { projects: Project[] }) {
  const shown = projects.slice(0, MOST);
  const n = shown.length;
  const [at, setAt] = useState(0);
  const now = useRef(0);
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const space = useRef<HTMLDivElement>(null);
  const puck = useRef<HTMLSpanElement>(null);
  const show = useRef<{ it: Show; redraw: () => void }>(null);

  const go = (i: number, thrown = 0) => {
    const to = (i + n) % n;
    if (to === now.current) return;
    now.current = to;
    setAt(to);
    show.current?.it.go(to, thrown);
    show.current?.redraw();
  };

  // Links such as #work-medio, from the hero's pockets or another page, open that project.
  useEffect(() => {
    const open = (hash: string) => {
      const i = shown.findIndex((p) => `#work-${p.slug}` === hash);
      if (i >= 0) go(i);
    };
    const hash = () => open(location.hash);
    const press = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href*="#work-"]');
      if (a) open(a.hash);
    };
    hash();
    addEventListener("hashchange", hash);
    document.addEventListener("click", press);
    return () => {
      removeEventListener("hashchange", hash);
      document.removeEventListener("click", press);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useScene(canvas, (engine, { Show }) => {
    const el = root.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const it = new Show(engine.world, shown.map((p) => ({ name: p.name, ground: p.look.ground, ink: p.look.ink, shots: p.shots })), calm);
    if (now.current) it.go(now.current, 1);
    const font = getComputedStyle(el).fontFamily;
    const plan = (): Plan => {
      const c = canvas.current!.getBoundingClientRect();
      const [d, s] = [space.current!, puck.current!].map((e) => e.getBoundingClientRect());
      const side = parseFloat(getComputedStyle(el).getPropertyValue("--side")) || 0;
      const g = parseFloat(getComputedStyle(space.current!.parentElement!).paddingLeft);
      return {
        font,
        devices: { x: d.left - c.left, y: d.top - c.top, w: d.width, h: d.height },
        name: { x: g * 0.8, y: c.height * (side ? 0.115 : 0.125), w: c.width - g * 1.6, h: c.height * (side ? 0.4 : 0.17) },
        striker: { x: s.left - c.left + s.width / 2, y: s.top - c.top + s.height / 2, r: s.width / 2 },
      };
    };
    let gone = false;
    let view: { redraw: () => void; remove: () => void } | undefined;
    Promise.all([it.ready, document.fonts.ready]).then(() => {
      if (gone) return;
      view = engine.add({
      canvas: canvas.current!,
      background: () => it.ground,
      fov: 22,
      moving: 760_000,
      tick: (dt, now) => it.tick(dt, now),
      pose: (_, camera, size) => it.pose(camera, size, plan(), Math.min(devicePixelRatio || 1, 2)),
      });
    });
    const redraw = () => view?.redraw();
    // The other projects are made ready a little at a time, once the page has opened.
    let next = 0;
    const prepare = () => {
      const html = document.documentElement.classList;
      if (gone || (view && !html.contains("loading") && !it.prepare())) return;
      next = window.setTimeout(prepare, 350);
    };
    next = window.setTimeout(prepare, 600);
    show.current = { it, redraw };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      it.arrive();
      redraw();
    }, { threshold: 0.3 });
    if (el.getBoundingClientRect().top > innerHeight * 0.3) io.observe(el);

    /* Throw the devices off by hand */
    const off = new AbortController();
    const o = { signal: off.signal };
    const pad = canvas.current!;
    let start: number | null = null;
    pad.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      start = e.clientX;
      pad.setPointerCapture(e.pointerId);
    }, o);
    pad.addEventListener("pointermove", (e) => {
      if (start === null) return;
      it.drag(e.clientX - start);
      redraw();
    }, o);
    const drop = (e: PointerEvent) => {
      if (start === null) return;
      const by = e.type === "pointerup" ? e.clientX - start : 0;
      start = null;
      it.drag(null);
      if (Math.abs(by) > FAR && n > 1) go(now.current + (by < 0 ? 1 : -1), Math.sign(by));
      redraw();
    };
    pad.addEventListener("pointerup", drop, o);
    pad.addEventListener("pointercancel", drop, o);
    return () => {
      gone = true;
      clearTimeout(next);
      off.abort();
      io.disconnect();
      show.current = null;
      view?.remove();
      it.remove();
    };
  });

  // With many names on a phone the list scrolls: keep the current one in view.
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ul = list.current!;
    const li = ul.children[at] as HTMLElement;
    ul.scrollTo({ left: li.offsetLeft - ul.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);

  const look = shown[at].look;
  return (
    <section className="work" id="work" ref={root} aria-labelledby="work-title" style={{ "--g": look.ground, "--i": look.ink, "--on": look.accent } as React.CSSProperties}>
      {shown.map((p) => <span className="stop" id={`work-${p.slug}`} key={p.slug} />)}
      <div className="table">
        <canvas ref={canvas} className="view" aria-hidden="true" />
        <div className="table-in">
          <div className="table-top">
            <h2 id="work-title" className="wide">Our work</h2>
            <Link href="/work">All projects</Link>
          </div>
          <div className="space" ref={space} />
          <div className="cards">
            {shown.map((p, i) => (
              <article key={p.slug} data-on={i === at ? "" : undefined} inert={i !== at}>
                <h3 className="sr">{p.name}</h3>
                <p className="line">{p.line}</p>
                <p className="text">{p.text}</p>
                <p className="go">
                  <Link className="btn" href={`/work/${p.slug}`} aria-label={`See the ${p.name} project`}>See the project</Link>
                  {p.demo && <Link className="more" href={`/work/${p.slug}#try`} aria-label={`Try the ${p.name} demo`}>Try the demo</Link>}
                </p>
              </article>
            ))}
          </div>
          <div className="turn">
            <ul ref={list}>
              {shown.map((p, i) => (
                <li key={p.slug}><button type="button" aria-current={i === at ? "true" : undefined} onClick={() => go(i)}>{p.name}</button></li>
              ))}
            </ul>
            {n > 1 && (
              <button type="button" className="shoot" aria-label={`Next project: ${shown[(at + 1) % n].name}`} onClick={() => go(at + 1)}>
                <b>Next</b><span ref={puck} />
              </button>
            )}
          </div>
          <p className="sr" role="status">{`${shown[at].name}, project ${at + 1} of ${n}`}</p>
        </div>
      </div>
      <div className="plain">
        <h2 className="wide">Our work</h2>
        <Tiles projects={shown} as="h3" />
        <p><Link href="/work">All projects</Link></p>
      </div>
    </section>
  );
}
