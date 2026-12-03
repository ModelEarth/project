/* Reads the world pages' .csv files (hotspots.csv, assets.csv: README.md explains their fields). A row of names comes first.
   Quoted fields may hold commas, line breaks and doubled quotes. Blank lines and lines that start with # are skipped. */

export function parseCsv(text) {
  const rows = []; let row = [], field = "", quoted = false, fresh = true;
  const end = () => { row.push(field.trim()); field = ""; }, line = () => { end(); if (row.some(Boolean)) rows.push(row); row = []; fresh = true; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') field += c; else if (text[i + 1] === '"') { field += c; i++; } else quoted = false; continue; }
    if (fresh && c === "#") { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (c === '"' && !field.trim()) { quoted = true; field = ""; } else if (c === ",") end(); else if (c === "\n") { line(); continue; } else if (c !== "\r" && c !== "﻿") field += c;
    fresh = false;
  }
  if (field || row.length) line();
  const names = rows.shift() || [];
  return rows.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] || ""])));
}

export async function loadCsv(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return parseCsv(await r.text());
}

/** "1 2 3; 4 5 6" as [[1, 2, 3], [4, 5, 6]] */
export const points = (s) => s.split(";").map((p) => p.trim().split(/\s+/).map(Number)).filter((p) => p.length === 3 && p.every(Number.isFinite));

/** The hotspots of a world's .csv, as flyThru's map() takes them: a blank field isn't set, so its default applies. */
export function hotspotsFrom(rows) {
  return rows.filter((r) => r.name).map((r) => {
    const h = { name: r.name, short: r.short || r.name, kind: r.kind || "to" };
    if (r.x && r.y && r.z) h.at = [Number(r.x), Number(r.y), Number(r.z)];
    for (const k of ["pass", "ways", "says"]) if (r[k]) h[k] = r[k];
    for (const k of ["distance", "height", "range", "tilt", "speed", "weight"]) if (r[k]) h[k] = Number(r[k]);
    if (r.path) h.path = points(r.path);
    if (r.look) h.look = points(r.look)[0];
    if (r.center) h.center = r.center !== "false";
    if (r.pin) h.pin = r.pin.split(/\s+/).map(Number); // east and south, where its pin goes on the floorplan
    return h;
  });
}
