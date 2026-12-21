// World goals: from world.csv, a square for each goal with an icon, the icon (world/img/icons/<name>.svg) inlined so the
// square's style can color it (currentColor), and a checkbox. Each square links to the goal's folder, world/<name>/, which
// for a goal with a story (world.csv's Story: a 3D episode) is its episode's page. Above them (.goals-world-head): the style
// menu, what's shown, the numbers before the names, and "Visualize". They can go on any page:
//
//   <section data-goals-world></section>
//   <script type="module" src="/project/goals/js/world-goals.js"></script>
//
// which follows display= in the hash, as the Project Goals page does: grid or row for all of them, or only the checked
// ones without it. With data-display="grid" (or "row", or "checked") it starts as that, and keeps out of the hash. From a
// script, worldGoals(element, { display }) does the same (world/panels.js). Its css/world-goals.css is added to the page if
// it isn't linked already.
import { loadCsv } from "../world/csv.js";

const at = (path) => new URL("../" + path, import.meta.url).href;

// "short" is a shorter name to show under a square, where world.csv's is too long for one line. "world" marks a goal whose
// folder is a 3D world without being an episode (no Story in world.csv), for "Visualize" to go to as well. "page" is where
// the square links when its 3D world is in a folder within the goal's (world/<page>), not world/<name>/ itself. A square for a goal
// with neither (no 3D scene yet) has no data-scene, and its colors are muted while all the goals show (world-goals.css).
export const WORLD_ART = {
  0: { name: "groundwater", color: "#1f7fb6" },
  1: { name: "jobs", color: "#d9443a" },
  2: { name: "food", color: "#4f9e2d" },
  3: { name: "health", color: "#19a08a" },
  4: { name: "education", color: "#9b3fb5" },
  5: { name: "opportunities", color: "#f08a24" },
  6: { name: "water", color: "#26b8dc", world: true, page: "water/carlsbad-desalination-plant/" }, // Carlsbad Desalination Plant
  7: { name: "energy", color: "#f2b51b", world: true }, // Tech Square microgrid
  8: { name: "economy", color: "#a3234f", world: true }, // City Holiday Celebrations: Tech Square
  9: { name: "innovation", color: "#4c55c9" },
  10: { name: "open", color: "#e3308a" },
  11: { name: "biodiversity", color: "#b08a2e", short: "Biodiverse Dev", world: true }, // Heritage Grove
  12: { name: "conservation", color: "#2e7d3a" },
  13: { name: "air", color: "#7c8fa6" },
  14: { name: "aquatic", color: "#0b6f8c" },
  15: { name: "wildlife", color: "#8aa31e" },
  16: { name: "peace", color: "#1f4e85" },
  17: { name: "partners", color: "#4a4f5c" },
  18: { name: "balanced", color: "#c0652d" },
  19: { name: "transit", color: "#e85d75" },
  20: { name: "internet", color: "#6f42c1" },
  21: { name: "space", color: "#c56aa8" },
};
// Kept in this browser, and shared by every page here: the style (the menu's first, Blade Runner, by default; world-goals.css
// draws each), the numbers before the names (off by default) and the checked goals (by folder name). The style menu says
// "Choose your goals..." until one is checked; picking a style then also shows them all.
const STYLES = { bladerunner: "Blade Runner", primaries: "Primaries", utopia: "Utopia", wilderness: "Wilderness", blueprint: "Blueprint", goldenhour: "Golden Hour", letterpress: "Letterpress" };
const STYLE_KEY = "goals.world_style", NUMBERS_KEY = "goals.world_numbers", CHECKED_KEY = "goals.world_checked", CHANGED = "goals-world:changed";
// The button between the style and the numbers goes from the checked goals to all of them in a grid, then in a row, then back.
const DISPLAY = {
  "": { label: "All Goals", title: "Show all the goals", next: "grid" },
  grid: { label: "Grid", title: "Show all the goals in a row", next: "row" },
  row: { label: "Row", title: "Show only the goals you've checked", next: "" },
};
// Where "Visualize" goes: the 3D world of the most recently checked goal with one (a story's episode, or WORLD_ART's
// "world"), or else the first episode (cave, groundwater/). The checked goals are kept in the order they were checked.

