import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const context = vm.createContext({});
vm.runInContext(readFileSync(new URL('../src/sports.js', import.meta.url), 'utf8'), context);
const { normalize, sortGames, sportOf, scoringPace } = context.MatchdaySports;
const now = Date.parse('2026-11-23T02:00:00Z');
const milestone = (type = 'football_game', league = 'NFL', ticker = 'KXNFLGAME-26NOV22MIN') => ({ id: 'game', type, title: 'Away at Home', start_date: '2026-11-23T01:20:00Z', details: { league, main_game_event_ticker: ticker } });
const live = details => ({ details });

test('pace display contract keeps soccer and hockey in minutes per goal, independently of provider units', () => {
  for(const sport of ['soccer','hockey'])for(const [perMinute,expected] of [[.1,'~10.0'],[.25,'~4.0'],[2,'~0.5'],[0,'—'],[null,'—'],[NaN,'—'],[Infinity,'—'],[-1,'—']]){
    const display=context.MatchdaySports.paceDisplay(sport,{perMinute,unit:'pts'});
    assert.equal(display.label,'Min / goal');assert.equal(display.value,expected);
  }
  for(const sport of ['nfl','ncaaf']){
    const display=context.MatchdaySports.paceDisplay(sport,{perMinute:.7,unit:'goals'});
    assert.equal(display.label,'pts/min');assert.equal(display.value,'0.70');
  }
});

test('goal ranges are discrete remaining-goal scenarios, bounded by goals already scored and separate from football points',()=>{
 const range=context.MatchdaySports.totalRange;
 for(const sport of ['soccer','hockey']){
   const r=range(sport,1,3);assert.equal(r.lower,1);assert.equal(r.upper,5);assert.equal(r.level,.8);assert.equal(r.method,'poisson-remaining-1');
   const zero=range(sport,3,3);assert.equal(zero.lower,3);assert.equal(zero.upper,3);
   const near=range(sport,2,2.1),wide=range(sport,2,12);assert.ok(wide.upper-wide.lower>near.upper-near.lower);assert.ok(wide.lower>=2);
 }
 for(const [sport,total,projected] of [['nfl',7,28],['ncaaf',7,28],['soccer',2,1],['hockey',null,3],['soccer',1,Infinity]])assert.equal(range(sport,total,projected),null);
});

