/* The 3D episodes, in order: the one list of them, which the Episodes tab (panels.js), the Goals plugin (build-goals.mjs in
   worlds-plugin) and WorldSeasons Spring (buzz/worldseasons/build-world.mjs) all follow. Each is a goal's story, and its story
   is the episode's id everywhere: in the world page's hash (world/#story=cave), in the Goals plugin, and in the Episodes tab.
   Each has a page of its own here, in its goal's folder: cave and kelp's are made here (groundwater/, aquatic/), and the others
   show a scene from the Goals plugin (economy/economy.js, conservation/canopy.js..., written by build-goals.mjs).
   Links to an episode go to its page, except in the Goals plugin, which goes there itself.

   An episode's goal is the one world.csv gives its story (the Story column), or goal: its number, for a scene whose goal has
   no story there. label is its name in the Episodes tab only, in place of its story's (capitalized); line, its second line
   there, in place of "Goal n · goal's name". name is its goal's name in the scene, where it isn't world.csv's. creator is
   the studio that made its scene, a key in buzz/generate/studios.json (the Generate page shows its logo on the row and sets
   it from Edit, and the Goals plugin and WorldSeasons Spring show it on their Episodes lists from their next build).

   An intro (intro: true) comes first and has no goal: Home Garden, WorldSeasons Spring's garden, the home the episodes open
   from. It gives its own line, color and icon (img/icons/<icon>.svg). Its page is outside this folder, so the Goals plugin
   and WorldSeasons Spring don't build it as a scene: in the Goals plugin it's a link to its page, and in WorldSeasons Spring
   going there goes home to the garden.

   loadEpisodes() gives each with its goal: { story, title, label, line, goal, name, key, color, icon }, icon being its SVG's
   URL, and name the goal's name in world.csv unless the episode gives its own (an intro: goal null, name its title). */
import { loadCsv } from "./csv.js";

export const EPISODES = [
  { story: "garden", title: "Home Garden", label: "Home Garden", line: "CareCraft Desktop", intro: true, icon: "home", color: "#5f9e4a", page: "../../../buzz/worldseasons/spring/" },
  { story: "economy", title: "Studio Square", label: "Studio Square", goal: 8, page: "economy/" },
  { story: "biodiversity", title: "Heritage Grove", label: "Grove", goal: 11, page: "biodiversity/" },
  { story: "cave", title: "Cave on the Edge", page: "groundwater/" },
  { story: "kelp", title: "Kelp Forest", label: "Kelp", creator: "noniv", page: "aquatic/" },
  { story: "canopy", title: "Emerald Canopy", creator: "senara", page: "conservation/" },
  { story: "meridian", title: "Neon Meridian", name: "Problem Solving Internet", creator: "senara", page: "internet/" }, // Its goal's name in the scene, not world.csv's
  { story: "mars", title: "Mars", creator: "senara", page: "space/" },
];

const at = (path) => new URL(path, import.meta.url).href;
/** An episode's own page, in its goal's folder */
export const storyUrl = (story) => at(EPISODES.find((e) => e.story === story)?.page || `./#story=${story}`);
/** The world page (the Goals plugin) at an episode, touring them all from there */
export const tourUrl = (story) => at(`./#story=${story}&tour=1`);

let loaded = null;
export function loadEpisodes() {
  loaded ||= Promise.all([loadCsv(at("../world.csv")), import("../js/world-goals.js")]).then(([rows, { WORLD_ART }]) => EPISODES.map((e) => {
    if (e.intro) return { ...e, goal: null, name: e.name || e.title, key: e.icon, icon: at(`img/icons/${e.icon}.svg`) };
    const g = rows.find((r) => (e.goal != null ? Number(r.Number) === e.goal : r.Story === e.story)), art = g && WORLD_ART[g.Number];
    if (!art) throw new Error(`world.csv has no goal ${e.goal != null ? "numbered " + e.goal : "with the story " + e.story}`);
    return { ...e, goal: Number(g.Number), name: e.name || g.Goal, key: art.name, color: art.color, icon: at(`img/icons/${art.name}.svg`) };
  }));
  return loaded;
}
