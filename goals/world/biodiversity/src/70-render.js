// The WebGPU renderer: bakes the textures, owns every buffer and target, and draws a frame without allocating.
let device, ctx, canvas, canvasFmt, hasTS = false;
const GF = new Float32Array(232), GU = new Uint32Array(GF.buffer);         // Globals
const PF = [0, 1, 2, 3, 4].map(() => new Float32Array(24));                 // PassU: main, three shadow cascades, reflection
const MAXI = 90000, instData = new Float32Array(MAXI * 24); let nInst = 1, dynStart = 0;
mIdent(instData.subarray(0, 16)); instData[16] = instData[17] = instData[18] = instData[19] = 1;
const lightAB = new ArrayBuffer(64 * 32 + 2048), lightF = new Float32Array(lightAB, 0, 512), gridB = new Uint8Array(lightAB, 2048, 2048), gridN = new Uint8Array(256);
let nLights = 0;
const G_ = { vp: 0, ivp: 16, sh: 32, cam: 80, sun: 84, sunC: 88, skyZ: 92, skyH: 96, ambG: 100, fogB: 104, fogC: 108, wind: 112, res: 116, casc: 120, ssn: 124, mode: 128, misc: 132, pal: 136, grs: 200, mdw: 204, skyS: 208, ext: 212, koi: 216 };
const R = { W: 0, H: 0, msaa: 4, gpuMs: 0, draws: 0, lakeOn: true };
const F_MAIN = 1, F_PRE = 2, F_SH0 = 4, F_SH1 = 8, F_SH2 = 16, F_REFL = 32, F_ALL = 63, F_NEAR = F_MAIN | F_PRE | F_SH0 | F_SH1 | F_REFL;
const DRAWS = [], LISTS = {};
function allocInst(n = 1) { const i = nInst; nInst += n; if (nInst > MAXI) throw Error('instances'); for (let k = i; k < nInst; k++) { const o = k * 24; instData[o] = instData[o + 5] = instData[o + 10] = instData[o + 15] = 1; instData[o + 16] = instData[o + 17] = instData[o + 18] = instData[o + 19] = 1; } return i; }
function addDraw(mesh, inst0, n, flags) { DRAWS.push({ mesh, inst0, n, flags }); }
function buildLists() {
  const names = ['main', 'pre', 'sh0', 'sh1', 'sh2', 'refl', 'trans'];
  names.forEach((nm, k) => {
    const S = [], D = [];
    for (const d of DRAWS) if (d.flags >> k & 1) {
      if (d.mesh.sN) S.push(d.mesh.s0, d.mesh.sN, d.inst0, d.n);
      if (d.mesh.dN) D.push(nS + d.mesh.d0, d.mesh.dN, d.inst0, d.n);
    }
    LISTS[nm] = { S: new Uint32Array(S), D: new Uint32Array(D) };
  });
  let n = 0; for (const d of DRAWS) if (d.flags & 65) n += (d.mesh.sN + d.mesh.dN) / 3 * d.n; R.trisDrawn = n;
}
function drawList(pass, L) { for (let i = 0; i < L.length; i += 4) pass.drawIndexed(L[i + 1], L[i + 3], L[i], 0, L[i + 2]); R.draws += L.length >> 2; }

async function initGPU(cv) {
  canvas = cv;
  if (!navigator.gpu) throw Error('WebGPU is not available in this browser');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw Error('No WebGPU adapter');
  hasTS = adapter.features.has('timestamp-query');
  device = await adapter.requestDevice({ requiredFeatures: hasTS ? ['timestamp-query'] : [] });
  device.addEventListener('uncapturederror', e => console.error('GPU: ' + e.error.message));
  ctx = canvas.getContext('webgpu'); canvasFmt = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format: canvasFmt, alphaMode: 'opaque' });
  R.mod = {};
  for (const [k, src] of [['scene', WGSL.common + WGSL.scene + (WGSL.extra || '')], ['post', WGSL.common + WGSL.post], ['bake', WGSL.bake]]) {
    const m = device.createShaderModule({ code: src });
    const info = await m.getCompilationInfo();
    for (const msg of info.messages) if (msg.type === 'error') console.error(`WGSL ${k}:${msg.lineNum}:${msg.linePos} ${msg.message}`);
    R.mod[k] = m;
  }
  R.sampR = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 8 });
  R.sampC = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  R.sampSh = device.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' });
  bakeTextures();
}

