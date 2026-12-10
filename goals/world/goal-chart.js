/* Charts for the goal pages (world/<goal>/index.md), from CSV files in the goal's data/ folder laid out the way
   Our World in Data publishes them: one row per place per year, with the columns Entity, Code, Year and a value.
   goalLines() draws a value over the years for a few places. goalTop() ranks countries in one year.
   ECharts is loaded once, on first use. The charts follow the site's dark mode (body.dark, set by localsite.js)
   and redraw when it changes. */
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

/** A line per place: value over the years. scale divides the values (1e9 to show billions). */
export async function goalLines(target, url, { value, entities, scale = 1, unit = "", title = "" }) {
  try {
    const { el, echarts, rows } = await prepare(target, url, value);
    const series = entities.map((name) => ({
      name, type: "line", showSymbol: false, emphasis: { focus: "series" },
      data: rows
        .filter((r) => r.Entity === name && !Number.isNaN(number(r[value])))
        .map((r) => [Number(r.Year), tidy(number(r[value]) / scale)]),
    }));
    const years = series.flatMap((s) => s.data.map((d) => d[0]));
    return draw(el, echarts, {
      title: { text: title, left: 0, textStyle: { fontSize: 15 } },
      tooltip: { trigger: "axis", valueFormatter: (v) => shown(v, unit) },
      legend: { top: 30, left: 0 },
      grid: { left: 12, right: 16, top: 90, bottom: 0, containLabel: true },
      xAxis: { type: "value", min: Math.min(...years), max: Math.max(...years), axisLabel: { formatter: String } },
      yAxis: { type: "value", name: unit, nameTextStyle: { align: "left" } },
      series,
    });
  } catch (err) { failed(target, err); }
}

/** Bars for the countries with the highest value in a year (the latest year if none is given). */
export async function goalTop(target, url, { value, year, count = 10, scale = 1, unit = "", title = "" }) {
  try {
    const { el, echarts, rows } = await prepare(target, url, value);
    const countries = rows.filter((r) => isCountry(r) && !Number.isNaN(number(r[value])));
    year ||= Math.max(...countries.map((r) => Number(r.Year)));
    const top = countries
      .filter((r) => Number(r.Year) === year)
      .sort((a, b) => number(b[value]) - number(a[value]))
      .slice(0, count)
      .reverse(); // ECharts draws the first bar at the bottom
    return draw(el, echarts, {
      title: { text: title.replace("{year}", year), left: 0, textStyle: { fontSize: 15 } },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v) => shown(v, unit) },
      grid: { left: 12, right: 24, top: 40, bottom: 24, containLabel: true },
      xAxis: { type: "value", name: unit, nameLocation: "middle", nameGap: 28 },
      yAxis: { type: "category", data: top.map((r) => r.Entity) },
      series: [{ type: "bar", data: top.map((r) => tidy(number(r[value]) / scale)), itemStyle: { color: "#26b8dc" } }],
    });
  } catch (err) { failed(target, err); }
}
