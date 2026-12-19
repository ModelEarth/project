# Carlsbad Desalination Plant: facts for scene builds

The scene builder's Carlsbad, CA location (project/builder, Location: Carlsbad) uses this folder. This file holds the facts about the real plant, and `carlsbad-map.js` and `carlsbad-aerial.jpg` beside it are the map data and the aerial photo. The builder page shows the aerial, and its Carlsbad prompt tells each build to read this file and use the two data files from here, so every build starts from the same facts. Builds are written to the webroot's scenes/water/carlsbad-desalination-plant, and earlier ones move to scenes/archive/water.

The section below is titled **Facts for Scene Builds**. Keep that title exactly as it is: the builder's prompts point to the section by name (its `FACTS_SECTION` constant), and other locations use the same title for their own facts. Put facts a new build needs there, with sources, and leave a build's own code choices (colors, pipe routes, label and camera positions) out of it. When a build turns up a new fact with a source, add it here, so the next build has it.

## Facts for Scene Builds

These facts describe the real place, for a scene built from text. The layout and style come from the prompt. `carlsbad-map.js` and `carlsbad-aerial.jpg`, in this folder, are the map data.

### The site

- The Claude "Bud" Lewis Carlsbad Desalination Plant, in Carlsbad, San Diego County, California, on the Pacific coast.
- It takes its seawater from the outer basin of Agua Hedionda Lagoon, which is open to the ocean, and stands on the lagoon's south side.
- It shares its site with the former Encina Generating Station, which stopped generating on December 11, 2018. The plant first used the power station's intake. The aerial shows the station's site after demolition.
- West of the plant: the discharge pond (the power station's old discharge pond), Carlsbad Boulevard, the beach and the ocean. The discharge channel runs under Carlsbad Boulevard between two rock jetties. Discharge point 001 is at 33° 8′ 17″ N, 117° 20′ 25″ W.
- In the aerial, north is up: the plant is on the right, the lagoon at the top, the former power station at the bottom, and the discharge pond, Carlsbad Boulevard, beach and ocean on the left. It was taken before the 2024 intake was built.

### Map data in this folder

- `carlsbad-map.js`: origin 33.1388° N, 117.33695° W. 1 unit is 2 m, +X is east and +Z is south. It covers x from −262 to 128 and z from −125 to 125 (about 780 m by 500 m). It has the plant's boundary (OSM way 908019484), the former power station's grounds (OSM way 26587762), the two jetties (OSM ways 501513180 and 501513181), the ocean from the OSM coastline, 25 building footprints as `[OSM way, footprint]` (outlines only, with no heights), and measured ground heights from USGS 3DEP: decimeters above sea level, every 2 units, 196 columns west to east by 126 rows north to south, with water (the ocean, lagoon and discharge pond) as −30. It has no roads.
- `carlsbad-aerial.jpg`: a 2048 × 1313 USDA NAIP aerial from USGS The National Map, exported north-up in Web Mercator (EPSG:3857) for exactly the map's extents. Stretched over x from −262 to 128 and z from −125 to 125, it should line up with the map. Check it against the jetties, the coastline, Carlsbad Boulevard and the plant's boundary before relying on it, and if it's off, turn, scale and shift the photo to fit the map, never the map to fit the photo.
- Roads in OpenStreetMap for the map's extents (checked December 2026): Carlsbad Boulevard (primary) and one link road, about 16 service roads, a few footways and a path, and the rail line (the San Diego Subdivision). Fetch them from the OpenStreetMap API at build time.
- Carlsbad Boulevard (the Pacific Coast Highway here) is two one-way carriageways about 11 m apart. Southbound, on the west: OSM ways 436429114, 157272816 (the bridge over the discharge channel), 436429098, 436429112 and 157272810. Northbound, on the east: 34116874, 1374012470, 34116793 (the bridge) and 157272823.
- The San Diego Subdivision is two main tracks past the plant, joining into one about 2 km north of it. The speed limit is 90 mph, and 55 mph for freight (OSM `maxspeed`). From north to south, in an area from 3.2 km north of the map's origin to 3.2 km south: the west track is OSM ways 449354057, 26599486 (a bridge), 449354049, 26599485, 26587688 (the bridge over Agua Hedionda Lagoon), 26587687, 765895769, 827167189, 827167188 and 33992495. The east track shares the first three, then 646153420, 449354056 (its lagoon bridge), 765895767, 776892183, 827167190 and 449354058.
- Building heights: none of the 26 buildings OpenStreetMap has here carries a `height` or `building:levels` tag. The documented height is the reverse osmosis building's, about 35 ft (below). Others have to be estimated, for example from their shadows in the aerial, and marked as estimates.
- Credit: building footprints and coastline © OpenStreetMap contributors (ODbL 1.0). Ground heights (USGS 3DEP) and the aerial (USDA NAIP) are public domain.

### The process, step by step

1. **Intake.** There are two designs, so a scene can offer both:
   - The 2020 design (the Water Board's PDF maps): wedgewire screens in the lagoon, with pipes to the shore, inside a debris barrier. Design flow 299 MGD.
   - Built in 2024 (draft permit R9-2026-0007), finished in December 2024: eleven dual-flow traveling screens on the lagoon's south shore (10 running, 1 standby), 1 mm mesh, water speed 0.5 ft/s or less, capacity about 299 MGD, behind a floating debris barrier. The permit describes them only in words, so their shape is illustrative. ENR named it a 2025 West Best Project: about $200 million, designed by HDR and built by Kiewit Shea Joint Venture, it replaced the temporary system that used the former power station's intake, and ENR calls its 1 mm screens the first in the country.
2. **Pumping.** Intake pumps lift seawater and send it to the filters: up to 127 MGD at 33.5 ppt.
3. **Pretreatment filters.** Ferric sulfate and polymer make fine particles clump together, and beds of granular media catch them. The building's outline is traced from the aerial, and its two rows of cells follow the PDF's drawing. The PDF doesn't label them as filters: that's inferred from the process.
4. **Reverse osmosis.** High-pressure pumps push filtered seawater against membranes. Fresh water passes through, and the salt stays in the brine. More than 2,000 pressure vessels hold more than 16,000 membranes. The building is about 44,000 sq ft and 35 ft tall (as proposed in 2008). 144 energy recovery devices hand the brine's leftover pressure to incoming seawater, so the pumps do less work.
5. **Drinking water.** Minerals and chlorine are added, then the water is stored and pumped to the regional system through a pipeline that runs about 10 miles inland. Design flow up to 60 MGD, serving about 400,000 people. The vessels on the product building's deck show in the aerial, but their purpose isn't documented.
6. **Dilution.** Dilution pumps send up to 196 MGD of seawater around the plant to the discharge pond, where it mixes with the brine.
7. **Discharge.** The diluted brine, up to 249 MGD at up to 42 ppt, leaves the pond through the channel to the Pacific. 200 m from the channel's end, the PDF shows salinity at 35.5 ppt or less.

### The water's flows

| Flow | From → to | Design figure |
|---|---|---|
| Seawater | intake screens → intake pumps → filters | up to 127 MGD at 33.5 ppt |
| Filtered seawater | filters → reverse osmosis | not drawn in the PDF; route inferred |
| Drinking water | reverse osmosis → product storage → pipeline | up to 60 MGD |
| Brine (concentrate) | reverse osmosis → discharge pond | up to 67 MGD at 65 ppt |
| Dilution water | intake screens → dilution pumps → discharge pond | up to 196 MGD |
| Diluted discharge | discharge pond → channel → ocean | up to 249 MGD, up to 42 ppt |

### The permit's example and limits

From the San Diego Water Board's Tentative Order R9-2026-0007 (the draft permit):

- The 50 MGD example (Figure C-1 and Attachment H.1): 104 MGD of seawater into the plant, 50 MGD of brine from the membranes, 4 MGD of filter backwash (so 54 MGD of "brine waste"), and 195 MGD of dilution water. That's 299 MGD taken in and 249 MGD returned to the ocean.
- The most the plant could make: up to 60 MGD (Fact Sheet section 2.1).
- Limits: seawater intake 299 MGD. Discharge salinity 42 ppt, as a daily average sampled at the discharge pond (station M-002). Brine waste 67 MGD on any day, with yearly averages of 60 MGD of concentrate and 7 MGD of backwash. Salinity 200 m from the channel no more than 2.0 ppt above natural, from the surface to the seafloor.
- The Water Board was to consider adopting the order on December 9, 2026. Check whether it was adopted before calling it a draft or a permit.

### Measured

- Highest discharge salinity: 41.9 ppt, July 2019 to July 2025 (Fact Sheet Table F-2).
- Discharge temperature: 54.7 to 78.5 °F (12.6 to 25.8 °C) during the permit term.
- Natural salinity at Scripps Pier: 33.42 to 33.66 ppt, monthly means, April 2005 to April 2025.
- Brine spreads along the seafloor because it's heavier than seawater. UC Santa Cruz researchers found it about 600 m offshore, up to 2.7 units saltier than the sea around it, more than California's ocean rules allowed there. They found no significant change in seafloor life, which they put down to the site's long industrial history (Petersen et al., 2019). The study is from before the 2024 intake.

### A water, salt and energy balance

Flows in MGD (million US gallons a day), salinity in ppt (parts per thousand). Settings: drinking water made (20 to 60 MGD), recovery (0.40 to 0.55), dilution (0 to 240 MGD), sea salinity (32 to 36 ppt), and energy recovery on or off.

- Filtered seawater to the membranes = drinking water ÷ recovery.
- Brine = filtered seawater − drinking water.
- Filter backwash = drinking water × 0.08 (Figure C-1's 4 MGD for 50).
- Seawater into the plant = filtered seawater + backwash.
- Dilution = the amount set, but no more than 299 − seawater into the plant (the intake limit comes first).
- Returned to the ocean = brine + backwash + dilution. Seawater taken in = seawater into the plant + dilution.
- Brine salinity = (filtered seawater × sea salinity − drinking water × 0.2) ÷ brine.
- Discharge salinity = (brine × brine salinity + (backwash + dilution) × sea salinity) ÷ returned to the ocean.
- Membrane pressure (bar) = 0.76 × brine salinity × (18 + 273.15) ÷ 298.15 + 8.
- Energy (kWh per m³ of drinking water) = pressure × (1 − reused) ÷ recovery ÷ 36 ÷ 0.88 + 1.6, where reused = 0.95 × (1 − recovery) with energy recovery on, or 0 with it off.
- Electric power (MW) = energy × drinking water × 3,785.41 ÷ 24 ÷ 1,000.
- People supplied = drinking water × 8,000 for each MGD.
- Salt (metric tons a day) = flow × 3,785.41 × 1.025 × salinity ÷ 1,000.

Assumed, not documented: 0.2 ppt of salt left in drinking water, 88% pump efficiency, 95% energy recovery efficiency, 8 bar of driving pressure above osmotic, 18 °C water all year, and 1.6 kWh/m³ for everything besides the membrane pumps.

Scenarios that work well: the documented baseline (50 MGD, recovery 0.5, 195 MGD dilution, 33.5 ppt, energy recovery on); the most it can make (60 MGD, 178 MGD dilution, just under the salt limit); too little dilution (40 MGD of dilution, over the limit); and no energy recovery.

### Documented, approximate and illustrative

- Mapped: the coastline, lagoon, ground heights, building outlines, discharge pond, jetties and the former power station's grounds.
- From public documents: which components there are, how the water moves between them, the design flows, the limits, the 2024 intake, the building's height, and the numbers of membrane vessels and energy recovery devices.
- Approximate: where the intake, pumps and pipes are. The 2020 schematic isn't to scale.
- Illustrative: the equipment's size, shape and arrangement, pipe routes, the product water tanks, other building heights, and pipes shown above ground so they can be seen.
- Nothing here is live data from the plant.

### Sources

- San Diego Water Board, February 2020 maps and process schematic (pages 2 and 3): https://www.waterboards.ca.gov/sandiego/board_info/agendas/2020/feb/item5/Item5_SD2_Map.pdf
- Tentative Order R9-2026-0007 (draft permit): https://www.waterboards.ca.gov/sandiego/board_info/agendas/2026/december/item5/item5_sd1_revised_tentative_order.pdf
- Order R9-2026-0007 as adopted, process-flow schematic (page 53): https://www.waterboards.ca.gov/sandiego/board_decisions/adopted_orders/2026/r9_2026_0007.pdf#page=53
- San Diego Water Board, September 2015 report: site layout, Figure 3 (page 43), and the plant's engineering configuration, Figure 4 (page 44), for where the equipment sits: https://www.waterboards.ca.gov/sandiego/water_issues/programs/regulatory/docs/2015-09-04_AROWD.pdf#page=43
- ENR, Best Water/Environment: Carlsbad Desalination Plant Intake and Discharge Facility (2025 West Best Projects, October 27, 2025), for the 2024 intake and discharge facility: https://www.enr.com/articles/61752-best-water-environment-carlsbad-desalination-plant-intake-and-discharge-facility
- San Diego County Water Authority, desalination: https://www.sdcwa.org/?p=950
- Pumps & Systems, energy recovery devices: https://www.pumpsandsystems.com/western-hemispheres-largest-seawater-desalination-plant-open-business
- Coastal Commission, 2008 (building size as proposed): https://documents.coastal.ca.gov/reports/2008/6/Th17a-6-2008.pdf
- Petersen et al., 2019, Water 11(2), 208: https://www2.mdpi.com/2073-4441/11/2/208 and UC Santa Cruz: https://news.ucsc.edu/2019/01/desal-brine/
