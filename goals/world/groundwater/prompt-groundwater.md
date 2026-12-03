Build a real-time groundwater world that runs in the browser: a place to fly through and see where groundwater lives,
how high it stands, and how rain, rivers, lakes, caves and wells connect to it. It should look beautiful and make the
water table easy to understand at a glance.

PRIORITIES (in this order when they conflict)
1. Visual quality and clarity: a visitor should see where the water is and how deep it lies
2. Stable frame pacing at the target spec
3. Few tokens spent building and checking it (see WORKFLOW)
4. Small bundle size

CONSTRAINTS
- No Three.js/Babylon.js or other engines.
- WebGPU rendered. Without WebGPU, show a short message in the world's area and leave the rest of the page working.
- Everything procedural: no texture/model/sound files. Deliverable: world.js, shaders.js and world.css, in index.html.
  Report minified size.
- Zero per-frame JS allocations of our own (no GC stutter). Preallocate all buffers.

EMBEDDING (it runs inside an existing page, not as a page of its own)
- It fills a container element (the page's #fullscreen, below the site header), sizing to it with a ResizeObserver.
- It never styles html, body or bare tags, and never sets body's classes. All CSS and ids are scoped under one wrapper
  (#gw-world, since the page heading's own id is "groundwater"), with ids prefixed gw-.
- It starts on its own once loaded: a loading bar, then the scene. No start button and no menu.
- Keys are ignored while typing (input, textarea, select, contenteditable) and when the container is off screen.
- Sound starts muted, since a voice assistant's microphone is listening on the same page.
- Rendering pauses while the container is off screen or the tab is hidden.
- It exposes a small API, and page actions (registerPageTool) that call it, for a voice/talk assistant on the page:
  window.GroundwaterWorld = { view(name), setWaterTable(feet), season(t), cutaway(on), tour(on), mute(on), ready }

TARGET
- Windows 11 25H2, Chrome 157, RTX 5070 Ti, Ryzen 7800X3D, 180 Hz monitor
- 2560×1440 at full resolution. GPU frame time ≤ 11 ms average.
- Also usable on a recent laptop with integrated graphics: a lower detail level is chosen when it loads, and the render
  resolution then adjusts to the measured frame time.

TECHNIQUES (chosen to be quick to write, quick to load and cheap per frame)
- One scene function. The whole ground (terrain, cliff, caves, sinkhole, river beds) is one signed-distance function in
  WGSL. A compute shader bakes it once into a 3D texture, which then serves the mesh, cutaway face, lighting, camera
  collisions and plant placement. Changing the world means changing that function.
- Mesh it, don't raymarch it. Surface nets over the baked volume, in slices so the loading bar keeps moving.
- Bake the light. A second compute shader stores, for each cell of a half-resolution 3D texture, how much sun, sky and
  straight-up light reaches it. Soft shadows, dark caves and light shafts then cost one texture read. The sun stays still.
- The cutaway is a plane: everything in front is discarded, and the face is one quad that reads the 3D texture.
- The water table is one function of x and z, shared by the water surface, the cutaway face, the fog and the camera.
  Where the ground dips below it there's a lake; where a cave does there's a pool. No water body is modeled by hand.
- One half-resolution volumetric pass does haze, light shafts, water absorption, distant rain and the rainbow together.
- Moving things (bats, fish, rain, mist, grass, seeping droplets) are placed in the vertex shader from the instance
  number and the time: no buffers to update and no JavaScript per frame.
- Noise comes from one small tiling 3D texture baked at load, not from hash functions in every pixel.
- Keep trees out of the lines from the viewpoints to what they look at.
- Reversed depth, HDR, 4× MSAA for solid things (with alpha to coverage for leaves), bloom and filmic tone mapping.
- All pipelines are built together with createRenderPipelineAsync, and the device's limits are the defaults.

SCENE
- Ground in layers, visible in a cutaway: soil, a sand and gravel aquifer, a clay confining layer, fractured limestone
  (karst) and bedrock. Each layer reads clearly without labels, by its color and pattern.
- The water table: a glowing, gently moving line where the ground becomes saturated. Water fills the pores below it,
  shown as a soft blue saturation in the layers, brighter where the aquifer holds more.
- Water levels that change: setWaterTable(feet) raises or lowers it smoothly, and season(t) cycles wet and dry years.
  The spring starts and stops, the well goes dry, the waterfall thins, and the river and lake shrink as it falls.
- A limestone plateau with a cliff, beside a lowland. A river crosses the plateau and goes over the cliff.
- A waterfall: the river drops off the cliff into a plunge pool, in layered sheets whose streaks speed up as they fall,
  with mist at the foot. A thinner fall drops into the sinkhole, all the way to the cavern's pool.
- Weather in two halves: rain over the plateau, under dark clouds, and low warm sun over the lowland. The sun reflected
  off the rain makes a rainbow: centered opposite the sun at about 42°, red outside, with a fainter reversed second bow
  at about 51° and darker sky between them, brighter where there's more rain along the view. The lake reflects it.
  Keep the sun about 19° high, so the bow's top clears the cliff: above 42° there's none to see from the ground. Rain
  never falls inside caves, and there's no bow in them or in the cut-away ground.
- Bats: a few hundred stream out of a cave mouth in the cliff, close together in the passage, then widening into a
  turning column that rises into the evening sky. They follow a path, with flapping wings, and repeat.
- Caves: limestone caverns with stalactites, stalagmites, columns and still pools, some flooded below the water table
  and some dry above it, with light that reveals the water line on the walls.
- An underground river from the main cavern out at a spring, into a stream that joins the river.
- Rivers and lakes on the surface, gaining water from the aquifer in one stretch and losing it in another, with the
  exchange shown as slow flowing particles.
- Recharge: droplets of light moving down through soil to the water table, more of them under the rain, faster through
  sand and limestone, slower through clay.
- Wells: one pumping (a windmill), with a cone of depression drawn down around it in the water table, and one artesian
  well rising on its own from the aquifer confined below the clay.
- Life and detail: grass, trees, cave fish, lake fish, roots reaching down toward the water, mineral sparkle.
- Set pieces: a large flooded cavern reached through a sump, a sinkhole open to the sky with light pouring in, and a
  spring-fed lake seen from below its surface.
- World: bounded, but the boundaries can't be visible from the starting area.

VIEWPOINTS (named, for view(name) and keys 1–9)
1 "cross-section": the cutaway, all layers and the water table in view
2 "spring": where the underground river comes out
3 "cavern": the flooded cavern
4 "sinkhole": looking up through the sinkhole, with its thin waterfall
5 "well": the pumping well and its cone of depression
6 "lake": the spring-fed lake from below
7 "waterfall": the river going over the cliff
8 "bats": the cave mouth as the bats come out
9 "rainbow": across the lake and lowland to the rain and its rainbow

CONTROLS
WASD move, drag or mouse look (pointer lock after a click), Q/E down/up, Shift to accelerate, 1–9 viewpoints, C cutaway
on/off, T tour, F fly-through, M sound, H stats. Touch: hold to move forward, slide to steer.
A small panel shows how far below ground the water table is, in feet, with a slider, and buttons for the viewpoints,
cutaway, seasons and tour. The camera drifts gently when it's left alone, except with prefers-reduced-motion.

FLY-THROUGH
It starts with a fly-through (../flythru.js) from a viewpoint at random, except with prefers-reduced-motion. Where it goes is
this world's hotspots.yaml: places it flies to with the camera on them, and places it flies through, each with guidance (which
side to pass on, how far, how fast). The order and the ways between differ each time, and it makes a random choice at an
obstacle. The camera keeps much in view: it faces along a close surface and not at it. #flyThru (Direction, Speed and Zoom,
applied on hover, and an X) sits over the voice widget's row and hides during a conversation with the voice agent.
To check it, run flight.step() in a loop for minutes of flight and report collisions, hotspots reached, and how often the
camera is head-on to a surface under 8 m away. map() names hotspots it can't reach.

