(() => {
  "use strict";
  const visibility = globalThis.MatchdayVisibility;
  let preferences = MatchdaySettings.normalize();
  const blockedText = value => visibility.text(value,preferences.hiddenSports);
  const blockedReference = value => visibility.reference(value,preferences.hiddenSports);
  const blockedPage = value => visibility.page(value,preferences.hiddenSports);
  const CARD = '[data-testid="market-tile"],.card-surface,[data-testid*="market-card"],[data-testid*="event-card"],[data-testid*="search-result"],[role="option"],[role="row"],tr,article,li';
  const PROTECTED = 'html,body,main,header,nav,footer,aside,[role="main"],[role="navigation"],#main-content,#root,#__next,#matchday-companion,#matchday-page';
  const ATTRS = ['href', 'src', 'alt', 'title', 'aria-label', 'data-ticker', 'data-event-ticker', 'data-market-ticker', 'data-series-ticker', 'data-league'];
  const SEEDS = 'a,button,[role="option"],[role="tab"],h1,h2,h3,h4,img,[aria-label],[title],[data-ticker],[data-event-ticker],[data-market-ticker],[data-series-ticker],[data-league]';
  let timer;
  let lastURL = location.href;
  const own = n => n?.closest?.('#matchday-companion,#matchday-page');
  function marketLinks(node) { return [...node.querySelectorAll('a[href*="/markets/"],a[href*="/event/"]')]; }
  function mixedMarkets(node) {
    return marketLinks(node).some(a => !blockedReference(a.getAttribute('href')) && !blockedText(a.getAttribute('aria-label') || a.textContent || ''));
  }
  function unit(seed) {
    const card = seed.closest(CARD);
    if (card && !card.matches(PROTECTED) && !card.querySelector(PROTECTED) && !mixedMarkets(card)) return card;
    // Live carousel league heading + its cards. Stop at a mixed-sports container.
    if (seed.matches('a') && /\/(?:hubs|category\/sports)\//i.test(seed.getAttribute('href') || '') && blockedReference(seed.getAttribute('href'))) {
      const parent = seed.parentElement;
      if (parent && marketLinks(parent).length && !mixedMarkets(parent) && !parent.matches(PROTECTED)) return parent;
    }
    // Unknown card versions: a small bounded ancestor containing the same event and controls.
    for (let parent = seed.parentElement, depth = 0; parent && depth < 5; parent = parent.parentElement, depth++) {
      if (parent.matches(PROTECTED) || parent.querySelector(PROTECTED) || mixedMarkets(parent)) break;
      // A back-to-market link can sit beside unrelated header controls. Only
      // expand an unknown unit when its container also identifies itself as a card.
      if (parent.matches('[data-testid*="card"],[class*="card-"],[class*="-card"],[class*="tile"]') && parent.querySelector('button,[role="button"]') && marketLinks(parent).length && (parent.textContent || '').length < 1600) return parent;
    }
    return seed;
  }
  function isBlockedSeed(node) {
    return ATTRS.some(a => {
      const value = node.getAttribute(a) || '';
      if (a === 'href') return blockedReference(value) || blockedPage(value);
      return ['src', 'data-ticker', 'data-event-ticker', 'data-market-ticker', 'data-series-ticker'].includes(a) ? blockedReference(value) : blockedText(value);
    }) || ((node.textContent || '').length <= 240 && blockedText(node.textContent || ''));
  }
  function coverPage(covered) {
    document.documentElement.toggleAttribute('data-matchday-blocked-page', covered);
    const title = `${covered} hidden · Matchday`;
    if (covered && document.title !== title) document.title = title;
    else if (!covered && / hidden · Matchday$/.test(document.title)) document.title = 'Kalshi';
    let panel = document.getElementById('matchday-page');
    if (!covered) { panel?.remove(); return; }
    if (panel) {
      panel.setAttribute('aria-label',`${covered} content hidden`);
      panel.querySelector('h1').textContent = `${covered} is hidden.`;
      return;
    }
    if (!document.body) return;
    panel = document.createElement('div');
    panel.id = 'matchday-page';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', `${covered} content hidden`);
    const section = document.createElement('section');
    section.innerHTML = '<small>MATCHDAY</small><h1></h1><p>Change hidden sports in Matchday settings.</p><a href="https://kalshi.com/">Back to Kalshi</a>';
    section.querySelector('h1').textContent = `${covered} is hidden.`;
    panel.append(section);
    document.body.append(panel);
  }
  function observe() { observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat('class') }); }
  const dirtyRoots=new Set();let fullScan=true,lastFullAt=0;
  const CONTAINER=CARD+',[data-testid*="card"],[class*="card-"],[class*="-card"],[class*="tile"]';
  function touch(node,added=false){
    let root=node.nodeType===Node.TEXT_NODE?node.parentElement:node;
    if(!root?.isConnected||!root.matches||own(root)||root.matches(PROTECTED)&&!added)return;
    let parent=root;
    for(let depth=0;parent&&depth<6&&!parent.matches(PROTECTED);depth++,parent=parent.parentElement)if(parent.matches(CONTAINER))root=parent;
    // Reused or mixed rows may invalidate an already-hidden outer carousel.
    for(parent=root;parent&&!parent.matches(PROTECTED);parent=parent.parentElement)if(parent.hasAttribute('data-matchday-hidden'))root=parent;
    for(const other of dirtyRoots){if(other.contains(root))return;if(root.contains(other))dirtyRoots.delete(other);}
    dirtyRoots.add(root);if(dirtyRoots.size>64){fullScan=true;dirtyRoots.clear();}
  }
  function scan() {
    timer = undefined;
    observer.disconnect();
    try {
      const heading = document.querySelector('h1');
      const covered = blockedPage(location.href) || (/^\/(?:markets|combos\/games)\//i.test(location.pathname) && visibility.labels[preferences.hiddenSports.find(id=>visibility.textFor(id,heading?.textContent || ''))]) || '';
      coverPage(covered);
      const full=fullScan||Date.now()-lastFullAt>=60000;
      const roots=full?[document.documentElement]:[...dirtyRoots].filter(n=>n.isConnected&&!own(n));
      if(full)lastFullAt=Date.now();fullScan=false;dirtyRoots.clear();
      const hidden=new Set(),previous=new Set();
      for(const root of roots){
        if(root.hasAttribute('data-matchday-hidden'))previous.add(root);
        for(const node of root.querySelectorAll('[data-matchday-hidden]'))previous.add(node);
        const seeds=[...(root.matches(SEEDS)?[root]:[]),...root.querySelectorAll(SEEDS)];
        for(const node of seeds)if(!own(node)&&isBlockedSeed(node))hidden.add(unit(node));
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          const text=walker.currentNode,parent=text.parentElement;
          if(!parent||own(parent)||parent.closest('script,style,noscript,textarea,input,[contenteditable="true"]'))continue;
          if(text.nodeValue.length<=240&&blockedText(text.nodeValue)&&!parent.matches(PROTECTED))hidden.add(unit(parent));
        }
      }
      for(const node of previous)if(!hidden.has(node))node.removeAttribute('data-matchday-hidden');
      for(const node of hidden)node.setAttribute('data-matchday-hidden','');
    } finally { observe(); }
  }
  function schedule(full=false){if(full)fullScan=true;if(!timer)timer=setTimeout(scan,100);}
  const observer=new MutationObserver(records=>{
    let changed=false;
    for(const r of records){
      const target=r.target.nodeType===Node.TEXT_NODE?r.target.parentElement:r.target;if(own(target))continue;changed=true;
      touch(r.target);
      if(r.type==='childList')for(const node of r.addedNodes)touch(node,node.nodeType===Node.ELEMENT_NODE);
    }
    if(changed)schedule();
  });
  coverPage(blockedPage(location.href));observe();scan();
  addEventListener('popstate',()=>{coverPage(blockedPage(location.href));schedule(true);});
  addEventListener('hashchange',()=>{coverPage(blockedPage(location.href));schedule(true);});
  // Keep the existing navigation check; recovery full scans are mutation-driven.
  setInterval(()=>{if(location.href!==lastURL){lastURL=location.href;coverPage(blockedPage(lastURL));schedule(true);}},300);
  function applyPreferences(raw) {
    preferences = MatchdaySettings.normalize(raw);
    document.documentElement.toggleAttribute('data-matchday-basketball-visible',!preferences.hiddenSports.includes('basketball'));
    schedule(true);
  }
  if(globalThis.chrome?.storage?.local) {
    chrome.storage.local.get('matchdayPreferences').then(data=>applyPreferences(data.matchdayPreferences)).catch(()=>{});
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area === 'local' && changes.matchdayPreferences) applyPreferences(changes.matchdayPreferences.newValue);
    });
  }
})();
