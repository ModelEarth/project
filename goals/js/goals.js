// Project Goals page (project/goals/index.html): ask and search through the MCP
// server's REST routes, plus county, data-quality and forecast views. The data
// toggle switches between the live sources (community-data on GitHub, the
// directory API and MCP), the default, and the sample files in data/toy.
// #event=<id> loads ../events/<id>.yaml for the title and text; #event=next
// is Next Mission.

import { hbar, dotWhisker, scatter, spearman } from "./charts.js";
import { parseYamlLite } from "./yaml-lite.js";

// The goals Worker answers at /api/goals, mounted in a webroot (CloudRoot) or
// on its own. ?api= points the page at another deployment.
const params = new URLSearchParams(location.search);
const API = params.get("api") ?? "/api/goals";
const MODELS = "../models/results";
const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat("en-US");

const FLAG_TEXT = {
  name_only: "Veteran focus inferred from the name only; codes don't say so",
  ntee_missing: "Veterans post (IRS subsection 19) with no activity code",
  mailing_only: "Only a PO Box is listed: a mailing point, not a place to visit",
  zip_split: "The ZIP spans several counties, so the county is uncertain",
  zip_unmapped: "The ZIP has no Census match (often a PO Box ZIP)",
  no_filing_period: "No tax filing period on file",
  stale_filing: "Latest tax filing is more than three years old",
  duplicate_name_zip: "Several tax IDs share this name and ZIP",
  code_mismatch: "Veterans post coded outside the military and veterans group",
  state_mismatch: "The ZIP lies mainly in a different state than listed",
  rollup_shortfall: "4-digit industry cells add up to less than the 2-digit total (withheld cells)",
  source_missing_sectors: "A source file is missing whole industry sectors",
  industry_absent_sectors: "Industry sectors not published for the county: unknown, not zero",
  industry_high_noise: "Industry values carry high noise",
  orgs_without_sector81: "Veteran organizations on file, but no membership-organization establishments counted",
  directory_gap: "Directory lists nothing here, but IRS files hold veteran organizations",
  thin_records: "Many directory records here are missing contact or service details",
  no_records: "No records at all: a gap to verify, not a confirmed absence",
  placeholder_postal_code: "Postal code is a placeholder such as 00000",
  address_is_locality: "Street address is just the city or county name",
  no_contact: "No phone or website",
  thin_record: "Few fields filled in",
};
const flagText = (f) => FLAG_TEXT[f] || f.replace(/_/g, " ");

async function api(path, body) {
  const res = await fetch(API + path, body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : undefined);
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
async function local(path) {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return path.endsWith(".csv") ? parseCsv(await res.text()) : res.json();
}
function parseCsv(text) {
  const [head, ...lines] = text.replace(/^﻿/, "").trim().split(/\r?\n/);
  const cols = head.split(",");
  // County summaries have no quoted commas except in Name; rejoin those.
  return lines.map((line) => {
    const parts = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((p) => p.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
    return Object.fromEntries(cols.map((c, i) => [c, parts[i] ?? ""]));
  });
}
function node(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else n.setAttribute(k, v);
  }
  n.append(...children.filter((c) => c != null));
  return n;
}

// --- Hash, event and data mode ---------------------------------------------------

// #event=next&tab=local&data=live&view=center&county=13063. A bare #county (older links)
// is a tab. With localsite loaded, its getHash, goHashQuiet and hashChangeEvent
// are used (localsite/AGENTS.md), so manual edits to the URL are picked up too.
const hasLocalsiteHash = () => typeof getHash === "function";
function hashParams() {
  const h = location.hash.slice(1);
  if (h && !h.includes("=")) return { tab: h };
  return hasLocalsiteHash() ? getHash() : Object.fromEntries(new URLSearchParams(h));
}
// Records page state in the hash without firing a hash change.
function setHash(update) {
  const legacy = location.hash.length > 1 && !location.hash.includes("=");
  if (!legacy && typeof goHashQuiet === "function") {
    const add = {}, remove = [];
    for (const [k, v] of Object.entries(update)) if (v == null || v === "") remove.push(k); else add[k] = v;
    goHashQuiet(add, remove);
    return;
  }
  const next = { ...hashParams(), ...update };
  for (const k of Object.keys(next)) if (next[k] == null || next[k] === "") delete next[k];
  const hash = new URLSearchParams(next).toString();
  history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search);
}

