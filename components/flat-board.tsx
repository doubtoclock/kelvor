/** The board while the 3D one loads, and for good when there is no JavaScript or WebGL. */
export function FlatBoard({ id = "side" }: { id?: string }) {
  const side = (
    <g id={id} fill="none" stroke="#1c1311">
      <path d="M151 101.5H589" strokeWidth="3" />
      <path d="M151 133.3H589M78 78 262 262M78 78l5 16M78 78l16 5M243 281a27 27 0 1 0 38-38" strokeWidth="1.5" />
      <g fill="#ce1c44" stroke="none">
        <circle cx="151" cy="117.4" r="12" />
        <circle cx="589" cy="117.4" r="12" />
      </g>
      <circle cx="23" cy="23" r="23" fill="#1c1311" stroke="none" />
    </g>
  );
  const d = 32;
  const dots: [number, number, string][] = [[370, 370, "#ce1c44"]];
  const h = 0.866;
  const u = [[0, -1], [0.5, -h], [h, -0.5], [1, 0], [h, 0.5], [0.5, h], [0, 1], [-0.5, h], [-h, 0.5], [-1, 0], [-h, -0.5], [-0.5, -h]];
  for (let i = 0; i < 6; i++) {
    const [a, c] = [u[i * 2], u[i * 2 + 1]];
    const [p, q] = i % 2 ? ["#1c1311", "#f4dfb4"] : ["#f4dfb4", "#1c1311"];
    dots.push([370 + d * a[0], 370 + d * a[1], p], [370 + 2 * d * a[0], 370 + 2 * d * a[1], p], [370 + d * 1.732 * c[0], 370 + d * 1.732 * c[1], q]);
  }
  return (
    <svg className="flat" viewBox="0 0 740 740" role="img" aria-label="A carrom board set for the opening break">
      <rect width="740" height="740" fill="#dda85f" />
      {side}
      {[90, 180, 270].map((r) => (
        <use key={r} href={`#${id}`} transform={`rotate(${r} 370 370)`} />
      ))}
      <circle cx="370" cy="370" r="85" fill="none" stroke="#1c1311" strokeWidth="1.5" />
      <g className="flat-men">
        {dots.map(([x, y, f], i) => (
          <circle key={i} className="man" cx={x.toFixed(1)} cy={y.toFixed(1)} r="15.6" fill={f} />
        ))}
        <circle className="flat-striker" cx="300" cy="622.6" r="20.6" fill="#f7f4ec" stroke="#1c1311" strokeWidth="1.5" />
      </g>
    </svg>
  );
}
