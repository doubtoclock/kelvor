"use client";
import { useEffect, useRef, useState } from "react";
import { MAIL, SERVICES } from "@/lib/content";
import type { Marks, Pitch, Spot } from "@/lib/pitch";
import { useScene } from "@/lib/use-scene";

const KEY = process.env.NEXT_PUBLIC_WEB3FORMS_KEY;
const isMail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
type Errors = Partial<Record<"name" | "email" | "message", string>>;

/**
 * A few sentences to finish. Each of the three that matter puts a carrom piece on the
 * table beside the form, and sending sinks them (lib/pitch.ts). That part is decoration:
 * the form works the same without it.
 *
 * Sends through Web3Forms when NEXT_PUBLIC_WEB3FORMS_KEY is set. Without a key it
 * opens the visitor's own email app with everything filled in, so nothing is lost.
 */
export function ContactForm() {
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<"idle" | "sending" | "opening" | "sent" | "mail" | "failed">("idle");
  const [filled, setFilled] = useState([false, false, false]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const kit = useRef<{ it: Pitch; redraw: () => void }>(null);

  /** Looks at what has been written so far. */
  const look = () => {
    const f = form.current!;
    const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value.trim();
    const now = [!!v("name"), !!v("message"), isMail(v("email"))];
    setFilled((was) => (was.every((x, i) => x === now[i]) ? was : now));
    // A message goes as soon as its field is right.
    setErrors((e) => ({ name: now[0] ? undefined : e.name, message: now[1] ? undefined : e.message, email: now[2] ? undefined : e.email }));
    now.forEach((yes, i) => kit.current?.it.fill(i, yes));
    kit.current?.redraw();
    const area = f.elements.namedItem("message") as HTMLTextAreaElement;
    area.toggleAttribute("data-long", area.value.length > 70); // long messages get smaller type
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  };
  useEffect(look, []);

  useScene(canvas, (engine, { Pitch }) => {
    const it = new Pitch(engine.world, matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = canvas.current!;
    const [tee, hole, ...seats] = ["tee", "hole", "seat", "seat", "seat"].map((c, i) => form.current!.querySelectorAll<HTMLElement>(`.${c}`)[Math.max(0, i - 2)]);
    const marks = (): Marks => {
      const c = el.getBoundingClientRect();
      const spot = (e: HTMLElement): Spot => {
        const r = e.getBoundingClientRect();
        return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height / 2, r: r.width / 2 };
      };
      return { tee: spot(tee), hole: spot(hole), seats: seats.map(spot) };
    };
    const view = engine.add({
      canvas: el,
      background: getComputedStyle(el.closest("section")!).backgroundColor,
      fov: 20,
      tick: (dt, now) => it.tick(dt, now),
      pose: (_, camera, size) => it.pose(camera, size, marks()),
    });
    kit.current = { it, redraw: view.redraw };
    look();
    return () => {
      kit.current = null;
      view.remove();
      it.remove();
    };
  });

  /** Plays the shot, but never keeps anyone waiting for it. */
  const shoot = () => {
    const k = kit.current;
    if (!k) return Promise.resolve();
    const shot = k.it.shoot();
    k.redraw();
    return Promise.race([shot, new Promise((r) => setTimeout(r, 2200))]);
  };
  const settle = (counted: boolean) => {
    kit.current?.it.settle(counted);
    look();
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "sending" || state === "opening") return;
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const bad: Errors = {};
    if (!f.name.trim()) bad.name = "Add your name so we know who to write to.";
    if (!isMail(f.email.trim())) bad.email = "Check this address. It should look like name@example.com.";
    if (!f.message.trim()) bad.message = "Tell us a little about it. One line is enough.";
    setErrors(bad);
    const first = Object.keys(bad)[0];
    if (first) {
      (form.current!.elements.namedItem(first) as HTMLElement).focus();
      return;
    }
    if (!KEY) {
      setState("opening");
      await shoot();
      const body = `${f.message}\n\nType: ${f.type}\nTimeline: ${f.timeline || "Not set"}\nBudget: ${f.budget || "Not set"}\n\n${f.name}\n${f.email}`;
      location.href = `mailto:${MAIL}?subject=${encodeURIComponent(`Project from ${f.name}`)}&body=${encodeURIComponent(body)}`;
      setState("mail");
      settle(false);
      return;
    }
    if (f.website) return setState("sent"); // filled in by a bot
    setState("sending");
    const shot = shoot();
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: KEY, subject: "New project enquiry", from_name: "Kelvor website",
          name: f.name, email: f.email, project_type: f.type, budget: f.budget, timeline: f.timeline, message: f.message,
        }),
      });
      const out = await res.json();
      if (!res.ok || !out.success) throw new Error();
      await shot;
      form.current?.reset();
      setState("sent");
      settle(true);
    } catch {
      await shot;
      setState("failed");
      settle(false);
    }
  }

  const field = (name: "name" | "email" | "message") => ({
    id: `f-${name}`,
    name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `e-${name}` : undefined,
  });
  const error = (name: keyof Errors) => errors[name] && <p className="error" id={`e-${name}`}>{errors[name]}</p>;

  return (
    <form ref={form} className="form" onSubmit={submit} onInput={look} noValidate>
      <div className="tell">
        <p className="gap">
          <label htmlFor="f-name">My name is</label>
          <input {...field("name")} autoComplete="name" placeholder="your name" />
        </p>
        {error("name")}
        <p className="gap">
          <label htmlFor="f-message">I want to build</label>
          <textarea {...field("message")} rows={1} placeholder="an app, a site, an idea" />
        </p>
        {error("message")}
        <p className="gap">
          <label htmlFor="f-email">Write back to</label>
          <input {...field("email")} type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" />
        </p>
        {error("email")}
      </div>
      <fieldset className="kinds">
        <legend>Kind of project</legend>
        {["Not sure yet", ...SERVICES.map(([s]) => s)].map((s, i) => (
          <label key={s}>
            <input type="radio" name="type" value={s} defaultChecked={!i} />
            <span>{s}</span>
          </label>
        ))}
      </fieldset>
      <div className="f">
        <label htmlFor="f-timeline">Timeline (optional)</label>
        <input id="f-timeline" name="timeline" />
      </div>
      <div className="f">
        <label htmlFor="f-budget">Budget (optional)</label>
        <input id="f-budget" name="budget" />
      </div>
      <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <div className="pitch">
        <canvas ref={canvas} className="view" aria-hidden="true" />
        <i className="hole" aria-hidden="true" />
        {["Name", "Idea", "Email"].map((s, i) => (
          <i className="seat" key={s} data-on={filled[i] ? "" : undefined} aria-hidden="true">{s}</i>
        ))}
        <button type="submit" className="strike" aria-disabled={state === "sending" || state === "opening" ? true : undefined}>
          <i className="tee" />
          <span className="btn dark">{state === "sending" ? "Sending" : "Send it over"}</span>
        </button>
      </div>
      <p className="said" role="status">
        {state === "sent" && <b>Got it. Our move.</b>}
        {state === "mail" && <>Your email app should be open with this filled in. If not, write to <a href={`mailto:${MAIL}`}>{MAIL}</a>.</>}
        {state === "failed" && <>That didn’t go through. Try again, or write to <a href={`mailto:${MAIL}`}>{MAIL}</a>.</>}
      </p>
    </form>
  );
}
