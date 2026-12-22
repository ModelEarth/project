/* Charts for the goal pages (world/<goal>/index.md), from CSV files in the goal's data/ folder laid out the way
   Our World in Data publishes them: one row per place per year, with the columns Entity, Code, Year and a value.
   goalLines() draws a value over the years for a few places. goalTop() ranks countries in one year, and goalMap()
   colors a world map by them.
   ECharts is loaded once, on first use. The charts follow the site's dark mode (body.dark, set by localsite.js)
   and redraw when it changes.
   Where a source has no new figure, Our World in Data repeats the last one in the later years (India's 2020
   withdrawals are its 2010 figure). goalTop() and goalMap() name the year a repeated figure is from. */
import { loadCsv } from "./csv.js";

const ECHARTS_URL = "https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js";
let echartsLoading;

function needEcharts() {
  if (window.echarts) return Promise.resolve(window.echarts);
  echartsLoading ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = ECHARTS_URL;
    s.onload = () => resolve(window.echarts);
    s.onerror = () => reject(new Error("ECharts did not load from " + ECHARTS_URL));
    document.head.append(s);
  });
  return echartsLoading;
}

// A country has a three-letter Code (USA). World is OWID_WRL. Regions and income groups have none.
const isCountry = (r) => /^[A-Z]{3}$/.test(r.Code);
const number = (v) => (v === "" || v == null ? NaN : Number(v));
const tidy = (v) => Number(v.toPrecision(4));
const shown = (v, unit) => (v == null || Number.isNaN(v) ? "–" : v.toLocaleString() + (unit ? " " + unit : ""));

// The year a country's figure for `year` first appears: walking back while the same value repeats.
function figureYears(rows, value) {
  const byPlace = new Map();
  for (const r of rows) {
    const v = number(r[value]);
    if (Number.isNaN(v)) continue;
    if (!byPlace.has(r.Entity)) byPlace.set(r.Entity, new Map());
    byPlace.get(r.Entity).set(Number(r.Year), v);
  }
  return (entity, year) => {
    const years = byPlace.get(entity);
    const v = years?.get(year);
    if (v === undefined) return year;
    let from = year;
    for (const y of [...years.keys()].filter((y) => y < year).sort((a, b) => b - a)) {
      if (years.get(y) !== v) break;
      from = y;
    }
    return from;
  };
}

// Draw the option, then again whenever the site switches between light and dark.
function draw(el, echarts, option) {
  let chart;
  const paint = () => {
    chart?.dispose();
    chart = echarts.init(el, document.body.classList.contains("dark") ? "dark" : null);
    chart.setOption({ backgroundColor: "transparent", ...option });
  };
  paint();
  document.addEventListener("sitelookchange", paint);
  new ResizeObserver(() => chart.resize()).observe(el);
  return chart;
}

async function prepare(el, url, value) {
  if (typeof el === "string") el = document.querySelector(el);
  const [echarts, rows] = await Promise.all([needEcharts(), loadCsv(url)]);
  if (!rows.length || !(value in rows[0])) {
    throw new Error(`${url} has no column "${value}". Its columns: ${Object.keys(rows[0] || {}).join(", ")}`);
  }
  return { el, echarts, rows };
}

function failed(el, err) {
  if (typeof el === "string") el = document.querySelector(el);
  if (el) el.textContent = "The chart could not be drawn: " + err.message;
  console.warn(err);
}

/** A line per place: value over the years. scale divides the values (1e9 to show billions). names gives a place a
    label other than its Entity. log draws the values on a log scale, so small ones aren't flattened by large ones. */
export async function goalLines(target, url, { value, entities, names = {}, scale = 1, unit = "", title = "", log = false }) {
  try {
    const { el, echarts, rows } = await prepare(target, url, value);
    const series = entities.map((entity) => ({
      name: names[entity] || entity, type: "line", showSymbol: false, emphasis: { focus: "series" },
      data: rows
        .filter((r) => r.Entity === entity && number(r[value]) > (log ? 0 : -Infinity))
        .map((r) => [Number(r.Year), tidy(number(r[value]) / scale)]),
    }));
    const years = series.flatMap((s) => s.data.map((d) => d[0]));
    return draw(el, echarts, {
      title: { text: title, left: 0, textStyle: { fontSize: 15 } },
      tooltip: { trigger: "axis", valueFormatter: (v) => shown(v, unit) },
      legend: { top: 30, left: 0 },
      grid: { left: 12, right: 16, top: 90, bottom: 0, containLabel: true },
      xAxis: { type: "value", min: Math.min(...years), max: Math.max(...years), axisLabel: { formatter: String } },
      yAxis: { type: log ? "log" : "value", name: unit + (log ? " (log scale)" : ""), nameTextStyle: { align: "left" } },
      series,
    });
  } catch (err) { failed(target, err); }
}

