import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const source = name => readFileSync(new URL(`../extension/${name}`, import.meta.url), 'utf8');
function page(html, path = '/category/sports/all-sports') {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { url: 'https://kalshi.com' + path, runScripts: 'outside-only' });
  dom.window.eval(source('settings.js'));
  dom.window.eval(source('basketball-series.js'));
  dom.window.eval(source('sport-series.js'));
  dom.window.eval(source('rules.js'));
  dom.window.eval(source('visibility.js'));
  return dom;
}
const wait = () => new Promise(resolve => setTimeout(resolve, 160));
const hidden = (w, id) => w.document.getElementById(id)?.hasAttribute('data-matchday-hidden');

test('recognizes all NBA ticker families, league routes, and team matchups without matching other sports', () => {
  const dom = page(''); const r = dom.window.MatchdayRules;
  for (const ref of ['/markets/kxnbapts/example/KXNBAPTS-26NOV22', '/hubs/nba', '/category/sports/basketball/nba/games', '/cdn-images/KXNBA3PT.webp', '/markets/KXNBAFINALS/champion', '/markets/%6Bxnbagame/example']) assert.ok(r.blockedReference(ref), ref);
  for (const text of ['NBA', 'NBA Finals', 'Boston Celtics', 'GS Warriors vs BOS Celtics', 'Lakers @ Warriors', 'National Basketball Association']) assert.ok(r.blockedText(text), text);
  for (const text of ['Jazz concert', 'Heat wave', 'Sacramento weather', 'NY Rangers vs LA Kings']) assert.equal(r.blockedText(text), false, text);
  for (const ref of ['/markets/kxnflgame/x', '/hubs/nhl', '/category/sports/soccer']) assert.equal(r.blockedReference(ref), false, ref);
  assert.equal(r.blockedPage('https://kalshi.com/search?q=NBA'), false);
  assert.equal(r.blockedPage('https://pro.kalshi.com/?ticker=KXNBAGAME-TEST'), true);
  assert.equal(r.blockedPage('https://kalshi.com/combos/games/celtics-vs-warriors/game-lines'), true);
  dom.window.close();
});

test('hides full market cards, odds, buttons, carousel groups, sidebar and related links while preserving NFL and hockey', () => {
  const dom = page(`<main id="main"><nav><a id="navnba" href="/hubs/nba">NBA</a><a id="navnfl" href="/hubs/nfl">NFL</a></nav>
    <div class="inline-flex"><div id="carousel"><a href="/hubs/nba">NBA 3 of 13</a><div><div class="card-surface"><a href="/markets/kxnbagame/nba-game/test"></a><span>Celtics</span><button>58%</button></div></div></div><div id="nflcarousel"><a href="/hubs/nfl">NFL</a><a href="/markets/kxnflgame/game/test">NFL game</a></div></div>
    <div id="grid"><div id="nba" data-testid="market-tile"><div><a href="/markets/kxnbagame/nba-game/test"><h2>BOS Celtics vs GS Warriors</h2></a><a href="/category/sports/basketball/nba/games">NBA</a></div><button>Buy 58%</button></div>
    <div id="nfl" data-testid="market-tile"><a href="/markets/kxnflgame/game/test">Vikings vs 49ers</a><button>Buy 20%</button></div>
    <div id="hockey" data-testid="market-tile"><a href="/markets/kxnhlgame/game/test">NY Rangers vs LA Kings</a><button>Buy</button></div></div>
    <footer id="footer"><a id="related" href="/markets/kxnbapts/props/test">Player points</a><a id="other" href="/markets/kxnflgame/game/test">NFL game</a></footer></main>`);
  dom.window.eval(source('filter.js'));
  for (const id of ['navnba', 'carousel', 'nba', 'related']) assert.ok(hidden(dom.window, id), id);
  for (const id of ['main', 'grid', 'nfl', 'nflcarousel', 'hockey', 'footer', 'navnfl', 'other']) assert.equal(hidden(dom.window, id), false, id);
  dom.window.close();
});

