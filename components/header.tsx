"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV } from "@/lib/content";

export function Header() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"top" | "shown" | "hidden">("top");
  const path = usePathname();
  const light = path.startsWith("/work");
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.documentElement.classList.add("live"); // tells the layout script that the code arrived
    document.documentElement.classList.remove("late");
    let last = scrollY;
    const on = () => {
      const y = scrollY;
      if (y < 40) setState("top");
      else if (Math.abs(y - last) > 6) setState(y < last ? "shown" : "hidden");
      else setState((s) => (s === "top" ? "shown" : s)); // arrived part way down, by link or reload
      last = y;
    };
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open]);

  return (
    <header className="top" data-state={open ? "shown" : state} data-open={open ? "" : undefined} data-light={light ? "" : undefined}>
      <Link className="mark wide" href="/#top" aria-label="Kelvor, home" onClick={() => setOpen(false)}>
        KELVOR<i />
      </Link>
      <button ref={button} type="button" className="menu" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}>
        {open ? "Close" : "Menu"}
      </button>
      <nav id="nav" aria-label="Main">
        {NAV.map(([label, href]) => (
          <Link key={href} href={href} onClick={() => setOpen(false)}>{label}</Link>
        ))}
      </nav>
    </header>
  );
}
