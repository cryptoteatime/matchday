import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
function setup(handler){const store={matchdayDataKeys:{footballData:'test-soccer-key',apiFootball:'test-backup-key',cfbd:'test-college-key'}},calls=[],c=vm.createContext({AbortSignal});vm.runInContext(readFileSync(new URL('../extension/feed-checks.js',import.meta.url),'utf8'),c);return {store,calls,engine:c.MatchdayFeedChecks.create({storage:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},fetch:async(url,opt)=>{calls.push({url,opt});return handler(url,opt);}})};}
const response=(data,status=200)=>({ok:status===200,status,json:async()=>data});
test('saved feed checks use fixed endpoints and correct auth headers; results contain no credentials or account details',async()=>{
 const s=setup(url=>response(url.includes('/status')?{errors:[],response:{subscription:{active:true},requests:{current:4,limit_day:100},account:{email:'private@example.test'}}}:url.includes('football-data.org')?{matches:[]}:[]));
 const r=await s.engine.run();assert.ok(r.results.every(r=>r.state==='ok'));assert.equal(s.calls[0].opt.headers['X-Auth-Token'],'test-soccer-key');assert.equal(s.calls[1].opt.headers['x-apisports-key'],'test-backup-key');assert.equal(s.calls[2].opt.headers.Authorization,'Bearer test-college-key');assert.equal(s.calls[3].opt.headers['x-apisports-key'],'test-backup-key');assert.equal(s.calls[4].opt.headers['x-apisports-key'],'test-backup-key');assert.ok(s.calls.every(c=>c.opt.credentials==='omit'&&c.opt.redirect==='error'&&c.opt.method==='GET'));
 assert.doesNotMatch(JSON.stringify(s.store.matchdayFeedChecks),/test-soccer-key|test-backup-key|test-college-key|private@example/);
 await s.engine.run();assert.equal(s.calls.length,5);await s.engine.run(true);assert.equal(s.calls.length,10);
});
test('HTTP-200 plan errors, revoked subscriptions, rate limits and missing keys are not authentication successes',async()=>{
 const s=setup(url=>response(url.includes('/status')?{errors:{token:'test-backup-key invalid'},response:{subscription:{active:true}}}:{},url.includes('football-data.org')?403:200));delete s.store.matchdayDataKeys.cfbd;
 const r=await s.engine.run();assert.deepEqual(Array.from(r.results,r=>r.state),['error','error','optional','error','error']);assert.doesNotMatch(JSON.stringify(r),/test-backup-key/);
 const rate=setup(()=>response({},429));assert.ok((await rate.engine.run()).results.every(r=>r.state==='error'));
});