const DEFAULTS = {};
let eventData = null;
async function loadEvent(id) {
  const res = await fetch(`../events/${id}.yaml`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${res.status} events/${id}.yaml`);
  const text = await res.text();
  return window.YAML?.parse ? window.YAML.parse(text) : parseYamlLite(text);
}
// "text [label](href) text": links limited to tel:, sms: and https:.
function linkedText(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(/\[([^\]]+)\]\(((?:tel:|sms:|https:\/\/)[^)\s]+)\)/g)) {
    out.push(text.slice(last, m.index));
    const a = node("a", { href: m[2], text: m[1] });
    if (m[2].startsWith("https:")) { a.target = "_blank"; a.rel = "noopener"; }
    out.push(a);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}
function renderTopinfo(ev) {
  const bar = $("topinfoBar");
  bar.hidden = !ev?.topinfo_text;
  if (bar.hidden) { bar.replaceChildren(); return; }
  bar.setAttribute("aria-label", ev.topinfo_label || "Information");
  bar.replaceChildren(...(ev.topinfo_label ? [node("strong", { text: ev.topinfo_label }), " "] : []), ...linkedText(String(ev.topinfo_text)));
}
async function applyEvent() {
  const id = (hashParams().event || "").replace(/[^a-zA-Z0-9_-]/g, "");
  eventData = null;
  if (id) {
    try { eventData = await loadEvent(id); } catch (err) { console.warn("[goals] event", id, err.message); }
  }
  renderTopinfo(eventData);
  const title = eventData?.mission_name || eventData?.label || DEFAULTS.title;
  $("goalsTitle").textContent = title;
  $("goalsEyebrow").textContent = eventData?.eyebrow || DEFAULTS.eyebrow;
  $("goalsLede").textContent = eventData?.lede || DEFAULTS.lede;
  document.title = eventData?.browser_title || title;
  setHeaderTitle(eventData?.headerTitle);
}

// headerTitle in an event's YAML replaces the localsite header logo with an
// earth icon and that title. The block has localsite's .showEarth class, so a
// click opens the Earth display the same way the Settings earth icon does
// (navigation.js). #headerLogo comes from localsite's template, so it's
// awaited with localsite's onElmReady (localsite/AGENTS.md). localsite then
// sets its logo inside it, so the whole header is watched and the title put
// back in the current #headerLogo whenever localsite rewrites it. With no
// headerTitle, localsite's logo returns.
let headerTitle = "", savedLogo = null, headerWatched = false;
function setHeaderTitle(title) {
  headerTitle = String(title || "").trim();
  console.info("[goals] headerTitle:", headerTitle || "(none)");
  // CSS hides localsite's #headerLocTitleHolder while the title is shown.
  document.documentElement.classList.toggle("goals-has-header-title", Boolean(headerTitle));
  if (!headerTitle && !savedLogo) return;
  if (typeof window.onElmReady !== "function") { console.warn("[goals] headerTitle skipped: localsite's onElmReady isn't loaded"); return; }
  window.onElmReady("#headerLogo", (logo) => {
    if (!headerWatched) {
      headerWatched = true;
      new MutationObserver(renderHeaderTitle).observe(logo.closest("#headerbar") || document.body, { childList: true, subtree: true });
    }
    renderHeaderTitle();
  });
}
function renderHeaderTitle() {
  const logo = document.getElementById("headerLogo");
  if (!logo) return;
  const ours = logo.querySelector(":scope > .goals-header-title");
  if (headerTitle) {
    if (ours) {
      if (ours.lastChild.textContent !== headerTitle) ours.lastChild.textContent = headerTitle;
      return;
    }
    savedLogo = { html: logo.innerHTML, bg: logo.style.backgroundImage };
    logo.style.backgroundImage = "none";
    logo.replaceChildren(node("div", { class: "showEarth goals-header-title", role: "button", tabindex: "0", title: "Show Earth" },
      node("i", { class: "material-icons", "aria-hidden": "true", text: "\ue894" }),
      node("span", { text: headerTitle })));
  } else if (ours) {
    logo.innerHTML = savedLogo?.html || "";
    logo.style.backgroundImage = savedLogo?.bg || "";
    savedLogo = null;
  }
}
// Enter or Space on the header title clicks it, as for a button. (The Earth map's scroll cover is
// localsite's, shared with other pages: initEarthScrollCover() in localsite.js.)
document.addEventListener("keydown", (e) => {
  const btn = e.target.closest?.(".goals-header-title");
  if ((e.key === "Enter" || e.key === " ") && btn) { e.preventDefault(); btn.click(); }
});

// view=hero (default): photos behind the page. While the play button is on, they fade to a
// random next one every 15 seconds. view=center: the centered layout, no photos.
const HERO_MS = 15000;
let heroList = [], heroTimer = null, heroShown = -1, heroLayer = 0, defaultHero = null, heroPlaying = false;
function heroView() { return hashParams().view !== "center"; }
// The event whose hero_images and hero_atmosphere apply: the open one, or with
// no event open, Next Mission's (the default).
async function heroEvent() {
  if (hashParams().event) return eventData || {};
  if (!defaultHero) defaultHero = loadEvent("next").catch(() => ({}));
  return defaultHero;
}
function showHero(i) {
  const img = heroList[i];
  if (!img?.url) return;
  heroShown = i; // Now, so steps in a row go on from here before it loads
  const pre = new Image();
  pre.onload = () => {
    const layers = $("heroBg").querySelectorAll("img");
    // The first photo shows at once, without the fade from the page's color.
    const first = ![...layers].some((l) => l.classList.contains("on"));
    heroLayer = 1 - heroLayer;
    layers[heroLayer].src = img.url;
    $("heroBg").classList.toggle("goals-bg-instant", first);
    layers[heroLayer].classList.add("on");
    if (first) requestAnimationFrame(() => requestAnimationFrame(() => $("heroBg").classList.remove("goals-bg-instant")));
    layers[1 - heroLayer].classList.remove("on");
    const credit = $("heroCredit");
    credit.replaceChildren();
    if (img.credit) credit.append("Photo: ", img.link ? node("a", { href: img.link, target: "_blank", rel: "noopener", text: img.credit }) : img.credit, " / " + (img.source || "Unsplash") + (img.license ? ", " + img.license : ""));
  };
  pre.src = img.url;
}
function nextHero() {
  if (document.hidden || heroList.length < 2) return;
  let i = heroShown;
  while (i === heroShown) i = Math.floor(Math.random() * heroList.length);
  showHero(i);
}
// #fullscreen holds the photos and, once localsite's .showEarth opens it, the
// Earth map (#mainEarthDisplay) over them. While it or another layer covers
// them, the photos stop changing, and the play button is the map's. The voice
// widget's canvas and words (voice-chat-*, engine/js/voice-chat.js), the talk circle
// (talk-circle-*, engine/js/talk-circle.js) and localsite's lone filter toggle
// (filterToggleLone, localsite.js) don't count.
function heroCovered() {
  return [...$("fullscreen").children].some((el) => el.id !== "heroBg" && el.id !== "earthPlayPauseButton" && !/\b(voice-chat-|talk-circle-|filterToggleLone\b)/.test(el.getAttribute("class") || "") && !el.hidden && el.style.display !== "none" && getComputedStyle(el).display !== "none");
}
function syncHero() {
  const covered = heroCovered();
  const was = $("fullscreen").classList.contains("goals-hero-covered");
  $("fullscreen").classList.toggle("goals-hero-covered", covered);
  if (covered !== was) placeTalkCircle();
  const run = heroView() && !covered && heroPlaying && heroList.length > 1;
  if (run && !heroTimer) heroTimer = setInterval(nextHero, HERO_MS);
  else if (!run && heroTimer) { clearInterval(heroTimer); heroTimer = null; }
  const btn = $("earthPlayPauseButton");
  const playing = btn.querySelector(".play-pause-icon")?.textContent === "pause";
  const label = !covered ? (heroPlaying ? "Pause" : "Play") : playing ? "Pause map playback" : "Play map playback"; // localsite's labels for the map
  // During a conversation the voice widget has the button for Claude ("Pause Claude", "Resume Claude"), and puts the page's label back after.
  if (/ Claude$/.test(btn.title)) return;
  if (btn.title !== label) { btn.title = label; btn.setAttribute("aria-label", label); }
  // Over the photos the icon is theirs: pause while they advance. Over the map, localsite sets it.
  const icon = btn.querySelector(".play-pause-icon");
  const iconName = heroPlaying ? "pause" : "play_arrow";
  if (!covered && icon && icon.textContent !== iconName) icon.textContent = iconName;
}
// Over the photos, the play button shows the next one, advances them every HERO_MS
// with its icon at pause, and turns on the left and right arrow keys for stepping
// through them. Clicked again, it stops advancing. Over the map, the click goes
// on to localsite's play/pause for it (nouislider.min.js).
let heroKeys = false;
function stepHero(by) {
  if (heroList.length < 2) return;
  showHero((Math.max(0, heroShown) + by + heroList.length) % heroList.length);
  clearInterval(heroTimer); // A full HERO_MS before the next change
  heroTimer = null;
  syncHero();
}
function heroButton(e) {
  if (!e.target.closest?.("#earthPlayPauseButton") || !heroView() || heroCovered()) return;
  if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  e.stopPropagation(); // Captured on document, so localsite's listeners on the button don't run
  heroKeys = true;
  heroPlaying = !heroPlaying;
  if (heroPlaying) stepHero(1);
  else syncHero();
}
function heroArrowKeys(e) {
  if (!heroKeys || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (!heroView() || heroCovered() || e.target.closest?.('input, textarea, select, [contenteditable], [role="tablist"]')) return;
  e.preventDefault();
  stepHero(e.key === "ArrowRight" ? 1 : -1);
}
// How far #goalsPage starts below the top of the page, as --header-h for
// --fullscreen-height (goals.css), the min-heights that keep the footer below
// the fold. Rechecked when the page resizes. Not counting localsite's countries,
// states or counties panel, while it pushes #fullscreen and the page down
// (--fullscreen-pushed, .fullscreenPushed in localsite/css/base.css). Then
// #fullscreen's top is measured, where the page is moved up to.
function fitPageHeight() {
  const root = document.documentElement;
  const pushed = root.classList.contains("fullscreenPushed") ? parseFloat(root.style.getPropertyValue("--fullscreen-pushed")) || 0 : 0;
  const g = pushed ? $("fullscreen") : $("goalsPage");
  const top = Math.max(0, Math.round(g.getBoundingClientRect().top + window.scrollY - pushed));
  if (root.style.getPropertyValue("--header-h") !== `${top}px`) root.style.setProperty("--header-h", `${top}px`);
}

async function applyView() {
  const hero = heroView();
  document.documentElement.classList.toggle("goals-view-hero", hero);
  alignAside();
  fitPageHeight();
  clearInterval(heroTimer);
  heroTimer = null;
  if (!hero) { syncHero(); placeTalkCircle(); return; }
  const ev = await heroEvent();
  if (talkResults?.sections.size) window.TalkCircle?.setQuestions([RESULTS_QUESTION], resultsContext());
  else window.TalkCircle?.setQuestions(ev.talk_circle_questions);
  // hero_atmosphere: true adds the moving focus and color (.goals-focus, .goals-aurora, goals.css). The light YAML parser gives "true".
  $("heroBg").classList.toggle("goals-bg-atmosphere", ev.hero_atmosphere === true || ev.hero_atmosphere === "true");
  const list = ev.hero_images || [];
  if (list !== heroList) { heroList = list; heroShown = -1; }
  if (!heroList.length) { for (const l of $("heroBg").querySelectorAll("img")) l.classList.remove("on"); $("heroCredit").replaceChildren(); return; }
  if (heroShown < 0) showHero(Math.floor(Math.random() * heroList.length));
  syncHero();
}

// Sample: files in data/toy (no network beyond this site). Live (the default): the
// sources in pipeline/sources.json, fetched from the browser (both allow any origin).
let dataMode = "live";
const modeOf = (v) => (v === "toy" || v === "sample" ? "sample" : "live"); // data=toy in the hash
let sourceList = null;
async function sources() {
  if (!sourceList) sourceList = (await local("pipeline/sources.json")).sources;
  return sourceList;
}
async function source(id) {
  const s = (await sources()).find((x) => x.source_id === id);
  if (!s) throw new Error(`No source ${id} in pipeline/sources.json`);
  return s;
}
const liveCache = new Map();
function cached(key, load) {
  if (!liveCache.has(key)) liveCache.set(key, load().catch((err) => { liveCache.delete(key); throw err; }));
  return liveCache.get(key);
}
// Live displays from an outside API (not this site's Worker, Data Commons or a .csv file)
// wait for a "Display ..." button, unless the person chose that display already, picked
// Live Data in its panel, or the browser has the data from the last day.
const shown = new Set();
const STORE = "goals.live.";
function stored(key) {
  try {
    const s = JSON.parse(localStorage.getItem(STORE + key));
    return s && Date.now() - s.t < 864e5 ? s.data : null;
  } catch { return null; }
}
function store(key, data) {
  try { localStorage.setItem(STORE + key, JSON.stringify({ t: Date.now(), data })); } catch { /* storage full or blocked */ }
}
const ready = (key, display) => shown.has(display) || liveCache.has(key) || stored(key) !== null;
function outside(key, load) {
  return cached(key, async () => {
    const s = stored(key);
    if (s !== null) return s;
    const data = await load();
    store(key, data);
    return data;
  });
}
function displayButton(target, display, label, urls, redraw) {
  const b = node("button", { type: "button", class: "goals-btn", text: `Display ${label}` });
  b.addEventListener("click", () => { shown.add(display); target.textContent = "Loading…"; redraw(); });
  const calls = node("p", { class: "goals-note goals-display-urls" }, urls.length > 1 ? "Calls these outside APIs:" : "Calls this outside API:",
    ...urls.flatMap((u) => [node("br"), node("a", { href: u, target: "_blank", rel: "noopener", text: u })]));
  target.replaceChildren(b, calls);
}
// The display each panel's Live Data choice brings in.
const PANEL_DISPLAY = { local: "coverage", quality: "quality" };

const directoryBase = async () => (await source("upstream-directory")).api_url.replace(/\/$/, "");
const coverageUrl = (base, state) => `${base}/api/coverage?level=county&state=${state}`;
async function directoryCoverage(state) {
  const base = await directoryBase();
  return outside(`coverage-${state}`, async () => {
    const res = await fetch(coverageUrl(base, state));
    if (!res.ok) throw new Error(`Directory API ${res.status}`);
    return res.json();
  });
}
async function communityIndustries(state, year) {
  const tpl = (await source("community-industries")).url_template;
  const url = tpl.replaceAll("{state}", state).replace("{level}", "2").replace("{year}", year);
  return cached(url, async () => ({ url, rows: await local(url) }));
}
const industryYear = () => Number(eventData?.data?.industry_year) || prepulled.year || 2023;
const sampleScope = () => eventData?.data?.sample_scope || "AL-FL-GA-NC-SC-TN";

const MODE_NOTE = {
  live: "Live Data: community-data on GitHub, fetched now, and outside APIs once you choose Display. Population and IRS counts come from the pipeline.",
  sample: "Toy Data: files in data/toy, made by pipeline/county_pipeline.py. Ask always uses the live directory.",
  prepulled: "Pre-pulled Data: copies in data/toy of the live industry levels and directory counts, refreshed by the goals-data workflow.",
};
// Industries' Toy Data is a copy of its Live Data, so it's called Pre-pulled Data there.
const modeNote = (sel) => MODE_NOTE[dataMode === "sample" && sel.closest('[data-panel="local"]') ? "prepulled" : dataMode];
function setDataMode(mode, redraw = true) {
  dataMode = modeOf(mode);
  for (const sel of document.querySelectorAll("select[data-source]")) { sel.value = dataMode; sel.title = modeNote(sel); }
  if (!redraw) return;
  if (drawn.has("local")) { drawCounty(); drawAgreement(); }
  if (drawn.has("quality")) drawQualityView();
}

// Cities that searches placed ZIPs in (search_nearby's place), so example chips
// can name a ZIP's city without looking it up.
const CITY_KEY = "goals.zip_cities";
const chipLabels = [];
function zipCities() {
  try { return JSON.parse(localStorage.getItem(CITY_KEY)) || {}; } catch { return {}; }
}
function saveCity(zip, city) {
  const all = zipCities();
  if (!/^\d{5}$/.test(zip || "") || !city || all[zip] === city) return;
  all[zip] = city;
  try { localStorage.setItem(CITY_KEY, JSON.stringify(all)); } catch { /* storage blocked */ }
  chipLabels.forEach((f) => f());
}
const nearZip = (zip) => (zipCities()[zip] ? `in ${zipCities()[zip]}` : `near ${zip}`);

// The last ZIP the person typed, restored on reload. Example chips fill their
// own ZIP without replacing it.
const ZIP_KEY = "goals.postal_code";
function savedZip() {
  try { return localStorage.getItem(ZIP_KEY) || ""; } catch { return ""; }
}
function saveZip(zip) {
  try { if (/^\d{5}$/.test(zip)) localStorage.setItem(ZIP_KEY, zip); else if (!zip) localStorage.removeItem(ZIP_KEY); } catch { /* storage blocked */ }
}

// --- Location services (pipeline/services.json) ------------------------------

// The catalog with each service's state on the Worker (list_services: live,
// needs_key or planned), or as the file has it when the API isn't reachable.
// Checked services persist in this browser; a first visit checks the
// catalog's default_selected. The directory (veteran-directory) answers Ask
// and fills the cards; every other checked service gets its own section.
const DIRECTORY = "veteran-directory";
const PICKS_KEY = "goals.services", AUDIENCE_KEY = "goals.audience", PLANNED_KEY = "goals.show_planned", DETAILS_KEY = "goals.show_details";
let catalog = null;
let picked = new Set();
async function loadCatalog() {
  try {
    catalog = await api("/tools/list_services");
  } catch (err) {
    console.warn("[goals] list_services unavailable, reading pipeline/services.json:", err.message);
    const file = await local("pipeline/services.json");
    const state = { live: "live", key: "needs_key" };
    catalog = { ...file, offline: true, services: file.services.map((s) => ({ ...s, state: state[s.status] || "planned", needs_env: s.requires_env })) };
  }
  catalog.byId = Object.fromEntries(catalog.services.map((s) => [s.id, s]));
  return catalog;
}
function storedJson(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch { return fallback; }
}
function storeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
}
// The example buttons (Housing help, ...) check their services without saving them, so the next
// visit starts from the person's own choices. A checkbox clicked after that saves what's checked.
function setPicks(ids, { save = true } = {}) {
  picked = new Set(ids);
  if (save) storeJson(PICKS_KEY, [...picked]);
  syncPicks();
}
function setPicked(id, on) {
  const next = new Set(picked);
  if (on) next.add(id); else next.delete(id);
  setPicks([...next]);
}
// Every checkbox for a service (the row, More services, the Data tab) follows
// picked; the row's checked extras after the featured 10 are redrawn.
function syncPicks() {
  for (const box of document.querySelectorAll("input[data-service]")) box.checked = picked.has(box.dataset.service);
  const extras = $("servicePickExtras");
  if (extras) extras.replaceChildren(...[...picked].filter((id) => !catalog.featured.includes(id)).map((id) => catalog.byId[id]).filter(Boolean).map((s) => pickBox(s, true)));
  // The category dropdown is the directory's.
  $("askCategory").hidden = !picked.has(DIRECTORY);
  const count = $("servicePickCount");
  if (count) count.textContent = picked.size ? `${picked.size} checked` : "";
}
const STATE_TEXT = { needs_key: "needs key", planned: "planned" };
function pickBox(s, short = false) {
  const box = node("input", { type: "checkbox", "data-service": s.id });
  box.checked = picked.has(s.id);
  box.disabled = s.state !== "live";
  box.addEventListener("change", () => setPicked(s.id, box.checked));
  const tip = [s.summary, s.state === "needs_key" && s.needs_env?.length ? `Needs ${s.needs_env.join(" and ")} on the Worker.` : null, s.state === "planned" ? "Planned: not yet connected." : null].filter(Boolean).join(" ");
  return node("label", { class: `goals-pick${s.state !== "live" ? " goals-pick-off" : ""}`, title: tip },
    box, short ? s.short || s.title : s.title,
    STATE_TEXT[s.state] ? node("span", { class: "goals-state", text: STATE_TEXT[s.state] }) : null);
}

async function initPicks() {
  try { await loadCatalog(); } catch (err) { console.warn("[goals] services catalog unavailable:", err.message); return; }
  const live = catalog.services.filter((s) => s.state === "live").map((s) => s.id);
  picked = new Set(storedJson(PICKS_KEY, catalog.default_selected).filter((id) => live.includes(id)));
  const more = node("button", { type: "button", class: "goals-more-link", "aria-expanded": "false", "aria-controls": "servicePickMore", text: `More services (${catalog.services.length - catalog.featured.length})` });
  more.addEventListener("click", () => {
    const open = more.getAttribute("aria-expanded") !== "true";
    more.setAttribute("aria-expanded", String(open));
    $("servicePickMore").hidden = !open;
    if (open) renderCatalog($("servicePickMore"));
  });
  $("servicePickRow").replaceChildren(
    ...catalog.featured.map((id) => catalog.byId[id]).filter((s) => s && keyShown(s)).map((s) => pickBox(s, true)),
    node("span", { id: "servicePickExtras", class: "goals-picks-extras" }),
    more,
    node("div", { class: "goals-audiences goals-picks-planned" }, detailsButton({ openMore: true }), plannedButton()),
  );
  $("servicePicks").hidden = false;
  syncPicks();
  if (drawn.has("data")) renderCatalog($("serviceCatalog"), { full: true });
}

// Dev mode: the devmode cookie is "dev" (localsite's Settings sets it).
function devMode() {
  return document.cookie.split("; ").some((c) => c === "devmode=dev");
}
// Services that need a key on the Worker (needs_key) are listed only in dev mode.
const keyShown = (s) => s.state !== "needs_key" || devMode();
// Planned button, right of More services and on the Data tab, only in dev mode:
// one setting, kept in this browser and off by default, that shows planned
// services (not yet connected) in both catalogs. Outside dev mode there's no
// button and planned services stay hidden.
function plannedButton() {
  if (!devMode()) return null;
  const b = node("button", { type: "button", class: "goals-planned", "aria-pressed": String(storedJson(PLANNED_KEY, false)), title: "Planned services aren't connected yet", text: "Planned" });
  b.addEventListener("click", () => {
    const on = !storedJson(PLANNED_KEY, false);
    storeJson(PLANNED_KEY, on);
    for (const x of document.querySelectorAll(".goals-planned")) x.setAttribute("aria-pressed", String(on));
    redrawCatalogs();
  });
  return b;
}
// Details button, left of Planned on the Data tab and right of More services on the Goals tab:
// kept in this browser and off by default, it shows each service's summary and publisher under
// its checkbox in both catalogs. On the Goals tab, turning it on opens More services to show them.
function detailsButton({ openMore = false } = {}) {
  const b = node("button", { type: "button", class: "goals-details", "aria-pressed": String(storedJson(DETAILS_KEY, false)), title: "Show each service's summary and publisher", text: "Details" });
  b.addEventListener("click", () => {
    const on = !storedJson(DETAILS_KEY, false);
    storeJson(DETAILS_KEY, on);
    for (const x of document.querySelectorAll(".goals-details")) x.setAttribute("aria-pressed", String(on));
    const more = document.querySelector(".goals-more-link");
    if (openMore && on && more?.getAttribute("aria-expanded") !== "true") more.click();
    else redrawCatalogs();
  });
  return b;
}
// Redraws the More services panel and the Data tab's catalog, where drawn.
function redrawCatalogs() {
  for (const el of [$("servicePickMore"), $("serviceCatalog")]) if (el && !el.hidden && el.childNodes.length) renderCatalog(el, { full: el.id === "serviceCatalog" });
}

// The catalog by category, filtered to one audience (kept in this browser). Both the
// More services panel and the Data tab (full) add each service's summary and
// publisher while Details is on. Planned services show while Planned is on. A service
// shows once, under the first of its categories that the audience has.
function renderCatalog(box, { full = false } = {}) {
  if (!catalog) { box.textContent = "The services catalog isn't loaded."; return; }
  const aud = storedJson(AUDIENCE_KEY, "");
  const filters = node("div", { class: "goals-audiences", role: "group", "aria-label": "Audience" },
    ...[{ id: "", label: "All" }, ...catalog.audiences].map((a) => {
      const b = node("button", { type: "button", "aria-pressed": String(a.id === aud), text: a.label });
      b.addEventListener("click", () => { storeJson(AUDIENCE_KEY, a.id); redrawCatalogs(); });
      return b;
    }));
  const showPlanned = devMode() && storedJson(PLANNED_KEY, false);
  const details = storedJson(DETAILS_KEY, false);
  const bar = full ? node("div", { class: "goals-catalog-bar" }, filters, node("div", { class: "goals-audiences" }, detailsButton(), plannedButton())) : filters;
  const ORDER = { live: 0, needs_key: 1, planned: 2 };
  const cats = catalog.categories.filter((c) => !aud || c.audiences.includes(aud));
  const shown = new Set(cats.map((c) => c.id));
  const home = (s) => s.categories.find((c) => shown.has(c));
  const groups = cats.map((c) => {
    const list = catalog.services.filter((s) => home(s) === c.id && (showPlanned || s.state !== "planned") && keyShown(s)).sort((a, b) => ORDER[a.state] - ORDER[b.state]);
    if (!list.length) return null;
    return node("div", { class: "goals-catgroup" }, node("h4", { text: c.title }), node("ul", {}, ...list.map((s) => node("li", {},
      pickBox(s),
      details && s.summary ? node("span", { class: "goals-svc-sum", text: s.summary + ". " }) : null,
      details && s.landing_page ? node("a", { href: s.landing_page, target: "_blank", rel: "noopener", class: "goals-svc-pub", text: s.publisher || "Source" }) : null,
    ))));
  });
  const n = (st) => catalog.services.filter((s) => s.state === st && home(s)).length;
  const head = node("p", { class: "goals-catalog-count" },
    `${n("live")} live, ${devMode() ? `${n("needs_key")} needing a key, ` : ""}${n("planned")} planned`, catalog.offline ? " (the API isn't reachable, so searches won't run)" : "", ". ",
    full ? "" : node("span", { id: "servicePickCount" }));
  const parts = [bar, head, node("div", { class: `goals-catalog-grid${full ? " goals-catalog-full" : ""}${details ? " goals-catalog-details" : ""}` }, ...groups.filter(Boolean))];
  if (!full) {
    const done = node("button", { type: "button", class: "goals-btn goals-btn-ghost", text: "Done" });
    done.addEventListener("click", () => { const more = document.querySelector(".goals-more-link"); more?.click(); more?.focus(); });
    parts.push(node("p", { class: "goals-picks-done" }, done));
  }
  box.replaceChildren(...parts);
  syncPicks();
}

// --- Ask and search ----------------------------------------------------------

function renderSafety(safety) {
  const box = $("safety");
  box.replaceChildren();
  box.hidden = !safety;
  if (!safety) return;
  box.append(node("strong", { text: safety.message }));
  const ul = node("ul");
  for (const l of safety.lines) {
    const href = l.channel === "phone" ? `tel:${l.value}` : l.channel === "sms" ? `sms:${l.value}` : l.value;
    ul.append(node("li", {}, node("a", { href, text: l.name }), ` — ${l.how}`));
  }
  box.append(ul);
}

function renderCitations(target, citations = []) {
  target.replaceChildren();
  if (!citations.length) return;
  target.append("Sources: ");
  citations.forEach((c, i) => {
    if (i) target.append(" · ");
    const label = [c.publisher || c.title || c.source_id, c.license].filter(Boolean).join(", ");
    target.append(c.url ? node("a", { href: c.url, target: "_blank", rel: "noopener", text: label }) : label);
  });
}

function card(r) {
  const meta = [r.address?.street, r.address?.locality, r.address?.region, r.address?.postal_code].filter(Boolean).join(", ");
  const detail = [r.detail, r.date].filter(Boolean).join(" · ");
  const flags = node("div", { class: "goals-flags" });
  if (!r.flags.length) flags.append(node("span", { class: "goals-flag ok", text: "No flags" }));
  for (const f of r.flags) flags.append(node("span", { class: "goals-flag", title: flagText(f), text: f.replace(/_/g, " ") }));
  const links = node("div", { class: "goals-meta" });
  if (r.phone) links.append(node("a", { href: `tel:${r.phone.replace(/[^\d+]/g, "")}`, text: r.phone }));
  // Places with an address or phone have a website; postings, profiles and articles open to their page.
  const site = r.address?.street || r.phone ? "Website" : "Open";
  if (r.url) { if (r.phone) links.append(" · "); links.append(node("a", { href: r.url, target: "_blank", rel: "noopener", text: site })); }
  if (r.source_url) { if (links.childNodes.length) links.append(" · "); links.append(node("a", { href: r.source_url, target: "_blank", rel: "noopener", text: "Source record" })); }
  const report = node("button", { type: "button", text: "Report a problem" });
  report.addEventListener("click", () => openCorrection(r));
  return node("article", { class: "goals-card" },
    node("span", { class: "goals-cat", text: [r.category_label || r.category, r.distance_miles != null ? `${r.distance_miles} mi` : null].filter(Boolean).join(" · ") }),
    node("h3", { text: r.name }),
    detail ? node("div", { class: "goals-meta goals-detail", text: detail }) : null,
    meta ? node("div", { class: "goals-meta", text: meta }) : null,
    links.childNodes.length ? links : null,
    flags,
    node("div", { class: "goals-actions" }, report, ` · ${r.review_state}`),
  );
}

// While results show, the hero's text and service checkboxes minimize, and its toggle (#heroToggle) brings them back.
// Each new search minimizes them again.
function setHeroMin(min) {
  const toggle = $("heroToggle");
  toggle.hidden = false;
  document.querySelector(".goals-hero").classList.toggle("goals-hero-min", min);
  toggle.textContent = min ? "Show filters" : "Hide filters";
  toggle.setAttribute("aria-expanded", String(!min));
}
function initHeroToggle() {
  $("heroToggle").addEventListener("click", () => setHeroMin(!document.querySelector(".goals-hero").classList.contains("goals-hero-min")));
}

// The directory's part of the results (the Ask answer and its cards). With no
// cards, it moves below the other services' found results, into #emptyResults.
function renderResults(data) {
  $("results").hidden = false;
  if ($("heroToggle").hidden) setHeroMin(true);
  renderSafety(data.safety);
  $("answer").textContent = data.answer || "";
  const recs = data.records || [];
  if (!recs.length) $("emptyResults").prepend($("directoryResults"));
  const flagged = recs.filter((r) => r.flags.length);
  const text = `${recs.length} results${data.total_available ? ` of ${nf.format(data.total_available)}` : ""}. ${flagged.length} carry quality flags; hover a flag for what it means. Confirm details with the provider.`;
  // "quality flags" narrows the cards to the flagged ones, and "Show all" brings the rest back.
  const show = (only) => {
    $("records").replaceChildren(...(only ? flagged : recs).map(card));
    if (!recs.length) $("flagSummary").textContent = "No matching services. Try a nearby ZIP or broader words.";
    else $("flagSummary").replaceChildren(...flagNote(text, only, flagged.length, recs.length, show));
  };
  show(false);
  renderCitations($("resultCites"), data.citations);
  talkAboutResults(catalog?.byId[DIRECTORY]?.title || "Directory", recs);
}

// While results show, the Talk Circle asks about them, with the results on screen as Claude's context. Each search
// starts a new set (beginResults), and each service's results join it as they arrive.
const RESULTS_QUESTION = "What would you like to know about these results?";
let talkResults = null;
function talkAboutResults(title, records) {
  if (!talkResults || !records?.length) return;
  talkResults.sections.set(title, records);
  window.TalkCircle?.setQuestions([RESULTS_QUESTION], resultsContext());
}
function resultsContext() {
  const { text, zip } = talkResults;
  const line = (r) => "- " + [r.name, r.category_label || r.category, [r.address?.locality, r.address?.region].filter(Boolean).join(", "),
    r.distance_miles != null ? `${r.distance_miles} mi` : null, r.detail, r.flags.length ? `quality flags: ${r.flags.join(", ")}` : null].filter(Boolean).join(" · ");
  const sections = [...talkResults.sections].map(([title, recs]) => `${title}:\n${recs.map(line).join("\n")}`);
  return `I searched the Project Goals page${text ? ` for "${text}"` : ""}${zip ? ` near ${zip}` : ""}. These are the results:\n\n${sections.join("\n\n")}\n\n`
    + "You're talking with me through the page's conversation circle, which asks the question that follows. Answer from these results in a few short spoken sentences, and say so when something isn't in them.";
}
// A results note with "quality flags" as a link that shows only the flagged results
// (go(true)). While only those show, it says so with a link back to all (go(false)).
function flagNote(text, only, flagged, all, go) {
  const link = (label, to) => {
    const a = node("a", { href: "#", class: "goals-flaglink", text: label });
    a.addEventListener("click", (e) => { e.preventDefault(); go(to); });
    return a;
  };
  if (only) return [`Showing the ${nf.format(flagged)} with quality flags. `, link(`Show all ${nf.format(all)}`, false)];
  const i = text.indexOf("quality flags");
  if (!flagged || i < 0) return [text];
  return [text.slice(0, i), link("quality flags", true), text.slice(i + "quality flags".length)];
}

// Clears the results for a new search: "Working…" where the directory's answer
// goes when it's checked, and a section per other checked service.
function beginResults(text, zip) {
  talkResults = { text, zip, sections: new Map() };
  for (const b of document.querySelectorAll("#askForm button")) b.disabled = true;
  $("results").hidden = false;
  setHeroMin(true);
  renderSafety(null);
  $("serviceResults").before($("directoryResults")); // Back above the services, from #emptyResults
  $("emptyResults").replaceChildren();
  $("answer").textContent = picked.has(DIRECTORY) ? "Working…" : "";
  $("records").replaceChildren();
  $("flagSummary").textContent = "";
  $("resultCites").replaceChildren();
  const searches = serviceSearches(text, zip);
  if (!picked.size) $("answer").textContent = "Check a service above to search.";
  $("results").scrollIntoView({ behavior: "smooth", block: "start" });
  return searches;
}
function endResults() {
  for (const b of document.querySelectorAll("#askForm button")) b.disabled = false;
}

async function ask(evt) {
  evt?.preventDefault();
  const message = $("askText").value.trim();
  if (!message) return;
  const zip = $("askZip").value.trim();
  const jobs = [beginResults(message, zip)];
  if (picked.has(DIRECTORY)) {
    jobs.push(api("/ask", { message, postal_code: zip || undefined }).then(renderResults).catch((err) => {
      $("answer").textContent = `Couldn't reach the service: ${err.message}`;
    }));
  }
  await Promise.allSettled(jobs);
  endResults();
}

