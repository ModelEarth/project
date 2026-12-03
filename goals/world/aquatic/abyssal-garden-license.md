MIT License

Copyright (c) 2026 Maksymilian Dendura

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

Updates

2026 Loren Heyns, under the same MIT License

- Runs inside a page, under its header, and starts on its own with no menu. Pauses when out of view, with sound off at first.

- Fly-through with hotspots, captions, and direction, speed and zoom controls. It steers around rock and animals.

- A music button under the fly-through's play button, with a level slider when it's hovered over or tapped. The same on the play button offers "Stop all motion", which stops the whole scene rather than only the flight.

- Double-clicking the scene stops all motion, and again resumes what it was doing, flying or not. In mouse look, two fingers on a trackpad (or the wheel) zoom, which pauses the fly-through until the next click.

- Commands, hotspots and assets panels, with a floorplan that shows kelp and pins that follow what moves, such as the manta rays.

- Talk circle and page commands (MCP) for voice and browser agents.

- The controls are independent of the Abyssal Garden script (world.js), which only has small hooks for them. The fly-through, panels, assets and floorplan code is shared with other scenes, in the folder above (flythru.js, panels.js, assets.js, csv.js, floorplan.js). What's particular to this world is in flight.js and assets.js here, with its hotspots and assets listed in .csv files.

- Animals assets added, each with its own body movement: shark, octopus, sea turtle, dolphin, jellyfish, moray eel, whale and crab.

- Animals keep away from rock, the camera and each other.
