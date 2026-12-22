<link rel="stylesheet" href="../goal-icon.css"><div class="goal-icon" style="--goal-color:#26b8dc"><div class="goal-icon-glow"><div class="goal-icon-shape" style="-webkit-mask-image:url(../img/icons/water.svg); mask-image:url(../img/icons/water.svg)"></div></div></div>

[Project Goals](../../#tab=goals)

# Sustainable Clean Water Sources

Goal 6. Abundant Clean Water and Cyclical Sanitation. Aquifers Recharged.

Only about 3% of the planet's water is fresh: water with less than [1,000 mg of dissolved solids (salt) per liter](https://www.usgs.gov/special-topics/water-science-school/science/freshwater-lakes-and-rivers-and-water-cycle#overview). As countries urbanize and consume more, they draw more of it. The charts below show how much each country takes, and how much renewable water each person has.

## Desalination in 3D

Where fresh water runs short, some coastal cities make it from seawater. Two interactive models follow the water through the Claude "Bud" Lewis Carlsbad Desalination Plant in San Diego County, from the lagoon through the filters and membranes to the drinking water pipeline, and the brine back to the ocean:

- [Carlsbad Desalination Plant](carlsbad-desalination-plant/): a 3D model and 2D map set in the surrounding landscape from OpenStreetMap, with the water's path as animated flow lines, scenarios you can change, and where every number comes from.
- [Desalination in San Diego](desalination-san-diego/): an earlier 2D map and 3D model of the same plant, built on an aerial image of the site.

## Freshwater Data

<div id="longRunChart" class="goal-chart"></div>

The world took about six times as much fresh water in 2014 as in 1901. BRICS is Brazil, Russia, India, China and South Africa, and OECD is the mostly high-income member countries of the Organisation for Economic Co-operation and Development. Figures to 2010 are modeled; 2014 is a reported figure from the World Bank. Source: [Our World in Data](https://ourworldindata.org/grapher/global-freshwater-use-over-the-long-run), from the Global International Geosphere-Biosphere Programme (2017) and the World Bank (2017) ([data/global-freshwater-use-over-the-long-run.csv](data/global-freshwater-use-over-the-long-run.csv)).

<div id="withdrawalsChart" class="goal-chart"></div>

Withdrawals are the water taken from rivers, lakes and aquifers for farms, industry and homes. India, China and the United States take the most. Source: [Our World in Data](https://ourworldindata.org/water-use-stress), 1962 to 2020 ([data/annual-freshwater-withdrawals.csv](data/annual-freshwater-withdrawals.csv)).

<div id="mapChart" class="goal-chart"></div>

<div id="topChart" class="goal-chart"></div>

Countries don't report every year, and the source repeats a country's last figure until a new one comes in. The map and the bars show each country's latest figure, and say which year it's from when it's older: India's is from 2010, Iran's from 2004 and Vietnam's from 2005. Hover over a country to see its figure. Map: [Natural Earth](https://www.naturalearthdata.com/), without Antarctica and some small islands.

<div id="perPersonChart" class="goal-chart"></div>

Renewable internal freshwater is the river flow and groundwater that rainfall inside a country renews each year. Divided by a growing population, it falls everywhere. For water to last, withdrawals have to stay below this rate of renewal. The scale is logarithmic: each step up is ten times the one below, so Brazil's large figures don't flatten the others. Source: Our World in Data, 1961 to 2020 ([data/per-capita-renewable-freshwater-resources.csv](data/per-capita-renewable-freshwater-resources.csv)).

## Earth's Water

96.5% of Earth's water is ocean, about 2.5% is fresh, and 0.9% is other salt water. Of the fresh water, 68.7% is in glaciers and ice caps, 30.1% is groundwater, and 1.2% is surface water and other fresh water ([USGS chart](https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/styles/full_width/public/thumbnails/image/EarthsWater-BarChart.png?itok=RuBcM7s8)). Most fresh water is locked in ice and out of reach.

<img src="https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/styles/full_width/public/thumbnails/image/EarthsWater-BarChart.png?itok=RuBcM7s8" alt="Where is Earth's water: oceans 96.5%; of fresh water, glaciers and ice caps 68.7% and groundwater 30.1%" style="width:100%;max-width:700px">

## Recharging Groundwater

[Humans pump so much groundwater that Earth's axis has shifted](https://www.cnn.com/2023/06/26/world/pumping-groundwater-earth-axis-shifting-scn) (a 2023 study). Once the water is removed, rock formations can collapse, the ground sinks, and the aquifer cannot be refilled.

**Where groundwater is.** Water seeps down through porous ground and fills the pores and fractures in layers of underground rock, called aquifers.

### Getting groundwater out

1. **Finding sources:** geological surveys, hydrological models and exploratory wells show whether an aquifer can be reached and used.
2. **Drilling:** wells are drilled into suitable aquifers and fitted with pumps.
3. **Monitoring:** water levels in the wells are measured, so that pumping doesn't deplete the aquifer.
4. **Treatment:** depending on its quality, the water is treated for contaminants such as bacteria and dissolved chemicals. Three methods:
    - **Air stripping:** in a tower of packing material, water flows down while air flows up and carries volatile compounds out of the water. Air can also be bubbled through the water in a tank, and the air is then cleaned of the pollutants.
    - **Granular activated carbon (GAC):** water is pumped through activated carbon, which traps contaminants.
    - **Air sparging:** air is pumped into the ground to strip contaminants from the groundwater.

### The problem: aquifer depletion

Aquifers fall when precipitation and snowmelt change, when more water is pumped than returns, and when paved ground keeps rain from soaking in. The land can then sink, and sinkholes damage buildings and roads.

### Sustainable management

Policies, regulations and institutions that watch the condition of aquifers:

1. **Monitoring and data:** measuring groundwater levels, quality and recharge rates, as single field measurements or as continuous time series.
2. **Recharge projects:** rainwater harvesting, recharge wells and managed aquifer recharge (MAR).
    - **Groundwater recharge** is precipitation that soaks into the soil and moves down to where water is stored underground, instead of evaporating.
    - **Managed aquifer recharge** puts water back on purpose: recharge wells inject treated surface water into aquifers, infiltration basins let surface water soak into excavated ground, and percolation ponds catch stormwater and let it sink into the soil.

## More

- [Water Use and Stress](https://ourworldindata.org/water-use-stress), Our World in Data
- [Our CoLab for freshwater](https://colab.research.google.com/drive/1KxwpgNZw95919JhKsUI-6bvYcoI9TpCn?usp=sharing), water data visualization
- [Team notes](https://docs.google.com/document/d/1sSe9RIu3HPI25-LpC-ejj-Q9GIxgKq1VcUYmjRaKjhI/edit?usp=sharing) (Google Doc)
