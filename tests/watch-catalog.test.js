import {test} from'node:test';import assert from'node:assert/strict';import vm from'node:vm';import{readFileSync}from'node:fs';import{JSDOM}from'jsdom';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8'),fixture=n=>readFileSync(new URL('fixtures/'+n,import.meta.url),'utf8'),now=Date.parse('2026-11-24T18:00:00Z');
function setup(){const c=vm.createContext({URL,URLSearchParams,AbortSignal,atob,TextDecoder});for(const f of ['livetv.js','tim-streams.js','watch-catalog.js','watch-pages.js','streams.js'])vm.runInContext(read(f),c);return c;}
const g={id:'game',title:'Bodoe/Glimt vs LASK',league:'Champions League',sport:'soccer',start:'2026-11-24T17:45:00Z',live:true};
test('observed StreamEast rows preserve UTC kickoff, normalize NHL/soccer names and never promote invalid or college-basketball listings',()=>{
 const c=setup(),a=c.MatchdayWatchCatalog,at=Date.parse('2026-12-09T00:20:00Z'),html=fixture('streameast-schedule-20261208.html'),rows=a.streameast(html,at);
 assert.equal(rows.length,2);const hockey={sport:'hockey',league:'NHL',title:'Ottawa at Anaheim',start:'2026-12-09T00:00:00Z',live:true};
 assert.equal(a.find(hockey,rows,at).url,'https://streameastol.cx/watch/ottawa-senators-vs-anaheim-ducks-2026-12-09');
 assert.equal(a.find({...hockey,title:'Ottawa at Boston'},rows,at),null);
 assert.equal(a.find({...hockey,start:'2026-12-10T00:00:00Z'},rows,at),null);
 assert.equal(a.find({sport:'soccer',league:'Champions League',title:'Lens vs Bodoe/Glimt',start:'2026-12-09T20:00:00Z'},rows,at).label,'StreamEast');
 const dom=new JSDOM(html+'<iframe src="https://private.invalid/secret-token"></iframe><div>PRIVATE CHAT</div>');
 assert.equal(c.MatchdayWatchPages.collect(dom.window.document,'https://streameastol.cx/',at).length,2);dom.window.close();
 assert.equal(a.streameast(html.replace('data-c="nhl"','data-c="ncaab"'),at).length,1);
 assert.equal(a.streameast(html.replace('1796774400','1796774401'),at).length,1);
 assert.equal(a.streameast(html.replace('2026-12-09T00:00:00+00:00','2026-12-09T00:00:00'),at).length,1);
 for(const url of ['https://streameastol.cx/','https://streameastol.cx/watch/game-2026-12-09?token=secret','https://streameastol.cx/player/game','https://streameastol.cx.evil.test/watch/game-2026-12-09'])assert.equal(a.safeURL(url,'streameast'),null);
 assert.doesNotMatch(JSON.stringify(rows),/secret-token|PRIVATE|iframe/);
});
test('StreamEast automatic catalogue uses existing cache/cooldown persistence and remains an alternative below established providers',async()=>{
 const c=setup(),a=c.MatchdayWatchCatalog,store={},at=Date.parse('2026-12-09T00:20:00Z'),storage={get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},calls=[];
 const game={sport:'hockey',league:'NHL',title:'Ottawa at Anaheim',start:'2026-12-09T00:00:00Z',live:true};
 const request=async(url,opt)=>{calls.push({url,opt});return url==='https://streameastol.cx/'?{ok:true,text:async()=>fixture('streameast-schedule-20261208.html')}:{ok:false,status:503};};
 const active=[{game:{...game}}];await a.create({fetch:request,storage,now:()=>at}).enrich(active);
 assert.equal(active[0].game.extraBroadcast.label,'StreamEast');assert.equal(calls.length,3);assert.ok(calls.every(c=>c.opt.credentials==='omit'&&c.opt.redirect==='error'));
 await a.create({fetch:async()=>assert.fail('fresh catalogues survive restart'),storage,now:()=>at+60000}).enrich(active);
 const currentStart=new Date().toISOString(),alternatives=c.MatchdayStreams.alternatives({...active[0].game,start:currentStart,extraBroadcasts:active[0].game.extraBroadcasts.map(e=>({...e,start:currentStart}))});
 assert.ok(alternatives.matched.some(e=>e.label==='StreamEast'));assert.ok(c.MatchdayStreams.alternatives(game).directories.some(e=>e.label==='StreamEast'));
 const denied=a.create({fetch:async()=>({ok:false,status:429,headers:{get:()=> '3600'}}),storage,now:()=>at+31*60000});await denied.enrich(active);
 assert.ok(store.matchdayWatchCatalog.feeds.streameast.blockedUntil>at+31*60000);
 await a.create({fetch:async()=>assert.fail('cooldown survives restart'),storage,now:()=>at+32*60000}).enrich(active);
});
test('recorded DaddyLive and Streamic schedules match Bodo variants, reject basketball and retain only public listing metadata',()=>{
 const a=setup().MatchdayWatchCatalog,d=a.daddy(fixture('daddy-schedule-20261124.html'),now),raw=JSON.parse(fixture('streamic-metadata-20261124.json'));raw[0]._embeds=[{embed:'https://private.invalid/secret-token/video.m3u8'}];
 const s=a.streamic(raw,now);assert.ok(d.length>2);assert.equal(a.find(g,d,now).url,'https://thedaddy.li/watch.php?id=163');assert.equal(a.find(g,s,now).url,'https://streamic.st/#pItlFEBk');assert.doesNotMatch(JSON.stringify(s),/secret-token|m3u8|embeds/);
 assert.equal(a.streamic([{id:'nba',title:'First vs Second',category:'koszykowka',startTime:now/1000}],now).length,0);
 const hockey={title:'Vegas at Edmonton',league:'NHL',sport:'hockey',start:'2026-11-25T01:00:00Z',live:false};assert.equal(a.find(hockey,s,now).url,'https://streamic.st/#4OOIa7v2');assert.equal(a.find(hockey,d,now),null,'yesterday’s NHL channel schedule cannot stand in for tonight');
});
test('extra listings require both teams, sport, compatible league, unique kickoff and current observations',()=>{
 const a=setup().MatchdayWatchCatalog,e=a.entry({title:'Bodo/Glimt vs LASK Linz',sport:'soccer',start:Date.parse(g.start),url:'https://fantasticsoda.com/#/fizz/match/verified'},'soda',now);
 assert.ok(a.matches(g,e,now));for(const patch of [{title:'Bodo/Glimt Women vs LASK'},{sport:'hockey'},{start:'2026-11-24T20:45:00Z'},{league:'Spanish Liga F'}])assert.equal(a.matches({...g,...patch},e,now),false);
 assert.equal(a.matches(g,{...e,league:'AFC Champions League'},now),false);assert.equal(a.matches(g,{...e,seenAt:now-6*3600000-1},now),false);
 assert.equal(a.find(g,[e,{...e,start:e.start+10*60000,url:'https://fantasticsoda.com/#/fizz/match/other'}],now),null);
 assert.equal(a.find(g,[e,{...e}],now).url,e.url);
 const nfl={title:'GB Packers at LAR Rams',sport:'nfl',league:'NFL',start:'2026-11-25T01:00:00Z'};const n=a.entry({title:'Los Angeles Rams vs Green Bay Packers',sport:'americanfootball',start:Date.parse(nfl.start),url:'https://fantasticsoda.com/#/fizz/match/nfl'},'soda',now);assert.ok(a.matches(nfl,n,now));
});
test('strict provider URLs exclude embeds, arbitrary origins, credentials and tokens; unverified games get an explicit Soda schedule intent',()=>{
 const c=setup(),a=c.MatchdayWatchCatalog;
 for(const url of ['https://evil.test/#/fizz/match/test','https://fantasticsoda.com.evil.test/#/fizz/match/test','https://fantasticsoda.com/api/secret','#/fizz/all','https://fantasticsoda.com/?token=secret#/fizz/match/test'])assert.equal(a.safeURL(url,'soda'),null,url);
 assert.equal(a.safeURL('https://thedaddy.li/stream/stream-164.php','daddy'),null);assert.equal(a.safeURL('https://thedaddy.li/watch.php?id=164','daddy'),'https://thedaddy.li/watch.php?id=164');
 const url=a.intent(g),intent=a.readIntent(url);assert.equal(intent.title,g.title);assert.equal(a.readIntent('https://elsewhere.test/?matchday={}'),null);
 const link=c.MatchdayStreams.link({...g,start:new Date().toISOString()});assert.equal(link.label,'Fantastic Soda');assert.match(link.title,/otherwise the schedule stays open/);assert.equal(new URL(link.url).hostname,'fantasticsoda.com');
});
test('learned Soda cards and public SportsEvent metadata are bounded to the source and never collect chat or player URLs',()=>{
 const c=setup(),a=c.MatchdayWatchPages;const dom=new JSDOM(`<div id="matches-list"><div class="fizz-card" data-match-id="fz261124-bod-glimt-v-lask" title="Bodø/Glimt vs LASK"><div class="fizz-thumb-fallback"><span>⚽</span></div><span class="match-time">Nov 24, 2026, 12:45 PM</span></div><div class="fizz-card" data-match-id="nba" title="NBA First vs Second"><div class="fizz-thumb-fallback"><span>🏀</span></div><span class="match-time">Nov 24, 2026, 12:45 PM</span></div></div><div class="chat">PRIVATE CHAT MUST NOT BE SAVED</div><iframe src="https://player.invalid/secret-token"></iframe>`);
 const rows=a.collect(dom.window.document,'https://fantasticsoda.com/#/fizz/all',new Date(2026,10,24,13).getTime());assert.equal(rows.length,1);assert.equal(rows[0].teams[0],'Bodø/Glimt');assert.equal(rows[0].start,new Date(2026,10,24,12,45).getTime());assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|secret-token|iframe/);
 assert.equal(a.collect(dom.window.document,'https://other.test/',now).length,0);dom.window.close();
 const event={'@type':'SportsEvent',sport:'soccer',startDate:g.start,competitor:[{name:'Bodo/Glimt'},{name:'LASK'}],url:'https://sportontv.stream/match/123'};
 const generic=new JSDOM(`<script type="application/ld+json">${JSON.stringify(event)}</script><script type="application/ld+json">{"@graph":{}}</script>`);assert.equal(a.collect(generic.window.document,'https://sportontv.stream/',now).length,1);generic.window.close();
});
test('SportsBite upcoming card uses the visible clock and relative countdown; live-only cards with no kickoff are not fabricated',()=>{
 const c=setup(),clockNow=new Date(2026,10,24,14,0).getTime(),html=`<a class="sb-match-card" href="/watch/arsenal-vs-dortmund"><span class="sb-card-chip--tournament">UCL</span><span>3:00 PM</span><div title="Arsenal vs Dortmund"></div><span>Starts in 1h 0m · 2 servers</span></a><a class="sb-match-card" href="/watch/bodo-vs-lask"><span class="sb-card-chip--tournament">UCL</span><div title="Bodo/Glimt vs LASK"></div><span>Live now · 2 servers</span></a>`,dom=new JSDOM(html);
 const rows=c.MatchdayWatchPages.collect(dom.window.document,'https://sportsbite.org/',clockNow);assert.equal(rows.length,1);assert.equal(rows[0].start,new Date(2026,10,24,15).getTime());dom.window.close();
});
test('automatic sources cache, omit credentials, decode Unicode and persist cooldowns; learned records cannot retain tokens or be replaced by older duplicates',async()=>{
 const c=setup(),a=c.MatchdayWatchCatalog,store={},calls=[];let time=now;
 const storage={get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))};const raw=[{id:'unicode',title:'Bodø/Glimt - LASK',category:'pilkanozna',startTime:Date.parse(g.start)/1000,_embeds:[{embed:'secret-token'}]}];
 const request=async(url,opt)=>{calls.push({url,opt});return {ok:true,text:async()=>url.includes('streamic')?Buffer.from(JSON.stringify(raw)).toString('base64'):fixture('daddy-schedule-20261124.html')};};
 let engine=a.create({fetch:request,storage,now:()=>time}),games=[{game:{...g}}];await engine.enrich(games);assert.ok(games[0].game.extraBroadcast);assert.equal(calls.length,3);assert.ok(calls.every(c=>c.opt.credentials==='omit'&&c.opt.redirect==='error'));assert.doesNotMatch(JSON.stringify(store),/secret-token|embeds/);
 assert.equal(store.matchdayWatchCatalog.feeds.streamic.entries[0].teams[0],'Bodø/Glimt');await engine.enrich(games);assert.equal(calls.length,3);
 const learned={title:g.title,sport:g.sport,start:Date.parse(g.start),url:'https://fantasticsoda.com/#/fizz/match/learned'};await engine.remember('soda',[learned]);const previous=store.matchdayWatchCatalog.learned[0].seenAt;time+=60000;await engine.remember('soda',[learned]);assert.ok(store.matchdayWatchCatalog.learned[0].seenAt>previous);await engine.enrich(games);assert.equal(games[0].game.extraBroadcast.label,'Fantastic Soda');
 time+=6*60000;let denied=0;engine=a.create({fetch:async()=>{denied++;return {ok:false,status:429,headers:{get:()=> '3600'}};},storage,now:()=>time});await engine.enrich(games);assert.equal(denied,2);await a.create({fetch:async()=>{throw Error('must not retry');},storage,now:()=>time}).enrich(games);assert.ok(store.matchdayWatchCatalog.feeds.daddy.blockedUntil>time);
});
test('opening a Soda fallback intent selects the verified public match route and reports metadata without touching another game',async()=>{
 const c=setup(),localNow=new Date(2026,10,24,13).getTime(),start=new Date(2026,10,24,12,45).toISOString(),messages=[],destinations=[];
 const dom=new JSDOM('<div id="matches-list"><div class="fizz-card" data-match-id="fz261124-bod-glimt-v-lask" title="Bodø/Glimt vs LASK"><div class="fizz-thumb-fallback"><span>⚽</span></div><span class="match-time">Nov 24, 2026, 12:45 PM</span></div></div>');
 c.Date=class extends Date{static now(){return localNow;}};c.document=dom.window.document;c.window={addEventListener(){}};c.location={href:c.MatchdayWatchCatalog.intent({...g,start}),hash:'#/fizz/all',replace:url=>destinations.push(url)};c.chrome={runtime:{sendMessage:async m=>{messages.push(m);return {ok:true};}}};c.MutationObserver=dom.window.MutationObserver;c.setTimeout=setTimeout;c.clearTimeout=clearTimeout;
 vm.runInContext(read('watch-pages.js'),c);assert.deepEqual(destinations,['https://fantasticsoda.com/#/fizz/match/fz261124-bod-glimt-v-lask']);assert.equal(messages[0].type,'matchday:watch-listings');assert.equal(messages[0].entries.length,1);dom.window.close();
});
test('new matched providers retain existing watch priority and cannot turn an arbitrary URL into a game link',()=>{
 const c=setup(),start=new Date().toISOString(),base={...g,start,url:'https://kalshi.com/markets/kxclgame/kxclgame/kxclgame-test',extraBroadcast:{provider:'soda',start,url:'https://fantasticsoda.com/#/fizz/match/direct'}};
 assert.equal(c.MatchdayStreams.link(base).url,base.extraBroadcast.url);
 const tv={...base,liveTvBroadcast:{source:'LiveTV',start,path:'/enx/eventinfo/123_match/'}};assert.equal(c.MatchdayStreams.link(tv).label,'LiveTV');
 const tim={...tv,timBroadcast:{source:'Tim Streams',start,slug:'match'}};assert.equal(c.MatchdayStreams.link(tim).label,'Tim Streams');
 const poly={...tim,polyBroadcast:{source:'Polymarket US',start,slug:'match',league:'soccer'}};assert.equal(c.MatchdayStreams.link(poly).label,'Polymarket');
 assert.equal(c.MatchdayStreams.link({...poly,kalshiBroadcast:{source:'Kalshi',start}}).label,'Kalshi');
 const invalid=c.MatchdayStreams.link({...base,extraBroadcast:{provider:'soda',start,url:'https://evil.test/'}});assert.equal(new URL(invalid.url).hostname,'fantasticsoda.com');assert.ok(c.MatchdayWatchCatalog.readIntent(invalid.url));
});
test('all uniquely matched extra providers remain available even when a higher-priority LiveTV stream exists',async()=>{
 const c=setup(),a=c.MatchdayWatchCatalog,entries=['soda','daddy'].map(provider=>a.entry({title:g.title,sport:'soccer',start:Date.parse(g.start),url:provider==='soda'?'https://fantasticsoda.com/#/fizz/match/confirmed':'https://thedaddy.li/watch.php?id=164'},provider,now));assert.equal(a.findAll(g,entries,now).length,2);
 const store={};const engine=a.create({fetch:async()=>({ok:false,status:503,headers:{get:()=>null}}),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},now:()=>now});for(const e of entries)await engine.remember(e.provider,[{title:g.title,sport:'soccer',start:Date.parse(g.start),url:e.url}]);const active=[{game:{...g,liveTvBroadcast:{source:'LiveTV',path:'/enx/eventinfo/123_game/',start:g.start}}}];await engine.enrich(active);assert.equal(active[0].game.extraBroadcasts.length,2);assert.equal(active[0].game.extraBroadcast.provider,'soda');
});

test('NBA fallback catalogs normalize franchise names, reject other leagues and retain direct alternatives',()=>{
 const c=setup(),a=c.MatchdayWatchCatalog,g={sport:'basketball',league:'NBA',title:'MEM Grizzlies at PHI 76ers',start:new Date(now).toISOString(),live:true};
 const e=a.entry({sport:'basketball',league:'NBA',teams:['Memphis Grizzlies','Philadelphia 76ers'],start:now,url:'https://fantasticsoda.com/#/fizz/match/nba-mem-phi'},'soda',now);assert.ok(e);assert.equal(a.matches(g,e,now),true);assert.equal(a.matches({...g,title:'Memphis Grizzlies at Phoenix Suns'},e,now),false);assert.equal(a.matches(g,{...e,league:'WNBA'},now),false);assert.equal(a.matches({...g,start:new Date(now+3600000).toISOString()},e,now),false);assert.equal(a.findAll(g,[e],now).length,1);assert.equal(a.readIntent(a.intent(g)).sport,'basketball');
 assert.equal(a.entry({...e,sport:'basketball',teams:['First','Second']},'soda',now),null);
});
