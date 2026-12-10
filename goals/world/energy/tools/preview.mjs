// Read-only preview of this project checkout; loopback only, no directory listing.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(fileURLToPath(new URL('../../../../',import.meta.url)));
const types={'.jpg':'image/jpeg','.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.csv':'text/csv','.md':'text/plain','.json':'application/json'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);
 if(pathname==='/'){res.writeHead(302,{Location:'/project/goals/world/energy/'});return res.end();}
 if(!pathname.startsWith('/project/')){res.writeHead(404);return res.end('Not found');}
 let target=path.resolve(root,'.'+pathname.slice('/project'.length));
 if(!target.startsWith(root+path.sep)){res.writeHead(403);return res.end('Forbidden');}
 if((await stat(target)).isDirectory())target=path.join(target,'index.html');
 const bytes=await readFile(target);res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Not found');}});
const port=Number(process.argv[2] || 8898);
server.on('error',e=>{console.error('Preview could not start: '+e.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log('Clean Energy preview: http://127.0.0.1:'+port+'/project/goals/world/energy/'));