LATER (keep the design open to it, don't build it yet)
- Driving the water table from real well readings (for example USGS groundwater levels for a chosen county), mapping
  depth below the surface in feet to the scene's scale.

WORKFLOW (keeps the tokens down)
- Decide the layout (where the cliff, caves, falls, lake and wells are, in numbers) before writing code, then write each
  file once, whole. After that make small edits, never rewrites.
- Validate shaders first: the page collects every shader and pipeline error into one list, read once as text.
- Look at pictures rarely and small. world.js has sheet(): it renders every viewpoint at a fixed time into one 3×3 image
  on the page. One screenshot of it replaces nine. Zoom in on a single viewpoint only when something in it looks wrong.
- Collect all the defects from a sheet, fix them in one batch, and take the next. At most about four sheets.
- No fly-through recordings, no frame-by-frame review and no separate critic agent. Motion is checked once, from two
  renders of the same view a second apart, only for what moves (falls, rain, bats).

VERIFICATION
- Pictures: in the last sheet each viewpoint shows what its line above says, with nothing broken, blank or too dark to
  read, at the default water table. One more image at a low one shows the change plainly.
- Performance: bench() renders about 60 frames across the nine viewpoints with GPU timestamps and returns only
  { average, p99, max, width, height }. One run on the machine at hand. The 5070 Ti target can't be checked on another machine:
  say so rather than claim it.
- Embedding, as one script returning true or false for each: typing in an input doesn't move the camera, body's classes
  are unchanged, the canvas resizes with the container, and drawing stops while it's out of view.

DONE WHEN: these checks pass. Deliver the files, the bundle size, the bench() numbers and what wasn't checked.
