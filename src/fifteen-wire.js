(() => {
  'use strict';
  const fields=['points','historyPoints','historyGaps','indicatorPoints','indicatorGaps'],same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
  const rest=(value,keys)=>Object.fromEntries(Object.entries(value||{}).filter(([k])=>!keys.includes(k)));
  const pair=(a,b)=>a?.length===b?.length&&a.every((v,i)=>v===b[i]);
  function arrayDelta(a=[],b=[]){
    if(a===b)return null;
    let offset=0;while(offset<a.length&&a[offset][0]<b[0]?.[0])offset++;
    let overlap=0;while(offset+overlap<a.length&&overlap<b.length&&pair(a[offset+overlap],b[overlap]))overlap++;
    if(offset+overlap===a.length&&overlap>0)return offset||overlap!==b.length?{cut:offset,add:b.slice(overlap)}:null;
    let first=0,last=0;while(first<a.length&&first<b.length&&pair(a[first],b[first]))first++;
    if(first===a.length&&first===b.length)return null;
    while(last<a.length-first&&last<b.length-first&&pair(a[a.length-1-last],b[b.length-1-last]))last++;
    return first||last?{at:first,remove:a.length-first-last,add:b.slice(first,b.length-last)}:{value:b};
  }
  function rowDelta(a,b){
    const patch={id:b.market.id};let changed=false;
    if(!same(a.market,b.market)){patch.market=b.market;changed=true;}
    if(!same(rest(a,['market','chart']),rest(b,['market','chart']))){patch.extra=rest(b,['market','chart']);changed=true;}
    if(a.chart!==b.chart){
      if(!a.chart||!b.chart){patch.chart={value:b.chart??null};changed=true;}
      else{
        const chart={};if(!same(rest(a.chart,fields),rest(b.chart,fields)))chart.meta=rest(b.chart,fields);
        for(const field of fields){
          if(!Object.hasOwn(b.chart,field)){if(Object.hasOwn(a.chart,field))chart[field]={remove:true};continue;}
          const d=Object.hasOwn(a.chart,field)?arrayDelta(a.chart[field],b.chart[field]):{value:b.chart[field]};if(d)chart[field]=d;
        }
        if(Object.keys(chart).length){patch.chart=chart;changed=true;}
      }
    }
    return changed?patch:null;
  }
  function publisher(session=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)){
    let previous,sequence=0;
    const snapshot=()=>previous?{schema:1,session,sequence,kind:'full',data:previous}:null;
    function encode(data){
      const before=previous,base=sequence++;previous=data;
      if(!before)return snapshot();
      const old=new Map(before.rows.map(r=>[r.market.id,r])),rows=[];
      for(const r of data.rows){const a=old.get(r.market.id),p=a?rowDelta(a,r):{id:r.market.id,value:r};if(p)rows.push(p);}
      return {schema:1,session,sequence,base,kind:'delta',top:rest(data,['rows']),order:data.rows.map(r=>r.market.id),rows};
    }
    return {encode,snapshot};
  }
  const validPairs=a=>Array.isArray(a)&&a.length<=10000&&a.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite));
  function validBoard(data){return data&&Number.isFinite(data.checkedAt)&&Array.isArray(data.rows)&&data.rows.length<=1000&&new Set(data.rows.map(r=>r?.market?.id)).size===data.rows.length&&data.rows.every(r=>typeof r?.market?.id==='string'&&(!r.chart||typeof r.chart==='object'&&r.chart.event===r.market.event&&fields.every(k=>r.chart[k]===undefined||validPairs(r.chart[k]))));}
  function receiver(){
    let data,session,sequence=0;const retired=new Set();
    function accept(frame){
      try{
        if(frame?.schema!==1||typeof frame.session!=='string'||!Number.isInteger(frame.sequence)||frame.sequence<1||retired.has(frame.session))return null;
        if(frame.kind==='full'){
          if(!validBoard(frame.data)||frame.session===session&&frame.sequence<sequence)return null;
          if(session&&session!==frame.session){retired.add(session);if(retired.size>8)retired.delete(retired.values().next().value);}
          session=frame.session;sequence=frame.sequence;data=frame.data;return data;
        }
        if(frame.kind!=='delta'||frame.session!==session||frame.base!==sequence||frame.sequence!==sequence+1||!Array.isArray(frame.order)||new Set(frame.order).size!==frame.order.length||!Array.isArray(frame.rows))return null;
        const rows=new Map(data.rows.map(r=>[r.market.id,r])),seen=new Set();
        for(const p of frame.rows){
          if(!p||seen.has(p.id)||!frame.order.includes(p.id))return null;seen.add(p.id);
          if(p.value){if(p.value.market?.id!==p.id)return null;rows.set(p.id,p.value);continue;}
          const old=rows.get(p.id);if(!old)return null;const next={...(p.extra||rest(old,['market','chart'])),market:p.market||old.market,chart:old.chart};
          if(next.market.id!==p.id)return null;
          if(p.chart){
            if(Object.hasOwn(p.chart,'value'))next.chart=p.chart.value;
            else{
              if(!old.chart)return null;next.chart={...(p.chart.meta||rest(old.chart,fields))};
              for(const field of fields){
                const delta=p.chart[field],prior=old.chart[field];
                if(!delta){if(prior!==undefined)next.chart[field]=prior;continue;}
                if(delta.remove===true)continue;
                if(Object.hasOwn(delta,'value'))next.chart[field]=delta.value;
                else if(Number.isInteger(delta.at)){
                  if(!Array.isArray(prior)||delta.at<0||!Number.isInteger(delta.remove)||delta.remove<0||delta.at+delta.remove>prior.length||!validPairs(delta.add))return null;
                  next.chart[field]=[...prior.slice(0,delta.at),...delta.add,...prior.slice(delta.at+delta.remove)];
                }
                else{if(!Array.isArray(prior)||!Number.isInteger(delta.cut)||delta.cut<0||delta.cut>prior.length||!validPairs(delta.add))return null;next.chart[field]=[...prior.slice(delta.cut),...delta.add];}
              }
            }
          }
          rows.set(p.id,next);
        }
        const next={...frame.top,rows:frame.order.map(id=>rows.get(id))};if(!validBoard(next))return null;
        data=next;sequence=frame.sequence;return data;
      }catch{return null;}
    }
    return {accept,seen:frame=>frame?.schema===1&&(retired.has(frame.session)||frame.session===session&&Number.isInteger(frame.sequence)&&frame.sequence>0&&frame.sequence<=sequence)};
  }
  globalThis.MatchdayFifteenWire=Object.freeze({publisher,receiver});
})();
