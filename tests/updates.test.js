import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const source=readFileSync(new URL('../extension/updates.js',import.meta.url),'utf8');
const good={tag_name:'v1.65.0',html_url:'https://github.com/cryptoteatime/matchday/releases/tag/v1.65.0',draft:false,prerelease:false};
function harness(){let now=Date.parse('2026-12-01T18:00Z'),calls=0,reply={ok:true,json:async()=>good},resolve;const stored={matchdayForecastSettings:{soccer:{history:1.4}},matchdayDataKeys:{footballData:'private-sample'}},ctx=vm.createContext({AbortSignal});vm.runInContext(source,ctx);
 const create=()=>ctx.MatchdayUpdates.create({version:'1.64.0',now:()=>now,storage:{get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))},fetch:async(url,options)=>{calls++;assert.equal(url,'https://api.github.com/repos/cryptoteatime/matchday/releases/latest');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(Object.hasOwn(options.headers,'Authorization'),false);return typeof reply==='function'?reply():reply;}});
 return {ctx,stored,create,get calls(){return calls;},advance:ms=>now+=ms,set reply(v){reply=v;}};
}
test('version ordering is numeric; only stable canonical project releases are accepted',()=>{
 const h=harness(),u=h.ctx.MatchdayUpdates;assert.equal(u.newer('1.64.10','1.64.9'),true);assert.equal(u.newer('1.64.0','1.64.0'),false);assert.equal(u.newer('1.64.0','2.0.0'),false);assert.equal(u.newer('2.0.0-beta','1.0.0'),false);
 assert.ok(u.release(good));for(const patch of [{draft:true},{prerelease:true},{html_url:'https://elsewhere.invalid/'},{tag_name:'v2.0.0-beta'},{html_url:good.html_url+'?token=x'}])assert.equal(u.release({...good,...patch}),null);
});
test('checks coalesce, preserve a twelve-hour cache across restarts and never touch API keys or model settings',async()=>{
 const h=harness();let finish;h.reply=()=>new Promise(r=>finish=r);let u=h.create();const one=u.check(),two=u.check();for(let i=0;i<5&&!finish;i++)await new Promise(setImmediate);assert.equal(h.calls,1);finish({ok:true,json:async()=>good});await Promise.all([one,two]);assert.equal((await u.read()).available,true);
 u=h.create();await u.check();assert.equal(h.calls,1);h.advance(12*3600000+1);h.reply={ok:true,json:async()=>({...good,tag_name:'v1.63.0',html_url:'https://github.com/cryptoteatime/matchday/releases/tag/v1.63.0'})};await u.check();assert.equal(h.calls,2);assert.equal((await u.read()).available,false);assert.equal(h.stored.matchdayDataKeys.footballData,'private-sample');assert.equal(h.stored.matchdayForecastSettings.soccer.history,1.4);assert.equal(Object.keys(h.stored).length,3);
});
test('GitHub cooldowns survive restart and manual checks; failures preserve known release metadata without claiming a fresh check',async()=>{
 const h=harness();let u=h.create();await u.check();const before=await u.read();h.advance(300001);h.reply={ok:false,status:429,headers:{get:()=>null}};await u.check({force:true});assert.equal(h.calls,2);assert.equal((await u.read()).checkedAt,before.checkedAt);assert.equal((await u.read()).error,true);assert.equal((await u.read()).available,true);
 h.advance(300001);u=h.create();await u.check({force:true});assert.equal(h.calls,2);h.advance(12*3600000);h.reply={ok:true,json:async()=>({...good,html_url:'https://malicious.invalid/'})};await u.check();assert.equal(h.calls,3);assert.equal((await u.read()).url,good.html_url);assert.equal((await u.read()).error,true);
});
test('the aid has no order adapter, execution settings or live-exit message handlers',()=>{
 const root=new URL('../extension/',import.meta.url);assert.equal(existsSync(new URL('live-exits.js',root)),false);assert.equal(existsSync(new URL('paper-exits.js',root)),false);
 const all=readdirSync(root).filter(n=>n.endsWith('.js')).map(n=>readFileSync(new URL(n,root),'utf8')).join('\n');assert.doesNotMatch(all,/\/portfolio\/orders|MatchdayLiveExits|onExitCandidate|type==='matchday:live-exit-/);
 const html=readFileSync(new URL('sidebar.html',root),'utf8');assert.doesNotMatch(html,/id="(?:paper-settings|live-exits-enabled|live-exit-credentials)"/);assert.match(html,/settings-tab-portfolio/);assert.match(html,/update-available/);
});
test('update notices and manual checks preserve card identity, scroll, API keys and model settings',async t=>{
 const root=new URL('../extension/',import.meta.url),dom=new JSDOM(readFileSync(new URL('sidebar.html',root),'utf8'),{url:'chrome-extension://test/sidebar.html',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window,at=Date.now(),messages=[],stored={matchdayForecastSettings:{fifteen:{temperature:1.4,volatility:1}},matchdayDataKeys:{footballData:'private-test'}},before=JSON.stringify(stored);let change,available=true;
 const game={id:'demo',sport:'nfl',title:'Home vs Away',live:true,start:new Date(at-3600000).toISOString(),receivedAt:at,remaining:1800,total:14,score:'7 – 7',marketKinds:['total'],url:'https://kalshi.com/'};
 w.chrome={storage:{local:{get:async()=>stored,set:async()=>assert.fail('update inspection must not save settings')},onChanged:{addListener:f=>change=f}},runtime:{sendMessage:async m=>{messages.push(m);if(m.type==='matchday:updates')return {ok:true,current:'1.64.0',version:'1.65.0',url:good.html_url,available,checkedAt:at};return {ok:true,games:[game],fetchedAt:at};}}};
 for(const script of w.document.querySelectorAll('script[src]'))w.eval(readFileSync(new URL(script.getAttribute('src'),root),'utf8'));await new Promise(r=>setTimeout(r,30));
 const card=w.document.querySelector('article'),pane=w.document.getElementById('games');pane.scrollTop=80;assert.equal(w.document.getElementById('update-available').hidden,false);assert.equal(w.document.getElementById('update-available').href,good.html_url);
 w.document.getElementById('update-check').click();await new Promise(r=>setTimeout(r,20));assert.ok(messages.some(m=>m.type==='matchday:updates'&&m.check));assert.equal(messages.filter(m=>m.type==='matchday:scores').length,1);assert.equal(w.document.querySelector('article'),card);assert.equal(pane.scrollTop,80);assert.equal(JSON.stringify(stored),before);
 available=false;change({matchdayUpdateCheck:{newValue:{}}},'local');await new Promise(r=>setTimeout(r,20));assert.equal(w.document.getElementById('update-available').hidden,true);assert.equal(w.document.querySelector('article'),card);
});
