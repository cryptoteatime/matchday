(() => {
  'use strict';
  function create({fetch,storage,now=()=>Date.now()}) {
    let flight;
    async function run(force=false) {
      if(flight)return flight;
      const work=(async()=>{
        const stored=await storage.get(['matchdayDataKeys','matchdayFeedChecks']),keys=stored.matchdayDataKeys||{},old=stored.matchdayFeedChecks;
        if(!force&&old&&now()-old.at<15*60000&&['apiHockey','apiNfl','gemini'].every(id=>old.results?.some(r=>r.id===id)))return old;
        const year=new Date(now()).getUTCFullYear(),season=new Date(now()).getUTCMonth()<6?year-1:year;
        const configs=[
          {id:'gemini',label:'Gemini',url:'https://generativelanguage.googleapis.com/v1beta/models',header:'x-goog-api-key',valid:d=>Array.isArray(d.models)&&d.models.length>0},
          {id:'footballData',label:'football-data.org',url:`https://api.football-data.org/v4/competitions/PL/matches?season=${season}&status=FINISHED`,header:'X-Auth-Token',valid:d=>Array.isArray(d.matches)},
          {id:'apiFootball',label:'API-Football',url:'https://v3.football.api-sports.io/status',header:'x-apisports-key',valid:d=>!Object.keys(d.errors||{}).length&&d.response?.subscription?.active===true},
          {id:'cfbd',label:'CollegeFootballData',url:`https://api.collegefootballdata.com/games?year=${year}&seasonType=regular&week=1`,header:'Authorization',valid:Array.isArray},
          {id:'apiHockey',key:'apiFootball',label:'API-Sports · hockey',url:'https://v1.hockey.api-sports.io/status',header:'x-apisports-key',valid:d=>!Object.keys(d.errors||{}).length&&d.response?.subscription?.active===true},
          {id:'apiNfl',key:'apiFootball',label:'API-Sports · NFL/NCAA',url:'https://v1.american-football.api-sports.io/status',header:'x-apisports-key',valid:d=>!Object.keys(d.errors||{}).length&&d.response?.subscription?.active===true}
        ];
        const results=await Promise.all(configs.map(async c=>{
          const value=keys[c.key||c.id];
          if(typeof value!=='string'||!value.trim())return {id:c.id,label:c.label,state:'optional',message:'No key saved'};
          try{
            const r=await fetch(c.url,{method:'GET',headers:{[c.header]:(c.id==='cfbd'?'Bearer ':'')+value},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
            if(!r.ok)return {id:c.id,label:c.label,state:'error',message:r.status===401||r.status===403?'Access denied · check key or plan':r.status===429?'Rate limit · try later':`Provider unavailable (${r.status})`};
            const d=await r.json();
            if(!c.valid(d))return {id:c.id,label:c.label,state:'error',message:'Access or subscription unavailable'};
            // Never persist account details, raw provider errors, keys or response bodies.
            const remaining=c.header==='x-apisports-key'&&Number.isFinite(d.response?.requests?.limit_day)&&Number.isFinite(d.response?.requests?.current)?Math.max(0,d.response.requests.limit_day-d.response.requests.current):null;
            return {id:c.id,label:c.label,state:'ok',message:c.header==='x-apisports-key'?`Authenticated${remaining!==null?' · '+remaining+' requests left today':''} · season coverage varies`:c.id==='gemini'?'Authenticated · discovery only':'Authenticated · results endpoint working'};
          }catch{return {id:c.id,label:c.label,state:'error',message:'Couldn’t reach provider · try again'};}
        }));
        const latest=await storage.get('matchdayDataKeys');
        if(configs.some(c=>(latest.matchdayDataKeys?.[c.key||c.id]||'')!==(keys[c.key||c.id]||'')))return {at:now(),results:configs.map(c=>({id:c.id,label:c.label,state:'optional',message:'Key changed · check again'}))};
        const result={at:now(),results};await storage.set({matchdayFeedChecks:result});return result;
      })();flight=work;try{return await work;}finally{flight=null;}
    }
    return {run};
  }
  globalThis.MatchdayFeedChecks=Object.freeze({create});
})();
