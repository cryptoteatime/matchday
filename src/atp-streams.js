(() => {
  'use strict';
  const ROOT='https://www.atptour.com',BASE='/en/atp-challenger-tour/challenger-tv',DAY=86400000;
  const key=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const slug=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  function path(value){
    if(typeof value!=='string'||value.length>700)return null;
    let p=value;if(value.startsWith('https://')){try{const u=new URL(value);if(u.origin!==ROOT||u.search||u.hash)return null;p=u.pathname;}catch{return null;}}
    const m=new RegExp('^'+BASE+'/challenger-tv-search-results/(\\d{4})-(\\d{1,8})-((?:m|q)s\\d{3})-([a-z0-9-]+)/\\1/\\2/all/?$').exec(p);
    return m&&m[4].split('-vs-').length===2?{path:p,year:Number(m[1]),tournament:m[2],match:m[3],title:m[4],id:m[1]+'-'+m[2]+'-'+m[3]}:null;
  }
  function week(value){
    const m=/\b(\d{1,2})(?:\s+([A-Za-z]{3,9}))?\s*[-–]\s*(\d{1,2})\s+([A-Za-z]{3,9}),?\s*(\d{4})\b/.exec(value||'');if(!m)return null;
    const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'],endMonth=months.indexOf(m[4].slice(0,3).toLowerCase()),startMonth=months.indexOf((m[2]||m[4]).slice(0,3).toLowerCase()),year=+m[5];
    if(endMonth<0||startMonth<0)return null;const startYear=year-(startMonth>endMonth?1:0),start=Date.UTC(startYear,startMonth,+m[1]),end=Date.UTC(year,endMonth,+m[3]);
    if(new Date(start).getUTCDate()!==+m[1]||new Date(end).getUTCDate()!==+m[3]||end<start||end-start>10*DAY)return null;
    return {from:new Date(start).toISOString().slice(0,10),to:new Date(end).toISOString().slice(0,10)};
  }
  function entry(raw){const p=path(raw?.path),w=week(raw?.week);if(!p||!w||!w.from.startsWith(String(p.year)))return null;return {...p,...w};}
  function match(m,entries){
    if(m.type!=='tennis_tournament_singles'||m.details?.tour!=='ATP Challenger')return null;
    const names=String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i).map(slug),tournament=slug(String(m.details?.tournament_name||'').replace(/\bATP\b|\bChallenger\b/gi,'')),start=Date.parse(m.start_date);
    if(names.length!==2||new Set(names).size!==2||names.some(n=>!n)||!tournament||!Number.isFinite(start))return null;
    const found=entries.filter(e=>{
      if(!path(e.path)||start<Date.parse(e.from)-DAY||start>=Date.parse(e.to)+2*DAY)return false;
      const pair=e.title.split('-vs-'),prefix=tournament+'-';if(!pair[0].startsWith(prefix))return false;
      const players=[pair[0].slice(prefix.length),pair[1]];
      // Whole name/surname token boundaries only; no spelling-distance or prefix matching.
      return names.every(n=>players.some(p=>p===n||p.endsWith('-'+n)))&&names.every(n=>players.filter(p=>p===n||p.endsWith('-'+n)).length===1);
    });
    const unique=[...new Map(found.map(e=>[e.id,e])).values()];return unique.length===1?{source:'ATP Challenger TV',path:unique[0].path,start:m.start_date}:null;
  }
  // Public listing supplied by the user and verified on ATP's visible page (22–29 Nov 2026).
  const seeds=[entry({path:BASE+'/challenger-tv-search-results/2026-3019-ms019-hersonissos-4-andres-martin-vs-radu-mihai-papoe/2026/3019/all',week:'22-29 Nov 2026'})];
  function create({storage,now=Date.now}){
    const restore=e=>{const p=path(e?.path),a=Date.parse(e?.from),b=Date.parse(e?.to);return p&&/^\d{4}-\d{2}-\d{2}$/.test(e.from||'')&&/^\d{4}-\d{2}-\d{2}$/.test(e.to||'')&&Number.isFinite(a)&&Number.isFinite(b)&&b>=a&&b-a<=10*DAY&&String(e.from).startsWith(String(p.year))?{...p,from:e.from,to:e.to}:null;};
    let saved=[];const ready=storage.get('matchdayATPListings').then(v=>{saved=Array.isArray(v.matchdayATPListings)?v.matchdayATPListings.map(restore).filter(e=>e&&Date.parse(e.to)+2*DAY>now()):[];}).catch(()=>{});
    return {async remember(raw){await ready;if(!Array.isArray(raw)||raw.length>60)return false;const incoming=raw.map(entry).filter(Boolean).filter(e=>Date.parse(e.to)+2*DAY>now()&&Date.parse(e.from)<now()+14*DAY);saved=[...new Map([...saved,...incoming].map(e=>[e.id,e])).values()].filter(e=>Date.parse(e.to)+2*DAY>now()).slice(-150);await storage.set({matchdayATPListings:saved});return true;},async enrich(active){await ready;for(const {milestone:m,game:g} of active){const found=match(m,[...seeds,...saved]);if(found)g.atpBroadcast=found;}}};
  }
  function collect(doc){
    const result=new Map();for(const a of doc.querySelectorAll('a.event-link[href]')){
      const parsed=path(a.getAttribute('href'));if(!parsed)continue;
      for(let e=a.parentElement;e&&e.tagName!=='BODY';e=e.parentElement){
        if(e.classList.contains('atp_challenger-results'))break;
        const value=e.textContent||'';if(value.length>12000)break;
        const dates=[...value.matchAll(/\b\d{1,2}(?:\s+[A-Za-z]{3,9})?\s*[-–]\s*\d{1,2}\s+[A-Za-z]{3,9},?\s*\d{4}(?!\d)/g)].map(m=>m[0]);
        const unique=[...new Map(dates.filter(v=>week(v)).map(v=>[JSON.stringify(week(v)),v])).values()];
        if(unique.length===1){const raw={path:parsed.path,week:unique[0]};if(entry(raw))result.set(parsed.id,raw);break;}if(unique.length>1)break;
      }
    }return [...result.values()].slice(0,60);
  }
  globalThis.MatchdayATPStreams={path,week,entry,match,create,collect};
})();
