"use client";
import { useEffect, useRef, useState } from "react";

type Question = { topic: string; ask: string; v: number; g: number; options: [number, string][]; right: number };
const QUESTIONS: Question[] = [
  {
    topic: "Up and back down", v: 20, g: 10, right: 4,
    ask: "You throw a ball straight up at 20 m/s. When is it back in your hand?",
    options: [
      [2, "That’s the top, 20 m up. It still has to come down."],
      [4, "Yes. Two seconds up, two seconds down."],
      [5, "Too late. By then it would be 25 m below your hand."],
    ],
  },
  {
    topic: "Twice the speed", v: 40, g: 10, right: 8,
    ask: "Same ball, thrown at 40 m/s. Now when is it back?",
    options: [
      [4, "That was the last throw. This one is only at the top, 80 m up."],
      [8, "Right. Twice the speed, twice the time."],
      [16, "Twice the speed doubles the time. It doesn’t make it four times longer."],
    ],
  },
  {
    topic: "Less gravity", v: 20, g: 1.6, right: 25,
    ask: "Take the first throw to the Moon, where gravity is 1.6 m/s². When is it back?",
    options: [
      [4, "On Earth, yes. Up here it is still climbing, 67 m up."],
      [12.5, "That’s the top, 125 m up. You’re halfway."],
      [25, "Exactly. Weaker gravity, longer wait."],
    ],
  },
];
const [W, H, BASE] = [1000, 600, 490];

/** A small working Boost AI: each answer is thrown, and the ball shows what it means. */
export function BoostDemo({ children }: { children: React.ReactNode }) {
  const [at, setAt] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [landed, setLanded] = useState(false);
  const [tries, setTries] = useState([0, 0, 0]);
  const [solved, setSolved] = useState([false, false, false]);
  const ball = useRef<SVGGElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const raf = useRef(0);
  const q = QUESTIONS[at];
  const span = (2 * q.v) / q.g;
  const peak = (q.v * q.v) / (2 * q.g);
  const X = (t: number) => 70 + (t / (span * 1.3)) * (W - 100);
  const Y = (t: number) => BASE - ((q.v * t - (q.g * t * t) / 2) / (peak * 1.2)) * (BASE - 20);
  const curve = (to: number) => Array.from({ length: 61 }, (_, i) => `${i ? "L" : "M"}${X((to * i) / 60).toFixed(1)} ${Y((to * i) / 60).toFixed(1)}`).join("");

  const put = (t: number) => {
    ball.current?.setAttribute("transform", `translate(${X(t).toFixed(1)} ${Math.min(H + 60, Y(t)).toFixed(1)})`);
    trail.current?.setAttribute("d", curve(Math.max(0.001, t)));
  };
  useEffect(() => {
    put(0);
    return () => cancelAnimationFrame(raf.current);
    // Redrawn only when the question changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  function answer(t: number) {
    if (solved[at]) return;
    cancelAnimationFrame(raf.current);
    setPick(t);
    setLanded(false);
    setTries((n) => n.map((x, i) => (i === at ? x + 1 : x)));
    const done = () => {
      setLanded(true);
      if (t === q.right) setSolved((s) => s.map((x, i) => (i === at ? true : x)));
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      put(t);
      return done();
    }
    const start = performance.now();
    const ms = Math.min(1700, 500 + (t / span) * 900);
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      put(t * p);
      if (p < 1) raf.current = requestAnimationFrame(step);
      else done();
    };
    raf.current = requestAnimationFrame(step);
  }
  const go = (n: number) => {
    if (n === 0) {
      setTries([0, 0, 0]);
      setSolved([false, false, false]);
    }
    setAt(n);
    setPick(null);
    setLanded(false);
  };
  const note = q.options.find(([t]) => t === pick)?.[1];

  return (
    <div className="boost">
      <div className="b-text">{children}</div>
      <div className="b-stage">
        <div className="b-ask">
          <p className="b-q">{q.ask}</p>
          <div className="b-options" role="group" aria-label="Your answer">
            {q.options.map(([t]) => (
              <button key={t} type="button" aria-pressed={pick === t} data-right={landed && pick === t ? t === q.right : undefined} disabled={solved[at] && pick !== t} onClick={() => answer(t)}>{t} s</button>
            ))}
          </div>
          <p className="b-say" role="status">{landed ? note : pick === null ? "Pick one and it gets thrown." : ""}</p>
          <button type="button" className="b-next" style={{ visibility: solved[at] ? "visible" : "hidden" }} onClick={() => go(at < 2 ? at + 1 : 0)}>{at < 2 ? "Next question" : "Start again"}</button>
        </div>
        <svg className="b-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Height of the ball over time. It peaks at ${peak} metres.`}>
          <path d={`M70 ${BASE}H${W - 10}M70 20V${H}`} className="axis" />
          <path d={curve(span)} className="ghost" />
          <path ref={trail} className="trail" />
          {[span / 2, span].map((t) => (
            <g key={t}>
              <path d={`M${X(t)} ${BASE - 7}v14`} className="axis" />
              <text x={X(t)} y={BASE + 48} textAnchor="middle">{solved[at] ? `${t} s` : "?"}</text>
            </g>
          ))}
          <path d={`M63 ${Y(span / 2)}h14`} className="axis" />
          <text x={55} y={Y(span / 2) + 8} textAnchor="end">{peak}</text>
          <text x={84} y={42}>metres up</text>
          <text x={W - 12} y={BASE - 16} textAnchor="end">seconds</text>
          <g ref={ball}><circle r="17" /></g>
        </svg>
      </div>
      <ol className="b-plan" aria-label="Study plan">
        {QUESTIONS.map((x, i) => (
          <li key={x.topic} data-now={i === at ? "" : undefined} data-done={solved[i] ? "" : undefined}>
            <b>{x.topic}</b>
            <span>{solved[i] ? (tries[i] === 1 ? "Got it first time" : "Back on Thursday, to make it stick") : i === at ? (tries[i] ? "Working on it" : "Now") : "Next, if this goes well"}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