function bakeTextures() {
  const mk = (layers, size) => device.createTexture({ size: [size, size, layers], format: 'rgba8unorm', mipLevelCount: Math.log2(size) + 1, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const NM = 20, NL = 9, mat = mk(NM, 512), nrm = mk(NM, 512), leaf = mk(NL, 512);
  const vsm = { module: R.mod.bake, entryPoint: 'vs' }, tgt = { format: 'rgba8unorm' };
  const pMat = device.createRenderPipeline({ layout: 'auto', vertex: vsm, fragment: { module: R.mod.bake, entryPoint: 'fsMat', targets: [tgt, tgt] } });
  const pLeaf = device.createRenderPipeline({ layout: 'auto', vertex: vsm, fragment: { module: R.mod.bake, entryPoint: 'fsLeaf', targets: [tgt] } });
  const pBlit = device.createRenderPipeline({ layout: 'auto', vertex: vsm, fragment: { module: R.mod.bake, entryPoint: 'fsBlit', targets: [tgt] } });
  const view = (t, l, m) => t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
  const att = v => ({ view: v, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] });
  const run = (pipe, n, targets) => {
    for (let l = 0; l < n; l++) {
      const ub = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(ub, 0, new Float32Array([l, 0, 0, 0]));
      const enc = device.createCommandEncoder(), p = enc.beginRenderPass({ colorAttachments: targets.map(t => att(view(t, l, 0))) });
      p.setPipeline(pipe); p.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ub } }] })); p.draw(3); p.end();
      for (const t of targets) for (let m = 1; m < t.mipLevelCount; m++) {
        const q = enc.beginRenderPass({ colorAttachments: [att(view(t, l, m))] });
        q.setPipeline(pBlit); q.setBindGroup(0, device.createBindGroup({ layout: pBlit.getBindGroupLayout(0), entries: [{ binding: 1, resource: view(t, l, m - 1) }, { binding: 2, resource: R.sampC }] })); q.draw(3); q.end();
      }
      device.queue.submit([enc.finish()]);
    }
  };
  run(pMat, NM, [mat, nrm]); run(pLeaf, NL, [leaf]);
  R.matV = mat.createView({ dimension: '2d-array' }); R.nrmV = nrm.createView({ dimension: '2d-array' }); R.leafV = leaf.createView({ dimension: '2d-array' });
}