async function listServices() {
  const q = new URLSearchParams();
  const text = $("askText").value.trim();
  const zip = $("askZip").value.trim();
  if (text) q.set("text", text);
  if (zip) q.set("postal_code", zip);
  if ($("askCategory").value) q.set("category", $("askCategory").value);
  if (!text && !zip) { $("askZip").focus(); return; }
  q.set("limit", "12");
  const jobs = [beginResults(text, zip)];
  if (picked.has(DIRECTORY)) {
    jobs.push((async () => {
      const data = dataMode === "sample" ? await sampleSearch(text, zip, $("askCategory").value) : await api(`/tools/search_services?${q}`);
      data.answer = data.narration;
      renderResults(data);
    })().catch((err) => { $("answer").textContent = `Couldn't reach the service: ${err.message}`; }));
  }
  await Promise.allSettled(jobs);
  endResults();
}

// One section per checked service other than the directory, each filled from
// search_nearby as it answers (OpenStreetMap ones can take half a minute).
// A service that finds nothing moves to #emptyResults, after the found results.
// Always live data: the Toy Data setting applies to the directory's list.
// Each asks for up to 50 (search_nearby's most) and shows 20 at a time, with
// paging and the Condensed/Expanded toggle at the right of its title.
const SERVICE_LIMIT = 50, PAGE_SIZE = 20;
async function serviceSearches(text, zip) {
  const ids = [...picked].filter((id) => id !== DIRECTORY && catalog?.byId[id]?.state === "live");
  const box = $("serviceResults");
  box.replaceChildren();
  await Promise.allSettled(ids.map(async (id) => {
    const s = catalog.byId[id];
    const note = node("p", { class: "goals-svc-note", text: "Searching…" });
    const cards = node("div", { class: "goals-cards" });
    const cite = node("p", { class: "goals-cite" });
    const tools = node("div", { class: "goals-svc-tools" });
    const head = node("div", { class: "goals-svc-head" }, node("h3", { text: s.title }), tools);
    const sec = node("section", { class: "goals-svc", "data-service": id }, head, note, cards, cite);
    box.append(sec);
    const q = new URLSearchParams({ service: id, limit: String(SERVICE_LIMIT) });
    if (text) q.set("text", text);
    if (zip) q.set("postal_code", zip);
    try {
      const d = await api(`/tools/search_nearby?${q}`);
      saveCity(d.place?.postal_code, d.place?.locality);
      if (d.safety) renderSafety(d.safety);
      const more = d.total_available > d.records.length ? ` ${nf.format(d.total_available)} in all.` : "";
      if (!d.records.length) {
        note.textContent = `Nothing found${d.place?.postal_code ? ` near ${d.place.postal_code}` : ""}. A record's absence isn't proof a service is missing.`;
        $("emptyResults").append(sec);
        return;
      }
      // "quality flags" in the note narrows the cards to the flagged ones, which show their flags even condensed.
      const flagged = d.records.filter((r) => r.flags.length);
      let only = false;
      const show = (page) => {
        const list = only ? flagged : d.records;
        cards.replaceChildren(...list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(card));
        tools.replaceChildren(...[pager(page, list.length, show), viewButton()].filter(Boolean)); // No pager for one page
        note.replaceChildren(...flagNote(`${d.narration}${more}`, only, flagged.length, d.records.length, (to) => { only = to; show(0); }));
        sec.classList.toggle("goals-svc-flagged", only);
      };
      show(0);
      renderCitations(cite, d.citations);
      talkAboutResults(s.title, d.records);
    } catch (err) {
      note.textContent = err.message;
      sec.classList.add("goals-svc-err");
    }
  }));
}
// Previous, "1–20 of 48" and next, for a section with more than a page of results.
function pager(page, count, go) {
  const last = Math.ceil(count / PAGE_SIZE) - 1;
  if (last < 1) return null;
  const step = (label, to, text) => {
    const b = node("button", { type: "button", "aria-label": label, title: label, text });
    if (to < 0 || to > last) b.disabled = true; else b.addEventListener("click", () => go(to));
    return b;
  };
  const from = page * PAGE_SIZE + 1, to = Math.min(count, (page + 1) * PAGE_SIZE);
  return node("div", { class: "goals-pager" },
    step("Previous page", page - 1, "‹"),
    node("span", { text: `${from}–${to} of ${nf.format(count)}` }),
    step("Next page", page + 1, "›"));
}
// Condensed (the default) shows each card's name, category, distance, address and
// links; Expanded adds its details, quality flags and Report a problem. One setting,
// kept in this browser, for every section's toggle.
const EXPANDED_KEY = "goals.results_expanded";
function labelView(b, on) {
  b.textContent = on ? "Expanded" : "Condensed";
  b.title = on ? "Showing all info. Click for less" : "Showing less info. Click for more";
  b.setAttribute("aria-pressed", String(on));
}
function syncView() {
  const on = storedJson(EXPANDED_KEY, false);
  $("results").classList.toggle("goals-expanded", on);
  for (const b of document.querySelectorAll(".goals-view")) labelView(b, on);
}
function viewButton() {
  const b = node("button", { type: "button", class: "goals-view" });
  b.addEventListener("click", () => { storeJson(EXPANDED_KEY, !storedJson(EXPANDED_KEY, false)); syncView(); });
  const on = storedJson(EXPANDED_KEY, false);
  $("results").classList.toggle("goals-expanded", on);
  labelView(b, on);
  return b;
}

