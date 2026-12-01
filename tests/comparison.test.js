import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
function setup(){const c=vm.createContext({});for(const n of ['sports','context','soccer-events','hockey-model','comparison'])vm.runInContext(readFileSync(new URL(`../extension/${n}.js`,import.meta.url),'utf8'),c);return c;}
const now=Date.now(),start=new Date(now-3600000).toISOString(),m={title:'Away at Home',start_date:start,details:{league:'NHL'}};
test('every approved sport keeps current match facts when all history sources fail, without inventing records or zero averages',()=>{
 const a=setup().MatchdayComparison;
 for(const sport of ['soccer','hockey','nfl','ncaaf','tennis']){
   const game={sport,title:m.title,start,homeIndex:1,homeScore:sport==='tennis'?null:0,awayScore:sport==='tennis'?null:1,score:'0 – 1 sets',stage:'Live',live:true,receivedAt:now,url:'https://kalshi.com/markets/test'};
   const r=a.compose(m,game,{ok:false,message:'Provider unavailable'});assert.equal(r.ok,true);assert.equal(r.teams.length,2);assert.equal(r.partial,true);assert.equal(r.matchStage,'Live');
   assert.ok(r.teams[0].matchStats.length);assert.equal(r.teams[0].played,null);assert.equal(r.teams[0].record,null);assert.equal(r.teams[0].averageFor,undefined);
   if(sport!=='tennis')assert.equal(r.teams[1].matchStats.find(s=>s.name==='Score').value,'0');
 }
 const future=a.compose(m,{sport:'nfl',future:true,homeScore:0,awayScore:0,start,receivedAt:now});assert.equal(future.teams[0].matchStats.length,0);assert.equal(future.start,start);
});
test('partial sources merge useful stats by field and retain verified history for one team and zero values for the other',()=>{
 const a=setup().MatchdayComparison,game={sport:'hockey',title:m.title,start,homeIndex:1,homeScore:2,awayScore:1,receivedAt:now,url:'https://kalshi.com/test',hockeyLive:{ok:true,at:now,shots:{home:23,away:18},teamStats:[{category:'powerPlay',homeValue:'1/3',awayValue:'0/2'}]}};
 const result=a.compose(m,game,{ok:true,teams:[{name:'Away',played:5,record:'3–2',recent:[{for:2,against:1}]},{name:'Home',played:0,recent:[],matchStats:[{name:'Hits',value:'0'},{name:'Shots',value:'23'}]}],sources:[{name:'History',url:'https://example.com/history',fetchedAt:now}]},{ok:false,teams:[{matchStats:[{name:'Blocked shots',value:7}]},{matchStats:[{name:'Faceoff win %',value:'50%'}]}]});
 assert.equal(result.teams[0].record,'3–2');assert.equal(result.teams[1].historyAvailable,false);assert.equal(result.teams[1].matchStats.find(s=>s.name==='Hits').value,'0');assert.equal(result.teams[1].matchStats.filter(s=>s.name==='Shots on goal').length,1);assert.equal(result.teams[0].matchStats.find(s=>s.name==='Power play goals / chances').value,'0/2');assert.ok(result.teams[0].matchStats.some(s=>s.name==='Blocked shots'));
});
test('soccer cached live metrics and confirmed starters remain visible without season history; ambiguous history cannot join a wrong team',()=>{
 const c=setup(),a=c.MatchdayComparison,game={sport:'soccer',title:'Home vs Away',homeIndex:0,start,receivedAt:now,url:'https://kalshi.com/test',soccerStats:{ok:true,source:'ESPN',at:now,stats:{home:{onTarget:0,shots:3,possession:40},away:{onTarget:2,shots:5,possession:60}},lineups:{home:{players:[{id:'1',name:'Starter',starter:true}]}}}};
 const r=a.compose({...m,title:game.title},game,{ok:false});assert.equal(r.teams[0].matchStats.find(s=>s.name==='On target').value,'0');assert.equal(r.teams[0].lineup.starters[0].name,'Starter');assert.equal(r.teams[0].played,null);
 const rows=[{home:'Arsenal',away:'Other',homeScore:0,awayScore:1,date:'2026-11-01'}];const partial=c.MatchdayContext.resultsFor(['Missing','Arsenal'],rows,'Season',{partial:true});assert.equal(partial[0].played,0);assert.equal(partial[1].played,1);
 assert.throws(()=>c.MatchdayContext.resultsFor(['Missing','Arsenal'],rows),/coverage/);
});
test('validated native recent games survive unavailable full-season feeds and ignore future or missing-score rows',()=>{
 const a=setup().MatchdayComparison,r=a.compose({title:'Away at Home',start_date:'2026-11-26T10:00Z',details:{league:'KHL',away_last_games:[{date:'2026-11-25',points:2,opponent_points:1},{date:'2026-11-27',points:5,opponent_points:0},{date:'2026-11-24',points:null,opponent_points:1}]}},{sport:'hockey',homeIndex:1,start:'2026-11-26T10:00Z',url:'https://kalshi.com/test',receivedAt:now},{ok:false});
 assert.equal(r.teams[0].played,1);assert.equal(r.teams[0].averageFor,2);assert.equal(r.teams[1].historyAvailable,false);
});
