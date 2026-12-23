"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export const DISHES = [
  { id: "garlic", name: "Garlic Naan", price: 100 },
  { id: "cheese", name: "Cheese Garlic Naan", price: 120 },
  { id: "roti", name: "Tandoori Roti", price: 100 },
  { id: "rice", name: "Jeera Rice", price: 150 },
] as const;
type Cart = Record<string, number>;
const STATES = ["Pending", "Preparing", "Ready"] as const;
type Order = { no: number; cart: Cart; total: number; state: number };

const sum = (c: Cart) => DISHES.reduce((n, d) => n + (c[d.id] ?? 0) * d.price, 0);
const count = (c: Cart) => Object.values(c).reduce((a, b) => a + b, 0);

/** The guest's menu. */
export function MenuScreen({ cart = {}, change, children }: { cart?: Cart; change?: (id: string, by: number) => void; children?: React.ReactNode }) {
  const B = change ? "button" : "span";
  return (
    <div className="cm">
      <p className="cm-top"><b>The Cafe</b><span>Table 1</span></p>
      <ul className="cm-menu">
        {DISHES.map((d) => (
          <li key={d.id}>
            <Image src={`/work/dishes/${d.id}.webp`} width={150} height={150} alt="" />
            <b>{d.name}</b>
            <p>
              <span>₹{d.price}</span>
              <span className="cm-step">
                {cart[d.id] ? (
                  <>
                    <B {...(change && { type: "button", "aria-label": `One less ${d.name}`, onClick: () => change(d.id, -1) })}>−</B>
                    <em>{cart[d.id]}</em>
                  </>
                ) : null}
                <B {...(change && { type: "button", "aria-label": `Add ${d.name}`, onClick: () => change(d.id, 1) })}>+</B>
              </span>
            </p>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** A small working CafeMitra: order on the phone, run it from the counter. */
export function CafeDemo({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<Cart>({ garlic: 1, rice: 1 });
  const [orders, setOrders] = useState<Order[]>([]);
  const [tracking, setTracking] = useState<number | null>(null);
  const [arrived, setArrived] = useState(0);
  const [say, setSay] = useState("");
  const slip = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (id: string, by: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + by) }));
  const mine = orders.find((o) => o.no === tracking);
  // Not at the counter yet, or already cleared from it.
  const state = mine?.state ?? (tracking !== null && arrived >= tracking ? 2 : -1);

  function place() {
    const order: Order = { no: Math.max(67, arrived) + 1, cart, total: sum(cart), state: 0 };
    setTracking(order.no);
    setCart({});
    const land = () => {
      setOrders((o) => [order, ...o].slice(0, 6));
      setArrived(order.no);
      setSay(`Order ${order.no} from table 1 is at the counter.`);
    };
    const s = slip.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return land();
    // The slip travels from the phone to the top of the counter's list.
    const [a, b, base] = [phone.current!, list.current!, s.parentElement!].map((e) => e.getBoundingClientRect());
    const from = `translate(${a.left - base.left + a.width / 2 - 70}px,${a.bottom - base.top - 120}px) rotate(-3deg)`;
    const to = `translate(${b.left - base.left + 12}px,${b.top - base.top + 8}px)`;
    s.animate([{ transform: from, opacity: 1 }, { transform: to, opacity: 1, offset: 0.92 }, { transform: to, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.65,0,.35,1)" });
    timer.current = window.setTimeout(land, 540);
  }
  const advance = (no: number) =>
    setOrders((all) => all.map((o) => (o.no === no ? { ...o, state: o.state + 1 } : o)).filter((o) => o.state < 3));

  return (
    <div className="cafe">
      <div className="c-text">{children}</div>
      <div className="c-stage">
        <figure className="c-phone" ref={phone}>
          <figcaption>The guest</figcaption>
          <div className="c-shell">
            {tracking === null ? (
              <MenuScreen cart={cart} change={change}>
                <button type="button" className="cm-go" disabled={!count(cart)} onClick={place}>
                  <span>{count(cart) ? `${count(cart)} ${count(cart) === 1 ? "item" : "items"}, ₹${sum(cart)}` : "Add a dish"}</span>
                  <b>Place order</b>
                </button>
              </MenuScreen>
            ) : (
              <div className="cm">
                <p className="cm-top"><b>Your order</b><span>No. {tracking}</span></p>
                <ol className="cm-track">
                  {STATES.map((t, i) => {
                    return <li key={t} data-on={i <= state ? "" : undefined}><b>{t}</b><span>{["Sent to the counter", "The kitchen is on it", "Come and get it"][i]}</span></li>;
                  })}
                </ol>
                <p className="cm-note">{state === 2 ? "Enjoy your meal." : "Change this from the counter."}</p>
                <button type="button" className="cm-go" onClick={() => { setTracking(null); setCart({ garlic: 1 }); }}><b>Order something else</b></button>
              </div>
            )}
          </div>
        </figure>
        <figure className="c-counter">
          <figcaption>The counter</figcaption>
          <div className="c-screen">
            <p className="c-head"><b>Open orders</b><span>{orders.length ? `${orders.length} at table 1` : "Waiting for table 1"}</span></p>
            <ul ref={list}>
              {orders.map((o) => (
                <li key={o.no}>
                  <p><b>No. {o.no}</b><span className={`c-state s${o.state}`}>{STATES[o.state]}</span></p>
                  <ul>
                    {DISHES.filter((d) => o.cart[d.id]).map((d) => (
                      <li key={d.id}><span>{d.name} × {o.cart[d.id]}</span><span>₹{d.price * o.cart[d.id]}</span></li>
                    ))}
                  </ul>
                  <p><b>₹{o.total}</b><button type="button" onClick={() => advance(o.no)}>{["Start preparing", "Mark ready", "Clear"][o.state]}</button></p>
                </li>
              ))}
              {!orders.length && <li className="c-empty">Nothing yet. Place the order on the phone and it lands here.</li>}
            </ul>
          </div>
        </figure>
        <div className="c-slip" ref={slip} aria-hidden="true"><b>Table 1</b><span>New order</span></div>
      </div>
      <p className="sr" role="status">{say}</p>
    </div>
  );
}