// Called once the world's meshes, instances and site maps exist
function initScene(siteA, siteB) {
  const U = GPUBufferUsage, T = GPUTextureUsage;
  R.vb = device.createBuffer({ size: nv * VSIZE, usage: U.VERTEX | U.COPY_DST }); device.queue.writeBuffer(R.vb, 0, vbuf, 0, nv * VSIZE);
  const idx = new Uint32Array(nS + nD); idx.set(idxS.subarray(0, nS)); idx.set(idxD.subarray(0, nD), nS);
  R.ib = device.createBuffer({ size: idx.byteLength, usage: U.INDEX | U.COPY_DST }); device.queue.writeBuffer(R.ib, 0, idx);
  R.tris = (nS + nD) / 3;
  R.gBuf = device.createBuffer({ size: GF.byteLength, usage: U.UNIFORM | U.COPY_DST });
  R.pBuf = PF.map(f => device.createBuffer({ size: f.byteLength, usage: U.UNIFORM | U.COPY_DST }));
  R.iBuf = device.createBuffer({ size: nInst * 96, usage: U.STORAGE | U.COPY_DST }); device.queue.writeBuffer(R.iBuf, 0, instData, 0, nInst * 24);
  R.lBuf = device.createBuffer({ size: lightAB.byteLength, usage: U.STORAGE | U.COPY_DST });
  const site = px => { const t = device.createTexture({ size: [1024, 1024], format: 'rgba8unorm', usage: T.TEXTURE_BINDING | T.COPY_DST }); device.queue.writeTexture({ texture: t }, px, { bytesPerRow: 4096 }, [1024, 1024]); return t.createView(); };
  R.siteA = site(siteA); R.siteB = site(siteB);
  const SH = 2048;
  R.shTex = device.createTexture({ size: [SH, SH, 3], format: 'depth32float', usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING });
  R.shV = R.shTex.createView({ dimension: '2d-array' });
  R.white = device.createTexture({ size: [1, 1], format: 'rgba16float', usage: T.TEXTURE_BINDING | T.COPY_DST });
  device.queue.writeTexture({ texture: R.white }, new Uint16Array([15360, 15360, 15360, 15360]), {}, [1, 1]);
  R.whiteV = R.white.createView();

  const V = GPUShaderStage.VERTEX, Fg = GPUShaderStage.FRAGMENT;
  const tex = (b, vd = '2d', st = 'float') => ({ binding: b, visibility: Fg | V, texture: { viewDimension: vd, sampleType: st } });
  R.bglGeo = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | Fg, buffer: {} }, { binding: 1, visibility: V, buffer: { type: 'read-only-storage' } }, tex(7, '2d-array'), { binding: 8, visibility: Fg, sampler: {} }] });
  R.bglScene = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: V | Fg, buffer: {} }, { binding: 1, visibility: V, buffer: { type: 'read-only-storage' } }, { binding: 2, visibility: V | Fg, buffer: { type: 'read-only-storage' } },
    tex(3, '2d-array', 'depth'), { binding: 4, visibility: Fg | V, sampler: { type: 'comparison' } }, tex(5, '2d-array'), tex(6, '2d-array'), tex(7, '2d-array'), { binding: 8, visibility: Fg, sampler: {} },
    tex(9), tex(10), { binding: 11, visibility: Fg | V, sampler: {} }, tex(12), tex(13), tex(14, '2d', 'depth')] });
  R.bglPass = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | Fg, buffer: {} }] });
  R.bgPass = R.pBuf.map(b => device.createBindGroup({ layout: R.bglPass, entries: [{ binding: 0, resource: { buffer: b } }] }));
  R.bgGeo = device.createBindGroup({ layout: R.bglGeo, entries: [{ binding: 0, resource: { buffer: R.gBuf } }, { binding: 1, resource: { buffer: R.iBuf } }, { binding: 7, resource: R.leafV }, { binding: 8, resource: R.sampR }] });
  const plScene = device.createPipelineLayout({ bindGroupLayouts: [R.bglScene, R.bglPass] }), plGeo = device.createPipelineLayout({ bindGroupLayouts: [R.bglGeo, R.bglPass] });
  R.plScene = plScene;
  const vbl = [{ arrayStride: VSIZE, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'snorm8x4' }, { shaderLocation: 2, offset: 16, format: 'unorm8x4' }, { shaderLocation: 3, offset: 20, format: 'float32x2' }, { shaderLocation: 4, offset: 28, format: 'uint8x4' }] }];
  const m = R.mod.scene, vs = { module: m, entryPoint: 'vs', buffers: vbl };
  const main = (cull, count) => device.createRenderPipeline({ layout: plScene, vertex: vs, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] }, primitive: { cullMode: cull }, depthStencil: { format: 'depth32float', depthCompare: 'greater', depthWriteEnabled: true }, multisample: { count, alphaToCoverageEnabled: count > 1 } });
  const depthOnly = (cull, sh) => device.createRenderPipeline({ layout: plGeo, vertex: vs, fragment: { module: m, entryPoint: 'fsDepth', targets: [] }, primitive: { cullMode: cull }, depthStencil: sh ? { format: 'depth32float', depthCompare: 'less', depthWriteEnabled: true, depthBias: 3, depthBiasSlopeScale: 2.2 } : { format: 'depth32float', depthCompare: 'greater', depthWriteEnabled: true } });
  R.pMainS = main('back', R.msaa); R.pMainD = main('none', R.msaa); R.pRefl = R.pMainD;
  R.pPreS = depthOnly('back', 0); R.pPreD = depthOnly('none', 0); R.pShS = depthOnly('back', 1); R.pShD = depthOnly('none', 1);
  const sky = count => device.createRenderPipeline({ layout: plScene, vertex: { module: m, entryPoint: 'vsSky' }, fragment: { module: m, entryPoint: 'fsSky', targets: [{ format: 'rgba16float' }] }, depthStencil: { format: 'depth32float', depthCompare: 'greater-equal', depthWriteEnabled: false }, multisample: { count } });
  R.pSky = sky(R.msaa); R.pSkyR = R.pSky;
  if (typeof initExtraPipes === 'function') initExtraPipes(plScene, vbl);

  const post = (fs, format, blend) => device.createRenderPipeline({ layout: 'auto', vertex: { module: R.mod.post, entryPoint: 'vsFull' }, fragment: { module: R.mod.post, entryPoint: fs, targets: [{ format, blend }] } });
  R.pAO = post('fsAO', 'rg16float'); R.pAOB = post('fsAOBlur', 'rg16float'); R.pVol = post('fsVol', 'rgba16float'); R.pVolB = post('fsVolBlur', 'rgba16float');
  R.pRes = post('fsResolve', 'rgba16float'); R.pDn0 = post('fsDown0', 'rgba16float'); R.pDn = post('fsDown', 'rgba16float');
  R.pUp = post('fsUp', 'rgba16float', { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }); R.pFin = post('fsFinal', canvasFmt);
  const ub = n => device.createBuffer({ size: 16, usage: U.UNIFORM | U.COPY_DST });
  R.uAO = ub(); R.uVolH = ub(); R.uVolV = ub(); R.uDn0 = ub(); R.uUp = ub(); R.uFin = ub();
  device.queue.writeBuffer(R.uVolH, 0, new Float32Array([1, 0, 0, 0])); device.queue.writeBuffer(R.uVolV, 0, new Float32Array([0, 1, 0, 0]));
  device.queue.writeBuffer(R.uDn0, 0, new Float32Array([1.1, 0, 0, 0])); device.queue.writeBuffer(R.uUp, 0, new Float32Array([1, 0, 0, 0])); device.queue.writeBuffer(R.uFin, 0, new Float32Array([.07, 0, 0, 0]));
  R.aoU = new Float32Array(4);
  if (hasTS) {
    R.qs = device.createQuerySet({ type: 'timestamp', count: 2 });
    R.qBuf = device.createBuffer({ size: 16, usage: U.QUERY_RESOLVE | U.COPY_SRC });
    R.qRead = device.createBuffer({ size: 16, usage: U.COPY_DST | U.MAP_READ }); R.qBusy = false;
    R.tsA = { querySet: R.qs, beginningOfPassWriteIndex: 0 }; R.tsB = { querySet: R.qs, endOfPassWriteIndex: 1 };
  }
  R.shDesc = [0, 1, 2].map(i => ({ colorAttachments: [], depthStencilAttachment: { view: R.shTex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }));
  R.submit = [null];
}

