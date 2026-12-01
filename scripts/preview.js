import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
const root=resolve('.'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml'};
createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),path=decodeURIComponent(url.pathname);
  if(path==='/'||path==='/demo'){
    const html=readFileSync('extension/sidebar.html','utf8').replace('<head>','<head><base href="/extension/">').replace('<body>','<body><script src="/docs/demo.js"></script>');
    res.setHeader('Content-Type','text/html');res.end(html);return;
  }
  // Only production source/assets and the synthetic demo are served. Never local configs or reports.
  const allowed=/^\/extension\/(?:[a-z0-9-]+\.(?:js|css)|icons\/(?:icon(?:16|32|48|128)\.png|settings\.svg))$/.test(path)||path==='/docs/demo.js';
  const file=resolve(root,'.'+path);
  if(!allowed||!file.startsWith(root+'/')||!existsSync(file)){res.statusCode=404;res.end('Not found');return;}
  res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(readFileSync(file));
}).listen(8768,'127.0.0.1',()=>console.log('Synthetic Matchday demo: http://127.0.0.1:8768'));
