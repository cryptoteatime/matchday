import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const folder = resolve('src');
// Refuse to replace the distributable if any regression checks fail, including
// direct invocation instead of npm. This includes sport units and the archive.
execFileSync(process.execPath, ['--test', '--test-concurrency=4', ...readdirSync('tests').filter(n=>n.endsWith('.test.js')).map(n=>'tests/'+n)], { stdio: 'inherit' });
// The installed personal directory is never read or copied here.
const manifest = JSON.parse(readFileSync(resolve(folder, 'manifest.json')));
for (const file of [manifest.background.service_worker, manifest.side_panel.default_path, ...manifest.content_scripts.flatMap(s => [...(s.js || []), ...(s.css || [])])]) readFileSync(resolve(folder, file));
mkdirSync('dist', { recursive: true });
rmSync('dist/matchday-kalshi-focus.zip', {force:true});
// A production allowlist prevents accidental inclusion of config, keys or captures.
const files=readdirSync(folder,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile()).map(entry=>resolve(entry.parentPath,entry.name).slice(folder.length+1)).filter(name=>/^[a-z0-9-]+\.(?:js|css|html)$/.test(name)||name==='manifest.json'||/^icons\/(?:icon(?:16|32|48|128)\.png|settings\.svg)$/.test(name));
for(const name of files){if(name.endsWith('.js')&&/\/portfolio\/(?:events\/)?orders|MatchdayLiveExits|onExitCandidate/.test(readFileSync(resolve(folder,name),'utf8')))throw Error('Execution code is not public packaging input');}
execFileSync('zip', ['-q', resolve('dist/matchday-kalshi-focus.zip'), ...files], { cwd: folder });
console.log(resolve('dist/matchday-kalshi-focus.zip'));
