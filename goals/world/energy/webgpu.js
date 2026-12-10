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

  const aerialUrl = './tech-square-aerial.jpg';
  const response = await fetch(aerialUrl);
  if (!response.ok) throw new Error('The Tech Square aerial image could not load.');
  const aerial = await createImageBitmap(await response.blob());
  const photo = device.createTexture({size:[aerial.width,aerial.height],format:'rgba8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT});
  device.queue.copyExternalImageToTexture({source:aerial},{texture:photo},[aerial.width,aerial.height]);
  aerial.close();

  const labels=['BARNES & NOBLE','at Georgia Tech','Spring St NW','5th St NW','Technology Square','Centergy Parking','CAFÉ','Georgia Tech Hotel','Datacenter receiving','L5  ·  Walkway','Square on Fifth'];
  const board=document.createElement('canvas');
  board.width=512;board.height=1024;
  const ink=board.getContext('2d');
  labels.forEach((label,row)=>{
    ink.fillStyle=['#303e46','#eeeae0','#236550','#236550','#bd8d34','#32434c','#394d48','#3c4647','#324950','#39453c','#36515c'][row];
    ink.fillRect(0,row*64,512,64);
    ink.fillStyle=row===1?'#354249':'#fff4df';
    ink.font=row===0?'bold 49px Georgia':'bold 42px Arial';
    ink.textAlign='center';ink.textBaseline='middle';
    ink.fillText(label,256,row*64+33,492);
  });
  const signs=device.createTexture({size:[board.width,board.height],format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT});
  device.queue.copyExternalImageToTexture({source:board},{texture:signs},[board.width,board.height]);

  // Orthographic sun projection encompassing the district, shared by both GPU passes.
  const sunProjection = `
    fn fromSun(point: vec3f, direction: vec3f) -> vec4f {
      let sun = normalize(direction);
      let right = normalize(cross(vec3f(0.,1.,0.),sun));
      let up = cross(sun,right);
      return vec4f(dot(point,right)/157., dot(point,up)/157., .5-dot(point,sun)/360., 1.);
    }`;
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

    @group(0) @binding(1) var aerialImage: texture_2d<f32>;
    @group(0) @binding(2) var aerialSampler: sampler;

    @group(0) @binding(3) var signImage: texture_2d<f32>;

    @group(0) @binding(4) var shadowMap: texture_depth_2d;
    @group(0) @binding(5) var shadowSampler: sampler_comparison;
    ${sunProjection}

    struct Surface {
      @builtin(position) position: vec4f,
      @location(0) normal: vec3f,
      @location(1) color: vec4f,
      @location(2) depth: f32,
      @location(3) worldPoint: vec3f,
    };

    @vertex fn vertexMain(@location(0) position: vec3f,
                          @location(1) normal: vec3f,
                          @location(2) color: vec4f) -> Surface {
      var surface: Surface;
      let clip = scene.viewProjection * object.model * vec4f(position, 1);
      surface.position = clip;
      surface.normal = (object.model * vec4f(normal, 0)).xyz;
      surface.color = color;
      surface.worldPoint = (object.model * vec4f(position, 1)).xyz;
      surface.depth = clip.w;
      return surface;
    }

    @fragment fn fragmentMain(surface: Surface) -> @location(0) vec4f {
      let p = surface.worldPoint;
      let n = normalize(surface.normal);
      let lambert = max(0., dot(n, normalize(scene.sun.xyz)));
      let sunCoord = fromSun(p,scene.sun.xyz);
      let shadowUV = sunCoord.xy*vec2f(.5,-.5)+.5;
      let direct = textureSampleCompareLevel(shadowMap,shadowSampler,shadowUV,sunCoord.z-.0005);
      let light = .22 + object.day * (.36 + .55 * lambert * direct);
      let code = select(surface.color.a,round(surface.color.a),surface.color.a < 0.);
      var albedo = surface.color.rgb;
      var emit = max(0.,code);
      // One north-up orthoimage covers x [-128,128] and z [-82,82].
      let photo = textureSample(aerialImage,aerialSampler,p.xz/vec2f(256.,164.)+.5).rgb;
      if (code == -10.) {
        albedo=textureSampleLevel(signImage,aerialSampler,surface.color.rg,0.).rgb;
        emit=.26;
      } else if (code == -8.) {
        if(object.day>.42){discard;}
        emit=.92;
      } else if (code == -1. || code == -6.) {
        albedo = select(photo,mix(photo,vec3f(.66,.66,.63),.34),code == -6.);
      } else if (code <= -2.) {
        // Bay and floor coordinates follow the tangent of each mapped facade.
        let u = dot(p.xz,vec2f(n.z,-n.x));
        let f = p.y / select(.91,.76,code == -4.);
        let bay = u / select(.88,.63,code == -3.);
        let v = fract(f);
        let h = fract(bay);
        let index = vec2f(floor(bay),floor(f));
        let seed = fract(sin(dot(index,vec2f(15.83,71.17)))*2341.43);
        let frame = select(.035,.12,code == -2. || code == -4.);
        let sill = select(.055,.20,code == -2. || code == -4.);
        let pane = smoothstep(frame,frame+.035,h)*(1.-smoothstep(1.-frame-.035,1.-frame,h))*
                   smoothstep(sill,sill+.035,v)*(1.-smoothstep(.89,.94,v));
        let reflection = .5+.5*sin(u*.35+3.*sin(u*.12)+n.x*2.);
        var glass = mix(vec3f(.15,.25,.29), vec3f(.49,.65,.70),clamp(.17+reflection*.37+p.y*.014+seed*.11,0.,1.));
        let nightLight = smoothstep(.40,1.,1.-object.day) * select(0.,.88,seed>.65);
        glass = mix(glass,vec3f(1.,.81,.54),nightLight);
        if(code == -2.) {
          let course=floor(p.y/.038);
          let mortar=min(fract(p.y/.038),fract(u/.115+.5*(course%2.)));
          let detail=1.-smoothstep(6.,29.,surface.depth);
          albedo=mix(albedo,vec3f(.67,.54,.45),.45*detail*(1.-smoothstep(.03,.13,mortar)));
          albedo=mix(albedo,vec3f(.63,.56,.48),.34*(1.-smoothstep(.02,.075,v)));
        }
        albedo = mix(albedo,glass,pane);
        emit = pane*nightLight;
        if(code == -5.) { albedo = mix(vec3f(.20,.23,.22),albedo,select(0.,1.,v<.32 || h<.09)); }
      }
      let lit = mix(albedo * light, albedo, emit);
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
  const sceneLayout = device.createBindGroupLayout({entries: [
    {binding: 0, visibility, buffer: {minBindingSize: sceneBytes}},
    {binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {}},
    {binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {}},
    {binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {}},
    {binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: {sampleType:'depth'}},
    {binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: {type:'comparison'}},
  ]});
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
  const sunDepth = device.createTexture({size: [2048,2048],format:'depth24plus',
    usage:GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING});
  const sunView=sunDepth.createView();
  const sunShader=device.createShaderModule({code:`
    struct Scene { vp:mat4x4f, sun:vec4f, sky:vec4f };
    @group(0) @binding(0) var<uniform> scene:Scene;
    ${sunProjection}
    @vertex fn shadow(@location(0) point:vec3f)->@builtin(position) vec4f {
      return fromSun(point,scene.sun.xyz);
    }`});
  const sunPipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{
    module:sunShader,entryPoint:'shadow',buffers:[{arrayStride:40,attributes:[{shaderLocation:0,offset:0,format:'float32x3'}]}]},
    primitive:{topology:'triangle-list'},depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}});
  const sunGroup=device.createBindGroup({layout:sunPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:sceneBuffer}}]});
  let lastCity=null,lastSun=null;
  const globals = device.createBindGroup({layout: sceneLayout, entries: [{binding: 0, resource: {buffer: sceneBuffer}}, {binding: 1, resource: photo.createView()}, {binding: 3, resource: signs.createView()}, {binding:4,resource:sunView}, {binding:5,resource:device.createSampler({compare:"less-equal",magFilter:"linear",minFilter:"linear"})}, {binding: 2, resource: device.createSampler({minFilter:"linear", magFilter:"linear"})}]});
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
    begin(vp, sun, sky, city) {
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
      if(city!==lastCity || !lastSun || sun.some((v,i)=>Math.abs(v-lastSun[i])>.002)){
        const shadow=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
          view:sunView,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
        shadow.setPipeline(sunPipeline);
        shadow.setBindGroup(0,sunGroup);
        shadow.setVertexBuffer(0,city.buffer);
        shadow.draw(city.count);
        shadow.end();
        lastCity=city;lastSun=[...sun];
      }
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
