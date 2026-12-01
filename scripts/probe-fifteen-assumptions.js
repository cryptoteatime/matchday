// A deterministic input-assumption probe, not an outcome backtest or new model.
import fs from 'node:fs';
import vm from 'node:vm';
import {conditionalAverageWindow} from './lib/average-window-shadow.js';
const context=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../extension/fifteen.js',import.meta.url),'utf8'),context);
const at=Date.parse('2026-11-28T06:00:00Z'),horizon=30;
const raw=t=>t<=-20?100.2+.001*Math.sin(t/7):99.8;
const averaged=t=>Array.from({length:60},(_,i)=>raw(t-i-1)).reduce((a,b)=>a+b,0)/60;
const m={id:'KXBTC15M-PROBE',event:'KXBTC15M-PROBE',asset:'BTC',open:at+horizon*1000-900000,close:at+horizon*1000,strike:100,comparison:'greater_or_equal',digits:2,method:'average60',quoteAt:at};
const c={event:m.event,method:m.method,receivedAt:at,points:Array.from({length:1801},(_,i)=>[(at+(i-1800)*1000),averaged(i-1800)])};
const p=context.MatchdayFifteen.estimate(m,c,at);
const shadow=conditionalAverageWindow({history:Array.from({length:61},(_,i)=>[i-60,raw(i-60)]),horizon,perSecondSigma:.001});
console.log(JSON.stringify({scenario:'Past raw index drops from about 100.2 to 99.8; hypothetical future raw value stays flat at 99.8 for 30 seconds.',currentRaw:raw(0),currentAverage:averaged(0),conditionalAverageIfRawStaysFlat:averaged(horizon),currentModelYes:p.yes,currentModelValue:p.value,currentModelSigma:p.sigma,offlineRawWindowCenter:shadow.mean,shadowKnownSamples:shadow.knownSamples,meaning:'The settlement statistic can continue moving even with no further raw-price move. The current zero-drift average forecast does not condition its center on the raw-to-average gap.',limits:'Synthetic mechanism only: flat future raw price is an imposed scenario, not a measured forecast or evidence of real-world calibration improvement.'},null,2));
