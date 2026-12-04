/* The 3D episodes, in order. Each is a goal's story (world.csv's Story column), and its name is the episode's id everywhere:
   in the world page's hash (world/#story=cave), in the Goals plugin, and in the Episodes tab (panels.js). cave and kelp are
   this site's own pages (groundwater/, aquatic/); the others are in the Goals plugin only, which the world page shows.

   loadEpisodes() gives each with its goal: { story, title, goal, name, key, color, icon }, icon being its SVG's URL. */
import { loadCsv } from "./csv.js";

export const EPISODES = [
  { story: "cave", title: "Cave on the Edge", page: "groundwater/" },
  { story: "kelp", title: "Kelp Forest", page: "aquatic/" },
  { story: "canopy", title: "Emerald Canopy" },
  { story: "meridian", title: "Neon Meridian" },
  { story: "mars", title: "Mars" },
];

const at = (path) => new URL(path, import.meta.url).href;
/** The world page, opened at an episode */
export const storyUrl = (story) => at(`./#story=${story}`);

let loaded = null;
export function loadEpisodes() {
  loaded ||= Promise.all([loadCsv(at("../world.csv")), import("../js/world-goals.js")]).then(([rows, { WORLD_ART }]) => EPISODES.map((e) => {
    const g = rows.find((r) => r.Story === e.story), art = g && WORLD_ART[g.Number];
    if (!art) throw new Error(`world.csv has no goal with the story ${e.story}`);
    return { ...e, goal: Number(g.Number), name: g.Goal, key: art.name, color: art.color, icon: at(`img/icons/${art.name}.svg`) };
  }));
  return loaded;
}
