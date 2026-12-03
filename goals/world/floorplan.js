/* Draws a world's floorplan.svg from the world itself. It isn't loaded by the pages: it's for making the file again when a
   world changes. In the page's console, await GroundwaterWorld.floorplan() (or AbyssWorld's) returns the SVG's text.
   The viewBox is in the world's meters, so the panel (panels.js) puts pins on it with no conversion. */

/** Where f is 0 over box [x, z, width, depth], as closed SVG paths around where it's more than 0 */
export function trace(f, [x0, z0, w, h], step = 1.2, { tolerance = .45, least = 6 } = {}) {
  const nx = Math.ceil(w / step) + 3, nz = Math.ceil(h / step) + 3, v = new Float32Array(nx * nz).fill(-1);
  for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) v[i + k * nx] = Math.max(-1, Math.min(1, f(x0 + (i - 1) * step, z0 + (k - 1) * step))) || -1e-6;
  const next = new Map(), key = (p) => p[0].toFixed(3) + " " + p[1].toFixed(3);
  const cut = (i, k, j, l) => { const a = v[i + k * nx], b = v[j + l * nx], t = a / (a - b); return [x0 + (i - 1 + (j - i) * t) * step, z0 + (k - 1 + (l - k) * t) * step]; };
  const seg = (a, b) => { const q = key(a); if (!next.has(q)) next.set(q, []); next.get(q).push(b); };
  for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) {
    const m = (v[i + k * nx] > 0) | (v[i + 1 + k * nx] > 0) << 1 | (v[i + 1 + (k + 1) * nx] > 0) << 2 | (v[i + (k + 1) * nx] > 0) << 3;
    if (!m || m === 15) continue;
    const T = () => cut(i, k, i + 1, k), R = () => cut(i + 1, k, i + 1, k + 1), B = () => cut(i, k + 1, i + 1, k + 1), L = () => cut(i, k, i, k + 1);
    for (const [a, b] of ({ 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, T], [R, B]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, R], [B, L]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] })[m]) seg(a(), b());
  }
  const clean = (p) => { if (p.length < 4) return p; // Douglas-Peucker
    const keep = new Uint8Array(p.length), far = (p.length / 2) | 0, go = (a, b) => { let d = tolerance, n = -1; const dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], l = Math.hypot(dx, dz); for (let i = a + 1; i < b; i++) { const e = l ? Math.abs((p[i][0] - p[a][0]) * dz - (p[i][1] - p[a][1]) * dx) / l : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (e > d) { d = e; n = i; } } if (n > 0) { go(a, n); keep[n] = 1; go(n, b); } };
    keep[0] = keep[far] = keep[p.length - 1] = 1; go(0, far); go(far, p.length - 1); return p.filter((_, i) => keep[i]); };
  let out = "";
  for (const [q] of next) while (next.get(q)?.length) {
    const p = [q.split(" ").map(Number)]; let at = q; for (;;) { const l = next.get(at); if (!l?.length) break; const b = l.pop(); p.push(b); at = key(b); if (at === q) break; }
    let area = 0; for (let i = 1; i < p.length; i++) area += p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1];
    if (Math.abs(area) / 2 < least) continue;
    const c = clean(p).map((a) => a.map((n) => +n.toFixed(1))); let s = `M${c[0].join(" ")}`; for (let i = 1; i < c.length - 1; i++) s += `l${+(c[i][0] - c[i - 1][0]).toFixed(1)} ${+(c[i][1] - c[i - 1][1]).toFixed(1)}`; out += s.replace(/ -/g, "-") + "z";
  }
  return out;
}

/** The sheet: paper, the drawing, a north arrow, and a bar 100 feet long */
export function sheet([x, z, w, h], title, parts) {
  const u = w / 560, bx = x + 14 * u, bz = z + h - 14 * u, f = 100 / 3.28084, nx = x + w - 24 * u, nz = z + 32 * u;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${z} ${w} ${h}" font-family="ui-sans-serif, system-ui, sans-serif">
<title>${title}</title>
<!-- A plan from above, in meters: east is right and south is down. Made by ../floorplan.js. Its colors come from ../panels.css. -->
<rect x="${x}" y="${z}" width="${w}" height="${h}" style="fill:var(--paper,#10253a)"/>
${parts.join("\n")}
<g style="stroke:var(--line,#7ea3bd);fill:none" stroke-width="${(1.2 * u).toFixed(2)}"><path d="M${bx.toFixed(1)} ${(bz - 4 * u).toFixed(1)}v${(4 * u).toFixed(1)}h${f.toFixed(2)}v${(-4 * u).toFixed(1)}M${(bx + f / 2).toFixed(1)} ${bz.toFixed(1)}v${(-3 * u).toFixed(1)}"/><circle cx="${nx.toFixed(1)}" cy="${nz.toFixed(1)}" r="${(12 * u).toFixed(1)}"/><path style="fill:var(--line,#7ea3bd)" stroke="none" d="M${nx.toFixed(1)} ${(nz - 11 * u).toFixed(1)}l${(4.5 * u).toFixed(2)} ${(16 * u).toFixed(2)}l${(-4.5 * u).toFixed(2)} ${(-4 * u).toFixed(2)}l${(-4.5 * u).toFixed(2)} ${(4 * u).toFixed(2)}z"/></g>
<g style="fill:var(--line,#7ea3bd)" font-size="${(10 * u).toFixed(2)}"><text x="${(bx + f + 5 * u).toFixed(1)}" y="${bz.toFixed(1)}">100 ft</text><text x="${nx.toFixed(1)}" y="${(nz - 15 * u).toFixed(1)}" text-anchor="middle">N</text></g>
</svg>
`;
}