test('approved sports include optional NBA but not other basketball leagues', () => {
  assert.equal(sportOf(milestone()), 'nfl');
  assert.equal(sportOf(milestone('football_game', 'NCAAFB')), 'ncaaf');
  assert.equal(sportOf(milestone('soccer_tournament_multi_leg')), 'soccer');
  assert.equal(sportOf(milestone('hockey_match')), 'hockey');
  assert.equal(sportOf(milestone('basketball_game', 'NBA')), 'basketball');
  for(const league of ['WNBA','NCAAMB','EuroLeague']) assert.equal(sportOf(milestone('basketball_game',league)),null);
  assert.equal(sportOf(milestone('tennis_tournament_singles')), 'tennis');
  assert.equal(sportOf(milestone('tennis_tournament_doubles')), 'tennis');
  assert.equal(sportOf(milestone('table_tennis_match')), null);
});
test('uses live status over stale schedule status and does not keep finished games live', () => {
  const m = milestone(); m.details.status = 'inprogress';
  assert.equal(normalize(m, live({ status: 'closed', widget_status: 'finished' }), now), null);
  m.details.status = 'not_started';
  assert.equal(normalize(m, live({ status: 'inprogress' }), now).live, true);
  assert.equal(normalize(m, undefined, now).live, false);
});
test('football remaining time uses quarter plus clock, and overtime stays unranked', () => {
  const game = normalize(milestone(), live({ status: 'inprogress', quarter: 4, clock: '1:59', home_points: 28, away_points: 10 }), now);
  assert.equal(game.remaining, 119); assert.equal(game.score, '10 – 28'); assert.equal(game.homeIndex,1);
  assert.equal(normalize(milestone(), live({ status: 'inprogress', quarter: 2, clock: '1:59' }), now).remaining, 1919);
  assert.equal(normalize(milestone(), live({ status: 'inprogress', quarter: 5, clock: '4:00' }), now).remaining, null);
  assert.equal(normalize(milestone(), live({ status: 'inprogress', quarter: 4, clock: '24:99' }), now).remaining, null);
});
test('hockey uses three twenty-minute periods', () => {
  const m = milestone('hockey_match', 'NHL', 'KXNHLGAME-TEST');
  assert.equal(normalize(m, live({ status: 'live', period: 3, clock: '2:10' }), now).remaining, 130);
  assert.equal(normalize(m, live({ status: 'live', period: 1, clock: '2:10' }), now).remaining, 2530);
  assert.equal(normalize(m, live({ status: 'inprogress', period: 2, period_remaining_time: '5:52' }), now).remaining, 1552);
});
test('explicit pregame games remain upcoming past scheduled start until live, paused or final evidence arrives',()=>{
 for(const [type,league,ticker] of [['hockey_match','NHL','KXNHLGAME-PREGAME'],['football_game','NFL','KXNFLGAME-PREGAME'],['football_game','NCAAFB','KXNCAAFGAME-PREGAME'],['soccer_tournament_multi_leg','EPL','KXEPLGAME-PREGAME'],['tennis_tournament_singles','ATP','KXATPMATCH-PREGAME']]){
  const m={...milestone(type,league,ticker),start_date:new Date(now-180000).toISOString()};
  for(const status of ['scheduled','not_started','pregame']){const g=normalize(m,live({status,period:1,period_remaining_time:'20:00',home_points:0,away_points:0}),now);assert.equal(g.future,true,type);assert.equal(g.awaitingStart,true);assert.equal(g.live,false);assert.equal(g.remaining,null);assert.equal(scoringPace(g,null,now),null);}
  const started=normalize(m,live({status:'inprogress',widget_status:'scheduled'}),now);assert.equal(started.live,true);assert.equal(started.future,false);assert.equal(started.awaitingStart,false);
  const paused=normalize(m,live({status:'scheduled',widget_status:'postponed'}),now);assert.equal(paused.paused,true);assert.equal(paused.future,false);assert.equal(paused.awaitingStart,false);
  assert.equal(normalize(m,live({status:'scheduled',widget_status:'finished'}),now),null);
  m.details.status='scheduled';assert.equal(normalize(m,undefined,now).future,false,'stale schedule metadata alone cannot assert pregame or live status');
 }
});
test('soccer handles normal time, stoppage time, halftime and extra time', () => {
  const m = milestone('soccer_tournament_multi_leg', 'MLS', 'KXMLSGAME-TEST');
  m.title = 'Instituto Cordoba vs Huracan';
  assert.equal(normalize(m, live({ status: 'live', home_same_game_score: 2, away_same_game_score: 1 }), now).score, '2 – 1');
  assert.equal(normalize(m, live({ status: 'live', time: "78'", half: '2nd' }), now).remaining, 720);
  assert.equal(normalize(m, live({ status: 'live', time: "90+4'", half: '2nd' }), now).remaining, null);
  assert.equal(normalize(m, live({ status: 'live', time: "45+4'", half: '1st' }), now).remaining, 2460);
  assert.equal(normalize(m, live({ status: 'live', time: "45'", half: 'Halftime' }), now).remaining, 2700);
  assert.equal(normalize(m, live({ status: 'live', time: "105'", half: 'ET2' }), now).remaining, 900);
});
test('does not rank known delayed clocks', () => {
  const data = { status: 'inprogress', quarter: 4, clock: '1:59', last_updated_ts: now / 1000 - 300 };
  const game = normalize(milestone(), live(data), now);
  assert.equal(game.delayed, true); assert.equal(game.remaining, null);
});
test('favorites stay first, then live games ending soonest, then unknown clocks and upcoming games', () => {
  const base = { start: '2026-11-23T01:00:00Z', title: 'Game', live: true };
  const games = [{ ...base, id: 'unknown', remaining: null }, { ...base, id: 'early', remaining: 1200 }, { ...base, id: 'late', remaining: 60 }, { ...base, id: 'favorite', live: false, remaining: null }];
  assert.deepEqual(Array.from(sortGames(games, ['favorite']), g => g.id), ['favorite', 'late', 'early', 'unknown']);
});
test('whole-game pace and integer scoring needed to exceed a total line', () => {
  const game = normalize(milestone(), live({status:'live',quarter:4,clock:'10:00',home_points:21,away_points:14}),now);
  const p = scoringPace(game,'42.5',now);
  assert.equal(p.total,35); assert.equal(p.perMinute,.7); assert.equal(p.projected,42);
  assert.equal(p.difference,-.5); assert.equal(p.needed,8); assert.equal(p.requiredPace,.8);
  assert.equal(scoringPace(game,'35',now).needed,1);
  assert.equal(scoringPace(game,'34.5',now).needed,0);
  for (const line of ['','-1','NaN','42x','Infinity']) assert.equal(scoringPace(game,line,now).line,undefined);
});
test('goals pace uses 90 minutes for soccer and 60 for hockey', () => {
  const soccer = normalize(milestone('soccer_tournament_multi_leg','MLS','KXMLSGAME-TEST'),live({status:'live',time:"60'",half:'2nd',home_same_game_score:'1',away_same_game_score:1}),now);
  const p=scoringPace(soccer,'2.5',now);
  assert.equal(p.projected,3);assert.equal(p.needed,1);assert.equal(p.unit,'goals');
  const hockey=normalize(milestone('hockey_match','NHL','KXNHLGAME-TEST'),live({status:'live',period:3,clock:'10:00',home_points:2,away_points:3}),now);
  assert.equal(scoringPace(hockey,'5.5',now).projected,6);
});
test('pace withholds estimates for absent, stale, early, invalid and overtime feeds', () => {
  const make = patch=>normalize(milestone(),live({status:'live',quarter:4,clock:'10:00',home_points:21,away_points:14,...patch}),now);
  for(const patch of [{home_points:null},{away_points:''},{away_points:-1},{away_points:'bad'},{quarter:1,clock:'14:00'},{quarter:5},{clock:'0:00'},{live_data_delayed:true},{last_updated_ts:now/1000-181}]) assert.equal(scoringPace(make(patch),'42.5',now),null,JSON.stringify(patch));
  assert.equal(scoringPace(make({}),'42.5',now+61000),null);
  assert.equal(scoringPace({...make({}),live:false},'42.5',now),null);
  assert.equal(scoringPace(make({home_points:0,away_points:0}),'0.5',now).projected,0);
  for(const time of ["105'"]) {
    const soccer=normalize(milestone('soccer_tournament_multi_leg','MLS','KXMLSGAME-TEST'),live({status:'live',time,half:time==="105'"?'ET2':'2nd',home_same_game_score:1,away_same_game_score:1}),now);
    assert.equal(scoringPace(soccer,'2.5',now),null);
  }
});
test('tennis shows sets, current-set games and points without inventing a finishing clock or pace', () => {
  const m=milestone('tennis_tournament_singles','','KXATPCHALLENGERMATCH-TEST');
  m.title='First vs Second';m.details.first_competitor_id='first';m.details.second_competitor_id='second';
  const d={status:'live',widget_status:'live',match_status:'2nd_set',competitor1_id:'first',competitor2_id:'second',competitor1_overall_score:1,competitor2_overall_score:0,completed_rounds:1,competitor1_round_scores:[{score:7},{score:3}],competitor2_round_scores:[{score:6},{score:4}],competitor1_current_round_score:15,competitor2_current_round_score:40};
  const game=normalize(m,live(d),now);
  assert.equal(game.live,true);assert.equal(game.score,'1 – 0 sets');assert.equal(game.stage,'Set 2 · Games 3–4 · Points 15–40');
  assert.equal(game.remaining,null);assert.equal(game.total,null);assert.equal(scoringPace(game,'22.5',now),null);
  assert.match(game.url,/kxatpchallengermatch/);
  assert.equal(normalize(m,live({...d,match_status:'',completed_rounds:1}),now).stage,game.stage);
  assert.equal(normalize(m,live({...d,status:'closed',widget_status:'finished'}),now),null);
  assert.equal(normalize(m,live({...d,status:'retired',widget_status:'live'}),now),null);
  const mismatch=normalize(m,live({...d,competitor1_id:'unrelated'}),now);
  assert.equal(mismatch.score,'');assert.equal(mismatch.stage,'Score unavailable');
  m.details.first_competitor_id='second';m.details.second_competitor_id='first';
  const reversed=normalize(m,live({...d,advantage:'first'}),now);
  assert.equal(reversed.score,'0 – 1 sets');assert.equal(reversed.stage,'Set 2 · Games 4–3 · Points 40–AD');
  m.type='tennis_tournament_doubles';delete m.details.main_game_event_ticker;m.primary_event_tickers=['KXATPCHALLENGERDOUBLES-TEST'];m.start_date=new Date(now+3600000).toISOString();
  const future=normalize(m,undefined,now);assert.equal(future.future,true);assert.equal(future.live,false);assert.match(future.url,/kxatpchallengerdoubles/);
});
function cardGame({home=0,away=0,minute=30,cardTime="30'",cards,history}={}){
 const m=milestone('soccer_tournament_multi_leg','EPL','KXEPLGAME-CARDS');m.title='Home United vs Away City';
 const g=normalize(m,live({status:'live',half:minute<=45?'1st':'2nd',time:minute+"'",home_same_game_score:home,away_same_game_score:away,home_significant_events:cards||[{event_type:'red_card',player:'First Player',time:cardTime}],away_significant_events:[]}),now);if(history)g.redCardStrength=history;return g;
}
test('red-card events are assigned by team, deduplicated, and exclude ordinary yellows and rescinded cards',()=>{
 const g=cardGame({cards:[{event_type:'red_card',player:'First Player',time:"18'"},{event_type:'red_card',player:'First Player',time:"18'"},{event_type:'yellow_card',player:'Other',time:"19'"},{event_type:'red_card',player:'Reversed',time:"20'",rescinded:true},{event_type:'second_yellow_card',player:'Second Player',time:"25'"}]});
 assert.equal(g.redCards.home.length,2);assert.equal(g.redCards.away.length,0);assert.equal(g.redCards.home[0].player,'First Player');
 const merged=context.MatchdaySports.mergeRedCards(g.redCards,{home:[{player:'F. Player',time:"18'"}],away:[{player:'Away',time:"27'"}]});assert.equal(merged.home.length,2);assert.equal(merged.away.length,1);
});
test('a single red changes the two scoring rates; dismissal of the weaker or stronger scoring side can move total in opposite directions',()=>{
 const equal=scoringPace(cardGame({history:{home:1.5,away:1.5,games:8}}),null,now).redCardAdjustment;
 assert.ok(equal.homeRemaining<equal.awayRemaining);assert.equal(equal.basis,'season results + live score');
 const weaker=scoringPace(cardGame({history:{home:.7,away:2.1,games:8}}),null,now).redCardAdjustment;
 const stronger=scoringPace(cardGame({history:{home:2.1,away:.7,games:8}}),null,now).redCardAdjustment;
 assert.ok(weaker.projected>weaker.withoutCard);assert.ok(stronger.projected<stronger.withoutCard);
 const neutral=scoringPace(cardGame(),null,now).redCardAdjustment;assert.equal(neutral.basis,'live score + neutral team prior');assert.ok(Number.isFinite(neutral.projected));
});
test('red adjustment integrates time already played under dismissal rather than multiplying an already affected pace twice',()=>{
 const p=scoringPace(cardGame({home:1,away:2,minute:60,cardTime:"18'",history:{home:1.5,away:1.5,games:5}}),null,now);
 const expectedHome=(1+1.5*30/90)/(30+18+42*.70)*.70*30;
 const expectedAway=(2+1.5*30/90)/(30+18+42*1.25)*1.25*30;
 assert.ok(Math.abs(p.projected-(3+expectedHome+expectedAway))<1e-10);assert.equal(p.rawProjected,4.5);assert.equal(p.perMinute,.05);
});
test('unknown timing, future card clocks, multiple cards and bench dismissals withhold the adjusted total',()=>{
 for(const g of [cardGame({cardTime:''}),cardGame({cardTime:"70'"}),cardGame({cards:[{event_type:'red_card',time:"10'",player:'One'},{event_type:'red_card',time:"20'",player:'Two'}]}),cardGame({cards:[{event_type:'red_card',time:"10'",player:'Coach',affects_players:false}]})]){
   const p=scoringPace(g,null,now);assert.equal(p.projected,null);assert.ok(p.redCardAdjustment.unavailable);assert.ok(Number.isFinite(p.perMinute));
 }
 assert.ok(Number.isFinite(scoringPace(cardGame({minute:45,cardTime:"45+2'"}),null,now).projected));
});
test('soccer pace survives added time without inventing announced minutes or a final whistle',()=>{
 const make=(time,patch={})=>normalize(milestone('soccer_tournament_multi_leg','MLS','KXMLSGAME-TEST'),live({status:'live',time,half:'2nd',home_same_game_score:1,away_same_game_score:1,...patch}),now);
 const late=make("90+3'"),p=scoringPace(late,null,now);assert.equal(late.extended,false);assert.equal(late.elapsedMinutes,93);assert.equal(late.announcedAdded,null);assert.equal(p.perMinute,2/93);assert.ok(Number.isFinite(p.projected));assert.equal(p.stoppage,true);
 assert.ok(scoringPace(make("90+4'"),null,now).perMinute<p.perMinute);
 const known=scoringPace(make("90+3'",{announced_added_minutes:5}),null,now);assert.equal(known.minimumEnd,true);assert.ok(known.projected>=2);assert.ok(Number.isFinite(scoringPace(make("90+6'",{announced_added_minutes:5}),null,now).projected));
 const first=scoringPace(make("45+3'",{half:'1st'}),null,now);assert.equal(first.stoppage,false);assert.equal(first.perMinute,2/48);assert.ok(Number.isFinite(first.projected));
 assert.equal(scoringPace({...late,delayed:true},null,now),null);
});
test('season scoring rates blend with live totals for regulation projections, never subtract goals already scored',()=>{
 const g=normalize(milestone('soccer_tournament_multi_leg','EPL','KXEPLGAME-TEST'),live({status:'live',time:"60'",half:'2nd',home_same_game_score:0,away_same_game_score:0}),now);
 const p=scoringPace({...g,scoringPrior:{home:1.5,away:1.5,sources:['Results']}},null,now);assert.equal(p.historical,true);assert.ok(Math.abs(p.projected-1/3)<1e-10);
 assert.equal(scoringPace({...g,total:4,scoringPrior:{home:0,away:0}},null,now).projected>=4,true);
});
test('reported second-half allowance produces an approximate countdown and clamps past the minimum without carrying first-half announcements forward',()=>{
 const m=milestone('soccer_tournament_multi_leg','EPL','KXEPLGAME-TEST'),g=normalize(m,live({status:'live',half:'2nd',time:"90+3'",home_same_game_score:1,away_same_game_score:0}),now),apply=context.MatchdaySports.withAddedTime;
 assert.equal(apply(g,{1:2,2:5}).remaining,120);assert.equal(apply(g,{2:5}).projectionEndMinutes,95);assert.equal(apply(g,{1:5}).remaining,null);assert.equal(apply({...g,elapsedMinutes:96},{2:5}).remaining,0);assert.equal(apply({...g,delayed:true},{2:5}).remaining,null);assert.equal(apply({...g,extended:true},{2:5}).remaining,null);assert.equal(apply({...g,soccerPeriod:1,elapsedMinutes:48},{2:5}).remaining,null);
});
test('explicit interruption/postponement outranks widget live and clears on confirmed resumption',()=>{
 const m=milestone('tennis_tournament_singles','','KXATPCHALLENGERMATCH-TEST');m.start_date=new Date(now+60000).toISOString();
 for(const status of ['interrupted','suspended','delayed','postponed','paused']){
  const g=normalize(m,live({status,match_status:status,widget_status:'live'}),now);
  assert.equal(g.live,false);assert.equal(g.paused,true);assert.equal(g.future,false);assert.equal(g.remaining,null);assert.equal(g.pauseLabel,status==='postponed'?'POSTPONED':'PAUSED');
 }
 const g=normalize(m,live({status:'live',widget_status:'live',match_status:'1st_set'}),now);assert.equal(g.live,true);assert.equal(g.paused,false);
 assert.equal(normalize(m,live({status:'finished',widget_status:'live',match_status:'interrupted'}),now),null);
});
test('current public tennis fixtures retain both active matches above four interrupted matches, including starred pauses',()=>{
 const f=JSON.parse(readFileSync(new URL('fixtures/tennis-paused-and-active.json',import.meta.url))),lives=new Map(f.lives.map(l=>[l.milestone_id,l]));
 const games=f.milestones.map(m=>normalize(m,lives.get(m.id),f.at));assert.equal(games.length,6);
 const sorted=sortGames(games,games.filter(g=>g.paused).map(g=>g.id));
 assert.deepEqual(Array.from(sorted.slice(0,2),g=>g.title),['Nefve vs Rubio Fierros','Willwerth vs Alves']);assert.equal(sorted.filter(g=>g.live).length,2);assert.equal(sorted.filter(g=>g.paused).length,4);
});
test('first-half added time is shown separately from regulation finish and does not leak into the second half',()=>{
 const m=milestone('soccer_tournament_multi_leg','EPL','KXEPLGAME-TEST'),g=normalize(m,live({status:'live',half:'1st',time:"45+1'",home_same_game_score:0,away_same_game_score:0}),now),apply=context.MatchdaySports.withAddedTime;
 const first=apply(g,{1:3,2:5});assert.equal(first.announcedAdded,3);assert.equal(first.periodRemaining,120);assert.equal(first.remaining,2820);assert.equal(first.projectionEndMinutes,90);
 const second=normalize(m,live({status:'live',half:'2nd',time:"90+1'",home_same_game_score:0,away_same_game_score:0}),now);assert.equal(apply(second,{1:3}).announcedAdded,null);assert.equal(apply(second,{2:5}).remaining,240);
});
test('a quiet pregame scoreboard cannot mark an upcoming entered NFL game as delayed',()=>{
 const m={...milestone(),title:'GB Packers at LA Rams',start_date:new Date(now+3*3600000).toISOString()};
 const g=normalize(m,live({status:'scheduled',widget_status:'none',quarter:1,clock:'15:00',last_updated_ts:now/1000-600,live_data_delayed:true}),now);
 assert.equal(g.future,true);assert.equal(g.live,false);assert.equal(g.delayed,false);assert.equal(scoringPace(g,null,now),null);
});

test('NBA uses Kalshi period clocks, 48 regulation minutes, point pace and no overtime projection',()=>{
 const m=milestone('basketball_game','NBA','KXNBAGAME-26DEC01TEST');
 const g=normalize(m,live({status:'live',period:3,period_remaining_time:'6:00',home_points:70,away_points:65}),now);
 assert.equal(g.sport,'basketball');assert.equal(g.stage,'Q3 · 6:00');assert.equal(g.remaining,1080);assert.equal(g.total,135);assert.equal(g.score,'65 – 70');
 const p=scoringPace(g,null,now);assert.equal(p.unit,'pts');assert.equal(p.perMinute,4.5);assert.equal(p.projected,216);assert.equal(context.MatchdaySports.paceDisplay(g.sport,p).label,'pts/min');
 const ot=normalize(m,live({status:'live',period:5,period_remaining_time:'3:00',home_points:110,away_points:110}),now);assert.equal(ot.extended,true);assert.equal(ot.remaining,null);assert.equal(scoringPace(ot,null,now),null);
 assert.equal(normalize(m,live({status:'closed'}),now),null);
});