test('hides image-only NBA promotions, plain NBA labels, search options, notifications and table rows', () => {
  const dom = page(`<div id="promotion" class="card-surface"><img src="/cdn-images/series-images-webp/KXNBAGAME.webp"><button>Open</button></div>
    <div id="result" role="option">Lakers vs Celtics <button>Open</button></div>
    <ul><li id="notification">NBA game is starting</li><li id="safe">NFL game is starting</li></ul>
    <table><tr id="row"><td><a href="/markets/kxnbapts/example/test">Points</a></td><td><button>Buy</button></td></tr></table>`);
  dom.window.eval(source('filter.js'));
  for (const id of ['promotion', 'result', 'notification', 'row']) assert.ok(hidden(dom.window, id), id);
  assert.equal(hidden(dom.window, 'safe'), false);
  dom.window.close();
});

test('observes new content and restores a virtualized card when it becomes an NFL game', async () => {
  const dom = page('<main id="main"></main>'); const w = dom.window;
  w.eval(source('filter.js'));
  w.document.querySelector('main').innerHTML = '<div data-testid="market-tile" id="recycled"><a href="/markets/kxnbagame/x/test">NBA</a><button>50%</button></div>';
  await wait(); assert.ok(hidden(w, 'recycled'));
  w.document.querySelector('#recycled').innerHTML = '<a href="/markets/kxnflgame/x/test">NFL</a><button>50%</button>';
  await wait(); assert.equal(hidden(w, 'recycled'), false);
  w.document.querySelector('#recycled a').setAttribute('href', '/markets/kxnbapts/x/test');
  await wait(); assert.ok(hidden(w, 'recycled'));
  w.close();
});

test('covers direct NBA pages and restores other pages after client-side navigation', async () => {
  const dom = page('<main>Order ticket</main>', '/markets/kxnbagame/game/test'); const w = dom.window;
  w.eval(source('filter.js'));
  assert.ok(w.document.documentElement.hasAttribute('data-matchday-blocked-page'));
  assert.match(w.document.querySelector('#matchday-page').textContent, /Basketball is hidden/);
  w.history.pushState({}, '', '/hubs/nfl');
  w.dispatchEvent(new w.PopStateEvent('popstate')); await wait();
  assert.equal(w.document.documentElement.hasAttribute('data-matchday-blocked-page'), false);
  assert.equal(w.document.querySelector('#matchday-page'), null);
  w.close();
});

test('does not hide mixed-sport articles or execute text inside scripts', () => {
  const dom = page('<article id="mixed"><a id="nbalink" href="/markets/kxnbagame/x/test">NBA</a><a href="/markets/kxnflgame/x/test">NFL</a></article><script id="data">NBA</script>');
  dom.window.eval(source('filter.js'));
  assert.equal(hidden(dom.window, 'mixed'), false);
  assert.ok(hidden(dom.window, 'nbalink'));
  assert.equal(hidden(dom.window, 'data'), false);
  dom.window.close();
});

test('NBA back links in combo headers do not hide the surrounding navigation or search controls', () => {
  const dom = page('<div id="header"><h1>Combo builder</h1><div id="controls"><button>Search combos</button><a id="back" href="/markets/kxnbagame/game/test">Back</a></div><div id="sports"><a href="/combos/football/nfl/moneyline">Football</a><a id="basketball" href="/combos/basketball/nba/moneyline">Basketball</a></div></div>', '/combos');
  dom.window.eval(source('filter.js'));
  for (const id of ['header', 'controls', 'sports']) assert.equal(hidden(dom.window, id), false, id);
  for (const id of ['back', 'basketball']) assert.ok(hidden(dom.window, id), id);
  dom.window.close();
});

test('NBA combo game pages and browser titles stay out of view', () => {
  const dom = page('<h1>Celtics vs Warriors</h1><button>Trade</button>', '/combos/games/celtics-vs-warriors/game-lines');
  dom.window.eval(source('filter.js'));
  assert.ok(dom.window.document.documentElement.hasAttribute('data-matchday-blocked-page'));
  assert.equal(dom.window.document.title, 'Basketball hidden · Matchday');
  dom.window.close();
});