// Sample search: the IRS-derived records in data/toy/records-<ST>-sample.json.
const SAMPLE_STATES = ["AL", "FL", "GA", "NC", "SC", "TN"];
async function sampleSearch(text, zip, category) {
  const files = await Promise.all(SAMPLE_STATES.map((st) => local(`data/toy/records-${st}-sample.json`).catch(() => ({ records: [] }))));
  const claim = (r, prop) => r.claims?.find((c) => c.property === prop)?.value;
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const recs = files.flatMap((f) => f.records).map((r) => ({
    ...r, address: claim(r, "address") || { region: r.region, postal_code: r.postal_code },
    phone: claim(r, "phone"), url: claim(r, "url"),
  })).filter((r) => (!zip || String(r.postal_code || "").startsWith(zip.slice(0, 3)))
    && (!category || r.category === category)
    && (!words.length || words.some((w) => `${r.name} ${r.category}`.toLowerCase().includes(w))));
  recs.sort((a, b) => (b.postal_code === zip) - (a.postal_code === zip));
  return {
    narration: `${recs.length} toy records match (IRS-coded veteran organizations, a few per quality flag). Switch to Live Data for the full directory.`,
    records: recs.slice(0, 12), total_available: recs.length,
    citations: [{ source_id: "data/toy", title: "Toy Data in data/toy" }],
  };
}

async function openCorrection(r) {
  const note = window.prompt(`What's wrong with "${r.name}"? (Goes to a review queue, not straight into the data.)`);
  if (!note) return;
  try {
    const res = await api("/tools/propose_correction", { record_id: r.id, property: "general", note });
    console.log("[goals] correction", res);
    $("flagSummary").textContent = res.narration;
  } catch (err) {
    $("flagSummary").textContent = `Correction not sent: ${err.message}`;
  }
}

// --- Tabs and objectives -------------------------------------------------------

