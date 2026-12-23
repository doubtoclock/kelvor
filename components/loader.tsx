"use client";
import { useEffect, useRef } from "react";
import { opening } from "@/lib/opening";
import { FlatBoard } from "./flat-board";

/** All of it is over by this many milliseconds after the page was asked for. */
const LIMIT = 1900;

/**
 * The preloader: close up on the board while the pieces are laid, then the view pulls
 * back until this board lies exactly on the playable one. Pieces wait for real steps:
 * the last ones land only when the 3D board is drawn, or when time is up. The script in
 * the layout decides whether it runs, and clears it if this code never arrives.
 */
export function Loader() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const html = document.documentElement;
    if (!html.classList.contains("loading")) return opening.finish();
    const board = root.current!.querySelector("svg")!;
    const men = [...board.querySelectorAll(".man")];
    let timer = 0;

    const lay = () => {
      const late = performance.now() > LIMIT || html.classList.contains("no-gl");
      const allowed = late || opening.drawn ? men.length : opening.engine ? 15 : 9;
      const down = men.filter((m) => m.classList.contains("in")).length;
      if (down < allowed) for (const m of men.slice(down, late ? men.length : down + 1)) m.classList.add("in");
      timer = window.setTimeout(down >= men.length ? pullBack : lay, down >= men.length ? 120 : 42);
    };

    const pullBack = () => {
      if (!html.classList.contains("loading")) return opening.finish(); // already cleared by the layout script
      const from = board.getBoundingClientRect();
      const to = document.querySelector(".hero .flat")!.getBoundingClientRect();
      const x = to.left + to.width / 2 - from.left - from.width / 2;
      const y = to.top + to.height / 2 - from.top - from.height / 2;
      html.classList.add("open", "laid");
      const fly = board.animate(
        [{ transform: "none" }, { transform: `translate(${x}px,${y}px) scale(${to.width / from.width})` }],
        { duration: 1050, easing: "cubic-bezier(.72,0,.16,1)", fill: "forwards" },
      );
      fly.onfinish = () => {
        opening.finish();
        root.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).onfinish = () =>
          html.classList.remove("loading", "open");
      };
    };

    lay();
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="loader" ref={root} aria-hidden="true">
      <FlatBoard id="loader-side" />
      <p>Setting the board</p>
    </div>
  );
}