// The countries' rows for a year (the latest year if none is given), each with the year its figure is from.
function countriesIn(rows, value, year) {
  const countries = rows.filter((r) => isCountry(r) && !Number.isNaN(number(r[value])));
  year ||= Math.max(...countries.map((r) => Number(r.Year)));
  const from = figureYears(countries, value);
  const inYear = countries.filter((r) => Number(r.Year) === year).map((r) => ({ ...r, from: from(r.Entity, year) }));
  return { year, inYear };
}

/** Bars for the countries with the highest value in a year (the latest year if none is given). A country whose figure
    is from an earlier year has a paler bar, with that year beside its name. */
export async function goalTop(target, url, { value, year, count = 10, scale = 1, unit = "", title = "" }) {
  try {
    const { el, echarts, rows } = await prepare(target, url, value);
    const shownYear = countriesIn(rows, value, year);
    year = shownYear.year;
    const top = shownYear.inYear
      .sort((a, b) => number(b[value]) - number(a[value]))
      .slice(0, count)
      .reverse(); // ECharts draws the first bar at the bottom
    const label = (r) => (r.from < year ? `${r.Entity} (${r.from} figure)` : r.Entity);
    return draw(el, echarts, {
      title: { text: title.replace("{year}", year), left: 0, textStyle: { fontSize: 15 } },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v) => shown(v, unit) },
      grid: { left: 12, right: 24, top: 40, bottom: 24, containLabel: true },
      xAxis: { type: "value", name: unit, nameLocation: "middle", nameGap: 28 },
      yAxis: { type: "category", data: top.map(label) },
      series: [{
        type: "bar",
        data: top.map((r) => ({
          value: tidy(number(r[value]) / scale),
          itemStyle: { color: "#26b8dc", opacity: r.from < year ? 0.5 : 1 },
        })),
      }],
    });
  } catch (err) { failed(target, err); }
}

const mapsLoaded = new Map();
function needMap(echarts, mapUrl) {
  if (!mapsLoaded.has(mapUrl)) {
    mapsLoaded.set(mapUrl, fetch(mapUrl).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${mapUrl}`);
      return r.json();
    }).then((geo) => {
      echarts.registerMap(mapUrl, geo);
      return new Map(geo.features.map((f) => [f.properties.code, f.properties.name])); // code to name
    }));
  }
  return mapsLoaded.get(mapUrl);
}

/** A world map, each country colored by its value in a year (the latest year if none is given). mapUrl is a GeoJSON
    file whose countries have a three-letter "code" property, as the CSV's Code column has. pieces are the color
    steps, in the units shown (after scale), as ECharts' piecewise visualMap takes them: give each a color, or the
    steps share one light-to-dark range. */
export async function goalMap(target, url, { value, year, mapUrl, pieces, scale = 1, unit = "", title = "" }) {
  try {
    const { el, echarts, rows } = await prepare(target, url, value);
    const mapNames = await needMap(echarts, mapUrl);
    const shownYear = countriesIn(rows, value, year);
    year = shownYear.year;
    const data = shownYear.inYear.map((r) => ({
      name: r.Code, entity: r.Entity, from: r.from, value: tidy(number(r[value]) / scale),
    }));
    return draw(el, echarts, {
      title: { text: title.replace("{year}", year), left: 0, textStyle: { fontSize: 15 } },
      tooltip: {
        trigger: "item",
        formatter: (p) => (p.data
          ? `${p.data.entity}<br>${shown(p.data.value, unit)}${p.data.from < year ? ` (${p.data.from} figure)` : ""}`
          : `${mapNames.get(p.name) || p.name}: no data`),
      },
      visualMap: {
        type: "piecewise", pieces, left: 0, bottom: 0, itemWidth: 14, itemHeight: 10, textStyle: { fontSize: 11 },
        inRange: { color: ["#cdeff8", "#26b8dc", "#0b4f7c"] }, outOfRange: { color: "#888" },
      },
      series: [{
        type: "map", map: mapUrl, nameProperty: "code", roam: true, top: 40, bottom: 60,
        itemStyle: { areaColor: "#5b6470", borderColor: "#222", borderWidth: 0.4 },
        emphasis: { label: { show: false }, itemStyle: { areaColor: "#f2c14e" } },
        select: { disabled: true },
        data,
      }],
    });
  } catch (err) { failed(target, err); }
}