function stored(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch { return fallback; }
}
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
  document.dispatchEvent(new CustomEvent(CHANGED)); // Others on this page
}
const checkedGoals = () => { const list = stored(CHECKED_KEY, []); return Array.isArray(list) ? list : []; };
function node(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else n.setAttribute(k, v);
  n.append(...children);
  return n;
}

const asDisplay = (v) => (v === "grid" || v === "row" ? v : "");
/** The hash's display=, "grid", "row" or "" */
export function hashDisplay() { return asDisplay(new URLSearchParams(location.hash.slice(1)).get("display")); }
function setHashDisplay(v) { // Without firing a hash change
  const h = location.hash.slice(1), bare = h && !h.includes("="); // A bare #county is a tab (goals.js hashParams)
  if (!bare && typeof window.goHashQuiet === "function") { window.goHashQuiet(v ? { display: v } : {}, v ? [] : ["display"]); return; }
  const p = new URLSearchParams(bare ? `tab=${h}` : h);
  if (v) p.set("display", v); else p.delete("display");
  history.replaceState(null, "", p.size ? `#${p}` : location.pathname + location.search);
}

let sheet = false;
function addStyles() {
  if (sheet) return;
  sheet = true;
  const href = at("css/world-goals.css");
  if (![...document.styleSheets].some((s) => s.href?.split("?")[0] === href) && ![...document.querySelectorAll("link[rel=stylesheet]")].some((l) => l.href.split("?")[0] === href)) document.head.append(node("link", { rel: "stylesheet", href }));
}

