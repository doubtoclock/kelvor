import Image from "next/image";
import type { Project } from "@/lib/content";

/**
 * A project's own screens, arranged from whatever it has: a wide screen becomes a
 * window, tall ones become phones. New projects need no layout work.
 */
export function Visual({ p }: { p: Project }) {
  const wide = p.shots.find((s) => s.w >= s.h);
  const tall = p.shots.filter((s) => s.h > s.w).slice(0, wide ? 1 : 3);
  return (
    <div className={`vis ${wide ? (tall.length ? "both" : "wide-only") : `tall n${tall.length}`}`}>
      {wide && <div className="win"><Image src={wide.src} width={wide.w} height={wide.h} alt="" sizes="(max-width: 860px) 90vw, 45vw" /></div>}
      {tall.map((s, i) => (
        <div className="ph" key={s.src} style={{ "--k": i } as React.CSSProperties}>
          <Image src={s.src} width={s.w} height={s.h} alt="" sizes="(max-width: 860px) 40vw, 24vw" />
        </div>
      ))}
    </div>
  );
}
