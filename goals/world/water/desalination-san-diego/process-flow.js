// The one list of components and water flows. The 2D map, the 3D model, the panels and the reports all use these ids, names and
// colors. No drawing here.
//
// basis says where a component's place and shape come from:
//   gis           mapped: OpenStreetMap, USGS terrain or the aerial
//   pdf           on the PDF's process schematic (page 3), which isn't to scale, so its place here is approximate
//   illustrative  its existence is documented, but not its place or shape
// Positions are in scene units (2 m), x east and z south (carlsbad-map.js).

const PDF = { name: 'PDF, page 3 (San Diego Water Board, Feb 2020)', url: 'https://www.waterboards.ca.gov/sandiego/board_info/agendas/2020/feb/item5/Item5_SD2_Map.pdf' };
const PDF2 = { ...PDF, name: 'PDF, page 2 (San Diego Water Board, Feb 2020)' };
const ORDER = { name: 'Draft permit R9-2026-0007', url: 'https://www.waterboards.ca.gov/sandiego/board_info/agendas/2026/december/item5/item5_sd1_revised_tentative_order.pdf' };
const SDCWA = { name: 'San Diego County Water Authority', url: 'https://www.sdcwa.org/?p=950' };
const PUMPS = { name: 'Pumps & Systems', url: 'https://www.pumpsandsystems.com/western-hemispheres-largest-seawater-desalination-plant-open-business' };
const COASTAL = { name: 'Coastal Commission, 2008 (as proposed)', url: 'https://documents.coastal.ca.gov/reports/2008/6/Th17a-6-2008.pdf' };

export const INTAKES = {
  pdf: { name: '2020 design (PDF)' },
  built: { name: 'Built in 2024' },
};

// flow: the simulation's value (model.js) that sets its width and speed. after: the flows that have to arrive first when the
// animation starts again. A path point is [x, z], or [x, z, height] in units above the ground. water: it runs at water level.
export const FLOWS = [
  { id: 'seawater', name: 'Seawater', color: '#2f8cff', flow: 'plantIntake', after: [], from: 'screens', to: 'filters',
    paths: { pdf: [[-52, -16], [-56, 4], [-57, 11], [-57, 19]], built: [[-57, 10], [-57, 19]] },
    path: [[-52, 22], [-36, 35], [4, 35], [38, 34], [54, 15], [50, -4], [39, -26], [38, -47], [57, -55], [66, -50]],
    about: 'Lagoon water drawn through the intake screens and pumped to the plant.', specs: [['Design flow', 'up to 127 MGD at 33.5 ppt', PDF]] },
  { id: 'filtered', name: 'Filtered seawater', color: '#19d3e6', flow: 'feed', after: ['seawater'], from: 'filters', to: 'ro',
    path: [[87, -16], [82, -8], [77, -5], [72, -6, 3.6], [66, -4, 3.6]],
    about: 'Seawater with its fine particles removed, on its way to the membranes. The PDF doesn\'t draw this pipe. Its route here is inferred from the order of the process.', specs: [] },
  { id: 'fresh', name: 'Drinking water', color: '#b5e3ff', flow: 'fresh', after: ['filtered'], from: 'ro', to: 'product',
    path: [[69, 2, 3.6], [74, 12, 3.6], [85, 13], [91, 25], [100, 33], [108, 45], [117, 62], [127, 82]],
    about: 'Fresh water from the membranes, finished and pumped to the regional supply. It leaves the map here. The real pipeline runs about 10 miles inland.', specs: [['Design flow', 'up to 60 MGD', PDF], ['Pipeline', '10 miles', SDCWA]] },
  { id: 'brine', name: 'Brine (concentrate)', color: '#ff8a2b', flow: 'brine', after: ['filtered'], from: 'ro', to: 'pond',
    path: [[64, -9, 3.6], [73, 13, 3.6], [78, 25, 3.6], [79, 31], [70, 37], [40, 43], [4, 41], [-36, 41], [-58, 37], [-74, 31], [-81, 17], [-85, 6]],
    about: 'The half of the seawater that doesn\'t pass through the membranes. It carries nearly all the salt.', specs: [['Design flow', 'up to 67 MGD at 65 ppt', PDF]] },
  { id: 'dilution', name: 'Dilution water', color: '#1746c9', flow: 'dilution', after: [], from: 'screens', to: 'pond',
    paths: { pdf: [[-55, -16], [-58, 4], [-59, 11], [-59, 20]], built: [[-59, 10], [-59, 20]] },
    path: [[-62, 28], [-72, 26], [-78, 15], [-83, 2]],
    about: 'Extra seawater that goes around the plant, to dilute the brine before it\'s released.', specs: [['Design flow', 'up to 196 MGD', PDF]] },
  { id: 'discharge', name: 'Diluted discharge', color: '#e6bb7e', flow: 'discharge', after: ['brine', 'dilution'], from: 'pond', to: 'ocean', water: true,
    path: [[-88, -5], [-91, 6], [-106, 11], [-132, 21], [-157, 32], [-182, 44]],
    about: 'Brine mixed with seawater, released to the Pacific through the old power plant\'s channel.', specs: [['Design flow', 'up to 249 MGD, up to 42 ppt', PDF]] },
];

