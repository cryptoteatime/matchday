import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';import {JSDOM} from 'jsdom';
const read=n=>fs.readFileSync(new URL('../extension/'+n,import.meta.url),'utf8');
const path='/en/atp-challenger-tour/challenger-tv/challenger-tv-search-results/2026-3019-ms019-hersonissos-4-andres-martin-vs-radu-mihai-papoe/2026/3019/all',raw={path,week:'22-29 Nov 2026'},m={type:'tennis_tournament_singles',title:'Martin vs Papoe',start_date:'2026-11-24T08:00:00Z',details:{tour:'ATP Challenger',tournament_name:'ATP Challenger Hersonissos'}};
function load(){const c=vm.createContext({URL,URLSearchParams});vm.runInContext(read('atp-streams.js'),c);vm.runInContext(read('streams.js'),c);return c;}
test('official ATP links require exact host, path identity, matching players, Challenger tournament and broadcast week',()=>{
 const a=load().MatchdayATPStreams,e=a.entry(raw);assert.equal(a.match(m,[e]).path,path);assert.equal(a.match({...m,title:'Andres Martin vs Radu Mihai Papoe'},[e]).path,path);
 for(const patch of [{title:'Martin vs Pope'},{title:'Martin vs Martin'},{start_date:'2026-12-24T08:00:00Z'},{details:{...m.details,tour:'ATP'}},{details:{...m.details,tournament_name:'ATP Challenger Yokohama'}},{type:'tennis_tournament_doubles'}])assert.equal(a.match({...m,...patch},[e]),null);
 for(const p of ['https://evil.example'+path,'https://www.atptour.com.evil.example'+path,path.replace('/2026/3019/all','/2025/3019/all'),path.replace('/2026/3019/all','/2026/3000/all'),'//evil.example'])assert.equal(a.path(p),null);
 const second=a.entry({path:path.replace('ms019','ms020'),week:raw.week});assert.equal(a.match(m,[e,second]),null);
});
test('ATP calendar ranges validate dates including month/year boundaries',()=>{
 const a=load().MatchdayATPStreams;assert.equal(a.week('22-29 Nov, 2026').from,'2026-11-22');assert.equal(a.week('30 Nov–6 Dec 2026').to,'2026-12-06');assert.equal(a.week('29 Dec-4 Jan 2027').from,'2026-12-29');for(const w of ['31-32 Nov 2026','1-29 Nov 2026','29-22 Nov 2026','not a week'])assert.equal(a.week(w),null);
});
test('public ATP DOM links are learned with their local date range; account fields and unrelated links stay out',()=>{
 const a=load().MatchdayATPStreams,dom=new JSDOM(`<header>PRIVATE ACCOUNT TEXT</header><main class="atp_challenger-results"><div><span>22-29 Nov 2026</span><div class="events-list"><a class="event-link" href="${path}">Martin vs Papoe</a><a href="https://elsewhere.example">ad</a></div></div></main>`);
 const rows=a.collect(dom.window.document);assert.equal(rows.length,1);assert.equal(rows[0].path,path);assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|elsewhere/);dom.window.close();
});
test('learned ATP entries persist across restarts and respect the user’s four preferred providers',async()=>{
 const c=load(),store={},options={now:()=>Date.parse('2026-11-24T10:00:00Z'),storage:{get:async()=>store,set:async v=>Object.assign(store,v)}};
 const next={...raw,path:path.replace('ms019-hersonissos-4-andres-martin-vs-radu-mihai-papoe','ms020-hersonissos-4-gabriel-ghetu-vs-ioannis-kountourakis')};await c.MatchdayATPStreams.create(options).remember([next]);
 const g={sport:'tennis',league:'ATP Challenger',title:'Ghetu vs Kountourakis',start:m.start_date};await c.MatchdayATPStreams.create(options).enrich([{milestone:{...m,title:g.title,start_date:g.start},game:g}]);
 assert.equal(g.atpBroadcast.path,next.path);
 // Keep fixture timing deterministic, independent of when the suite runs.
 const saved=c.MatchdayATPStreams.entry(next);assert.equal(c.MatchdayATPStreams.match({...m,title:g.title},[saved]).path,next.path);assert.equal(store.matchdayATPListings.length,1);
 const game={...g,start:m.start_date,atpBroadcast:{source:'ATP Challenger TV',path:next.path,start:m.start_date}};assert.equal(c.MatchdayStreams.link(game).label,'ATP TV');assert.match(c.MatchdayStreams.link({...game,atpBroadcast:undefined}).title,/not been verified/);assert.equal(c.MatchdayStreams.link({...game,league:'WTA'}).label,'Google');
 const start=new Date().toISOString();game.start=start;game.atpBroadcast.start=start;
 for(const [field,value,label] of [['liveTvBroadcast',{source:'LiveTV',path:'/enx/eventinfo/123_match/',start},'LiveTV'],['timBroadcast',{source:'Tim Streams',slug:'match',start},'Tim Streams'],['polyBroadcast',{source:'Polymarket US',slug:'match',league:'atp',start},'Polymarket'],['kalshiBroadcast',{source:'Kalshi',start},'Kalshi']]){game[field]=value;game.url='https://kalshi.com/markets/test/test/test';assert.equal(c.MatchdayStreams.link(game).label,label);}
});