// "goals" (the hero and ask results) is the first tab and the default. Its
// button writes tab=goals. CSS hides the hero on the other tabs.
const drawn = new Set();
const TAB_ALIASES = { developers: "agents", objectives: "data", services: "data", nearby: "data", proposal: "plan", county: "local", jobs: "local", forecast: "analytics", trends: "analytics", reality: "analytics", analytis: "analytics" }; // older links
const tabName = (t) => {
  t = TAB_ALIASES[t] || t;
  return t && document.querySelector(`.goals-tabs [data-tab="${t}"]`) ? t : "goals";
};
// With no tab= in the hash, the goals panel shows but no tab is highlighted.
function markButtons(selected) {
  for (const b of document.querySelectorAll(".goals-tabs button[data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === selected));
  markMore();
}

// The voice widget's typing box and replies, and the Earth map's controls in its lower left (the
// filters panel the tune circle opens and the date's picker, which mark <html> earthControlsOpen
// and earthDateOpen, localsite.js) take turns: the widget's text opening closes the map's
// controls, and the map's controls opening hides the widget's text (VoiceChat.hideText).
// Notes, such as "I'm listening.", don't count as text.
function initControlTurns() {
  const html = document.documentElement;
  const textOpen = (ui) => {
    const root = ui.shadowRoot;
    return !!root && (!!root.querySelector("form.on")
      || [...root.querySelectorAll(".cap:not(.notice)")].some((c) => c.textContent.trim() && c.style.opacity !== "0" && c.getClientRects().length > 0));
  };
  const mapOpen = () => html.classList.contains("earthControlsOpen") || html.classList.contains("earthDateOpen");
  let wasMap = mapOpen();
  new MutationObserver(() => {
    const now = mapOpen();
    if (now && !wasMap && typeof window.VoiceChat?.hideText === "function") window.VoiceChat.hideText();
    wasMap = now;
  }).observe(html, { attributes: true, attributeFilter: ["class"] });
  if (typeof window.onElmReady !== "function") return;
  window.onElmReady(".voice-chat-ui", (ui) => {
    let wasText = textOpen(ui);
    new MutationObserver(() => {
      const now = textOpen(ui);
      if (now && !wasText) {
        if (html.classList.contains("earthControlsOpen")) $("earthControlsToggle")?.click();
        if (html.classList.contains("earthDateOpen")) $("slider-toggle-wrap")?.click();
      }
      wasText = now;
    }).observe(ui.shadowRoot, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
  });
}
function markTab(name, selected = name) {
  markButtons(selected);
  for (const p of document.querySelectorAll(".goals-panel")) p.hidden = p.dataset.panel !== name;
  $("goalsMain").dataset.tab = name;
  placeSides();
}

// On wide windows the active panel's side column (figures) moves into
// #goalsAside, to the right of #goalsMain, lined up with the panel's top. One
// marked goals-side-bottom moves into #goalsBottom, across the bottom, at any
// width. Otherwise a side column stays at the end of its panel. Moving keeps
// listeners and ids. A side column closed on a wide window (sideToggles) stays
// home, hidden.
const WIDE = window.matchMedia("(min-width: 901px)");
const sideHome = new Map();
function placeSides() {
  const aside = $("goalsAside"), bottom = $("goalsBottom");
  const tab = $("goalsMain").dataset.tab;
  const shut = new Set([...storedJson(SHUT_KEY, []), ...shutNow]);
  for (const side of document.querySelectorAll(".goals-side")) {
    if (!sideHome.has(side)) sideHome.set(side, side.parentElement);
    const home = sideHome.get(side);
    const closed = WIDE.matches && !side.classList.contains("goals-side-bottom") && shut.has(home.closest(".goals-panel").dataset.panel);
    side.classList.toggle("goals-side-shut", closed);
    const open = home.querySelector(":scope > .goals-side-open");
    if (open) open.hidden = !closed || side.hidden;
    const dest = side.hidden || closed || home.closest(".goals-panel").dataset.panel !== tab ? home
      : side.classList.contains("goals-side-bottom") ? bottom
      : WIDE.matches ? aside : home;
    if (side.parentElement !== dest) dest.append(side);
  }
  aside.hidden = !aside.children.length;
  bottom.hidden = !bottom.children.length;
  $("goalsPage").classList.toggle("goals-with-aside", !aside.hidden);
  $("goalsPage").classList.toggle("goals-with-bottom", !bottom.hidden);
  placeTalkCircle();
  alignAside();
}
// Each right panel (a tab's side column in #goalsAside) has a close X in a circle at its upper
// right. Closed, which this browser remembers for each tab, it stays out of the way, and an icon
// in a circle at the tab's upper right, right of its Live Data choice, brings it back.
// While the voice widget shows a reply (it speaks with its captions at the window's lower right, over
// the right panel), the open tab's right panel closes too, for this visit only, and its icon brings it back.
const SHUT_KEY = "goals.closed_sides";
const shutNow = new Set(); // Closed for a reply, not remembered
const SVG_NS = "http://www.w3.org/2000/svg";
// A 16 by 16 icon from SVG markup, drawn in the button's text color.
function svgIcon(markup) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = markup;
  return svg;
}
function initSideToggles() {
  for (const side of document.querySelectorAll(".goals-side:not(.goals-side-bottom)")) {
    const home = sideHome.get(side) || side.parentElement;
    const tab = home.closest(".goals-panel").dataset.panel;
    const close = node("button", { type: "button", class: "goals-circle-btn goals-side-close", title: "Close this panel", "aria-label": "Close this panel" }, svgIcon('<path d="M4 4l8 8M12 4l-8 8"/>'));
    // A window with a pane at its right, in thin lines.
    const open = node("button", { type: "button", class: "goals-circle-btn goals-side-open", title: "Show the side panel", "aria-label": "Show the side panel", hidden: "" },
      svgIcon('<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M10 3v10"/>'));
    close.addEventListener("click", () => setSideShut(tab, true, open));
    open.addEventListener("click", () => setSideShut(tab, false, close));
    side.prepend(close);
    const source = home.querySelector(":scope > .goals-source");
    if (source) source.after(open); else home.prepend(open);
  }
  // The voice widget's events don't bubble up from its target (#fullscreen), so they're heard capturing.
  document.addEventListener("voice-chat:state", (e) => {
    if (e.detail?.state !== "speaking" || $("goalsAside").hidden) return;
    shutNow.add($("goalsMain").dataset.tab);
    placeSides();
  }, true);
}
function setSideShut(tab, shut, focus) {
  const list = new Set(storedJson(SHUT_KEY, []));
  if (shut) list.add(tab); else { list.delete(tab); shutNow.delete(tab); }
  storeJson(SHUT_KEY, [...list]);
  placeSides();
  focus.focus();
}
// The tabs stay at the top of the page. A round icon minimizes them (setMapOverlayHidden(), as localsite's mini nav
// pill does too) and brings them back. While they're open it's first in their bar, and while they're minimized (when
// the bar is hidden with them) it moves out to the upper left of the page (goals.css), right of the talk circle's icon
// (engine/js/talk-circle.js .talk-circle-dock) when that's in the upper left too. In the bar it's a back arrow (a
// triangle pointing left), and in the upper left the tabs icon.
const TABS_ICON = '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 6.5h13M6 2.5v4M10.5 2.5v4" fill="none" stroke="currentColor" stroke-width="1.4"/>';
const BACK_ICON = '<path d="M9.7 2 1.7 8l8 6z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>';
function initTabsIcon() {
  const bar = document.querySelector(".goals-tabs");
  if (typeof window.setMapOverlayHidden !== "function" || !bar) return;
  const btn = node("button", { type: "button", id: "goalsTabsIcon", class: "goals-tabs-icon" }, svgIcon(TABS_ICON));
  const sync = () => {
    const hidden = overlayHidden(), text = hidden ? "Show the tabs" : "Hide the tabs", home = hidden ? $("goalsPage") : bar;
    btn.title = text;
    btn.setAttribute("aria-label", text);
    btn.setAttribute("aria-expanded", String(!hidden));
    const icon = hidden ? "tabs" : "back";
    if (btn.dataset.icon !== icon) {
      btn.dataset.icon = icon;
      btn.querySelector("svg").innerHTML = hidden ? TABS_ICON : BACK_ICON;
    }
    if (btn.parentNode === home) return;
    const focused = document.activeElement === btn;
    if (hidden) home.append(btn); else home.prepend(btn);
    if (focused) btn.focus();
  };
  btn.addEventListener("click", () => window.setMapOverlayHidden(!overlayHidden()));
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  sync();
}
// When the tabs don't all fit, the last ones hide and "More" shows after the rest. It opens
// every tab as a list covering the window below the header (where #goalsPage starts, or the
// window's top once that's scrolled away). Choosing a tab clicks it; choosing the selected one
// closes the list, as the close button does.
function markMore() {
  const more = $("goalsMoreBtn");
  if (more) more.classList.toggle("goals-more-current", !!document.querySelector(".goals-tabs-list > .goals-tab-over[aria-selected=\"true\"]"));
}
function initMoreTabs() {
  const list = document.querySelector(".goals-tabs-list"), more = $("goalsMoreBtn"), menu = $("goalsMoreMenu");
  if (!list || !more || !menu) return;
  const tabs = [...list.querySelectorAll("button[data-tab]")];
  let opener = more; // The button that opened the list, which gets the focus back
  const close = () => { menu.hidden = true; more.setAttribute("aria-expanded", "false"); };
  const fit = () => {
    close();
    for (const b of tabs) b.classList.remove("goals-tab-over");
    more.hidden = list.scrollWidth <= list.clientWidth;
    for (const b of tabs.filter((b) => !b.hidden).reverse()) {
      if (list.scrollWidth <= list.clientWidth) break;
      b.classList.add("goals-tab-over");
    }
    more.textContent = tabs.some((b) => !b.hidden && !b.classList.contains("goals-tab-over")) ? "More" : "Menu"; // "Menu" when it's alone
    markMore();
  };
  const open = (btn) => {
    opener = btn;
    const shut = node("button", { type: "button", class: "goals-more-close", "aria-label": "Close menu", text: "\u00D7" });
    shut.addEventListener("click", () => { close(); opener.focus(); });
    menu.replaceChildren(node("div", { class: "goals-more-head" }, node("span", { text: "Sections" }), shut), ...tabs.filter((b) => !b.hidden).map((b) => {
      const selected = b.getAttribute("aria-selected") === "true";
      const item = node("button", { type: "button", class: "goals-more-item", text: b.textContent });
      if (selected) item.setAttribute("aria-current", "true");
      item.addEventListener("click", () => {
        close();
        if (!selected) b.click();
      });
      return item;
    }));
    menu.style.top = `${Math.max(0, $("goalsPage").getBoundingClientRect().top)}px`;
    menu.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    (menu.querySelector("[aria-current]") || shut).focus();
  };
  more.addEventListener("click", () => (menu.hidden ? open(more) : close()));
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && ![menu, more].some((el) => el.contains(e.target))) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { close(); opener.focus(); } });
  window.addEventListener("scroll", () => { if (!menu.hidden) close(); }, { passive: true });
  const resized = new ResizeObserver(fit);
  resized.observe(list);
  if ($("goalsMain")) resized.observe($("goalsMain")); // Room for more tabs while #left-panel is only as wide as they are (goals.css)
  document.fonts?.ready.then(fit);
}
// --- Talk circle ----------------------------------------------------------------
// The talk circle (engine/js/talk-circle.js) shows over the photos or the Earth map in the hero view while the tabs are
// minimized or show no panel (goals-no-tab), or while trivia's card floats at the bottom (trivia-floating), or at the
// right of an open panel, or smaller below its side column (#goalsAside) when it has one (talkCircleSide), with one
// brief question at a time from the
// event's talk_circle_questions (events/next.yaml), for seniors and people living with dementia to answer by voice. It
// moves as on any page with #fullscreen: a swipe sends it right or into a corner. Without engine/js/talk-circle.js (the
// standalone goals Worker), there's no circle.
const talkCircleShows = () => heroView() && (overlayHidden() || ["goals-no-tab", "trivia-floating"].some((c) => document.documentElement.classList.contains(c)));
// With a panel open and no side column (#goalsAside) at its right, the circle takes the space there, on a wide window.
// With a side column there, the circle is smaller, below it, down to TALK_BELOW_MIN across, above the strip kept clear
// at the window's bottom (.bottom-clear, as the panel).
const TALK_SIDE_MIN = 260, TALK_BELOW_MIN = 140, TALK_BELOW_GAP = 12; // The gap adds to the 16px around the circle
function talkCircleSide() {
  if (!heroView() || talkCircleShows() || !WIDE.matches) return null;
  const main = $("goalsMain").getBoundingClientRect(), page = $("goalsPage").getBoundingClientRect(), aside = $("goalsAside");
  if (!aside.hidden) {
    const r = aside.getBoundingClientRect();
    const clear = parseFloat(getComputedStyle($("goalsMain")).getPropertyValue("--bottom-clear")) || 88;
    const top = Math.max(r.bottom + TALK_BELOW_GAP, page.top, 0);
    const box = { top, left: r.left, width: r.width, height: window.innerHeight - clear - top, min: TALK_BELOW_MIN };
    return box.width >= TALK_BELOW_MIN && box.height >= TALK_BELOW_MIN ? box : null;
  }
  const top = Math.max(main.top, page.top, 0), left = main.right + 16, width = window.innerWidth - left - 16;
  const box = { top, left, width, height: window.innerHeight - top - 16 };
  return box.width >= TALK_SIDE_MIN && box.height >= TALK_SIDE_MIN ? box : null;
}
function initTalkCircle() {
  if (!window.TalkCircle) return;
  TalkCircle.init({ parent: $("fullscreen"), show: talkCircleShows, side: talkCircleSide, avoid: ".voice-chat-ui, .goals-credit" });
  const html = document.documentElement, floating = () => html.classList.contains("trivia-floating");
  let was = talkCircleShows(), wasFloating = floating();
  new MutationObserver(() => {
    // Trivia under way as the Music tab (#infoTabs) closes floats its card (engine/js/talk-circle.js syncFloat): the open panel closes too.
    if (floating() !== wasFloating && (wasFloating = floating()) && hashParams().tab) showTab($("goalsMain").dataset.tab, "");
    const now = talkCircleShows();
    if (now !== was) { was = now; placeTalkCircle(); }
  }).observe(html, { attributes: true, attributeFilter: ["class"] });
  // Below the side column, the circle follows its height as its figures load, and its place as the page scrolls.
  if (window.ResizeObserver) new ResizeObserver(placeTalkCircle).observe($("goalsAside"));
  window.addEventListener("scroll", () => { if (!$("goalsAside").hidden) placeTalkCircle(); }, { passive: true });
}
function placeTalkCircle() {
  window.TalkCircle?.place();
}
function alignAside() {
  const aside = $("goalsAside");
  if (aside.hidden) return;
  // Over the photos, the top of #left-panel's box, which holds the tabs and the panel. Otherwise the panel's top, below the tabs.
  const panel = document.documentElement.classList.contains("goals-view-hero") ? $("left-panel")
    : document.querySelector(`.goals-panel[data-panel="${$("goalsMain").dataset.tab}"]`);
  const top = `${Math.max(0, Math.round(panel.getBoundingClientRect().top - $("goalsMain").getBoundingClientRect().top))}px`;
  if (aside.style.getPropertyValue("--aside-top") !== top) aside.style.setProperty("--aside-top", top);
}
// hashTab is what goes in tab=: the tab's name by default, "" to leave it out.
function showTab(name, hashTab = name) {
  markTab(name, hashTab ? name : "");
  setHash({ tab: hashTab });
  document.documentElement.classList.toggle("goals-no-tab", !hashTab);
  if (!drawn.has(name)) { drawn.add(name); ({ data: initSources, local: initCounty, quality: drawQuality, analytics: drawForecast, agents: initDevelopers, plan: initPlan }[name] || (() => {}))(); }
}

