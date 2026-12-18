(() => {
 'use strict';const KEY='matchdayGeminiClubs',ENDPOINT='https://generativelanguage.googleapis.com/v1beta/interactions',TTL=24*3600000;
 // Search proposes public club URLs only. Rank/record/goal numbers must still
 // come from the verified rendered league table, never from model output.
 function parse(data,names){
  const outputs=[...(data.outputs||[]),...(data.steps||[]).filter(s=>s.type==='model_output').flatMap(s=>s.content||[])],text=outputs.filter(o=>o.type==='text').map(o=>o.text||'').join('');
  const cited=outputs.some(o=>(o.annotations||[]).some(a=>a.type==='url_citation'&&/^https:\/\//.test(a.url||'')));if(!cited||text.length>16000)throw Error('Search sources unavailable');
  const result=JSON.parse(text);if(!Array.isArray(result.teams)||result.teams.length>2)throw Error('Club links unavailable');
  const refs=[];for(const t of result.teams){const page=globalThis.MatchdaySofaStandings?.teamUrl(t?.url),name=names.find(n=>typeof t?.name==='string'&&MatchdaySofascore.sameClub(n,t.name));if(!page||!name||refs.some(r=>r.url===page||r.name===name))throw Error('Unverified club link');refs.push({name,url:page});}return refs;
 }
 function create({storage,fetch,now=Date.now,remember}){
  let state={rows:[],attempts:[],next:0,day:'',used:0},flight;
  const ready=storage.get(KEY).then(v=>{const s=v[KEY];if(s?.schema!==1)return;state={rows:(s.rows||[]).filter(r=>typeof r.id==='string'&&Number.isFinite(r.start)&&Number.isFinite(r.at)&&r.at<=now()&&now()-r.at<TTL&&Array.isArray(r.refs)&&r.refs.every(t=>typeof t.name==='string'&&globalThis.MatchdaySofaStandings?.teamUrl(t.url))).slice(-80),attempts:(s.attempts||[]).filter(r=>typeof r.id==='string'&&Number.isFinite(r.next)&&r.next<now()+TTL).slice(-80),next:Number.isFinite(s.next)?s.next:0,day:typeof s.day==='string'?s.day:'',used:Number.isInteger(s.used)&&s.used>=0?s.used:0};});
  const save=()=>storage.set({[KEY]:{schema:1,...state}});
  async function run(entries){await ready;const keys=(await storage.get('matchdayDataKeys')).matchdayDataKeys||{},key=keys.gemini;if(typeof key!=='string'||!key.trim())return;
   const day=new Date(now()).toISOString().slice(0,10);if(state.day!==day){state.day=day;state.used=0;}
   for(const {milestone:m,missing} of entries){const start=Date.parse(m.start_date),names=String(m.title||'').split(/\s+(?:vs\.?|at|@)\s+/i);if(!missing||names.length!==2||!Number.isFinite(start)||Math.abs(start-now())>24*3600000)continue;
    const old=state.rows.find(r=>r.id===m.id&&r.start===start&&now()-r.at<TTL);if(old){await remember(m,old.refs);continue;}
    if(now()<state.next||state.used>=12||state.attempts.some(r=>r.id===m.id&&r.start===start&&r.next>now()))continue;
    state.next=now()+300000;state.used++;state.attempts=state.attempts.filter(r=>r.id!==m.id);state.attempts.push({id:m.id,start,next:now()+6*3600000});state.attempts=state.attempts.slice(-80);await save();
    try{const response=await fetch(ENDPOINT,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json','x-goog-api-key':key,'Api-Revision':'2026-05-20'},body:JSON.stringify({model:'gemini-4-hydrogen',input:`Find the current SOCCER clubs in this public fixture: ${JSON.stringify({teams:names,competition:m.details?.league||'',kickoff:m.start_date})}. Use Google Search. Return only the exact Sofascore football TEAM page URL for each club, preserving women/youth/reserve identity. Not match, player, tournament or betting pages. Do not guess slugs or IDs. Omit clubs you cannot verify. Use the requested team name in name. No standings or predictions.`,tools:[{type:'google_search'}],response_format:{type:'text',mime_type:'application/json',schema:{type:'object',properties:{teams:{type:'array',maxItems:2,items:{type:'object',properties:{name:{type:'string'},url:{type:'string'}},required:['name','url'],additionalProperties:false}}},required:['teams'],additionalProperties:false}}})});
     if(response.status===429){state.next=Math.max(state.next,now()+3600000);await save();return;}if(!response.ok)throw Error('Search unavailable');const body=await response.text();if(body.length>200000)throw Error('Search response too large');const refs=parse(JSON.parse(body),names);if(refs.length){state.rows=state.rows.filter(r=>r.id!==m.id);state.rows.push({id:m.id,start,at:now(),refs});state.rows=state.rows.slice(-80);await save();await remember(m,refs);}
    }catch{}return;
   }
  }
  return {ready,tick:entries=>{if(!flight)flight=run(entries).catch(()=>{}).finally(()=>flight=undefined);return flight;}};
 }
 globalThis.MatchdayGeminiClubs=Object.freeze({KEY,ENDPOINT,parse,create});
})();
