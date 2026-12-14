(() => {
  'use strict';
  const validId=x=>typeof x==='string'&&/^[a-z0-9_-]{1,100}$/i.test(x);
  function normalize(raw) {
    const list=value=>Array.isArray(value)?[...new Set(value.filter(validId))]:[];
    const entered=list(raw?.entered);
    return {entered,muted:list(raw?.muted),exited:list(raw?.exited).filter(id=>!entered.includes(id)),confirmed:list(raw?.confirmed).filter(id=>entered.includes(id))};
  }
  function confirmedFinished(live) {
    const d=live?.details||{},status=[d.status,d.widget_status,d.match_status].join(' ').toLowerCase();
    return /\b(closed|finished|ended|complete|completed|final)\b/.test(status)&&
      !/\b(live|inprogress|in_progress|halftime|cancelled|canceled|postponed|suspended|delayed)\b/.test(status);
  }
  function eventTicker(url,base='https://kalshi.com') {
    try {
      const u=new URL(url,base);
      if(!/^(?:www\.|pro\.|trade\.)?kalshi\.com$/i.test(u.hostname)||!u.pathname.startsWith('/markets/')) return null;
      const last=decodeURIComponent(u.pathname.split('/').filter(Boolean).at(-1)).toUpperCase();
      return /^KX[A-Z0-9]+-[A-Z0-9-]+$/.test(last)?last:null;
    } catch{return null;}
  }
  function readPositions(doc,url) {
    if(doc.documentElement.hasAttribute('data-matchday-blocked-page')) return [];
    const location=new URL(url),main=doc.querySelector('main,[role="main"]');
    if(!main) return [];
    const result=new Set();
    if(/^\/portfolio\/?$/.test(location.pathname)) {
      const selected=main.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim()==='Positions';
      if(!selected) return [];
      for(const table of main.querySelectorAll('table')) {
        const headers=[...table.querySelectorAll('thead th')].map(el=>el.textContent.replace(/[↑↓↕]/g,'').trim());
        const contracts=headers.findIndex(text=>/^Contracts$/i.test(text));
        if(contracts<0) continue;
        for(const row of table.querySelectorAll('tbody tr')) {
          if(row.closest('[data-matchday-hidden]')) continue;
          const text=row.cells?.[contracts]?.textContent.trim().replace(/,/g,'');
          if(!/^-?\d+(?:\.\d+)?$/.test(text||'')||Math.abs(Number(text))===0) continue;
          const events=new Set([...row.querySelectorAll('a[href]')].map(a=>eventTicker(a.getAttribute('href'),url)).filter(Boolean));
          if(events.size===1)result.add([...events][0]);
        }
      }
    }

    return [...result].slice(0,201);
  }
  function readPositionSnapshot(doc,url) {
    const all=readPositions(doc,url),result={eventTickers:all.slice(0,200),complete:false,account:null,evidence:'portfolio-contracts'};
    const location=new URL(url),main=doc.querySelector('main,[role="main"]');
    if(!main||!/^\/portfolio\/?$/.test(location.pathname)||all.length>200||doc.documentElement.hasAttribute('data-matchday-blocked-page'))return result;
    const account=main.querySelector('a[href="/account/sub-accounts"]')?.getAttribute('aria-label');
    result.account=/^Sub-account (\d+)$/.exec(account||'')?.[1]||null;
    // Non-primary snapshots identify which read-only API account to poll. They
    // are not allowed to clear the primary account's positions from page DOM.
    if(!/^(?:[0-9]|[1-5][0-9]|6[0-3])$/.test(result.account||'')){result.eventTickers=[];return result;}
    if(result.account!=='0')return result;
    if(location.search)return result;
    const selected=main.querySelector('[role="tab"][aria-selected="true"]');
    const search=main.querySelector('input[aria-label="Search positions"]');
    if(selected?.textContent.trim()!=='Positions'||!search||search.value.trim())return result;
    if(main.getAttribute('aria-busy')==='true'||main.querySelector('[aria-busy="true"],[role="progressbar"],img[alt*="Loading" i],[data-matchday-hidden]'))return result;
    if([...main.querySelectorAll('[role="alert"],[role="status"]')].some(e=>/loading|error|failed|try again|unavailable/i.test(e.textContent)))return result;
    const paging=[...main.querySelectorAll('button,a[aria-label],[role="navigation"]')].some(e=>!e.disabled&&/^next$|^previous$|^prev$|next page|previous page|load more|show more|pagination|next positions|filter(?:ed)?(?: by)? (?:sport|category)|clear filters/i.test([e.getAttribute('aria-label'),e.textContent.trim()].join(' ')));
    if(paging||[...main.querySelectorAll('[aria-pressed="true"]')].some(e=>!/^Positions$/.test(e.textContent.trim())))return result;
    const tables=[...main.querySelectorAll('table')].filter(t=>[...t.querySelectorAll('thead th')].some(e=>/^Contracts$/i.test(e.textContent.replace(/[↑↓↕]/g,'').trim())));
    const emptyLabel=[...main.querySelectorAll('p,div,span')].some(e=>!e.closest('[hidden],[aria-hidden="true"]')&&doc.defaultView?.getComputedStyle(e).display!=='none'&&/^(?:no (?:open )?positions(?: yet)?|you (?:don't|do not) have any positions|you have no (?:open )?positions)[.!]?$/i.test(e.textContent.trim()));
    if(!tables.length&&emptyLabel&&!all.length&&!main.querySelector('a[href^="/markets/"],a[href^="https://kalshi.com/markets/"]')){result.complete=true;return result;}
    if(tables.length!==1)return result;
    const table=tables[0],headers=[...table.querySelectorAll('thead th')].map(e=>e.textContent.replace(/[↑↓↕]/g,'').trim()),contracts=headers.findIndex(t=>/^Contracts$/i.test(t));
    if(!/^Market$/i.test(headers[0]))return result;
    // Kalshi virtualizes this table. Zero top AND bottom spacers prove the rendered range covers the list.
    const bodies=[...table.querySelectorAll('tbody')],spacers=bodies.filter(b=>b.getAttribute('aria-hidden')==='true');
    const zeroSpacer=b=>b.querySelectorAll('tr').length===1&&b.querySelectorAll('td').length===1&&b.querySelector('td').style.height==='0px'&&!b.textContent.trim();
    if(spacers.length!==2||bodies[0]!==spacers[0]||bodies.at(-1)!==spacers[1]||!spacers.every(zeroSpacer))return result;
    const groups=bodies.filter(b=>b.hasAttribute('data-index'));
    if(bodies.length!==groups.length+2||groups.some((b,i)=>b.getAttribute('data-index')!==String(i)))return result;
    if(!groups.length&&!emptyLabel)return result;
    for(const group of groups) {
      const rows=[...group.querySelectorAll('tr')],detail=rows.filter(r=>r.cells.length===headers.length);
      if(!detail.length)return result; // A collapsed group is not an empty holding.
      for(const row of detail) {
        const value=row.cells[contracts]?.textContent.trim().replace(/,/g,'');
        const events=new Set([...row.querySelectorAll('a[href]')].map(a=>eventTicker(a.getAttribute('href'),url)).filter(Boolean));
        if(!/^-?\d+(?:\.\d+)?$/.test(value||'')||!Number.isFinite(Number(value))||events.size!==1)return result;
      }
    }
    result.complete=true;return result;
  }
  globalThis.MatchdayTracking=Object.freeze({normalize,validId,confirmedFinished,eventTicker,readPositions,readPositionSnapshot});
})();
