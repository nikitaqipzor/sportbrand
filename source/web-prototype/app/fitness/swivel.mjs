// Free handles turn with the forearm. Refit them after the video has
// adjusted the elbow, without changing the captured hand or the anchor.
export function fitSwivels(p) {
  if (!p.swivels) return p;
  for (const { s, i, pole, anchor, cuff, bandEnd } of p.swivels) {
    const q = s < 0 && p.other ? p.other : p;
    const u = q.hand.map((x, j) => x - q.elbow[j]);
    const base = q.hand.map((x, j) => (j === 0 ? s * x : x));
    const dot = u.reduce((acc, x, j) => acc + x * pole[j], 0);
    const projection = dot / Math.max(1e-10, Math.hypot(...u) ** 2);
    const axis = pole.map((x, j) => x - u[j] * projection);
    const length = Math.hypot(...axis);
    if (length < 0.0001) continue;
    const rod = p.props[i];
    const shift = axis.map((x, j) => (0.074 * x * (j === 0 ? s : 1)) / length);
    rod.a = base.map((x, j) => x - shift[j]);
    rod.b = base.map((x, j) => x + shift[j]);
    // The pull-apart band hooks to the lower end cap, outside the fingers.
    if (bandEnd) p.props[0][s > 0 ? "a" : "b"] = rod.a;
    if (!anchor) continue;
    const wire = p.props[i + 1],
      left = p.props[i + 2],
      right = p.props[i + 3];
    const to = anchor.map((x, j) => x - base[j]);
    const span = Math.hypot(...to);
    const offset = Math.min(0.83, 0.162 / Math.max(span, 0.001));
    const along = to.reduce((v, x, j) => v + x * shift[j], 0) / 0.074 ** 2;
    const guide = to.map((x, j) => (x - along * shift[j]) * offset);
    if (cuff) {
      const cross = axis.map((_, j) => {
        const a = (j + 1) % 3,
          b = (j + 2) % 3;
        return axis[a] * u[b] - axis[b] * u[a];
      });
      const scale = (cuff * 0.119) / Math.max(1e-6, Math.hypot(...cross));
      for (let j = 0; j < 3; j++)
        guide[j] += cross[j] * scale * (j === 0 ? s : 1);
    }
    const apex = base.map((x, j) => x + guide[j] + along * shift[j] * offset);
    // The first part of each side stays outside the knuckles. A yoke
    // that converges at the hand would cut across the thumb and palm.
    wire.a = apex;
    left.a = rod.a;
    right.a = rod.b;
    const rise = guide.map((x) => x * 0.67);
    const a = p.props[i + 4],
      b = p.props[i + 5];
    a.a = left.b = left.a.map((x, j) => x + rise[j]);
    b.a = right.b = right.a.map((x, j) => x + rise[j]);
    a.b = b.b = apex;
  }
  return p;
}