/** Fills an element with the goals and their controls. Without a display they follow the hash's. */
export async function worldGoals(world, { display: own } = {}) {
  addStyles();
  const inHash = own === undefined;
  let mine = asDisplay(own), tiles = []; // { name, tile, box, draw() } in world.csv's order
  const getDisplay = () => (inHash ? hashDisplay() : mine);
  const setDisplay = (v) => { if (inHash) setHashDisplay(v); else mine = v; show(); };

  const style = node("select", {}, node("option", { value: "", hidden: "", text: "Choose your goals..." }), ...Object.entries(STYLES).map(([value, text]) => node("option", { value, text })));
  const rows = node("button", { type: "button", class: "goals-view", "aria-pressed": "false", text: "All Goals" });
  const numbers = node("button", { type: "button", class: "goals-view", "aria-pressed": "false", text: "Numbers" });
  const go = node("a", { class: "goals-view goals-world-go", hidden: "", text: "Visualize" });
  const list = node("div", { class: "goals-world-tiles", hidden: "" });
  world.classList.add("goals-world");
  if (!world.hasAttribute("aria-label")) { world.setAttribute("aria-label", "World goals"); if (world.tagName !== "SECTION") world.setAttribute("role", "region"); }
  world.replaceChildren(node("div", { class: "goals-world-head" }, node("label", { class: "goals-world-style" }, node("span", { class: "goals-sr", text: "Style" }), style), rows, numbers, go), list);

  // Shows the squares for the display: all of them in rows or one line, or only the checked ones, none at first.
  function show() {
    const display = getDisplay(), checked = checkedGoals(), drawn = stored(STYLE_KEY, ""), num = !!stored(NUMBERS_KEY, false);
    world.dataset.style = Object.hasOwn(STYLES, drawn) ? drawn : Object.keys(STYLES)[0];
    world.classList.toggle("goals-world-rows", display === "grid");
    world.classList.toggle("goals-world-picked", !display);
    world.classList.toggle("goals-world-numbers", num);
    numbers.setAttribute("aria-pressed", String(num));
    rows.textContent = DISPLAY[display].label;
    rows.title = DISPLAY[display].title;
    rows.setAttribute("aria-pressed", String(!!display));
    style.value = checked.length ? world.dataset.style : "";
    const goal = [...checked].reverse().map((n) => tiles.find((t) => t.name === n)).find((t) => t?.world); // Checked last first
    go.hidden = !checked.length;
    go.href = goal?.href || at("world/groundwater/");
    let any = false;
    for (const t of tiles) {
      t.box.checked = checked.includes(t.name);
      t.tile.hidden = !display && !t.box.checked;
      if (!t.tile.hidden) { any = true; t.draw(); }
    }
    list.hidden = !any;
  }
  // A brief flash of "Visualize" each time a goal is checked, restarted when one follows another.
  const flashGo = () => {
    go.classList.remove("goals-world-go-flash");
    void go.offsetWidth; // Restarts the animation
    go.classList.add("goals-world-go-flash");
  };
  go.addEventListener("animationend", () => go.classList.remove("goals-world-go-flash"));
  numbers.addEventListener("click", () => store(NUMBERS_KEY, !stored(NUMBERS_KEY, false)));
  rows.addEventListener("click", () => setDisplay(DISPLAY[getDisplay()].next));
  style.addEventListener("change", () => {
    store(STYLE_KEY, style.value);
    if (!checkedGoals().length && !getDisplay()) setDisplay("grid"); // To choose from
  });
  document.addEventListener(CHANGED, show);
  window.addEventListener("storage", (e) => { if ([STYLE_KEY, NUMBERS_KEY, CHECKED_KEY].includes(e.key)) show(); }); // In another tab of this browser
  if (inHash) for (const [target, type] of [[document, "hashChangeEvent"], [window, "hashchange"]]) target.addEventListener(type, show); // localsite's, and the browser's
  show();

  const goals = await loadCsv(at("world.csv")).catch(() => []);
  tiles = goals.filter((g) => WORLD_ART[g.Number]).map((g) => {
    const art = WORLD_ART[g.Number];
    const square = node("div", { class: "goals-world-art", role: "img", "aria-label": g.Goal });
    const name = node("span", { class: "goals-world-name" }, node("span", { class: "goals-world-num", text: `${g.Number}. ` }), art.short || g.Goal);
    const box = node("input", { type: "checkbox", "data-goal": art.name });
    const check = node("label", { class: "goals-world-style goals-world-check", title: g.Goal }, node("span", { class: "goals-sr", text: g.Goal }), box);
    const story = g.Story || "", href = at(`world/${art.page || art.name + "/"}`);
    const tile = node("div", { class: "goals-world-tile" }, node("a", { class: "goals-world-link", href }, square, name), check);
    if (story) tile.dataset.story = story;
    if (story || art.world) tile.dataset.scene = "";
    tile.style.setProperty("--goal-color", art.color);
    box.addEventListener("change", () => {
      const others = checkedGoals().filter((n) => n !== art.name);
      store(CHECKED_KEY, box.checked ? [...others, art.name] : others);
      if (box.checked) flashGo(); // Shown now, by store()'s show()
      if (tile.hidden) (tiles.find((t) => !t.tile.hidden)?.box || rows).focus(); // Unchecked, so it's gone
    });
    let drawn = false; // The icon loads the first time the square shows
    const draw = async () => {
      if (drawn) return;
      drawn = true;
      square.innerHTML = await fetch(at(`world/img/icons/${art.name}.svg`)).then((r) => (r.ok ? r.text() : "")).catch(() => ""); // This site's own file
    };
    return { name: art.name, story, world: !!(story || art.world), href, tile, box, draw };
  });
  world.hidden = !tiles.length; // No world.csv
  list.replaceChildren(...tiles.map((t) => t.tile));
  show();
}

const fill = () => { for (const el of document.querySelectorAll("[data-goals-world]:not(.goals-world-filled)")) { el.classList.add("goals-world-filled"); worldGoals(el, el.dataset.display ? { display: el.dataset.display } : {}); } };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill); else fill();
