import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/streams.js',import.meta.url),'utf8');
const load=()=>{const c=vm.createContext({URLSearchParams,AbortSignal});vm.runInContext(source,c);return c.MatchdayStreams;};
const time=Date.parse('2026-11-23T18:15:00Z');
const m={title:'Tractor Tabriz vs Al Wasl',start_date:'2026-11-23T16:00:00Z',details:{league:'AFC Champions League'}};
const entry={id:'JH6aqUX3ItI',title:'🔴 LIVE | Tractor FC 🇮🇷 vs Al Wasl 🇦🇪 | AFC Champions League Elite™ 2026/27',updated:'2026-11-23T18:07:26Z',published:'2026-11-12T10:53:28Z'};
const xml=e=>`<feed><entry><yt:channelId>UCnj0TjaM0wyxkAWW_nz8_1g</yt:channelId><yt:videoId>${e.id}</yt:videoId><title>${e.title}</title><updated>${e.updated}</updated><published>${e.published}</published></entry></feed>`;
test('official broadcast matches both teams, competition and date; rejects highlights, ambiguous and old listings',()=>{
 const s=load(),entries=s.parse(xml(entry));assert.equal(s.match(m,entries,time).id,entry.id);assert.equal(s.match(m,s.parse(xml({...entry,title:entry.title.replace('🔴 ','')})),time).id,entry.id);
 for(const changed of [{title:entry.title.replace('Al Wasl','Al Ain')},{title:entry.title.replace('LIVE','Highlights')},{title:entry.title.replace('Elite','Two')},{updated:'2026-11-16T18:07:26Z'},{published:'invalid'}])assert.equal(s.match(m,s.parse(xml({...entry,...changed})),time),null);
 assert.equal(s.match(m,[entry,entry],time),null);assert.equal(s.match(m,[entry],time+3*86400000),null);
 assert.equal(s.parse(xml(entry).replace('UCnj0TjaM0wyxkAWW_nz8_1g','spoof-channel')).length,0);
 assert.equal(s.parse(xml({...entry,id:'bad?next=evil'})).length,0);
 assert.equal(s.match({...m,details:{league:'EPL'}},[entry],time),null);
});
test('official feed uses no credentials and caches success/failure across service-worker restarts',async()=>{
 const s=load(),stored={};let now=time,calls=0,fail=false;
 const options={now:()=>now,storage:{get:async()=>stored,set:async v=>Object.assign(stored,v)},fetch:async(url,opt)=>{calls++;assert.equal(url,'https://www.youtube.com/feeds/videos.xml?channel_id=UCnj0TjaM0wyxkAWW_nz8_1g');assert.equal(opt.credentials,'omit');assert.equal(opt.cache,'no-store');return {ok:!fail,text:async()=>xml(entry)};}};
 const run=async worker=>{const game={};await worker.enrich([{milestone:m,game}]);return game;};
 assert.equal((await run(s.create(options))).broadcast.id,entry.id);assert.equal(calls,1);
 assert.equal((await run(s.create(options))).broadcast.id,entry.id);assert.equal(calls,1);
 now+=11*60000;fail=true;assert.equal((await run(s.create(options))).broadcast,undefined);assert.equal(calls,2);
 assert.equal((await run(s.create(options))).broadcast,undefined);assert.equal(calls,2);
});

