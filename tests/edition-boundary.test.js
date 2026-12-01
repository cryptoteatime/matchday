import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
const read=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
test('public packaging and preview use only canonical public source, never the personal install',()=>{
 const pack=read('scripts/package.js'),preview=read('scripts/preview.js');assert.match(pack,/const folder = resolve\('src'\)/);assert.doesNotMatch(pack,/resolve\('extension'\)/);assert.match(preview,/readFileSync\('src\/sidebar.html'/);assert.match(preview,/base href="\/src\/"/);assert.doesNotMatch(preview,/readFileSync\('extension\//);
 const ignore=read('.gitignore');assert.match(ignore,/^\/extension\/$/m);assert.match(ignore,/^\/\.private\/$/m);
 const audit=read('scripts/audit-public.js');assert.match(audit,/ZIP differs from reviewed public index/);assert.match(audit,/Untracked source in distributable/);
});
test('every source declared in the public manifest stays inside the public tree and contains no exit adapter',()=>{
 const root=new URL('../src/',import.meta.url),manifest=JSON.parse(read('src/manifest.json'));
 for(const n of [manifest.background.service_worker,manifest.side_panel.default_path,...manifest.content_scripts.flatMap(s=>[...(s.js||[]),...(s.css||[])])]){assert.match(n,/^[a-z0-9-]+\.(?:js|css|html)$/);assert.ok(existsSync(new URL(n,root)));}
 const names=readdirSync(root);assert.equal(names.includes('paper-exits.js'),false);assert.equal(names.includes('live-exits.js'),false);
 for(const n of names.filter(n=>n.endsWith('.js')))assert.doesNotMatch(read('src/'+n),/MatchdayLiveExits|onExitCandidate|\/portfolio\/(?:events\/)?orders/);
});