function bgOf(pipe, group, map) { const entries = []; for (const k in map) entries.push({ binding: +k, resource: map[k] }); return device.createBindGroup({ layout: pipe.getBindGroupLayout(group), entries }); }

// Everything that depends on the picture's size
function resizeTargets(w, h) {
  if (w === R.W && h === R.H) return;
  if (R.sized) for (const t of R.sized) t.destroy();
  R.W = w; R.H = h; R.sized = [];
  const T = GPUTextureUsage, RT = T.RENDER_ATTACHMENT | T.TEXTURE_BINDING;
  const mk = (ww, hh, format, sampleCount = 1) => { const t = device.createTexture({ size: [max(ww, 1), max(hh, 1)], format, sampleCount, usage: RT }); R.sized.push(t); return t.createView(); };
  const hw = w >> 1, hh = h >> 1, qw = w >> 2, qh = h >> 2;
  const msC = mk(w, h, 'rgba16float', R.msaa), msD = mk(w, h, 'depth32float', R.msaa), pre = mk(w, h, 'depth32float');
  const aoA = mk(hw, hh, 'rg16float'), aoB = mk(hw, hh, 'rg16float'), volA = mk(qw, qh, 'rgba16float'), volB = mk(qw, qh, 'rgba16float'), hdr = mk(w, h, 'rgba16float');
  // the lake's mirror image: half size, but multisampled like the main view, so the mirrored skyline keeps a clean edge
  const rfC = mk(hw, hh, 'rgba16float'), rfD = mk(hw, hh, 'depth32float', R.msaa), rfM = R.msaa > 1 ? mk(hw, hh, 'rgba16float', R.msaa) : null;
  const bl = []; for (let i = 0, bw = hw, bh = hh; i < 5; i++, bw >>= 1, bh >>= 1) bl.push(mk(bw, bh, 'rgba16float'));
  R.hdrV = hdr; R.preV = pre;
  const sceneBG = (ao, refl, depth) => device.createBindGroup({ layout: R.bglScene, entries: [
    { binding: 0, resource: { buffer: R.gBuf } }, { binding: 1, resource: { buffer: R.iBuf } }, { binding: 2, resource: { buffer: R.lBuf } }, { binding: 3, resource: R.shV }, { binding: 4, resource: R.sampSh },
    { binding: 5, resource: R.matV }, { binding: 6, resource: R.nrmV }, { binding: 7, resource: R.leafV }, { binding: 8, resource: R.sampR }, { binding: 9, resource: R.siteA }, { binding: 10, resource: R.siteB },
    { binding: 11, resource: R.sampC }, { binding: 12, resource: ao }, { binding: 13, resource: refl }, { binding: 14, resource: depth }] });
  R.bgMain = sceneBG(aoB, rfC, pre);
  if (!R.dummyD) { R.dummyD = device.createTexture({ size: [1, 1], format: 'depth32float', usage: RT }).createView(); }
  R.bgRefl = sceneBG(R.whiteV, R.whiteV, R.dummyD);
  const clr = [0, 0, 0, 0], col = (view, load = 'clear') => ({ colorAttachments: [{ view, loadOp: load, storeOp: 'store', clearValue: clr }] });
  R.dPre = { colorAttachments: [], depthStencilAttachment: { view: pre, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } };
  R.dMain = { colorAttachments: [{ view: msC, loadOp: 'clear', storeOp: 'store', clearValue: clr }], depthStencilAttachment: { view: msD, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' } };
  R.dRefl = { colorAttachments: [rfM ? { view: rfM, resolveTarget: rfC, loadOp: 'clear', storeOp: 'discard', clearValue: clr } : { view: rfC, loadOp: 'clear', storeOp: 'store', clearValue: clr }], depthStencilAttachment: { view: rfD, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' } };
  R.dAO = col(aoA); R.dAOB = col(aoB); R.dVol = col(volA); R.dVolH = col(volB); R.dVolV = col(volA); R.dRes = col(hdr);
  R.dDn = bl.map(v => col(v)); R.dUp = bl.map(v => col(v, 'load')); R.dFin = col(null);
  const g0 = { 0: { buffer: R.gBuf } }, e = p => [bgOf(p, 0, {}), bgOf(p, 1, {})];
  R.gAO = [...e(R.pAO), bgOf(R.pAO, 2, { 5: { buffer: R.uAO }, 6: pre })];
  R.gAOB = [...e(R.pAOB), bgOf(R.pAOB, 2, { 0: aoA })];
  R.gVol = [bgOf(R.pVol, 0, { 0: { buffer: R.gBuf }, 2: { buffer: R.lBuf }, 3: R.shV, 4: R.sampSh, 14: pre }), bgOf(R.pVol, 1, {})];
  R.gVolH = [...e(R.pVolB), bgOf(R.pVolB, 2, { 0: volA, 5: { buffer: R.uVolH } })];
  R.gVolV = [...e(R.pVolB), bgOf(R.pVolB, 2, { 0: volB, 5: { buffer: R.uVolV } })];
  R.gRes = [bgOf(R.pRes, 0, { 0: { buffer: R.gBuf }, 14: pre }), bgOf(R.pRes, 1, {}), bgOf(R.pRes, 2, { 0: volA, 3: msC })];
  R.gDn = bl.map((v, i) => i ? [...e(R.pDn), bgOf(R.pDn, 2, { 0: bl[i - 1], 4: R.sampC })] : [...e(R.pDn0), bgOf(R.pDn0, 2, { 0: hdr, 4: R.sampC, 5: { buffer: R.uDn0 } })]);
  R.gUp = bl.map((v, i) => i ? [...e(R.pUp), bgOf(R.pUp, 2, { 0: v, 4: R.sampC, 5: { buffer: R.uUp } })] : null);
  R.gFin = [bgOf(R.pFin, 0, g0), bgOf(R.pFin, 1, {}), bgOf(R.pFin, 2, { 0: hdr, 1: bl[0], 4: R.sampC, 5: { buffer: R.uFin } })];
  GF[G_.res] = w; GF[G_.res + 1] = h; GF[G_.res + 2] = 1 / w; GF[G_.res + 3] = 1 / h;
}

function fullPass(enc, desc, pipe, bgs) {
  const p = enc.beginRenderPass(desc); p.setPipeline(pipe);
  for (let i = 0; i < bgs.length; i++) p.setBindGroup(i, bgs[i]);
  p.draw(3); p.end();
}
function scenePass(p, pS, pD, bg0, bgP, L) {
  p.setBindGroup(0, bg0); p.setBindGroup(1, bgP); p.setVertexBuffer(0, R.vb); p.setIndexBuffer(R.ib, 'uint32');
  p.setPipeline(pS); drawList(p, L.S);
  if (pD) p.setPipeline(pD);
  drawList(p, L.D);
}

// One frame. The uniforms in GF and PF, the instances and the lights have been filled by the caller.
function renderFrame(timeGPU) {
  const q = device.queue;
  q.writeBuffer(R.gBuf, 0, GF);
  for (let i = 0; i < 5; i++) q.writeBuffer(R.pBuf[i], 0, PF[i]);
  if (nInst > dynStart) q.writeBuffer(R.iBuf, dynStart * 96, instData, dynStart * 24, (nInst - dynStart) * 24);
  q.writeBuffer(R.lBuf, 0, lightAB);
  q.writeBuffer(R.uAO, 0, R.aoU);
  if (typeof updateExtra === 'function') updateExtra(q);
  R.draws = 0;
  const enc = device.createCommandEncoder();
  const ts = hasTS && timeGPU && !R.qBusy;
  R.shDesc[0].timestampWrites = ts ? R.tsA : undefined; R.dFin.timestampWrites = ts ? R.tsB : undefined;
  for (let c = 0; c < 3; c++) { const p = enc.beginRenderPass(R.shDesc[c]); scenePass(p, R.pShS, R.pShD, R.bgGeo, R.bgPass[c + 1], LISTS['sh' + c]); p.end(); }
  let p = enc.beginRenderPass(R.dPre); scenePass(p, R.pPreS, R.pPreD, R.bgGeo, R.bgPass[0], LISTS.pre); p.end();
  fullPass(enc, R.dAO, R.pAO, R.gAO); fullPass(enc, R.dAOB, R.pAOB, R.gAOB);
  if (R.lakeOn || R.warm) {
    p = enc.beginRenderPass(R.dRefl); scenePass(p, R.pRefl, null, R.bgRefl, R.bgPass[4], LISTS.refl);
    p.setPipeline(R.pSkyR); p.draw(3);
    if (typeof drawExtraRefl === 'function') drawExtraRefl(p);
    p.end();
  }
  p = enc.beginRenderPass(R.dMain); scenePass(p, R.pMainS, R.pMainD, R.bgMain, R.bgPass[0], LISTS.main);
  p.setPipeline(R.pSky); p.draw(3);
  if (typeof drawExtra === 'function') drawExtra(p);
  p.end();
  fullPass(enc, R.dVol, R.pVol, R.gVol); fullPass(enc, R.dVolH, R.pVolB, R.gVolH); fullPass(enc, R.dVolV, R.pVolB, R.gVolV);
  fullPass(enc, R.dRes, R.pRes, R.gRes);
  for (let i = 0; i < 5; i++) fullPass(enc, R.dDn[i], i ? R.pDn : R.pDn0, R.gDn[i]);
  for (let i = 4; i > 0; i--) fullPass(enc, R.dUp[i - 1], R.pUp, R.gUp[i]);
  R.dFin.colorAttachments[0].view = ctx.getCurrentTexture().createView();
  fullPass(enc, R.dFin, R.pFin, R.gFin);
  if (ts) { enc.resolveQuerySet(R.qs, 0, 2, R.qBuf, 0); enc.copyBufferToBuffer(R.qBuf, 0, R.qRead, 0, 16); }
  R.submit[0] = enc.finish(); q.submit(R.submit);
  if (ts) { R.qBusy = true; R.qRead.mapAsync(GPUMapMode.READ).then(R.tsDone); }
}
R.tsDone = () => { const a = new BigInt64Array(R.qRead.getMappedRange()); R.gpuMs = Number(a[1] - a[0]) / 1e6; R.qRead.unmap(); R.qBusy = false; if (R.onGpu) R.onGpu(R.gpuMs); };
