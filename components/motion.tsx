"use client";
import { useEffect, useRef } from "react";

/** A headline whose lines rise from behind a mask, once. Plain text without JavaScript. */
export function Rise({ as: Tag = "h2", lines, className = "", id }: { as?: "h1" | "h2"; lines: React.ReactNode[]; className?: string; id?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        ref.current?.classList.add("up");
        io.disconnect();
      }
    }, { threshold: 0.25 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} id={id} className={`rise wide ${className}`}>
      {lines.map((l, i) => (
        <span key={i} style={{ "--l": i } as React.CSSProperties}>
          <b>{l}</b>{" "}
        </span>
      ))}
    </Tag>
  );
}
