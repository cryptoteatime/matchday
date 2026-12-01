(() => {
  'use strict';
  const categories = [
    {id:'basketball',label:'Basketball'},
    {id:'soccer',label:'Soccer'},
    {id:'nfl',label:'NFL'},
    {id:'ncaaf',label:'NCAA Football'},
    {id:'hockey',label:'Hockey'},
    {id:'tennis',label:'Tennis'}
  ];
  function normalize(raw) {
    const ids = categories.map(c=>c.id);
    return {
      hiddenSports: Array.isArray(raw?.hiddenSports) ? [...new Set(raw.hiddenSports.filter(id=>ids.includes(id)))] : ['basketball'],
      showUpcoming: raw?.showUpcoming !== false,
      liveBackup: raw?.liveBackup !== false,
      marketMode: ['expanded','combos','all'].includes(raw?.marketMode)?raw.marketMode:'expanded'
    };
  }
  globalThis.MatchdaySettings = Object.freeze({categories,normalize});
})();
