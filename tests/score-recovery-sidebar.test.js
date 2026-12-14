import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const tick=()=>new Promise(r=>setTimeout(r,30));
test('actual sidebar renders a recovered sports board with old check time and clears stale state on a newer push',async t=>{
 const dom=new JSDOM(read('sidebar.html'),{url:'chrome-extension://test/sidebar.html',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window,at=Date.now()-30000;let listener;
 const g={id:'recovered',sport:'soccer',title:'Home vs Away',live:true,delayed:true,stage:'2nd · 60',remaining:null,elapsedMinutes:60,receivedAt:at,total:1,score:'1 – 0',homeScore:1,awayScore:0,start:new Date(at-3600000).toISOString(),url:'https://kalshi.com/markets/test',marketKinds:['total']};
 w.chrome={storage:{local:{get:async()=>({}),set:async()=>{}},onChanged:{addListener(){}}},runtime:{id:'test',sendMessage:async m=>m.type==='matchday:scores'?{ok:true,games:[g],fetchedAt:at,stale:true,error:'Kalshi data unavailable (503).'}:{ok:true,results:[]},onMessage:{addListener:f=>listener=f}}};
 for(const s of w.document.querySelectorAll('script[src]'))w.eval(read(s.getAttribute('src')));await tick();
 assert.equal(w.document.querySelectorAll('article').length,1);assert.match(w.document.getElementById('games').textContent,/Scores delayed/);assert.doesNotMatch(w.document.getElementById('games').textContent,/Couldn’t load|Projected total/);assert.match(w.document.querySelector('.error').title,/503/);const oldCheck=w.document.getElementById('updated').textContent;
 listener({type:'matchday:scores-updated',games:[{...g,delayed:false,remaining:1740,elapsedMinutes:61,receivedAt:at+30000}],fetchedAt:at+30000},{id:'test'});await tick();
 assert.equal(w.document.querySelectorAll('article').length,1);assert.doesNotMatch(w.document.getElementById('games').textContent,/Scores delayed/);assert.match(w.document.getElementById('games').textContent,/Projected total/);assert.notEqual(w.document.getElementById('updated').textContent,oldCheck);
});
