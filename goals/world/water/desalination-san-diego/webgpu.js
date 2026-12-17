// The scene's WebGPU resources and draws. After energy/webgpu.js, with this scene's own materials, sky, waves and lamplight.
// Material codes (a vertex's fourth color value): 0 plain, above 0 glowing, -1 ground, -2 ribbed wall, -6 roof, -8 lamp, -9 water.
export async function createGpuScene(canvas, aerialUrl, { west, east, north, south }, field, onLost) {
  const f = (n) => n.toFixed(2), middle = [(west + east) / 2, (north + south) / 2], reach = Math.hypot(east - west, south - north) / 2 + 4; // the sun's view covers the whole map
  if (!navigator.gpu) throw new Error('This browser has no WebGPU, or the page isn\'t on localhost or https.');
  // The usual graphics card, then any other the browser offers, then drawing in software, which is slower
  let adapter = null;
  for (const o of [{}, { powerPreference: 'high-performance' }, { powerPreference: 'low-power' }, { forceFallbackAdapter: true }]) if ((adapter = await navigator.gpu.requestAdapter(o).catch(() => null))) break;
  if (!adapter) throw new Error('The browser isn\'t giving this page a graphics card. In the browser\'s settings, under System, turn on graphics acceleration, then restart the browser.');
  const device = await adapter.requestDevice();
  const context = canvas.getContext('webgpu'), format = navigator.gpu.getPreferredCanvasFormat();
  const response = await fetch(aerialUrl);
  if (!response.ok) { device.destroy(); throw new Error('The aerial image could not load.'); }
  const image = await createImageBitmap(await response.blob());
  const photo = device.createTexture({ size: [image.width, image.height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  device.queue.copyExternalImageToTexture({ source: image }, { texture: photo }, [image.width, image.height]);
  image.close();
  // environment.js bakeField: lamplight, distance from the shore, ocean or not, the map's edge
  const places = device.createTexture({ size: [field.w, field.h], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: places }, field.data, { bytesPerRow: field.w * 4 }, [field.w, field.h]);

  const common = `
    struct Scene {
      viewProjection: mat4x4f,
      sun: vec4f,     // where the light comes from. w: night, 0 to 1
      light: vec4f,   // its color. w: cloud, 0 to 1
      ambient: vec4f, // w: wind, about 0 to 1.7
      zenith: vec4f, horizon: vec4f, // the sky's colors
      disc: vec4f,    // where the sun or moon is seen. w: how bright
      eye: vec4f,     // w: seconds
      right: vec4f, up: vec4f, forward: vec4f, // the camera's, for the sky: right and up reach the view's edges
    };
    @group(0) @binding(0) var<uniform> scene: Scene;
    fn fromSun(at: vec3f) -> vec4f {
      let point = at - vec3f(${f(middle[0])}, 0., ${f(middle[1])});
      let sun = normalize(scene.sun.xyz);
      let right = normalize(cross(vec3f(0., 1., 0.), sun));
      let up = cross(sun, right);
      return vec4f(dot(point, right) / ${f(reach)}, dot(point, up) / ${f(reach)}, .5 - dot(point, sun) / ${f(reach * 2.2)}, 1.);
    }`;
  const shader = device.createShaderModule({ code: `${common}
    struct Model { matrix: mat4x4f, tint: vec4f }; // tint.a: above 0 mixes its color in, below 0 fades to gray
    @group(1) @binding(0) var<uniform> model: Model;
    @group(0) @binding(1) var aerial: texture_2d<f32>;
    @group(0) @binding(2) var smooth_: sampler;
    @group(0) @binding(3) var shadowMap: texture_depth_2d;
    @group(0) @binding(4) var shadowSampler: sampler_comparison;
    @group(0) @binding(5) var places: texture_2d<f32>;

    fn onMap(p: vec2f) -> vec2f { return (p - vec2f(${f(west)}, ${f(north)})) / vec2f(${f(east - west)}, ${f(south - north)}); }
    fn hash(p: vec2f) -> f32 { let q = fract(p * vec2f(.1031, .1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x * 17.17); }
    fn noise(p: vec2f) -> f32 {
      let i = floor(p); let t = fract(p); let u = t * t * (3. - 2. * t);
      return mix(mix(hash(i), hash(i + vec2f(1., 0.)), u.x), mix(hash(i + vec2f(0., 1.)), hash(i + vec2f(1., 1.)), u.x), u.y);
    }
    fn billow(p: vec2f) -> f32 { return .53 * noise(p) + .27 * noise(p * 2.03 + 7.1) + .14 * noise(p * 4.1 + 3.7) + .06 * noise(p * 8.3); }
    fn clouds(p: vec2f) -> f32 { let c = scene.light.w; return smoothstep(.72 - c * .55, .95 - c * .42, billow(p)) * smoothstep(0., .12, c); }
    fn drift() -> vec2f { return vec2f(1., .22) * scene.eye.w * (.25 + scene.ambient.w); }

    fn skyColor(d: vec3f) -> vec3f {
      let night = scene.sun.w;
      var c = mix(scene.horizon.rgb, scene.zenith.rgb, select(pow(-d.y, .8) * .85, pow(d.y, .55), d.y > 0.));
      let s = max(0., dot(d, normalize(scene.disc.xyz)));
      let warm = mix(vec3f(1., .74, .42), vec3f(.72, .8, 1.), night);
      c += warm * scene.disc.w * (pow(s, 5.) * .2 + pow(s, 24.) * .25 + pow(s, 160.) * .4) * (1. - .55 * night);
      if (d.y > 0.) {
        c += warm * scene.disc.w * smoothstep(.9993, .9997, s) * 1.4;
        if (night > .35) { // stars
          let cell = d.xz / (d.y + .35) * 95.; let g = hash(floor(cell)); let o = fract(cell) - .5;
          c += vec3f(.8, .87, 1.) * step(.982, g) * smoothstep(.32, .04, length(o)) * smoothstep(.35, .9, night) * smoothstep(.02, .25, d.y) * (.55 + .45 * sin(scene.eye.w * 2. + g * 900.));
        }
        let veil = clouds(d.xz / (d.y + .14) * 1.7 - drift() * .02) * smoothstep(.015, .16, d.y);
        c = mix(c, scene.ambient.rgb * 1.15 + scene.light.rgb * .55, veil * .85);
      }
      return c;
    }
    // Height and slopes of the waves. The first two are in the water's shape, and all four in how it catches the light.
    fn waves(p: vec2f, t: f32, all: bool) -> vec3f {
      var dirs = array<vec2f, 4>(vec2f(.96, .28), vec2f(.82, -.57), vec2f(.42, .91), vec2f(.99, -.1));
      var sizes = array<vec4f, 4>(vec4f(.3, 1.15, .5, 0.), vec4f(.56, 1.6, .26, 1.7), vec4f(1.25, 2.3, .075, 4.1), vec4f(2.3, 3.3, .035, 2.6)); // closeness, speed, height
      var o = vec3f(0.);
      for (var i = 0; i < select(2, 4, all); i++) { let k = sizes[i]; let a = dot(p, dirs[i]) * k.x - t * k.y + k.w; o += vec3f(sin(a) * k.z, cos(a) * k.z * k.x * dirs[i]); }
      return o;
    }
    // ocean waves grow with the wind; the lagoon and pond are sheltered
    fn swell(place: vec4f) -> f32 { let w = scene.ambient.w; return place.a * smoothstep(0., .5, place.g) * mix(.05 + .1 * w, .3 + .75 * w, place.b); }

    struct Surface { @builtin(position) position: vec4f, @location(0) normal: vec3f, @location(1) color: vec4f, @location(2) p: vec3f };
    @vertex fn vertexMain(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) color: vec4f) -> Surface {
      var s: Surface;
      var p = model.matrix * vec4f(position, 1.);
      if (color.a < -8.5) { p.y += waves(p.xz, scene.eye.w, false).x * swell(textureSampleLevel(places, smooth_, onMap(p.xz), 0.)); }
      s.position = scene.viewProjection * p;
      s.normal = (model.matrix * vec4f(normal, 0.)).xyz;
      s.color = color;
      s.p = p.xyz;
      return s;
    }
    @fragment fn fragmentMain(s: Surface) -> @location(0) vec4f {
      let p = s.p; let t = scene.eye.w; let night = scene.sun.w; let wind = scene.ambient.w;
      let toEye = scene.eye.xyz - p;
      let far = length(toEye);
      let view = toEye / far;
      let sun = normalize(scene.sun.xyz);
      var n = normalize(s.normal);
      if (dot(n, view) < 0.) { n = -n; }
      let photo = textureSample(aerial, smooth_, onMap(p.xz)).rgb;
      let place = textureSampleLevel(places, smooth_, onMap(p.xz), 0.);
      let q = fromSun(p + n * .2 + vec3f(0., select(0., 1.1, s.color.a < -8.5), 0.)); // the shadows are of still water, so waves stay clear of it
      let uv = q.xy * vec2f(.5, -.5) + .5;
      var direct = 0.;
      for (var i = 0; i < 4; i++) {
        let o = vec2f(f32(i % 2) - .5, f32(i / 2) - .5) / 4096.;
        direct += .25 * textureSampleCompareLevel(shadowMap, shadowSampler, uv + o, q.z - .0007);
      }
      direct *= 1. - .6 * clouds(p.xz * .011 - drift() * .03); // the clouds' shadows drift over the ground
      var lamps = vec3f(1., .76, .46) * place.r * night * 1.25;
      let code = select(s.color.a, round(s.color.a), s.color.a < 0.);
      var albedo = s.color.rgb;
      var glow = vec3f(0.);
      if (code == -1.) { albedo = photo * 1.12; }
      if (code == -6.) { albedo = mix(photo, albedo, .55); lamps *= .2; }
      if (code == -8.) { albedo = vec3f(.78, .8, .78); glow = vec3f(1., .83, .55) * night * 1.15; }
      if (code == -2.) {
        let u = dot(p.xz, vec2f(n.z, -n.x));
        let fade = 1. - smoothstep(40., 130., far);
        albedo *= 1. - .13 * fade * smoothstep(.55, .75, fract(u * 1.6));
        let band = step(abs(p.y - 11.2), .16); // a blue band under the main roof, lit at night
        albedo = mix(albedo, vec3f(.25, .45, .55), .5 * band);
        let bay = fract(u / 1.9); let floor_ = fract(p.y / 1.75); let lit = step(.56, hash(vec2f(floor(u / 1.9), floor(p.y / 1.75)) + 5.));
        glow = vec3f(1., .8, .5) * night * (.85 * lit * step(.2, bay) * step(bay, .72) * step(.42, floor_) * step(floor_, .74)) + vec3f(.3, .85, 1.) * night * band * .8;
      }
      var color = albedo * (scene.ambient.rgb * (.75 + .25 * n.y) + scene.light.rgb * max(0., dot(n, sun)) * direct + lamps) + glow;
      if (code == -9.) {
        let detail = 1. - smoothstep(60., 260., far);
        let size = swell(place);
        let w4 = waves(p.xz, t, true) * size;
        let ripple = vec2f(cos(p.x * 4.1 + p.z * 2.3 - t * 2.6), cos(p.z * 3.7 - p.x * 2.9 - t * 2.2)) * detail;
        let gust = smoothstep(.45, .8, noise(p.xz * .045 - drift() * .16)) * min(1., wind); // darker, rougher patches that cross the water
        let w = normalize(vec3f(-w4.y, 1., -w4.z) + vec3f(ripple.x, 0., ripple.y) * (.018 + .022 * min(1., wind) + .035 * gust));
        let fresnel = .035 + .8 * pow(1. - max(0., dot(w, view)), 4.5);
        let glint = pow(max(0., dot(w, normalize(sun + view))), 170.);
        let body = mix(photo * 1.05, vec3f(.04, .29, .38), mix(.35, .48, place.b)) * (1. - .16 * gust);
        color = body * (scene.ambient.rgb * 1.5 + scene.light.rgb * (.3 + .28 * direct) + lamps * .5);
        var up = reflect(-view, w); up.y = abs(up.y);
        color = mix(color, skyColor(normalize(up)), clamp(fresnel, 0., .82)) + scene.light.rgb * glint * 1.1 * direct;
        // Surf: lines that move in to the shore and break up. Whitecaps in a strong wind.
        let shore = place.g * 30.; let rough = noise(p.xz * .35 + vec2f(t * .2, 0.));
        let line = smoothstep(.55, 1., sin(shore * .42 + t * .85 + rough * 2.2 + noise(p.xz * .06) * 5.)) * (1. - smoothstep(9., 26., shore)) * smoothstep(.0, 1.5, shore);
        let caps = smoothstep(.62 , .82, noise(p.xz * vec2f(.5, .22) - drift() * .5)) * smoothstep(.15, .5, w4.x) * smoothstep(.55, 1.2, wind);
        let foam = clamp((line * (.35 + .65 * rough) * .75 + caps * .7) * place.b * place.a, 0., .85);
        color = mix(color, vec3f(.95, .98, 1.) * (scene.ambient.rgb * 1.35 + scene.light.rgb * .6 * direct + lamps), foam);
      } else if (code > 0.) { color = mix(color, albedo * 1.15, clamp(code + night * .4, 0., 1.)); }
      if (model.tint.a > 0.) { color = mix(color, model.tint.rgb, model.tint.a); }
      if (model.tint.a < 0.) { color = mix(color, vec3f(dot(color, vec3f(.3, .59, .11))) * .55 + .12 * (1. - night * .7), -model.tint.a); }
      return vec4f(mix(color, scene.horizon.rgb, smoothstep(330., 900., far) * .5), 1.);
    }

    struct Sky { @builtin(position) position: vec4f, @location(0) at: vec2f };
    @vertex fn skyVertex(@builtin(vertex_index) i: u32) -> Sky { var s: Sky; s.at = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2. - 1.; s.position = vec4f(s.at, 1., 1.); return s; }
    @fragment fn skyFragment(s: Sky) -> @location(0) vec4f { return vec4f(skyColor(normalize(scene.forward.xyz + scene.right.xyz * (s.at.x - scene.right.w) + scene.up.xyz * s.at.y)), 1.); }` });
  const vertex = [{ arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] }];
  const SCENE = 224, stride = Math.max(256, device.limits.minUniformBufferOffsetAlignment), capacity = 1024;
  const sceneData = new Float32Array(SCENE / 4), modelData = new Float32Array(stride * capacity / 4);
  const uniform = (size) => device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const sceneBuffer = uniform(SCENE), modelBuffer = uniform(modelData.byteLength);
  const F = GPUShaderStage.FRAGMENT, V = GPUShaderStage.VERTEX;
  const sceneLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | F, buffer: {} }, { binding: 1, visibility: F, texture: {} }, { binding: 2, visibility: V | F, sampler: {} },
    { binding: 3, visibility: F, texture: { sampleType: 'depth' } }, { binding: 4, visibility: F, sampler: { type: 'comparison' } }, { binding: 5, visibility: V | F, texture: {} }] });
  const modelLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | F, buffer: { hasDynamicOffset: true, minBindingSize: 80 } }] });
  const sunShader = device.createShaderModule({ code: `${common}\n@vertex fn shadow(@location(0) p: vec3f) -> @builtin(position) vec4f { return fromSun(p); }` });
  const depthStencil = { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' };
  let pipeline, skyPipeline, sunPipeline;
  try {
    pipeline = await device.createRenderPipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [sceneLayout, modelLayout] }),
      vertex: { module: shader, entryPoint: 'vertexMain', buffers: vertex }, fragment: { module: shader, entryPoint: 'fragmentMain', targets: [{ format }] },
      primitive: { topology: 'triangle-list' }, multisample: { count: 4 }, depthStencil });
    skyPipeline = await device.createRenderPipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [sceneLayout] }),
      vertex: { module: shader, entryPoint: 'skyVertex' }, fragment: { module: shader, entryPoint: 'skyFragment', targets: [{ format }] },
      primitive: { topology: 'triangle-list' }, multisample: { count: 4 }, depthStencil: { ...depthStencil, depthWriteEnabled: false, depthCompare: 'less-equal' } });
    sunPipeline = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module: sunShader, entryPoint: 'shadow', buffers: [{ arrayStride: 40, attributes: [vertex[0].attributes[0]] }] },
      primitive: { topology: 'triangle-list' }, depthStencil });
    context.configure({ device, format, alphaMode: 'opaque' });
  } catch (error) { device.destroy(); throw error; }
  const sunDepth = device.createTexture({ size: [4096, 4096], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const sunGroup = device.createBindGroup({ layout: sunPipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: sceneBuffer } }] });
  const globals = device.createBindGroup({ layout: sceneLayout, entries: [{ binding: 0, resource: { buffer: sceneBuffer } }, { binding: 1, resource: photo.createView() },
    { binding: 2, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) }, { binding: 3, resource: sunDepth },
    { binding: 4, resource: device.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' }) }, { binding: 5, resource: places.createView() }] });
  const models = device.createBindGroup({ layout: modelLayout, entries: [{ binding: 0, resource: { buffer: modelBuffer, size: 80 } }] });

  let depth, color, width = 0, height = 0, encoder, pass, count = 0, shadowKey = null, lastSun = [0, 0, 0], disposed = false;
  device.addEventListener('uncapturederror', (e) => { if (!disposed) { e.preventDefault(); onLost(new Error(e.error.message)); } });
  device.lost.then((info) => { if (!disposed) onLost(new Error(info.message || 'The graphics device was lost.')); });
  return {
    maxDimension: device.limits.maxTextureDimension2D,
    upload({ v }) {
      const data = new Float32Array(v), buffer = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.VERTEX, mappedAtCreation: true });
      new Float32Array(buffer.getMappedRange()).set(data); buffer.unmap();
      return { buffer, count: data.length / 10 };
    },
    /** air: environment.js atmosphere(). camera: { vp, eye, right, up, forward, shift }. casters: the meshes that cast shadows; key: changes when they do */
    begin(camera, air, seconds, casters, key) {
      if (width !== canvas.width || height !== canvas.height) {
        depth?.destroy(); color?.destroy(); width = canvas.width; height = canvas.height;
        const target = (f) => device.createTexture({ size: [width, height], format: f, sampleCount: 4, usage: GPUTextureUsage.RENDER_ATTACHMENT });
        depth = target('depth24plus'); color = target(format);
      }
      sceneData.set(camera.vp);
      [[...air.sun, air.night], [...air.light, air.cloud], [...air.ambient, air.wind], [...air.zenith, 0], [...air.horizon, 0], air.disc, [...camera.eye, seconds], [...camera.right, camera.shift], [...camera.up, 0], [...camera.forward, 0]]
        .forEach((v, i) => sceneData.set(v, 16 + i * 4));
      encoder = device.createCommandEncoder();
      if (key !== shadowKey || air.sun.some((v, i) => Math.abs(v - lastSun[i]) > .004)) {
        const shadow = encoder.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: sunDepth, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
        shadow.setPipeline(sunPipeline); shadow.setBindGroup(0, sunGroup);
        for (const m of casters) { shadow.setVertexBuffer(0, m.buffer); shadow.draw(m.count); }
        shadow.end(); shadowKey = key; lastSun = air.sun;
      } else sceneData.set(lastSun, 16); // as the shadows were drawn
      pass = encoder.beginRenderPass({ colorAttachments: [{ view: color.createView(), resolveTarget: context.getCurrentTexture().createView(), clearValue: [0, 0, 0, 1], loadOp: 'clear', storeOp: 'discard' }],
        depthStencilAttachment: { view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' } });
      pass.setPipeline(pipeline); pass.setBindGroup(0, globals); count = 0;
    },
    draw(mesh, matrix, tint = [0, 0, 0, 0]) {
      if (count === capacity) return;
      modelData.set(matrix, count * stride / 4); modelData.set(tint, count * stride / 4 + 16);
      pass.setBindGroup(1, models, [count * stride]); pass.setVertexBuffer(0, mesh.buffer); pass.draw(mesh.count); count++;
    },
    end() {
      pass.setPipeline(skyPipeline); pass.setBindGroup(0, globals); pass.draw(3); // the sky, where nothing else was drawn
      pass.end();
      device.queue.writeBuffer(sceneBuffer, 0, sceneData); device.queue.writeBuffer(modelBuffer, 0, modelData, 0, count * stride / 4);
      device.queue.submit([encoder.finish()]);
    },
    destroy() { if (disposed) return; disposed = true; context.unconfigure(); device.destroy(); },
  };
}
