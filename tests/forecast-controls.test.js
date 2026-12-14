import {test} from 'node:test';
import {settlementRaw} from './helpers/settlement-raw.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
const at=Date.parse('2026-12-01T15:00Z');
function setup(controls=true){const c=vm.createContext({});for(const name of [...(controls?['forecast-controls.js']:[]),'sports.js','soccer-events.js','soccer-model.js','hockey-model.js','tennis.js','fifteen.js','fifteen-indicators.js','fifteen-view.js','prediction-log.js'])vm.runInContext(read(name),c);return c;}
const sport=(name,patch={})=>({id:name,sport:name,title:'Home vs Away',start:new Date(at-3600000).toISOString(),live:true,total:2,homeScore:1,awayScore:1,remaining:1800,elapsedMinutes:60,receivedAt:at,scoringPrior:{home:2,away:1},...patch});
const tennis=()=>({id:'demo-tennis',format:'three',sets:[0,0],games:[3,1],points:[15,0],server:0,counts:[{won:24,lost:9},{won:12,lost:15}],prior:{serve:[.61,.59]}});
function asset(){const m={id:'KXBTC15M-DEMO-15',event:'KXBTC15M-DEMO',asset:'BTC',open:at-840000,close:at+60000,comparison:'greater_or_equal',method:'average60',strike:100,digits:2,quoteAt:at,yesAsk:.9,noAsk:.11};const c={event:m.event,method:m.method,receivedAt:at,points:Array.from({length:1801},(_,i)=>[at-(1800-i)*1000,100.3+.35*Math.sin((i-1800)/27)+.15*Math.sin((i-1800)/7)])};c.rawIndex=settlementRaw(m.asset,at,c.points.at(-1)[1]);return {m,c};}
test('forecast settings reject malformed values and preserve exact defaults without credentials or side effects',async()=>{
 const c=setup(),f=c.MatchdayForecastControls;await f.ready;
 assert.equal(f.get('fifteen').temperature,1);assert.equal(f.version('asset-distance-2','fifteen'),'asset-distance-2');
 f.set({fifteen:{temperature:NaN,volatility:99,apiKey:'never'},soccer:{history:'2',pressure:-1},tennis:{priorPoints:0}});
 assert.deepEqual(plain(f.get('fifteen')),{temperature:1,volatility:1});assert.equal(f.get('soccer').history,1);assert.equal(f.get('tennis').priorPoints,20);assert.doesNotMatch(JSON.stringify(f.normalize()),/apiKey|never/);
 f.set({fifteen:f.preset('fifteen','cautious')});assert.equal(f.custom('fifteen'),true);assert.match(f.version('asset-distance-2','fifteen'),/custom-1.25_1.25$/);assert.equal(f.version('soccer-1','soccer'),'soccer-1');
 f.set();assert.equal(f.custom('fifteen'),false);
});
test('default controls reproduce existing forecasts and sports pace units exactly',()=>{
 const baseline=setup(false),c=setup();
 for(const name of ['soccer','hockey','nfl','ncaaf']){
  const game=sport(name);assert.deepEqual(plain(c.MatchdaySports.scoringPace(game,undefined,at)),plain(baseline.MatchdaySports.scoringPace(game,undefined,at)));
  const p=c.MatchdaySports.scoringPace(game,undefined,at);assert.equal(c.MatchdaySports.paceDisplay(name,p).label,['soccer','hockey'].includes(name)?'Min / goal':'pts/min');
 }
 assert.deepEqual(plain(c.MatchdayTennis.estimate(tennis())),plain(baseline.MatchdayTennis.estimate(tennis())));
 const {m,c:chart}=asset();assert.deepEqual(plain(c.MatchdayFifteen.estimate(m,chart,at)),plain(baseline.MatchdayFifteen.estimate(m,chart,at)));
});
test('15m custom uncertainty changes the forecast, invalidates the cached model and retains freshness gates',()=>{
 const c=setup(),f=c.MatchdayForecastControls,{m,c:chart}=asset(),base=c.MatchdayFifteen.estimate(m,chart,at);assert.ok(base.ok);
 f.set({fifteen:{temperature:1.5,volatility:1.5}});const next=c.MatchdayFifteen.estimate(m,chart,at);assert.ok(next.ok);assert.ok(Math.abs(next.yes-.5)<Math.abs(base.yes-.5));assert.match(next.version,/custom-/);assert.equal(next.forecastSettings.volatility,1.5);
 assert.equal(c.MatchdayFifteen.estimate(m,chart,at+16000).ok,false);assert.equal(c.MatchdayFifteen.estimate({...m,method:null},chart,at).ok,false);
 f.set();assert.deepEqual(plain(c.MatchdayFifteen.estimate(m,chart,at)),plain(base));
});
test('sport controls affect history, pressure, serve and temperature while keeping custom recording separate',()=>{
 const c=setup(),f=c.MatchdayForecastControls,g=sport('soccer',{soccerLiveData:[{ok:true,at,source:'Demo',stats:{home:{shots:20,onTarget:9,possession:65},away:{shots:2,onTarget:1,possession:35}}}]}),base=c.MatchdaySports.scoringPace(g,undefined,at);
 f.set({soccer:{history:0,pressure:0,possession:0,temperature:1.5}});const p=c.MatchdaySports.scoringPace(g,undefined,at);assert.notEqual(p.projected,base.projected);assert.ok(Math.abs(Object.values(p.soccerEstimate.probabilities).reduce((a,b)=>a+b,0)-1)<1e-12);
 const log=c.MatchdayPredictionLog.capture(g,at);assert.match(log.snapshot.modelVersion,/soccer-1-custom/);assert.equal(log.snapshot.inputs.forecastSettings.pressure,0);
 f.set({tennis:{priorPoints:100,temperature:1.5}});const e=c.MatchdayTennis.estimate(tennis()),old=setup(false).MatchdayTennis.estimate(tennis());assert.ok(Math.abs(e.probability-.5)<Math.abs(old.probability-.5));assert.match(e.version,/tennis-1-custom/);
 const h=sport('hockey',{elapsedMinutes:30,hockeyLive:{ok:true,at,live:true,remaining:1800,homeScore:1,awayScore:1,shots:{home:35,away:30}}});f.set();const hp=c.MatchdaySports.scoringPace(h,undefined,at).projected;f.set({hockey:{shots:0}});assert.notEqual(c.MatchdaySports.scoringPace(h,undefined,at).projected,hp);
 for(const name of ['nfl','ncaaf']){f.set({[name]:{history:0}});const pace=c.MatchdaySports.scoringPace(sport(name),undefined,at);assert.equal(pace.projected,4);}
});
test('changing a 15m profile cannot inherit confirmed blue or a last estimate from the previous model',()=>{
 const c=setup(),f=c.MatchdayForecastControls,{m,c:chart}=asset(),state=c.MatchdayFifteenView.createState();
 // Place the strike well below the source so the original screen qualifies.
 m.strike=98;let r=state.prepare({rows:[{market:m,chart}],checkedAt:at},at).rows[0];assert.equal(r.ready,false);
 const nextAt=at+1000,nextChart={...chart,rawIndex:settlementRaw(m.asset,nextAt,chart.points.at(-1)[1]),receivedAt:nextAt,points:[...chart.points,[nextAt,chart.points.at(-1)[1]]]},market={...m,quoteAt:nextAt};
 r=state.prepare({rows:[{market,chart:nextChart}],checkedAt:nextAt},nextAt).rows[0];assert.equal(r.ready,true);assert.ok(r.blueTrack);
 f.set({fifteen:{temperature:1.05,volatility:1}});
 r=state.prepare({rows:[{market,chart:nextChart}],checkedAt:nextAt},nextAt).rows[0];assert.equal(r.ready,false);assert.equal(r.blueTrack,null);assert.match(r.lastModel.version,/custom/);
 f.set({fifteen:{temperature:1.1,volatility:1}});
 r=state.prepare({rows:[{market,chart:nextChart}],checkedAt:nextAt+16000},nextAt+16000).rows[0];assert.equal(r.lastModel,null);assert.equal(r.ready,false);
});
test('Forecasts settings apply only explicit valid drafts, preserve private keys and reset one model without feed calls',async t=>{
 const dom=new JSDOM(read('sidebar.html'),{url:'chrome-extension://test/sidebar.html',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window,$=id=>w.document.getElementById(id),stored={matchdayDataKeys:{footballData:'LOCAL-ONLY'},matchdayForecastSettings:{fifteen:{temperature:1.4,volatility:1}}},messages=[];
 w.chrome={storage:{local:{get:async()=>stored,set:async v=>Object.assign(stored,plain(v))},onChanged:{addListener(){}}},runtime:{sendMessage:async m=>{messages.push(m.type);return m.type==='matchday:scores'?{ok:true,games:[],fetchedAt:Date.now()}:{ok:false};}}};for(const s of w.document.querySelectorAll('script[src]'))w.eval(read(s.getAttribute('src')));await new Promise(r=>setTimeout(r,30));
 $('settings-toggle').click();messages.length=0;$('settings-tab-forecasts').click();assert.equal($('forecast-fields').querySelector('input').value,'1.4');assert.equal(messages.length,0);
 for(const input of $('forecast-fields').querySelectorAll('input')){const help=$(input.getAttribute('aria-describedby'));assert.ok(help.textContent.length>30);assert.equal(help.getAttribute('role'),'tooltip');assert.equal(input.closest('label').classList.contains('forecast-field'),true);}
 const field=$('forecast-fields').querySelector('input');field.value='9';$('forecast-apply').click();await new Promise(r=>setTimeout(r,15));assert.match($('forecast-status').textContent,/Check/);assert.equal(stored.matchdayForecastSettings.fifteen.temperature,1.4);
 field.value='1.6';$('forecast-apply').click();await new Promise(r=>setTimeout(r,15));assert.equal(stored.matchdayForecastSettings.fifteen.temperature,1.6);assert.equal(stored.matchdayDataKeys.footballData,'LOCAL-ONLY');
 $('forecast-reset').click();assert.equal(stored.matchdayForecastSettings.fifteen.temperature,1.6);$('forecast-apply').click();await new Promise(r=>setTimeout(r,15));assert.equal(stored.matchdayForecastSettings.fifteen.temperature,1);assert.equal(messages.length,0);assert.equal($('live-exits-enabled'),null);
});
