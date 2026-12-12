// Build a standalone offline preview; the normal page uses shared project panels.
import {readFile,writeFile} from 'node:fs/promises';
const base=new URL('../',import.meta.url);
let html=await readFile(new URL('index.html',base),'utf8');
const css=await readFile(new URL('energy.css',base),'utf8');
const model=(await readFile(new URL('model.mjs',base),'utf8')).replace(/^export /gm,'');
const aerial='data:image/jpeg;base64,'+(await readFile(new URL('tech-square-aerial.jpg',base))).toString('base64');
const gpu=(await readFile(new URL('webgpu.js',base),'utf8')).replace(/^export /gm,'');
const offlineGpu=gpu.replace("'./tech-square-aerial.jpg'","document.getElementById('aerial-reference').src");
const flight=(await readFile(new URL('flight.js',base),'utf8')).replace(/^export /gm,'');
const map=(await readFile(new URL('tech-square-map.js',base),'utf8')).replace(/^export /gm,'');
const city=(await readFile(new URL('tech-square.js',base),'utf8')).replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
const renderer=(await readFile(new URL('renderer.js',base),'utf8')).replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
let app=(await readFile(new URL('energy.js',base),'utf8')).replace(/^import .*;\n/gm,'');
app=app.split('// Reuse the project')[0];
html=html.replace(/<link rel="stylesheet"[^>]*>/g,'').replace('<script type="module" src="energy.js"></script>',`<style>${css}</style><script type="module">${model}\n${offlineGpu}\n${flight}\n${map}\n${city}\n${renderer}\n${app}</script>`);
html=html.replaceAll('src="tech-square-aerial.jpg"','src="'+aerial+'"');
await writeFile(new URL('preview.html',base),html);
console.log('Built goals/world/energy/preview.html (offline, no shared panels)');