// step and stage: its place in the process. label: where its name goes, over the 3D model and on the 2D map. view: the camera's
// distance, yaw and pitch. open: the roofs lift to show it. live: simulated values to show (model.js). note: what's been inferred.
export const COMPONENTS = [
  { id: 'lagoon', name: 'Agua Hedionda Lagoon', stage: 'Source water', basis: 'gis', label: [-45, -70], view: [120, .1, .7], out: ['seawater', 'dilution'],
    about: 'A coastal lagoon open to the ocean. The plant takes its seawater from the lagoon\'s outer basin.', specs: [['Intake limit', '299 MGD', ORDER]], live: ['salinity', 'intake'] },
  { id: 'screens', name: 'Intake screens', stage: 'Intake', step: 1, basis: 'pdf', label: [-52, -16], view: [62, .35, .62], out: ['seawater', 'dilution'], live: ['intake'],
    byIntake: {
      pdf: { about: 'The PDF\'s 2020 design: wedgewire screens in the lagoon, with pipes to the shore.', note: 'This isn\'t what was built. Switch the intake to "Built in 2024" to see the screens the permit describes.', specs: [['Type', 'Wedgewire', PDF], ['Design flow', '299 MGD', PDF]] },
      built: { label: [-57, 9], about: 'Eleven traveling screens on the lagoon\'s south shore, finished in December 2024.', note: 'The permit describes these screens in words, so their shape here is illustrative.', specs: [['Type', 'Dual flow traveling screens, 1 mm mesh', ORDER], ['Number', '11 (10 running, 1 standby)', ORDER], ['Water speed', '0.5 ft/s or less', ORDER], ['Capacity', 'about 299 MGD', ORDER]] },
    } },
  { id: 'barrier', name: 'Debris barrier', stage: 'Intake', step: 1, basis: 'pdf', label: [-38, -27], view: [58, .5, .6], about: 'Surrounds the intake and holds back debris.',
    byIntake: { pdf: { specs: [['Shown', 'around the wedgewire screens', PDF]] }, built: { label: [-45, 1], specs: [['Type', 'Floating', ORDER]] } } },
  { id: 'intake-pumps', name: 'Intake pumps', stage: 'Pumping', step: 2, basis: 'pdf', label: [-51, 22], view: [42, -.5, .55], in: ['seawater'], out: ['seawater'],
    about: 'Lift seawater from the intake and send it to the plant\'s filters.', specs: [['Design flow', 'up to 127 MGD', PDF]], live: ['plantIntake'] },
  { id: 'dilution-pumps', name: 'Dilution pumps', stage: 'Dilution', step: 6, basis: 'pdf', label: [-62, 29], view: [42, .3, .55], in: ['dilution'], out: ['dilution'],
    about: 'Send seawater to the discharge pond, around the plant, to dilute the brine.', specs: [['Design flow', 'up to 196 MGD', PDF]], live: ['dilution'] },
  { id: 'filters', name: 'Pretreatment filters', stage: 'Pretreatment', step: 3, basis: 'gis', label: [79, -36], view: [70, -.5, .8], open: true, in: ['seawater'], out: ['filtered'],
    about: 'Ferric sulfate and polymer make fine particles clump together, and beds of granular media catch them.', note: 'The building is traced from the aerial, and its two rows of cells follow the PDF\'s drawing. The PDF doesn\'t label them as filters: that\'s inferred from the process.',
    specs: [['Treatment', 'Ferric sulfate, polymer, granular media filtration', ORDER]], live: ['feed', 'backwash'] },
  { id: 'ro', name: 'Reverse osmosis building', stage: 'Reverse osmosis', step: 4, basis: 'gis', label: [71, 6], view: [58, -1.1, .62], open: true, in: ['filtered'], out: ['fresh', 'brine'],
    about: 'Pumps push filtered seawater against membranes. Fresh water passes through, and the salt stays behind in the brine.', note: 'The outline is mapped. The arrangement inside is illustrative: 14 racks of 144 vessels.',
    specs: [['Pressure vessels', 'more than 2,000', SDCWA], ['Membranes', 'more than 16,000', SDCWA], ['Building', 'about 44,000 sq ft, 35 ft tall', COASTAL]], live: ['feed', 'fresh', 'brine', 'pressure'] },
  { id: 'recovery', name: 'Energy recovery devices', stage: 'Reverse osmosis', step: 4, basis: 'illustrative', label: [64, -9], view: [17, -.42, .5], open: true, in: ['brine', 'filtered'], out: ['brine', 'filtered'],
    about: 'The brine leaves the membranes still under high pressure. These devices hand that pressure to incoming seawater, so the pumps do less work.', specs: [['Devices', '144', PUMPS]], live: ['energy', 'power'] },
  { id: 'product', name: 'Product water storage and pumps', stage: 'Distribution', step: 5, basis: 'gis', label: [106, 37], view: [52, .5, .55], in: ['fresh'], out: ['fresh'],
    about: 'Minerals and chlorine are added, then the water is stored and pumped to the regional system.', note: 'The outline is mapped, and the vessels on its deck are seen in the aerial, though their purpose isn\'t documented. The two round storage tanks are illustrative.',
    specs: [['Design flow', '60 MGD', PDF], ['People served', 'about 400,000', SDCWA]], live: ['fresh', 'people'] },
  { id: 'pond', name: 'Discharge pond', stage: 'Dilution', step: 6, basis: 'gis', label: [-88, -8], view: [60, -.1, .7], in: ['brine', 'dilution'], out: ['discharge'],
    about: 'Brine and dilution water mix here before they\'re released. It was the old power plant\'s discharge pond.', specs: [['Design flow', 'up to 249 MGD', PDF], ['Salinity', 'up to 42 ppt', PDF]], live: ['discharge', 'dischargeSalinity'] },
  { id: 'outfall', name: 'Ocean outfall', stage: 'Discharge', step: 7, basis: 'gis', label: [-136, 23], view: [82, -.5, .5], in: ['discharge'], out: ['discharge'],
    about: 'A channel under Carlsbad Boulevard, between two rock jetties, carries the diluted brine to the ocean.', specs: [['Discharge point 001', '33° 8′ 17″ N, 117° 20′ 25″ W', ORDER]], live: ['discharge', 'dischargeSalinity'] },
  { id: 'ocean', name: 'Pacific Ocean', stage: 'Discharge', step: 7, basis: 'gis', label: [-205, 34], view: [190, -.1, .75], in: ['discharge'],
    about: 'The discharge mixes with the sea. The dashed ring is 200 meters from the channel\'s end, where the PDF shows salinity at 35.5 ppt or less.', specs: [['Salinity 200 m out', '35.5 ppt or less', PDF]], live: ['salinity'] },
  { id: 'encina', name: 'Encina Generating Station (former)', stage: 'Surroundings', basis: 'gis', label: [0, 96], view: [170, -.2, .8],
    about: 'The power plant that shared this site. The desalination plant first used its intake. It stopped generating on December 11, 2018. The dashed line is its mapped grounds, and the aerial shows the site after demolition.',
    specs: [['Closed', 'December 11, 2018', ORDER], ['Location', 'outlined on the vicinity map', PDF2]] },
];

// The process in order, for the overview and the tour
export const STAGES = [
  { step: 1, name: 'Intake', id: 'screens' }, { step: 2, name: 'Pumping', id: 'intake-pumps' }, { step: 3, name: 'Filtration', id: 'filters' }, { step: 4, name: 'Reverse osmosis', id: 'ro' },
  { step: 5, name: 'Drinking water', id: 'product' }, { step: 6, name: 'Dilution', id: 'pond' }, { step: 7, name: 'Discharge', id: 'outfall' },
];
export const PATHWAYS = { all: FLOWS.map((f) => f.id), fresh: ['seawater', 'filtered', 'fresh'], brine: ['brine', 'dilution', 'discharge'] };

export const component = (id) => COMPONENTS.find((c) => c.id === id), flow = (id) => FLOWS.find((f) => f.id === id);
/** A component as it is with one of the intakes */
export const resolve = (id, intake) => { const c = component(id); return c && { ...c, ...c.byIntake?.[intake] }; };
export const flowPath = (f, intake) => [...(f.paths?.[intake] || []), ...f.path];
