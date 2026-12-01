import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const read=n=>fs.readFileSync(new URL('../extension/'+n,import.meta.url),'utf8'),fixture=n=>fs.readFileSync(new URL('fixtures/tennis-'+n+'.html',import.meta.url),'utf8');
const m={id:'noguchi-jones',type:'tennis_tournament_singles',title:'Noguchi vs Jones',start_date:'2026-11-24T05:45:00Z',details:{gender:'men',tour:'ATP Challenger',tournament_name:'ATP Challenger Yokohama'}};
const index='<a href="/match-detail/?id=3385228">Noguchi R. - Jones M.</a>';
function setup(){const c=vm.createContext({URLSearchParams,AbortSignal,Intl});for(const f of ['tennis-context.js','context.js'])vm.runInContext(read(f),c);return c;}
test('one unavailable verified player profile preserves the other player instead of failing the whole comparison',async()=>{
 const a=setup().MatchdayTennisContext,resource=async(provider,id,url,{parse})=>{
   if(url.includes('/player/jones-'))throw Error('Player feed unavailable');
   const body=url.includes('/player/noguchi-')?fixture('noguchi'):url.includes('/match-detail/')?fixture('match'):index;
   return {data:parse(body),url,at:Date.parse('2026-11-24T08:00Z')};
 };
 const r=await a.compare(m,{resource,now:()=>Date.parse('2026-11-24T08:00Z')});assert.equal(r.partial,true);assert.ok(r.teams[0].recent.length);assert.equal(r.teams[1].played,null);assert.equal(r.sources.length,1);
});
test('recorded Challenger match and profiles yield accurate player-side scores, rank, surface and historical interruptions',()=>{
 const a=setup().MatchdayTennisContext,p=a.matchPage(fixture('match'),m);assert.equal(p.surface,'hard');assert.equal(a.matchPage(fixture('match'),{...m,title:'Rio Noguchi vs Maximus Jones'}).players[0].name,'Noguchi Rio');assert.equal(p.players[0].path,'/player/noguchi-08bde/');
 const n=a.profile(fixture('noguchi'),p.players[0].path,2026,'men'),j=a.profile(fixture('jones'),p.players[1].path,2026,'men');
 assert.equal(n.rank,208);assert.equal(n.rows[0].result,'L');assert.equal(n.rows[0].score,'4–6 6–2 5–7');assert.equal(n.rows[1].result,'W');assert.equal(n.rows[1].score,'6–2 3–6 6–2');assert.equal(n.rows[0].date,'2026-11-19');assert.equal(n.rows[0].surface,'indoors');
 assert.ok(n.rows.length>50);assert.equal(j.interruptions[1].reason,'retired');assert.equal(j.interruptions[0].date,'2026-07-14');assert.equal(n.interruptions[0].reason,'walkover');assert.ok(n.rows.every(g=>!g.score.includes('ret')));
});
test('tennis identities reject wrong gender/tournament, surname prefixes, doubles, and ambiguous indexed matches',async()=>{
 const a=setup().MatchdayTennisContext;
 for(const patch of [{title:'Nog vs Jones'},{title:'Noguchi vs Smith'},{details:{...m.details,gender:'women'}},{details:{...m.details,tournament_name:'ATP Challenger Kobe'}}])assert.throws(()=>a.matchPage(fixture('match'),{...m,...patch}),/identity|ambiguous|coverage/);
 assert.throws(()=>a.profile(fixture('noguchi'),'/player/noguchi-08bde/',2026,'women'),/profile/);
 await assert.rejects(a.compare({...m,type:'tennis_tournament_doubles'},{resource:()=>{throw Error('no request');},now:Date.now}),/Doubles/);
});
test('keyless tennis Compare caches public data, excludes the match day, and does not claim old interruptions mean current injuries',async()=>{
 const c=setup(),store={};let calls=0;const engine=c.MatchdayContext.create({now:()=>Date.parse('2026-11-24T08:00:00Z'),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},fetch:async(url,opt)=>{calls++;assert.equal(opt.credentials,'omit');assert.equal(new URL(url).origin,'https://www.tennisexplorer.com');assert.deepEqual(Object.keys(opt.headers),[]);const path=new URL(url).pathname;return {ok:true,headers:{get:()=>null},text:async()=>path==='/matches/'?index:path==='/match-detail/'?fixture('match'):fixture(path.includes('noguchi')?'noguchi':'jones')};}});
 const r=await engine.compare({...m,title:'Rio Noguchi vs Maximus Jones'},'tennis');assert.equal(r.ok,true);assert.equal(r.kind,'tennis');assert.equal(r.teams[0].name,'Noguchi Rio');assert.ok(r.teams[0].played>50);assert.match(r.teams[0].record,/\d+–\d+/);assert.equal(r.teams[0].recent.length,5);assert.match(r.injuryNotice,/not proof of a current injury/);assert.ok(r.teams.every(t=>t.recent.every(g=>g.date<'2026-11-24')));assert.equal(calls,4);await engine.compare({...m,title:'Rio Noguchi vs Maximus Jones'},'tennis');assert.equal(calls,4);
});
test('empty or malformed history stays unavailable rather than inventing results',()=>{
 const a=setup().MatchdayTennisContext;assert.equal(a.index('<a href="https://evil.example/">A - B</a>').length,0);assert.throws(()=>a.profile(fixture('noguchi').replace('matches-2026-1-data','other-data'),'/player/noguchi-08bde/',2026,'men'),/season history/);
});
test('daily match rows discover full-name fixtures through strict initials and paired row identifiers',()=>{
 const a=setup().MatchdayTennisContext;
 const html='<tr id="r171"><td class="t-name"><a href="/player/martin/">Martin A.</a></td><td><a href="/match-detail/?id=1234">info</a></td></tr><tr id="r171b"><td class="t-name"><a href="/player/papoe/">Papoe R.</a></td></tr>';
 const rows=a.index(html);assert.equal(rows.length,1);assert.equal(rows[0].names[0],'Martin A.');assert.equal(a.index(html.replace('r171b','r172b')).length,0);
});
test('multiple eligible match pages and conflicting initials never choose an arbitrary player profile',async()=>{
 const a=setup().MatchdayTennisContext;
 const resource=async(_provider,_id,url,{parse})=>({data:parse(url.endsWith('/matches/')?index+index.replace('3385228','3385229'):fixture('match'))});
 await assert.rejects(a.compare(m,{resource,now:()=>Date.parse('2026-11-24T08:00:00Z')}),/matched safely/);
 await assert.rejects(a.compare({...m,title:'Mio Noguchi vs Maximus Jones'},{resource,now:Date.now}),/Player history unavailable/);
});
test('current relative-date match pages resolve only against their fresh dated timezone header, including birth-year name suffixes',()=>{
 const a=setup().MatchdayTennisContext,html=fixture('willwerth'),match={id:'willwerth',type:'tennis_tournament_singles',title:'Benjamin Willwerth vs Mateus Alves',start_date:'2026-11-24T22:10:00Z',details:{gender:'men',tour:'ATP Challenger',tournament_name:'ATP Challenger San Salvador'}};
 const parsed=a.matchPage(html,match,Date.parse('2026-11-24T22:59:00Z'));assert.equal(parsed.players[0].name,'Willwerth Benjamin');assert.match(parsed.players[1].name,/Alves Mateus/);assert.equal(parsed.surface,'hard');
 assert.throws(()=>a.matchPage(html,match,Date.parse('2026-11-27T22:59:00Z')),/identity/);assert.throws(()=>a.matchPage(html.replace('class="timezone"','class="not-timezone"'),match,Date.parse('2026-11-24T22:59:00Z')),/identity/);
});
test('head-to-head requires both dated player logs to agree and excludes current-day and uncorroborated rows',async()=>{
 const a=setup().MatchdayTennisContext,names=['Alpha First','Beta Second'],paths=['/player/alpha/','/player/beta/'];
 const row=(key,date,result,opponentPath)=>({key,date,result,opponentPath,score:result==='W'?'6–3 6–4':'3–6 4–6',surface:'hard',opponent:'Other'}),rows=[[row('one','2026-11-20','W',paths[1]),row('today','2026-11-24','W',paths[1]),row('unconfirmed','2026-11-19','W',paths[1])],[row('one','2026-11-20','L',paths[0]),row('today','2026-11-24','L',paths[0])]];
 const resource=async(_p,_id,url)=>({data:url.endsWith('/matches/')?[{id:'101',names:['Alpha','Beta']}]:url.includes('match-detail')?{players:names.map((name,i)=>({name,path:paths[i]})),surface:'hard'}:{name:names[url.includes('/alpha/')?0:1],rank:100,rows:rows[url.includes('/alpha/')?0:1],interruptions:[]},at:Date.parse('2026-11-24T12:00Z'),url});
 const r=await a.compare({type:'tennis_tournament_singles',title:'Alpha vs Beta',start_date:'2026-11-24T12:00Z',details:{gender:'men'}},{resource,now:()=>Date.parse('2026-11-24T13:00Z')});assert.equal(r.headToHead.played,1);assert.deepEqual(Array.from(r.headToHead.wins),[1,0]);assert.equal(r.headToHead.through,'2026-11-20');
 rows[1][0].result='W';assert.equal((await a.compare({type:'tennis_tournament_singles',title:'Alpha vs Beta',start_date:'2026-11-24T12:00Z',details:{gender:'men'}},{resource,now:()=>Date.parse('2026-11-24T13:00Z')})).headToHead.played,0);
});
test('winner-market identities require two distinct full player names from the exact main event',()=>{
 const a=setup().MatchdayTennisContext,match={type:'tennis_tournament_singles',title:'Sema vs Koike',details:{main_game_event_ticker:'KXITFWMATCH-TEST',gender:'women'}},event={event_ticker:'KXITFWMATCH-TEST',markets:[{event_ticker:'KXITFWMATCH-TEST',ticker:'KXITFWMATCH-TEST-KOI',yes_sub_title:'Ena Koike'},{event_ticker:'KXITFWMATCH-TEST',ticker:'KXITFWMATCH-TEST-SEM',yes_sub_title:'Erika Sema'}]};
 assert.deepEqual(Array.from(a.withMarketPlayers(match,event).verifiedPlayerNames),['Erika Sema','Ena Koike']);
 for(const bad of [{...event,event_ticker:'OTHER'},{...event,markets:[event.markets[0]]},{...event,markets:event.markets.map(p=>({...p,event_ticker:'OTHER'}))},{...event,markets:event.markets.map(p=>({...p,yes_sub_title:'Erika Sema'}))}])assert.equal(a.withMarketPlayers(match,bad).verifiedPlayerNames,undefined);
 assert.equal(a.withMarketPlayers({...match,title:'Sema vs Koik'},event).verifiedPlayerNames,undefined);assert.equal(a.withMarketPlayers({...match,details:{...match.details,gender:null}},event).verifiedPlayerNames,undefined);
});
test('player directory accepts only exact full-name tokens, stated gender and safe unique profile paths',()=>{
 const a=setup().MatchdayTennisContext,link={type:'p',sex:'woman',url:'sema-dd9a4',name:'Sema, Erika (JPN)'},parse=links=>a.playerSearch(JSON.stringify({links}),'Erika Sema','women');
 assert.equal(parse([link]).length,1);assert.equal(parse([{...link,name:'Sema, Yurika (JPN)'}]).length,0);assert.equal(parse([{...link,sex:'man'}]).length,0);assert.equal(parse([{...link,url:'https://evil.example/player'}]).length,0);assert.equal(parse([link,link]).length,1);assert.equal(parse([link,{...link,url:'sema-other'}]).length,2);
});
test('history finds a still-live fixture on its original dated schedule after the source rolls to the next day',async()=>{
 const a=setup().MatchdayTennisContext,calls=[],resource=async(_provider,_id,url,{parse})=>{calls.push(url);const u=new URL(url),html=u.pathname==='/matches/'?(u.searchParams.get('day')==='24'?index:'<h1>No matching fixtures</h1>'):u.pathname==='/match-detail/'?fixture('match'):fixture(u.pathname.includes('noguchi')?'noguchi':'jones');return {data:parse(html),url,at:Date.parse('2026-11-25T01:00Z')};};
 const result=await a.compare(m,{resource,now:()=>Date.parse('2026-11-25T01:00Z')});assert.equal(result.teams[0].name,'Noguchi Rio');assert.ok(calls.some(url=>url.includes('year=2026&month=11&day=24')));assert.equal(result.teams.length,2);
});
test('verified full-name profiles provide history when a fixture is absent, without inventing its surface',async()=>{
 const a=setup().MatchdayTennisContext,calls=[],match={...m,verifiedPlayerNames:['Rio Noguchi','Maximus Jones']};
 const resource=async(_provider,_id,url,{parse})=>{calls.push(url);const u=new URL(url);let h;if(u.pathname==='/matches/')h='<h1>No fixtures</h1>';else if(u.pathname==='/res/ajax/search.php'){const first=u.searchParams.get('s')==='Rio Noguchi';h=JSON.stringify({links:[{type:'p',sex:'man',url:first?'noguchi-08bde':'jones-338f6',name:first?'Noguchi, Rio (JPN)':'Jones, Maximus (AUS)'}]});}else h=fixture(u.pathname.includes('noguchi')?'noguchi':'jones');return {data:parse(h),url,at:Date.parse('2026-11-24T08:00Z')};};
 // Use the actual recorded second player's profile path, never a guessed slug.
 const second=a.matchPage(fixture('match'),m).players[1].path;
 const realResource=async(provider,id,url,options)=>{if(url.includes('/res/ajax/search.php')&&url.includes('Maximus'))return {data:options.parse(JSON.stringify({links:[{type:'p',sex:'man',url:second.split('/')[2],name:'Jones, Maximus (AUS)'}]})),url,at:Date.parse('2026-11-24T08:00Z')};return resource(provider,id,url,options);};
 const result=await a.compare(match,{resource:realResource,now:()=>Date.parse('2026-11-24T08:00Z')});assert.ok(result.teams.every(t=>t.played>5));assert.equal(result.teams[0].surface,null);assert.equal(result.teams[0].surfaceRecord,null);assert.match(result.notice,/full Kalshi winner-market names/);assert.ok(calls.every(url=>new URL(url).origin==='https://www.tennisexplorer.com'));
});
test('profile fallback refuses same-name ambiguity instead of picking the first directory result',async()=>{
 const a=setup().MatchdayTennisContext;let profileReads=0;
 const resource=async(_p,_id,url,{parse})=>{if(url.includes('/player/'))profileReads++;return {data:parse(url.includes('/res/ajax/')?JSON.stringify({links:[{type:'p',sex:'man',url:'one',name:'Noguchi, Rio (JPN)'},{type:'p',sex:'man',url:'two',name:'Noguchi, Rio (JPN)'}]}):'<h1>No fixtures</h1>')};};
 await assert.rejects(a.compare({...m,verifiedPlayerNames:['Rio Noguchi','Maximus Jones']},{resource,now:()=>Date.parse('2026-11-24T08:00Z')}),/identity is ambiguous/);assert.equal(profileReads,0);
});
test('unverifiable fixture metadata can use verified full-name profiles without claiming the fixture surface',async()=>{
 const a=setup().MatchdayTennisContext,players=a.matchPage(fixture('match'),m).players;let rejectedFixture=false;
 const resource=async(_p,_id,url,{parse})=>{const u=new URL(url);let h;if(u.pathname==='/matches/')h=index;else if(u.pathname==='/match-detail/'){rejectedFixture=true;h='<h1>Fixture with no verifiable tournament</h1>';}else if(u.pathname==='/res/ajax/search.php'){const i=u.searchParams.get('s')==='Rio Noguchi'?0:1;h=JSON.stringify({links:[{type:'p',sex:'man',url:players[i].path.split('/')[2],name:players[i].name}]});}else h=fixture(u.pathname.includes('noguchi')?'noguchi':'jones');return {data:parse(h),url};};
 const result=await a.compare({...m,verifiedPlayerNames:['Rio Noguchi','Maximus Jones']},{resource,now:()=>Date.parse('2026-11-24T08:00Z')});assert.equal(rejectedFixture,true);assert.ok(result.teams.every(t=>t.played>5&&t.surface===null));assert.match(result.notice,/fixture details could not be matched/);
});