test('all basketball leagues, international series and March Madness are hidden while NCAA football, soccer and hockey remain', () => {
  const dom = page(''); const r = dom.window.MatchdayRules;
  for (const ref of ['/hubs/college-basketball-m','/hubs/college-basketball-w','/category/sports/basketball','/markets/kxwnbagame/x/test','/markets/kxncaambgame/x/test','/markets/kxncaawbgame/x/test','/markets/kxmarmad/x/test','/markets/kxwmarMad/x/test','/markets/kxmakemarmad/x/test','/markets/kxeuroleaguegame/x/test','/markets/kxacbgame/x/test','/markets/kxfibagame/x/test','/markets/kxwnblgame/x/test']) assert.ok(r.blockedReference(ref),ref);
  for (const label of ['Basketball','College Basketball (M)','College Basketball (W)','WNBA','NCAA Basketball','March Madness','FIBA']) assert.ok(r.blockedText(label),label);
  for (const ref of ['/hubs/college-football','/markets/kxncaafgame/x/test','/markets/kxargnacbbtts/x/test','/markets/kxnflgame/x/test','/markets/kxnhlgame/x/test','/category/sports/soccer']) assert.equal(r.blockedReference(ref),false,ref);
  dom.window.close();
});

test('college basketball carousel groups and cards disappear without hiding college football', () => {
  const dom = page('<main><div id="carousel"><a href="/category/sports/basketball/college-basketball-m">College Basketball (M)</a><a href="/markets/kxncaambgame/x/test">Seattle vs UC San Diego</a></div><div id="college" data-testid="market-tile"><a href="/markets/kxncaambgame/x/test">Seattle vs UC San Diego</a><button>Buy</button></div><div id="football" data-testid="market-tile"><a href="/markets/kxncaafgame/x/test">Seattle vs San Diego</a><button>Buy</button></div></main>');
  dom.window.eval(source('filter.js'));
  assert.ok(hidden(dom.window,'carousel'));assert.ok(hidden(dom.window,'college'));assert.equal(hidden(dom.window,'football'),false);
  dom.window.close();
});

test('changing hidden-sport settings restores basketball and hides another sport without reloading', async () => {
  const dom=page('<main><div id="basketball" data-testid="market-tile"><a href="/markets/kxnbagame/x/test">NBA</a><button>Buy</button></div><div id="hockey" data-testid="market-tile"><a href="/markets/kxnhlgame/x/test">Hockey</a><button>Buy</button></div></main>');
  const w=dom.window;let listener;
  w.chrome={storage:{local:{get:async()=>({})},onChanged:{addListener:fn=>{listener=fn;}}}};
  w.document.head.innerHTML=`<style>${source('filter.css')}</style>`;
  w.eval(source('filter.js'));await wait();
  assert.ok(hidden(w,'basketball'));assert.equal(hidden(w,'hockey'),false);
  listener({matchdayPreferences:{newValue:{hiddenSports:['hockey'],showUpcoming:true}}},'local');await wait();
  assert.equal(hidden(w,'basketball'),false);assert.ok(hidden(w,'hockey'));
  assert.ok(w.document.documentElement.hasAttribute('data-matchday-basketball-visible'));
  assert.notEqual(w.getComputedStyle(w.document.getElementById('basketball')).display,'none');
  dom.window.close();
});

test('a direct basketball page is restored when basketball hiding is switched off',async()=>{
  const dom=page('<main><h1>NBA game</h1></main>','/markets/kxnbagame/x/test');const w=dom.window;let listener;
  w.chrome={storage:{local:{get:async()=>({})},onChanged:{addListener:fn=>{listener=fn;}}}};
  w.eval(source('filter.js'));await wait();
  assert.ok(w.document.getElementById('matchday-page'));
  listener({matchdayPreferences:{newValue:{hiddenSports:[]}}},'local');await wait();
  assert.equal(w.document.getElementById('matchday-page'),null);
  assert.equal(w.document.documentElement.hasAttribute('data-matchday-blocked-page'),false);
  dom.window.close();
});
test('tennis is visible by default and can be hidden without hiding table tennis', async()=>{
  const dom=page('<main><div id="tennis" data-testid="market-tile"><a href="/markets/kxatpmatch/x/test">Tennis</a><button>Buy</button></div><div id="table" data-testid="market-tile"><a href="/markets/kxttmatch/x/test">Table Tennis</a><button>Buy</button></div></main>');
  const w=dom.window;let listener;
  w.chrome={storage:{local:{get:async()=>({})},onChanged:{addListener:fn=>{listener=fn;}}}};
  w.eval(source('filter.js'));await wait();assert.equal(hidden(w,'tennis'),false);
  listener({matchdayPreferences:{newValue:{hiddenSports:['basketball','tennis']}}},'local');await wait();
  assert.equal(hidden(w,'tennis'),true);assert.equal(hidden(w,'table'),false);
  assert.equal(w.MatchdayVisibility.page('https://kalshi.com/markets/kxitfdoubles/x/test',['tennis']),'Tennis');
  dom.window.close();
});