const OBJECTIVES = [
  { title: "Extract and Integrate", text: "AI-assisted feature extraction and metadata across hundreds of state, federal and international datasets, joined to health and job services, cleaned for accuracy and timeliness.", action: "Data Quality Control", tab: "quality" },
  { title: "Pipeline Automation", text: "Agentic processes add a layer of safety and accuracy when automating form processes and connecting to enriching activities, with analytics open for interdisciplinary research.", action: "Community Analytics", tab: "analytics" },
  { title: "Harmonized AI Data", text: "Open schemas harmonize industry databases and community services: automated site-to-site interactions over MCP, social media and hands-on field incentives in building, design and logistics.", action: "Agent Orchestration", tab: "agents" },
];
// World goals (index.html #goalsWorld): from world.csv, a square for each goal with an icon, the icon
// (world/img/icons/<name>.svg) inlined so the square's style can color it (currentColor). Each square links to the
// goal's folder, world/<name>/. "short" is a shorter name to show under a square, where world.csv's is too long for one
// line.
const WORLD_ART = {
  0: { name: "groundwater", color: "#1f7fb6" },
  1: { name: "jobs", color: "#d9443a" },
  2: { name: "food", color: "#4f9e2d" },
  3: { name: "health", color: "#19a08a" },
  4: { name: "education", color: "#9b3fb5" },
  5: { name: "opportunities", color: "#f08a24" },
  6: { name: "water", color: "#26b8dc" },
  7: { name: "energy", color: "#f2b51b" },
  8: { name: "economy", color: "#a3234f" },
  9: { name: "innovation", color: "#4c55c9" },
  10: { name: "open", color: "#e3308a" },
  11: { name: "biodiversity", color: "#b08a2e", short: "Biodiverse Dev" },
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
// The controls above the squares, each kept in this browser: the style (the menu's first, Blade Runner, by default;
// goals.css draws each), rows rather than one line, and the numbers before the names (off by default).
const WORLD_STYLE_KEY = "goals.world_style", WORLD_ROWS_KEY = "goals.world_rows", WORLD_NUMBERS_KEY = "goals.world_numbers";
function initWorldControls() {
  const world = $("goalsWorld");
  const toggle = (button, key, cls, label) => {
    const set = (on) => {
      world.classList.toggle(cls, on);
      button.setAttribute("aria-pressed", String(on));
      if (label) button.textContent = label(on);
    };
    set(storedJson(key, false));
    button.addEventListener("click", () => {
      const on = !storedJson(key, false);
      storeJson(key, on);
      set(on);
    });
  };
  toggle($("goalsWorldRows"), WORLD_ROWS_KEY, "goals-world-rows", (on) => (on ? "Grid" : "Row"));
  toggle($("goalsWorldNumbers"), WORLD_NUMBERS_KEY, "goals-world-numbers");
  const style = $("goalsWorldStyle");
  const styles = [...style.options].map((o) => o.value);
  const setStyle = (value) => {
    const v = styles.includes(value) ? value : styles[0];
    style.value = v;
    world.dataset.style = v;
  };
  setStyle(storedJson(WORLD_STYLE_KEY, styles[0]));
  style.addEventListener("change", () => {
    storeJson(WORLD_STYLE_KEY, style.value);
    setStyle(style.value);
  });
}
async function initWorldGoals() {
  if (!$("goalsWorldTiles")) return;
  initWorldControls();
  const goals = await local("world.csv").catch(() => []);
  const tiles = await Promise.all(goals.filter((g) => WORLD_ART[g.Number]).map(async (g) => {
    const art = WORLD_ART[g.Number];
    const svg = await fetch(`world/img/icons/${art.name}.svg`).then((r) => (r.ok ? r.text() : "")).catch(() => "");
    const square = node("div", { class: "goals-world-art", role: "img", "aria-label": g.Goal });
    square.style.setProperty("--goal-color", art.color);
    square.innerHTML = svg; // This site's own file
    const name = node("span", { class: "goals-world-name" }, node("span", { class: "goals-world-num", text: `${g.Number}. ` }), art.short || g.Goal);
    return node("a", { class: "goals-world-tile", href: `world/${art.name}/` }, square, name);
  }));
  $("goalsWorldTiles").replaceChildren(...tiles);
}

function initObjectives() {
  $("objectives").replaceChildren(...OBJECTIVES.map((o, i) => {
    const b = node("button", { type: "button", text: `${o.action} →` });
    b.addEventListener("click", () => showTab(o.tab));
    return node("article", { class: "goals-objective" }, node("div", { class: "goals-objective-head" }, node("div", { class: "goals-objective-num" }, node("span", { class: "goals-sr", text: "Objective " }), String(i + 1)), node("h3", { text: o.title })), node("p", { text: o.text }), b);
  }));
}

// Nearby tab: the first SOURCES_SHOWN sources in pipeline/sources.json, then a
// "More Data Sources" link that shows the rest (and reads "Less" while open). Read
// straight from the file, so it shows on any static server; as in list_sources,
// sources marked "listed": false are left out.
const SOURCES_SHOWN = 3;
async function initSources() {
  if (catalog) renderCatalog($("serviceCatalog"), { full: true }); // Else initPicks draws it once loaded
  const box = $("sourcesList");
  try {
    const listed = (await sources()).filter((s) => s.listed !== false);
    const items = listed.map((s, i) => {
      const li = node("li", {}, node("strong", { text: s.title }), ` — ${s.used_for}. ${s.license || ""}`);
      li.hidden = i >= SOURCES_SHOWN;
      return li;
    });
    const list = node("ul", { id: "sourcesItems" }, ...items);
    box.replaceChildren(list);
    if (listed.length <= SOURCES_SHOWN) return;
    const more = node("a", { href: "#", id: "sourcesLink", "aria-controls": "sourcesItems", "aria-expanded": "false", text: "More Data Sources" });
    more.addEventListener("click", (e) => {
      e.preventDefault();
      const open = more.getAttribute("aria-expanded") !== "true";
      items.slice(SOURCES_SHOWN).forEach((li) => { li.hidden = !open; });
      more.setAttribute("aria-expanded", String(open));
      more.textContent = open ? "Less" : "More Data Sources";
    });
    box.append(node("p", { class: "goals-sources-more" }, more));
  } catch (err) { box.textContent = err.message; }
}

// --- Local Jobs Engine (tab=local) -------------------------------------------------

let counties = [];
let features = new Map();
// When the pipeline pulled the copies in data/toy, and its industry year.
const prepulled = { at: "", year: 0 };
const prepulledDate = () => (prepulled.at ? new Date(prepulled.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "by the pipeline");
// The pre-pulled directory counts in the project repo on GitHub: [repo, link to the file].
const savedCounts = () => ["ModelEarth/project", `https://github.com/ModelEarth/project/blob/main/goals/data/toy/${sampleScope()}/county-summary.csv`];
async function initCounty() {
  try {
    counties = await local(`data/toy/${sampleScope()}/county-summary.csv`);
    for (const r of await local(`data/toy/${sampleScope()}/county-features.csv`)) features.set(r.Fips, r);
    const q = await local(`data/toy/${sampleScope()}/quality-summary.json`).catch(() => ({}));
    Object.assign(prepulled, { at: q.generated_at || "", year: Number(q.industry_year) || 0 });
  } catch (err) {
    $("countyStats").textContent = `County data unavailable (${err.message}).`;
    return;
  }
  const states = [...new Set(counties.map((c) => c.Region))].sort();
  $("countyState").replaceChildren(...states.map((s) => node("option", { value: s, text: s })));
  // A choice of state or county is kept in this browser and in the hash (county=).
  $("countyState").addEventListener("change", () => { fillCounties(); keepCounty(); drawAgreement(); });
  $("countyPick").addEventListener("change", () => { keepCounty(); drawCounty(); });
  const row = countyRow(hashParams().county) || countyRow(savedCounty()) || countyRow(DEFAULT_COUNTY);
  $("countyState").value = row ? row.Region : states[0];
  fillCounties(row?.Fips);
  drawAgreement();
}
// The county shown first: county= in the hash (its FIPS code), else the last one chosen in this
// browser, else Clayton County, GA.
const COUNTY_KEY = "goals.county", DEFAULT_COUNTY = "13063";
const countyRow = (fips) => (/^\d{5}$/.test(fips || "") ? counties.find((c) => c.Fips === fips) : null);
function savedCounty() {
  try { return localStorage.getItem(COUNTY_KEY) || ""; } catch { return ""; }
}
function keepCounty() {
  const fips = $("countyPick").value;
  if (!fips) return;
  try { localStorage.setItem(COUNTY_KEY, fips); } catch { /* storage blocked */ }
  setHash({ county: fips });
}
// fips: the county to select, when it's in the state; else the state's first.
function fillCounties(fips) {
  const st = $("countyState").value;
  const list = counties.filter((c) => c.Region === st).sort((a, b) => a.Name.localeCompare(b.Name));
  $("countyPick").replaceChildren(...list.map((c) => node("option", { value: c.Fips, text: c.Name })));
  $("countyPick").value = list.some((c) => c.Fips === fips) ? fips : list[0]?.Fips;
  drawCounty();
}
// county= changed in the hash, such as by an edit to the URL: that county, once the county data is in.
function showCountyFromHash(fips) {
  const row = countyRow(fips);
  if (!row || $("countyPick").value === row.Fips) return;
  const stateChanged = $("countyState").value !== row.Region;
  $("countyState").value = row.Region;
  fillCounties(row.Fips);
  try { localStorage.setItem(COUNTY_KEY, row.Fips); } catch { /* storage blocked */ }
  if (stateChanged) drawAgreement();
}
function stat(value, label) { return node("div", { class: "goals-stat" }, node("div", { class: "v", text: value }), node("div", { class: "l", text: label })); }

const SECTORS = {
  11: "Agriculture, Forestry, Fishing and Hunting", 21: "Mining, Quarrying, and Oil and Gas Extraction", 22: "Utilities",
  23: "Construction", 31: "Manufacturing", 42: "Wholesale Trade", 44: "Retail Trade", 48: "Transportation and Warehousing",
  51: "Information", 52: "Finance and Insurance", 53: "Real Estate and Rental and Leasing",
  54: "Professional, Scientific, and Technical Services", 55: "Management of Companies and Enterprises",
  56: "Administrative and Support and Waste Management", 61: "Educational Services", 62: "Health Care and Social Assistance",
  71: "Arts, Entertainment, and Recreation", 72: "Accommodation and Food Services",
  81: "Other Services (except Public Administration)", 92: "Public Administration", 99: "Unclassified",
};
// [{ code, name, employees, establishments, payroll }] for one county.
function sampleIndustries(fips) {
  const row = features.get(fips) || {};
  return Object.keys(SECTORS).filter((c) => `Emp-${c}` in row).map((c) => ({
    code: c, name: SECTORS[c], employees: +row[`Emp-${c}`] || 0, establishments: +row[`Est-${c}`] || 0, payroll: +row[`Pay-${c}`] || 0,
  }));
}
async function liveIndustries(state, fips) {
  const { url, rows } = await communityIndustries(state, industryYear());
  return {
    url,
    sectors: rows.filter((r) => r.Fips.padStart(5, "0") === fips && SECTORS[r.Naics]).map((r) => ({
      code: r.Naics, name: SECTORS[r.Naics], employees: +r.Employees || 0, establishments: +r.Establishments || 0, payroll: +r.Payroll || 0,
    })),
  };
}
function sourceNote(target, parts) {
  target.replaceChildren("Source: ");
  parts.forEach(([label, href], i) => {
    if (i) target.append(" · ");
    target.append(href ? node("a", { href, target: "_blank", rel: "noopener", text: label }) : label);
  });
}

async function drawCounty() {
  const fips = $("countyPick").value;
  const st = $("countyState").value;
  const row = counties.find((c) => c.Fips === fips) || {};
  const mode = dataMode;
  let services = row.Services || "0";
  const liveCount = mode === "live" && ready(`coverage-${st}`, "coverage");
  if (liveCount) {
    try {
      const cov = await directoryCoverage(st);
      const c = (cov.counties || []).find((x) => String(x.fips_full).padStart(5, "0") === fips);
      services = String(c?.resource_count ?? 0);
    } catch (err) { services = "?"; }
  }
  $("countyStats").replaceChildren(
    stat(nf.format(+row.Population || 0), "residents (2024)"),
    stat(services, liveCount ? "directory services (live)" : "directory services (pre-pulled)"),
    stat(row.VeteranOrgs || "0", "IRS-coded veteran orgs"),
    stat(row.Coverage === "unknown" ? "Unknown" : "Observed", "coverage"),
  );
  $("countyChart").textContent = "Loading industries…";
  try {
    let sectors, note;
    if (mode === "live") {
      const live = await liveIndustries(st, fips);
      sectors = live.sectors;
      note = [[`community-data, County Business Patterns ${industryYear()}`, live.url]];
    } else {
      sectors = sampleIndustries(fips);
      note = [[`data/toy/${sampleScope()}/county-features.csv (County Business Patterns ${industryYear()})`, `data/toy/${sampleScope()}/county-features.csv`]];
    }
    note.push(liveCount ? ["directory API", null] : [`directory counts saved at ${savedCounts()[0]} on ${prepulledDate()}`, savedCounts()[1]]);
    if (mode !== dataMode) return;
    sectors.sort((a, b) => b.employees - a.employees);
    hbar($("countyChart"), sectors.filter((s) => s.employees > 0).slice(0, 12).map((s) => ({
      label: s.name, value: s.employees, note: `${nf.format(s.establishments)} establishments · $${nf.format(s.payroll)}K payroll`,
    })), { inside: true });
    sourceNote($("countySource"), note);
  } catch (err) {
    $("countyChart").textContent = `Industry data unavailable (${err.message}).`;
  }
}
async function drawAgreement() {
  const mode = dataMode;
  const states = [...new Set(counties.map((c) => c.Region))];
  let live = null;
  if (mode === "live" && states.every((s) => ready(`coverage-${s}`, "coverage"))) {
    live = new Map();
    try {
      for (const cov of await Promise.all(states.map(directoryCoverage))) {
        for (const c of cov.counties || []) live.set(String(c.fips_full).padStart(5, "0"), +c.resource_count || 0);
      }
    } catch (err) { live = null; }
    if (mode !== dataMode) return;
  }
  const perTenK = (c) => (live ? ((live.get(c.Fips) || 0) / (+c.Population || 1)) * 1e4 : +c.ServicesPer10k);
  const pts = counties.filter((c) => (live ? +c.Population > 0 : c.Services !== "")).map((c) => ({ x: perTenK(c), y: +c.OrgsPer10k, label: `${c.Name}, ${c.Region}`, group: c.Region }));
  scatter($("agreeChart"), pts, { xLabel: "Directory services per 10k", yLabel: "IRS veteran orgs per 10k", highlight: $("countyState").value });
  const rho = spearman(pts.map((p) => p.x), pts.map((p) => p.y));
  $("agreeNote").textContent = `Across ${pts.length} counties the two sources barely agree on where services are (Spearman ρ = ${rho.toFixed(2)}). ${$("countyState").value} is highlighted; square-root axes.`;
  if (!live) {
    const [repo, href] = savedCounts();
    $("agreeNote").append(" Directory counts saved at ", node("a", { href, target: "_blank", rel: "noopener", text: repo }), ` on ${prepulledDate()}.`);
  }
  // Live Data shows the pre-pulled counts until the person asks for the directory API's current ones.
  if (mode === "live" && !live) {
    const base = await directoryBase();
    if (mode === dataMode) displayButton($("agreeLive"), "coverage", "Live Directory Counts", states.map((s) => coverageUrl(base, s)), () => { drawCounty(); drawAgreement(); });
  } else $("agreeLive").replaceChildren();
}

// --- Data quality -------------------------------------------------------------------

async function drawQuality() {
  $("qualityScope").addEventListener("change", drawQualityView);
  await drawQualityView();
}
// The chart's column shows only with a chart in it, and the flag notes only with notes in them.
function qualityShows(chart) {
  if (chart) $("qualityLive").replaceChildren();
  $("qualitySide").hidden = !chart;
  $("flagDefs").closest("details").hidden = !$("flagDefs").childNodes.length;
  placeSides();
}
async function drawQualityView() {
  const live = dataMode === "live";
  $("qualityScopeLabel").hidden = live;
  $("qualityCaption").textContent = live ? "Directory records with each quality signal (share of all records, live)" : "Quality flags raised by the pipeline";
  try {
    if (live && !ready("quality", "quality")) {
      $("qualityStats").replaceChildren();
      displayButton($("qualityLive"), "quality", "Directory Quality", [`${await directoryBase()}/api/data/quality`], drawQualityView);
      $("flagDefs").replaceChildren();
      qualityShows(false);
      return;
    }
    if (live) {
      const base = await directoryBase();
      const q = await outside("quality", async () => {
        const res = await fetch(`${base}/api/data/quality`);
        if (!res.ok) throw new Error(`Directory API ${res.status}`);
        return res.json();
      });
      if (dataMode !== "live") return;
      const v = q.verification || {}, g = q.geocoding || {}, c = q.contact_completeness || {};
      $("qualityStats").replaceChildren(
        stat(nf.format(q.total_resources || 0), "directory records"),
        stat(`${v.source_backed_pct ?? "?"}%`, "backed by a source"),
        stat(`${v.stale_over_90d_pct ?? "?"}%`, "not checked in 90 days"),
        stat(`${g.with_fips_pct ?? "?"}%`, "placed in a county"),
      );
      hbar($("qualityChart"), [
        { label: "Backed by a source", value: v.source_backed_pct },
        { label: "Placed in a county", value: g.with_fips_pct },
        { label: "Has a phone number", value: c.with_phone_pct },
        { label: "Not checked in 90 days", value: v.stale_over_90d_pct },
        { label: "Has a website", value: c.with_website_pct },
        { label: "Has an email address", value: c.with_email_pct },
      ].filter((r) => Number.isFinite(r.value)), { format: (x) => String(x), unit: "%", inside: true });
      $("flagDefs").replaceChildren(node("dt", { text: "Live metrics" }), node("dd", { text: q.methodology ? String(q.methodology).slice(0, 400) : "Reported by the directory API." }));
      sourceNote($("qualitySource"), [[`directory API, generated ${String(q.generated_at || "").slice(0, 10)}`, null]]);
      qualityShows(true);
      return;
    }
    const q = await local(`data/toy/${$("qualityScope").value}/quality-summary.json`);
    if (dataMode !== "sample") return;
    $("qualityStats").replaceChildren(
      stat(nf.format(q.records), "veteran-relevant IRS records"),
      stat(`${Math.round((q.records_flagged / q.records) * 100)}%`, "carry a flag"),
      stat(nf.format(q.records_by_origin?.rule_proposed || 0), "name-only candidates"),
      stat(nf.format(q.directory_resources || 0), "directory services"),
      stat(String(q.counties_unknown), "counties with no records"),
    );
    hbar($("qualityChart"), Object.entries(q.flags).map(([f, n]) => ({ label: flagText(f), value: n, note: f })), { inside: true });
    const used = Object.keys(q.flags);
    $("flagDefs").replaceChildren(...used.flatMap((f) => [node("dt", { text: f }), node("dd", { text: flagText(f) })]));
    sourceNote($("qualitySource"), [[`data/toy/${$("qualityScope").value}/quality-summary.json, generated ${String(q.generated_at || "").slice(0, 10)}`, `data/toy/${$("qualityScope").value}/quality-summary.json`]]);
    qualityShows(true);
  } catch (err) {
    $("qualityStats").textContent = `Quality summary unavailable (${err.message}).`;
    $("qualityLive").replaceChildren();
    qualityShows(false);
  }
}

// --- Forecast ---------------------------------------------------------------------------

const MODEL_NAMES = { lr: "Logistic regression", rfc: "Random forest", xgboost: "XGBoost" };
async function drawForecast() {
  const draw = async () => {
    try {
      const d = await local(`${MODELS}/${$("modelPick").value}.json`);
      hbar($("importanceChart"), (d.feature_importance?.xgboost || []).slice(0, 12).map((f) => ({ label: f.Feature.replace(/^(Emp|Est|Pay)-(\d+)-/, (_, p, c) => `${{ Emp: "Employees", Est: "Establishments", Pay: "Payroll" }[p]} · ${c} `), value: f.Importance, note: "XGBoost split count" })), { format: (v) => String(v), inside: true });
      const rows = (d.cv?.results || []).filter((r) => r.model !== "MajorityBaseline").map((r) => ({ label: MODEL_NAMES[r.model] || r.model, mean: r.roc_auc_mean, sd: r.roc_auc_std }));
      dotWhisker($("cvChart"), rows);
    } catch (err) {
      $("importanceChart").textContent = `Model results unavailable (${err.message}).`;
    }
  };
  $("modelPick").addEventListener("change", draw);
  await draw();
}

// --- Developers -------------------------------------------------------------------------

let toolList = [];
const TOOL_GROUPS = [
  ["Start and ask", ["route_query", "ask", "crisis_support"]],
  ["Location services", ["list_services", "search_nearby", "search_services", "get_stats"]],
  ["County data and models", ["get_coverage", "get_county_profile", "get_data_quality", "get_model_results"]],
  ["Sources and standards", ["list_sources", "list_source_tools", "call_source_tool", "lookup_crosswalk"]],
  ["Review", ["propose_correction"]],
];
async function initDevelopers() {
  const base = new URL(API || "/", location.origin).href.replace(/\/$/, "");
  $("connectCli").textContent = `claude mcp add --transport http goals ${base}/mcp`;
  $("connectJson").textContent = JSON.stringify({ mcpServers: { "goals": { url: `${base}/mcp` } } }, null, 2);
  for (const [id, p] of [["lnkOpenapi", "/openapi.json"], ["lnkLlms", "/llms.txt"], ["lnkAgent", "/agent.json"], ["lnkHealth", "/health"]]) $(id).href = API + p;
  const pick = $("toolPick");
  pick.replaceChildren(...toolList.map((t) => node("option", { value: t.name, text: t.name })));
  const example = {
    search_services: { postal_code: "30260", limit: 5 }, get_county_profile: { county_fips: "13063" }, get_coverage: { region: "GA", limit: 10 },
    lookup_crosswalk: { scheme: "naics-hs", code: "3361" }, lookup_form: { form_id: "21-526EZ" }, ask: { message: "How do I get my military records?" },
    route_query: { text: "Python jobs and a makerspace near 30308" }, list_services: { audience: "teachers" },
    search_nearby: { service: "college-scorecard", postal_code: "30332", limit: 5 }, find_representative: { region: "GA", postal_code: "30260" },
  };
  const sync = () => {
    const t = toolList.find((x) => x.name === pick.value);
    $("toolDesc").textContent = t?.description || "";
    const props = Object.keys(t?.inputSchema?.properties || {});
    $("toolArgs").value = JSON.stringify(example[pick.value] || Object.fromEntries((t?.inputSchema?.required || []).map((k) => [k, ""])), null, 1);
    $("toolArgs").setAttribute("aria-description", `Arguments: ${props.join(", ")}`);
  };
  pick.addEventListener("change", sync);
  pick.value = "search_nearby";
  sync();
  // Tools by purpose: each name loads the tool into the console.
  const groups = TOOL_GROUPS.map(([title, names]) => [title, names.filter((n) => toolList.some((t) => t.name === n))]);
  const grouped = new Set(groups.flatMap(([, names]) => names));
  groups.push(["Reference lookups (veteran directory)", toolList.map((t) => t.name).filter((n) => !grouped.has(n))]);
  $("toolGroups").replaceChildren(...groups.filter(([, names]) => names.length).map(([title, names]) => node("div", { class: "goals-toolgroup" },
    node("h4", { text: title }),
    node("p", {}, ...names.flatMap((n, i) => {
      const b = node("button", { type: "button", class: "goals-toolname", title: toolList.find((t) => t.name === n)?.description || "", text: n });
      b.addEventListener("click", () => { pick.value = n; sync(); $("toolArgs").focus(); });
      return i ? [" ", b] : [b];
    })))));
  $("toolRun").addEventListener("click", async () => {
    $("toolOut").textContent = "Running…";
    try {
      const args = JSON.parse($("toolArgs").value || "{}");
      const res = await fetch(API + "/mcp", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name: pick.value, arguments: args } }),
      });
      const body = await res.json();
      $("toolOut").textContent = JSON.stringify(body.result?.structuredContent ?? body, null, 2);
    } catch (err) {
      $("toolOut").textContent = `Error: ${err.message}`;
    }
  });
}

