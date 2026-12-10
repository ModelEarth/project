// Owns GPU resources and draw submission. The scene builds and animates the geometry.
export async function createGpuScene(canvas, onLost) {
  if (!navigator.gpu) throw new Error('WebGPU requires a supported browser and secure context.');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter is available.');
  const device = await adapter.requestDevice();
  const context = canvas.getContext('webgpu');
  const format = navigator.gpu.getPreferredCanvasFormat();
  if (!context) {
    device.destroy();
    throw new Error('Could not create a WebGPU canvas.');
  }

  const shader = device.createShaderModule({code: `
    struct Scene {
      viewProjection: mat4x4f,
      sun: vec4f,
      sky: vec4f,
    };
    struct Object {
      model: mat4x4f,
      day: f32,
    };
    @group(0) @binding(0) var<uniform> scene: Scene;
    @group(1) @binding(0) var<uniform> object: Object;

    struct Surface {
      @builtin(position) position: vec4f,
      @location(0) normal: vec3f,
      @location(1) color: vec4f,
      @location(2) depth: f32,
    };

    @vertex fn vertexMain(@location(0) position: vec3f,
                          @location(1) normal: vec3f,
                          @location(2) color: vec4f) -> Surface {
      var surface: Surface;
      let clip = scene.viewProjection * object.model * vec4f(position, 1);
      surface.position = clip;
      surface.normal = (object.model * vec4f(normal, 0)).xyz;
      surface.color = color;
      surface.depth = clip.w;
      return surface;
    }

    @fragment fn fragmentMain(surface: Surface) -> @location(0) vec4f {
      let lambert = max(0., dot(normalize(surface.normal), normalize(scene.sun.xyz)));
      let light = .22 + object.day * (.32 + .5 * lambert);
      let lit = mix(surface.color.rgb * light, surface.color.rgb, surface.color.a);
      let fog = smoothstep(120., 330., surface.depth) * .50;
      return vec4f(mix(lit, scene.sky.rgb, fog), 1.);
    }
  `});
  const sceneBytes = 96;
  const objectBytes = 80;
  const alignment = device.limits.minUniformBufferOffsetAlignment;
  const stride = Math.ceil(objectBytes / alignment) * alignment;
  const drawCapacity = 512;
  const sceneData = new Float32Array(sceneBytes / 4);
  const objectData = new Float32Array(stride * drawCapacity / 4);
  const sceneBuffer = device.createBuffer({size: sceneBytes, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
  const objectBuffer = device.createBuffer({size: objectData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});

  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const sceneLayout = device.createBindGroupLayout({entries: [{binding: 0, visibility, buffer: {minBindingSize: sceneBytes}}]});
  const objectLayout = device.createBindGroupLayout({entries: [{binding: 0, visibility, buffer: {hasDynamicOffset: true, minBindingSize: objectBytes}}]});
  let pipeline;
  try {
    pipeline = await device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({bindGroupLayouts: [sceneLayout, objectLayout]}),
      vertex: {module: shader, entryPoint: 'vertexMain', buffers: [{
        arrayStride: 40,
        attributes: [
          {shaderLocation: 0, offset: 0, format: 'float32x3'},
          {shaderLocation: 1, offset: 12, format: 'float32x3'},
          {shaderLocation: 2, offset: 24, format: 'float32x4'},
        ],
      }]},
      fragment: {module: shader, entryPoint: 'fragmentMain', targets: [{format}]},
      primitive: {topology: 'triangle-list'},
      depthStencil: {format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less'},
    });
    context.configure({device, format, alphaMode: 'premultiplied'});
  } catch (error) {
    device.destroy();
    throw error;
  }
  const globals = device.createBindGroup({layout: sceneLayout, entries: [{binding: 0, resource: {buffer: sceneBuffer}}]});
  const objects = device.createBindGroup({layout: objectLayout, entries: [{binding: 0, resource: {buffer: objectBuffer, size: objectBytes}}]});

  let depth, width = 0, height = 0, encoder, pass, drawCount, disposed = false;
  const offset = new Uint32Array(1);
  device.addEventListener('uncapturederror', event => {
    if (disposed) return;
    event.preventDefault();
    onLost(new Error(event.error.message || 'WebGPU could not submit the scene.'));
  });
  device.lost.then(info => {
    if (!disposed) onLost(new Error(info.message || 'The WebGPU device was lost.'));
  });

  return {
    maxDimension: device.limits.maxTextureDimension2D,
    upload(geometry) {
      const data = new Float32Array(geometry.v);
      const buffer = device.createBuffer({size: data.byteLength, usage: GPUBufferUsage.VERTEX, mappedAtCreation: true});
      new Float32Array(buffer.getMappedRange()).set(data);
      buffer.unmap();
      return {buffer, count: data.length / 10};
    },
    begin(vp, sun, sky) {
      if (width !== canvas.width || height !== canvas.height) {
        depth?.destroy();
        width = canvas.width;
        height = canvas.height;
        depth = device.createTexture({size: [width, height], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT});
      }
      sceneData.set(vp);
      sceneData.set(sun, 16);
      sceneData.set(sky, 20);
      encoder = device.createCommandEncoder();
      pass = encoder.beginRenderPass({
        colorAttachments: [{view: context.getCurrentTexture().createView(), clearValue: [0, 0, 0, 0], loadOp: 'clear', storeOp: 'store'}],
        depthStencilAttachment: {view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard'},
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, globals);
      drawCount = 0;
    },
    draw(mesh, model, day) {
      if (drawCount === drawCapacity) throw new Error('WebGPU draw capacity exceeded.');
      const byteOffset = drawCount * stride;
      objectData.set(model, byteOffset / 4);
      objectData[byteOffset / 4 + 16] = day;
      offset[0] = byteOffset;
      pass.setBindGroup(1, objects, offset, 0, 1);
      pass.setVertexBuffer(0, mesh.buffer);
      pass.draw(mesh.count);
      drawCount++;
    },
    end() {
      pass.end();
      device.queue.writeBuffer(sceneBuffer, 0, sceneData);
      device.queue.writeBuffer(objectBuffer, 0, objectData.buffer, 0, drawCount * stride);
      device.queue.submit([encoder.finish()]);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      context.unconfigure();
      device.destroy();
    },
  };
}