test('one price mutation scans only its card and leaves unrelated basketball hidden',async()=>{
 const cards=Array.from({length:500},(_,i)=>`<article id="c${i}"><a href="/markets/${i%5?'kxnflgame':'kxnbagame'}/test">${i%5?'NFL':'NBA'}</a><span class="price">50¢</span></article>`).join(''),dom=page('<main>'+cards+'</main>'),w=dom.window,timers=[];w.setTimeout=fn=>{timers.push(fn);return timers.length;};w.setInterval=()=>1;w.eval(source('filter.js'));assert.ok(hidden(w,'c0'));
 const query=w.Element.prototype.querySelectorAll,roots=[];w.Element.prototype.querySelectorAll=function(...args){roots.push(this);return query.apply(this,args);};w.document.querySelector('#c1 .price').textContent='51¢';await new Promise(setImmediate);while(timers.length)timers.shift()();assert.ok(roots.length);assert.ok(roots.every(r=>r!==w.document.documentElement&&r!==w.document.body&&r.tagName!=='MAIN'));assert.ok(roots.some(r=>r.id==='c1'));assert.ok(hidden(w,'c0'));assert.ok(hidden(w,'c495'));assert.equal(hidden(w,'c1'),false);w.close();
});

test('incremental scans re-evaluate hidden outer carousels on mixed additions removals and reused labels',async()=>{
 const dom=page('<main><div id="group"><a href="/hubs/nba">NBA</a><article id="nba"><a href="/markets/kxnbagame/x">NBA game</a></article></div><p id="alert">NBA update</p></main>'),w=dom.window,timers=[];w.setTimeout=fn=>{timers.push(fn);return timers.length;};w.setInterval=()=>1;const flush=async()=>{await new Promise(setImmediate);while(timers.length)timers.shift()();};w.eval(source('filter.js'));assert.ok(hidden(w,'group'));assert.ok(hidden(w,'alert'));
 w.document.querySelector('#group').insertAdjacentHTML('beforeend','<article id="nfl"><a href="/markets/kxnflgame/x">NFL game</a></article>');await flush();assert.equal(hidden(w,'group'),false);assert.equal(hidden(w,'nfl'),false);assert.ok(hidden(w,'nba'));
 w.document.querySelector('#nfl').remove();await flush();assert.ok(hidden(w,'group'));w.document.querySelector('#group').innerHTML='<a href="/hubs/nfl">NFL</a><article id="safe"><a href="/markets/kxnflgame/x">NFL</a></article>';await flush();assert.equal(hidden(w,'group'),false);assert.equal(hidden(w,'safe'),false);
 w.document.querySelector('#alert').firstChild.nodeValue='NFL update';await flush();assert.equal(hidden(w,'alert'),false);w.document.querySelector('#alert').firstChild.nodeValue='WNBA update';await flush();assert.ok(hidden(w,'alert'));w.close();
});

test('dirty-root overflow and time-bounded recovery retain full scans without new polling timers',async()=>{
 const dom=page('<main>'+Array.from({length:80},(_,i)=>`<article id="r${i}"><a href="/markets/kxnflgame/x">NFL</a></article>`).join('')+'</main>'),w=dom.window,timers=[],intervals=[];let clock=Date.now();w.Date.now=()=>clock;w.setTimeout=fn=>{timers.push(fn);return timers.length;};w.setInterval=(fn,ms)=>{intervals.push(ms);return 1;};w.eval(source('filter.js'));const query=w.Element.prototype.querySelectorAll,roots=[];w.Element.prototype.querySelectorAll=function(...a){roots.push(this);return query.apply(this,a);};
 for(const a of w.document.querySelectorAll('article a'))a.textContent='NBA';await new Promise(setImmediate);while(timers.length)timers.shift()();assert.ok(roots.includes(w.document.documentElement));assert.equal(w.document.querySelectorAll('article[data-matchday-hidden]').length,80);
 roots.length=0;clock+=60001;w.document.querySelector('#r0 a').textContent='NFL';await new Promise(setImmediate);while(timers.length)timers.shift()();assert.ok(roots.includes(w.document.documentElement));assert.equal(hidden(w,'r0'),false);assert.deepEqual(intervals,[300]);w.close();
});