// Plan tab: PLAN.md through localsite's loadMarkdown, or as plain text without localsite.
function initPlan() {
  if (typeof window.loadMarkdown === "function") return window.loadMarkdown("PLAN.md", "planDiv", "_parent");
  fetch("PLAN.md").then((r) => r.text()).then((md) => {
    $("planDiv").replaceChildren(node("pre", { style: "white-space:pre-wrap", text: md }));
  });
}

// --- Start ------------------------------------------------------------------------------

// The tabs (.goals-row, a .mapoverlay) start open at the top, and are minimized to the icon in the upper left by their
// back arrow and while the Earth map is in use (localsite.js setMapOverlayHidden()).
// A window under SMALL_H tall or SMALL_W wide starts with them minimized.
const overlayHidden = () => document.documentElement.classList.contains("mapoverlayHidden");
const SMALL_H = 750, SMALL_W = 570;
async function start() {
  const small = window.innerHeight < SMALL_H || window.innerWidth < SMALL_W;
  if (typeof window.setMapOverlayHidden === "function") window.setMapOverlayHidden(overlayHidden() || small);
  else document.documentElement.classList.remove("mapoverlayHidden"); // Without localsite (standalone), no pill
  DEFAULTS.title = $("goalsTitle").textContent;
  DEFAULTS.eyebrow = $("goalsEyebrow").textContent;
  DEFAULTS.lede = $("goalsLede").textContent;
  setDataMode(hashParams().data, false);
  markTab(tabName(hashParams().tab)); // before the awaits below, so a #tab= link never flashes the hero
  initTabsIcon();
  initMoreTabs();
  initSideToggles();
  placeSides(); // Again, for closed side columns
  initTalkCircle();
  initControlTurns();
  for (const sel of document.querySelectorAll("select[data-source]")) {
    sel.addEventListener("change", () => {
      const display = PANEL_DISPLAY[sel.closest("[data-panel]")?.dataset.panel];
      if (sel.value === "live" && display) shown.add(display); // Choosing Live Data here is the click that displays it
      setHash({ data: sel.value === "sample" ? "toy" : "" });
      setDataMode(sel.value);
    });
  }
  // Respond to hash edits: localsite's hashChangeEvent when loaded, else hashchange.
  let lastEvent = hashParams().event || "", lastView = hashParams().view || "", lastTab = hashParams().tab || "";
  const onHash = async () => {
    const h = hashParams();
    if (h.tab && overlayHidden() && h.tab !== lastTab) window.setMapOverlayHidden?.(false);
    lastTab = h.tab || "";
    document.documentElement.classList.toggle("goals-no-tab", !h.tab);
    if ((h.event || "") !== lastEvent) { lastEvent = h.event || ""; await applyEvent(); lastView = null; }
    if (lastView === null || (h.view || "") !== lastView) { lastView = h.view || ""; applyView(); }
    if (modeOf(h.data) !== dataMode) setDataMode(h.data);
    if (tabName(h.tab) !== $("goalsMain").dataset.tab) showTab(tabName(h.tab), h.tab ? tabName(h.tab) : "");
    else markButtons(h.tab ? tabName(h.tab) : ""); // tab=goals added or removed
    if (h.county) showCountyFromHash(h.county);
    placeTalkCircle();
  };
  if (hasLocalsiteHash()) document.addEventListener("hashChangeEvent", onHash);
  else window.addEventListener("hashchange", onHash);
  await applyEvent();
  applyView();
  const onResize = () => { fitPageHeight(); alignAside(); placeTalkCircle(); };
  if (window.ResizeObserver) {
    // #goalsMain and the localsite header too: a side tab (sidetab=) can shorten
    // the header while the page's fullscreen height grows to match, leaving the
    // body's size, but not the column's place, unchanged. And localsite's #datascape
    // above the page, where geoview's countries, states and counties panel opens,
    // and #fullscreen, which that panel pushes down into the page's flow.
    const ro = new ResizeObserver(onResize);
    ro.observe(document.body);
    ro.observe($("goalsMain"));
    ro.observe($("fullscreen"));
    if (typeof window.onElmReady === "function") {
      window.onElmReady("#main-header", (h) => ro.observe(h));
      window.onElmReady("#datascape", (d) => ro.observe(d));
    }
  } else window.addEventListener("resize", onResize);
  WIDE.addEventListener?.("change", placeSides);
  // The Earth map arriving in #fullscreen, or showing and hiding there, stops or restarts the photos.
  new MutationObserver(syncHero).observe($("fullscreen"), { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "hidden"] });
  // On document rather than #fullscreen, since the voice widget moves the play button into its controls (localsite's initFullscreenVoice()).
  document.addEventListener("click", heroButton, true);
  document.addEventListener("keydown", heroButton, true);
  document.addEventListener("keydown", heroArrowKeys);
  initObjectives();
  initWorldGoals();
  for (const b of document.querySelectorAll(".goals-tabs button[data-tab]")) b.addEventListener("click", () => {
    const selected = b.getAttribute("aria-selected") === "true";
    document.querySelector(".voice-chat-keys-close")?.click(); // The voice widget's keys panel, after #left-panel (engine/js/voice-chat.js)
    showTab(b.dataset.tab, selected ? "" : b.dataset.tab); // The selected tab, clicked again, closes its panel
  });
  $("askForm").addEventListener("submit", ask);
  initHeroToggle();
  $("askZip").value = savedZip();
  $("askZip").addEventListener("input", () => saveZip($("askZip").value.trim()));
  $("searchBtn").addEventListener("click", listServices);
  // An example checks just its services (not saved in this browser), then asks. One with no ZIP of its own
  // uses the ZIP in the box, if any, else its fallback ZIP, and a label given as
  // a function shows that ZIP, or the city a search placed it in. Veteran
  // services (the directory) is checked only on the Next Mission event (#event=next).
  const examples = [
    [(zip) => `Tech jobs ${nearZip(zip || "30308")}`, "Python developer jobs", "", ["hn-hiring", "jobicy-remote"], "30308"],
    ["Colleges near Tech Square", "Colleges and training programs", "30332", ["college-scorecard"]],
    ["Schools and field trips", "Schools, museums and nature near us", "30308", ["nces-public-schools", "osm-museums", "inaturalist-nearby"]],
    ["Coders to build with", "Python coders and makerspaces to collaborate with", "30308", ["github-developers", "osm-makerspaces"]],
    [(zip) => (zip ? `Job training ${nearZip(zip)}` : "Job training"), "Job training that uses my logistics experience", "", [DIRECTORY, "veteran-job-centers"]],
    ["Housing help", "I need help with housing", "30260", [DIRECTORY, "hud-housing-counselors"]],
  ];
  const exampleIds = (ids) => ids.filter((id) => (id !== DIRECTORY || hashParams().event === "next") && catalog.byId[id]?.state === "live");
  const boxZip = () => (/^\d{5}$/.test($("askZip").value.trim()) ? $("askZip").value.trim() : "");
  $("exampleChips").replaceChildren(...examples.map(([label, text, zip, ids, fallback]) => {
    const b = node("button", { type: "button", text: typeof label === "function" ? label(boxZip()) : label });
    if (typeof label === "function") chipLabels.push(() => { b.textContent = label(boxZip()); });
    b.addEventListener("click", () => {
      if (catalog) setPicks(exampleIds(ids), { save: false });
      $("askText").value = text;
      if (zip || (fallback && !boxZip())) $("askZip").value = zip || fallback;
      ask();
    });
    return b;
  }));
  $("askZip").addEventListener("input", () => chipLabels.forEach((f) => f()));
  initPicks();
  try {
    toolList = (await api("/tools")).tools;
    const cats = toolList.find((t) => t.name === "search_services")?.inputSchema.properties.category.enum || [];
    $("askCategory").append(...cats.map((c) => node("option", { value: c, text: c.replace(/_/g, " ") })));
  } catch (err) {
    console.warn("[goals] API unavailable at", API || "/", err.message);
  }
  showTab(tabName(hashParams().tab), hashParams().tab ? tabName(hashParams().tab) : "");
}

start();
