(() => {
  'use strict';
  const C=MatchdayWatchCatalog,icons={'🏀':'basketball','⚽':'soccer','🏒':'hockey','🎾':'tennis','🏈':'americanfootball'};
  const emojiSport=value=>Object.entries(icons).find(([icon])=>String(value||'').includes(icon))?.[1];
  function collect(doc,url,now=Date.now()){
    const u=new URL(url),p=C.source(u.hostname);if(!p)return [];
    const rows=[];
    if(p.id==='streameast'){
      const html=Array.from(doc.querySelectorAll('li.row[data-c][data-t]')).slice(0,350).map(n=>n.outerHTML).join('');
      if(html)try{rows.push(...C.streameast(html,now));}catch{}
    }
    if(p.id==='soda')for(const card of doc.querySelectorAll('#matches-list .fizz-card[data-match-id]')){
      const id=card.getAttribute('data-match-id'),title=card.getAttribute('title'),date=card.querySelector('.match-time')?.textContent?.trim(),kind=emojiSport(card.querySelector('.fizz-thumb-fallback span')?.textContent);
      if(!/^[a-z0-9_-]{1,200}$/i.test(id||'')||!date||!/^[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M$/.test(date)||!kind)continue;
      rows.push({title,sport:kind,start:Date.parse(date),url:'https://fantasticsoda.com/#/fizz/match/'+id});
    }
    if(p.id==='sportsbite')for(const a of doc.querySelectorAll('a.sb-match-card[href]')){
      const league=a.querySelector('.sb-card-chip--tournament')?.textContent?.trim(),kind=({UCL:'soccer',EPL:'soccer',UEL:'soccer',MLS:'soccer',NBA:'basketball',NHL:'hockey',NFL:'nfl',NCAAF:'ncaaf'})[league],value=a.innerText||Array.from(a.querySelectorAll('span'),n=>n.textContent).join(' ');
      const relative=/Starts in\s+(?:(\d+)h\s*)?(\d+)m/i.exec(value),clock=/(\d{1,2}):(\d{2})\s*([AP]M)\b/i.exec(value);
      if(!kind||!relative||!clock)continue;
      const approx=now+(Number(relative[1]||0)*60+Number(relative[2]))*60000,date=new Date(approx),hour=Number(clock[1])%12+(clock[3].toUpperCase()==='PM'?12:0);date.setHours(hour,Number(clock[2]),0,0);
      if(Math.abs(date.getTime()-approx)>2*60000)continue;
      rows.push({title:a.querySelector('[title]')?.getAttribute('title'),sport:kind,league:league==='UCL'?'Champions League':league,start:date.getTime(),url:a.getAttribute('href')});
    }
    if(p.id==='scorezone'&&u.pathname==='/match.html'&&/^Match\b/.test(doc.title)){
      rows.push({teams:[u.searchParams.get('h'),u.searchParams.get('a')],sport:u.searchParams.get('sport'),league:u.searchParams.get('lg'),start:Number(u.searchParams.get('start')),url:'https://scorezonetv.live/match.html?'+new URLSearchParams([...u.searchParams].filter(([k])=>['id','h','a','start','sport','lg','t'].includes(k)))});
    }
    // Only public SportsEvent metadata; no app stores, account fields or player embeds.
    for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){
      if(script.textContent.length>500000)continue;
      let raw;try{raw=JSON.parse(script.textContent);}catch{continue;}
      const nodes=Array.isArray(raw)?raw:Array.isArray(raw?.['@graph'])?raw['@graph']:[raw];
      for(const e of nodes){if(e?.['@type']!=='SportsEvent'||typeof e.startDate!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/i.test(e.startDate)||!Array.isArray(e.competitor)||e.competitor.length!==2)continue;
        rows.push({teams:e.competitor.map(t=>t.name),sport:e.sport,league:e.superEvent?.name,start:Date.parse(e.startDate),url:e.url||url});
      }
    }
    return [...new Map(rows.map(r=>C.entry(r,p.id,now)).filter(Boolean).map(e=>[e.url,e])).values()].slice(0,350);
  }
  globalThis.MatchdayWatchPages={collect};
  if(typeof chrome==='undefined'||!chrome.runtime?.sendMessage)return;
  let timer,last='',lastSentAt=0,stopped=false;
  function scan(){
    if(stopped)return;const rows=collect(document,location.href),signature=JSON.stringify(rows.map(e=>[e.url,e.start]));
    if(rows.length&&(signature!==last||Date.now()-lastSentAt>15*60000)){last=signature;lastSentAt=Date.now();try{Promise.resolve(chrome.runtime.sendMessage({type:'matchday:watch-listings',entries:rows})).catch(()=>{stopped=true;observer.disconnect();});}catch{stopped=true;observer.disconnect();}}
    const intent=C.readIntent(location.href);if(intent&&location.hash==='#/fizz/all'){const found=C.find(intent,rows);if(found){stopped=true;observer.disconnect();location.replace(found.url);}}
  }
  const observer=new MutationObserver(()=>{if(!timer)timer=setTimeout(()=>{timer=null;scan();},1000);});observer.observe(document,{subtree:true,childList:true,characterData:true});
  window.addEventListener('hashchange',scan);scan();
})();
