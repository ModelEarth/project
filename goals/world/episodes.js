/* The 3D episodes, in order: the one list of them, which the Episodes tab (panels.js), the Goals plugin (build-goals.mjs in
   worlds-plugin) and WorldSeasons Spring (buzz/worldseasons/build-world.mjs) all follow. Each is a goal's story, and its story
   is the episode's id everywhere: in the world page's hash (world/#story=cave), in the Goals plugin, and in the Episodes tab.
   Each has a page of its own here, in its goal's folder: cave and kelp's are made here (groundwater/, aquatic/), and the others
   show a scene from the Goals plugin (economy/economy.js, conservation/canopy.js..., written by build-goals.mjs).
   Links to an episode go to its page, except in the Goals plugin, which goes there itself.

   An episode's goal is the one world.csv gives its story (the Story column), or goal: its number, for a scene whose goal has
   no story there. label is its name in the Episodes tab only, in place of its story's (capitalized); line, its second line
   there, in place of "Goal n · goal's name". name is its goal's name in the scene, where it isn't world.csv's.

   loadEpisodes() gives each with its goal: { story, title, label, line, goal, name, key, color, icon }, icon being its SVG's
   URL, and name the goal's name in world.csv unless the episode gives its own. */
import { loadCsv } from "./csv.js";

export const EPISODES = [
  { story: "economy", title: "Studio Square", label: "Studio Square", goal: 8, page: "economy/" },
  { story: "biodiversity", title: "Heritage Grove", goal: 11, page: "biodiversity/" },
  { story: "cave", title: "Cave on the Edge", page: "groundwater/" },
  { story: "kelp", title: "Kelp Forest", page: "aquatic/" },
  { story: "canopy", title: "Emerald Canopy", page: "conservation/" },
  { story: "meridian", title: "Neon Meridian", name: "Problem Solving Internet", page: "internet/" }, // Its goal's name in the scene, not world.csv's
  { story: "mars", title: "Mars", page: "space/" },
];

const at = (path) => new URL(path, import.meta.url).href;
/** An episode's own page, in its goal's folder */
export const storyUrl = (story) => at(EPISODES.find((e) => e.story === story)?.page || `./#story=${story}`);
/** The world page (the Goals plugin) at an episode, touring them all from there */
export const tourUrl = (story) => at(`./#story=${story}&tour=1`);

let loaded = null;
export function loadEpisodes() {
  loaded ||= Promise.all([loadCsv(at("../world.csv")), import("../js/world-goals.js")]).then(([rows, { WORLD_ART }]) => EPISODES.map((e) => {
    const g = rows.find((r) => (e.goal != null ? Number(r.Number) === e.goal : r.Story === e.story)), art = g && WORLD_ART[g.Number];
    if (!art) throw new Error(`world.csv has no goal ${e.goal != null ? "numbered " + e.goal : "with the story " + e.story}`);
    return { ...e, goal: Number(g.Number), name: e.name || g.Goal, key: art.name, color: art.color, icon: at(`img/icons/${art.name}.svg`) };
  }));
  return loaded;
}