test('broadcast feed honors a long Retry-After cooldown across restarts',async()=>{
 const s=load(),stored={};let now=time,calls=0;
 const options={now:()=>now,storage:{get:async()=>stored,set:async v=>Object.assign(stored,v)},fetch:async()=>{calls++;return {ok:false,status:429,headers:{get:()=> '3600'}};}};
 const run=async()=>s.create(options).enrich([{milestone:m,game:{}}]);
 await run();assert.equal(calls,1);now+=11*60000;await run();assert.equal(calls,1);now+=50*60000;await run();assert.equal(calls,2);
});
test('Kalshi stream availability requires explicit matched API evidence and takes precedence over external sites',()=>{
 const c=vm.createContext({URLSearchParams});vm.runInContext(readFileSync(new URL('../src/streams.js',import.meta.url),'utf8'),c);const a=c.MatchdayStreams;
 const m={id:'match',start_date:new Date().toISOString()},url='https://kalshi.com/markets/kxbrasileirogame/kxbrasileirogame/kxbrasileirogame-26nov23intvit';
 const g={id:m.id,start:m.start_date,title:'Internacional vs Vitoria',url,live:true,liveTvBroadcast:{source:'LiveTV',path:'/enx/eventinfo/655394559_inter_rs_vitoria_ba/',start:m.start_date}};
 for(const details of [{},{stream:{available:false}},{stream:{available:'true'}},{stream:{event_id:28000}}])assert.equal(a.kalshi(m,{milestone_id:m.id,details}),null);
 assert.equal(a.kalshi(m,{milestone_id:'other',details:{stream:{available:true}}}),null);
 g.kalshiBroadcast=a.kalshi(m,{milestone_id:m.id,details:{stream:{available:true,event_id:28000}}});assert.equal(a.link(g).label,'Kalshi');assert.equal(a.link(g).url,url);
 assert.equal(a.link({...g,url:'https://kalshi.com.evil.example/markets/test/test/test'}).label,'LiveTV');
 assert.equal(a.link({...g,kalshiBroadcast:undefined}).label,'LiveTV');
});
test('provider priority is Kalshi, Polymarket, Tim Streams, LiveTV, YouTube, then Google',()=>{
 const c=vm.createContext({URLSearchParams});vm.runInContext(source,c);const a=c.MatchdayStreams,start=new Date().toISOString();
 const g={title:'Home vs Away',sport:'soccer',league:'EPL',live:true,start,url:'https://kalshi.com/markets/test/test/test',kalshiBroadcast:{source:'Kalshi',start},polyBroadcast:{source:'Polymarket US',slug:'match',league:'epl',start},timBroadcast:{source:'Tim Streams',slug:'match',start},liveTvBroadcast:{source:'LiveTV',path:'/enx/eventinfo/123_home_away/',start},broadcast:{source:'The AFC Hub',id:'JH6aqUX3ItI',start}};
 for(const [label,field] of [['Kalshi','kalshiBroadcast'],['Polymarket','polyBroadcast'],['Tim Streams','timBroadcast'],['LiveTV','liveTvBroadcast'],['YouTube','broadcast']]){assert.equal(a.link(g).label,label);delete g[field];}
 assert.equal(a.link(g).label,'Google');
 g.live=false;g.league='NHL';g.liveTvBroadcast={source:'LiveTV',path:'/enx/eventinfo/123_home_away/',start};assert.equal(a.link(g).url,'https://tim-streams.com/streams');
 g.league='EPL';assert.equal(a.link(g).label,'LiveTV');
});
test('alternatives expose named matched streams and separate schedule links without changing the primary provider or trusting bad URLs',()=>{
 const c=vm.createContext({URL,URLSearchParams,AbortSignal});for(const name of ['watch-catalog.js','streams.js'])vm.runInContext(readFileSync(new URL('../src/'+name,import.meta.url),'utf8'),c);const s=c.MatchdayStreams,start=new Date().toISOString(),g={title:'Home vs Away',sport:'soccer',league:'EPL',live:true,start,url:'https://kalshi.com/markets/kxgame/kxgame/test',liveTvBroadcast:{source:'LiveTV',path:'/enx/eventinfo/123_game/',start},extraBroadcasts:[{provider:'daddy',url:'https://thedaddy.li/watch.php?id=164',start},{provider:'soda',url:'https://fantasticsoda.com/#/fizz/match/exact',start},{provider:'sportsbite',url:'https://evil.test/watch/game',start}]};
 assert.equal(s.link(g).label,'LiveTV');const options=s.alternatives(g);assert.deepEqual(Array.from(options.matched,m=>m.label),['LiveTV','DaddyLive','Fantastic Soda']);assert.ok(options.directories.some(d=>d.label==='SportsBite'&&d.url==='https://sportsbite.org/'));assert.ok(options.directories.some(d=>d.label==='StreamCorner'));assert.ok(!options.matched.some(m=>m.url.includes('evil.test')));assert.equal(s.link(g).label,'LiveTV');
});

test('NBA stream selection preserves Kalshi then Polymarket then Tim then LiveTV priority and named alternatives',()=>{
 const c=vm.createContext({URLSearchParams,AbortSignal});vm.runInContext(source,c);const a=c.MatchdayStreams,at=new Date().toISOString(),g={sport:'basketball',league:'NBA',title:'MEM Grizzlies at PHI 76ers',live:true,start:at,url:'https://kalshi.com/markets/kxnbagame/game/kxnbagame-test',kalshiBroadcast:{source:'Kalshi',start:at},polyBroadcast:{source:'Polymarket US',slug:'nba-mem-phi',league:'nba',start:at},timBroadcast:{source:'Tim Streams',slug:'memphis-grizzlies-v-philadelphia-76ers-401910069',start:at},liveTvBroadcast:{source:'LiveTV',path:'/enx/eventinfo/123_memphis_philadelphia/',start:at}};
 assert.equal(a.link(g).label,'Kalshi');delete g.kalshiBroadcast;assert.equal(a.link(g).label,'Polymarket');delete g.polyBroadcast;assert.equal(a.link(g).label,'Tim Streams');assert.deepEqual(Array.from(a.alternatives(g).matched,x=>x.label),['Tim Streams','LiveTV']);delete g.timBroadcast;assert.equal(a.link(g).label,'LiveTV');delete g.liveTvBroadcast;assert.equal(a.link({...g,live:false}).label,'Tim Streams');assert.match(a.link({...g,live:false}).title,/could not be verified/);
});
