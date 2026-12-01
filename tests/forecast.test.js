import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const c=vm.createContext({});vm.runInContext(readFileSync(new URL('../extension/forecast.js',import.meta.url),'utf8'),c);const f=c.MatchdayForecast,now=Date.parse('2026-11-24T10:00:00Z');
const history=()=>({ok:true,sources:[{name:'Verified publisher',fetchedAt:now}],teams:[{played:10,averageFor:2,averageAgainst:1,through:'2026-11-20',record:'8–2',surfaceRecord:'4–1',rank:40},{played:10,averageFor:1,averageAgainst:2,through:'2026-11-21',record:'4–6',surfaceRecord:'2–3',rank:200}]});
test('partial successful history is retried after five minutes without replacing a missing side with invented priors',async()=>{
 const stored={},storage={get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))};let time=now,calls=0;
 const entry={milestone:{id:'partial',title:'A vs B',start_date:'2026-11-24'},game:{id:'partial',sport:'hockey'}},lookup=async()=>{calls++;const h=history();return calls===1?{...h,partial:true,teams:[h.teams[0],{played:0}]}:h;};
 const e=f.create({storage,now:()=>time});await e.enrich([entry],{lookup});assert.equal(entry.game.scoringPrior,null);time+=4*60000;await e.enrich([entry],{lookup});assert.equal(calls,1);time+=60001;await e.enrich([entry],{lookup});assert.equal(calls,2);assert.ok(entry.game.scoringPrior);
});
test('history priors reject stale, future, incomplete or missing sources; home/away orientation stays correct',()=>{
 const h=history(),m={title:'Away at Home'};assert.equal(f.teamPrior(m,{sport:'soccer'},h,now).home,1);assert.equal(f.teamPrior(m,{sport:'soccer'},h,now).away,2);
 for(const bad of [{...h,sources:[]},{...h,sources:[{fetchedAt:now,stale:true}]},{...h,sources:[{fetchedAt:now+120000}]},{...h,sources:[{fetchedAt:now-86400000}]}])assert.equal(f.teamPrior(m,{sport:'soccer'},bad,now),null);
 h.teams[0].played=2;assert.equal(f.teamPrior(m,{sport:'soccer'},h,now),null);
});
test('tennis prior uses adequate completed season/surface records and bounded ranking influence, never injury guesses',()=>{
 const h={...history(),kind:'tennis'},p=f.tennisPrior(h,now);assert.ok(p.serve[0]>.6);assert.ok(p.serve[0]<=.625);assert.equal(p.serve[0]+p.serve[1],1.2);
 h.teams[0].injuries=[{status:'Illness'}];assert.deepEqual(f.tennisPrior(h,now),p);
 h.teams[0].record='1–0';assert.equal(f.tennisPrior(h,now),null);
});
test('automatic history limits new lookups, prioritizes entered games, caches failures and persists across restarts',async()=>{
 const store={},storage={get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},calls=[];
 const entries=Array.from({length:5},(_,i)=>({milestone:{id:String(i),title:'A vs B',start_date:'2026-11-24'},game:{id:String(i),sport:'soccer'}})),lookup=async m=>{calls.push(m.id);return m.id==='4'?{ok:false}:history();};
 const engine=f.create({storage,now:()=>now});await engine.enrich(entries,{lookup,priority:['4']});assert.deepEqual(calls,['4','0','1']);assert.equal(entries[0].game.scoringPrior.home,2);
 await f.create({storage,now:()=>now}).enrich(entries,{lookup});assert.deepEqual(calls,['4','0','1','2','3']);assert.ok(store.matchdayForecastCache);
});
test('recent form and verified H2H influence tennis priors without unverified injury penalties or unbounded shifts',()=>{
 const h={...history(),kind:'tennis'};h.teams[1]={...h.teams[0]};const base=f.tennisPrior(h,now);
 h.teams[0].recent=Array.from({length:5},()=>({date:'2026-11-20',result:'W'}));h.teams[1].recent=Array.from({length:5},()=>({date:'2026-11-20',result:'L'}));let p=f.tennisPrior(h,now);assert.ok(p.serve[0]>base.serve[0]);assert.match(p.basis,/recent results/);
 const without=p.serve[0];h.headToHead={played:3,wins:[3,0],through:'2026-10-01'};p=f.tennisPrior(h,now);assert.ok(p.serve[0]>without);assert.match(p.basis,/verified head-to-head/);assert.ok(p.serve[0]<=.625);
 h.headToHead.wins=[4,0];assert.doesNotMatch(f.tennisPrior(h,now).basis,/head-to-head/);h.headToHead={played:3,wins:[3,0],through:'2027-01-01'};assert.doesNotMatch(f.tennisPrior(h,now).basis,/head-to-head/);
 h.teams[0].recent[0].date='2027-01-01';h.teams[0].recent[1].date='2027-01-01';h.teams[0].recent[2].date='2027-01-01';assert.doesNotMatch(f.tennisPrior(h,now).basis,/recent results/);
});
