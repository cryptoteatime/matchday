import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
function setup(){const c=vm.createContext({});for(const n of ['soccer-events.js','soccer-coverage.js'])vm.runInContext(source(n),c);return c;}
const entry=id=>({milestone:{id},game:{id,start:'2026-12-05T16:00Z',sport:'soccer',live:true}});
const data=(at,stats)=>({ok:true,at,source:'test',stats});const full=at=>data(at,{home:{shots:8,onTarget:4,possession:60},away:{shots:3,onTarget:1,possession:40}});
test('background stats coalesce, avoid paid fallback on complete keyless data and preserve restart cooldowns',async()=>{
 const c=setup(),saved={};let time=1000000,reads=0,release;const published=[],options={storage:{get:async()=>structuredClone(saved),set:async s=>Object.assign(saved,structuredClone(s))},now:()=>time,keyless:async()=>{reads++;return new Promise(r=>release=r);},backup:()=>assert.fail('complete stats must not use free API quota'),publish:async(e,d)=>published.push({e,d})};const a=c.MatchdaySoccerCoverage.create(options),rows=[entry('a')];
 const one=a.tick(rows),two=a.tick(rows);await new Promise(setImmediate);assert.equal(reads,1);release([full(time)]);await Promise.all([one,two]);assert.equal(published.length,1);
 time+=31000;await c.MatchdaySoccerCoverage.create(options).tick(rows);assert.equal(reads,1);assert.equal(saved.matchdaySoccerCoverage.games.a.next,1120000);
 await a.tick(rows,{hidden:['soccer']});assert.equal(reads,1);
});
test('partial sources fill different stats without refreshing old timestamps or turning missing stats into zeros',()=>{
 const c=setup(),a=full(1000),b=data(350000,{home:{possession:55},away:{possession:45}}),merged=c.MatchdaySoccerCoverage.merge([a,b],350000),rows=c.MatchdaySoccerEvents.pickStats([merged],400000);
 assert.equal(rows.shots.at,1000);assert.equal(rows.shots.stale,true);assert.equal(rows.possession.at,350000);assert.equal(c.MatchdaySoccerCoverage.complete(merged,400000),false);
 const part=c.MatchdaySoccerCoverage.merge([data(400000,{home:{shots:3},away:{}})],400000);assert.equal(c.MatchdaySoccerEvents.pickStats([part],400000).onTarget,undefined);
});
test('missing coverage retries are persistent and bounded; a failed source cannot create fresh stats',async()=>{
 const c=setup(),saved={};let time=1000000,keyless=0,api=0;const options={storage:{get:async()=>structuredClone(saved),set:async s=>Object.assign(saved,structuredClone(s))},now:()=>time,keyless:async()=>{keyless++;return null;},backup:async()=>{api++;return null;},publish:()=>assert.fail('missing coverage published')};
 for(let i=0;i<20;i++){await c.MatchdaySoccerCoverage.create(options).tick([entry('m'+i)]);time+=31000;}
 assert.ok(keyless<=20);assert.equal(api,12);assert.equal(saved.matchdaySoccerCoverage.api.length,12);
 const before=keyless;await c.MatchdaySoccerCoverage.create(options).tick([entry('m19')]);assert.equal(keyless,before);
});
