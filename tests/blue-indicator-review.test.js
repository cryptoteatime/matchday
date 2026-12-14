import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PLAN,reviewBlueIndicators,warningFlags} from '../scripts/review-blue-indicators.js';
import {record,data,fixtures} from './helpers/blue-indicator.js';
const plain=x=>JSON.parse(JSON.stringify(x));
test('frozen prospective plan selects independent rounds rather than many correlated assets and never uses old snapshots',()=>{
 assert.deepEqual(plain(PLAN),JSON.parse(fs.readFileSync(new URL('../reports/blue-indicator-plan-1.json',import.meta.url))));assert.ok(Object.isFrozen(PLAN.requirements));
 const rows=fixtures(99),before=JSON.stringify(rows),r=reviewBlueIndicators(data(rows));assert.equal(r.cohorts[0].status,'collecting');assert.equal(r.cohorts[0].mature.windows,99);assert.equal(JSON.stringify(rows),before);
 const crowded=Array.from({length:200},(_,i)=>{const r=record(0,{asset:'BTC'+i});return r;});const shared=reviewBlueIndicators(data(crowded));assert.equal(shared.cohorts[0].status,'collecting');assert.equal(shared.cohorts[0].mature.windows,1);
 const old=record(0);old.open-=900000;old.close-=900000;assert.equal(reviewBlueIndicators(data([old])).audit.oldRounds,1);
 const legacy=record(0);delete legacy.blueObservations[0].first.indicators;assert.equal(reviewBlueIndicators(data([legacy])).audit.legacyWithoutIndicators,1);
});
test('earliest whole-round prefix ignores outcomes, waits for every settlement, and replay ignores later rounds',()=>{
 const rows=fixtures(),extra=record(99,{asset:'ETH'});rows.push(extra);const pending=plain(rows);delete pending[1].outcome;
 const a=reviewBlueIndicators(data(pending)).cohorts[0];assert.equal(a.status,'resolving');assert.equal(a.pendingResults,1);assert.equal(a.selected.markets,101);
 const complete=reviewBlueIndicators(data(rows)).cohorts[0];assert.equal(complete.status,'reviewable');assert.equal(complete.selectionSha256,a.selectionSha256);assert.equal(complete.all.markets,101);
 const more=reviewBlueIndicators(data([...rows,record(100)])).cohorts[0];assert.equal(more.selectionSha256,complete.selectionSha256);assert.equal(more.cohortSha256,complete.cohortSha256);assert.deepEqual(more.warnings,complete.warnings);
 const unproven=plain(rows);unproven[0].outcome.nativeStatus='closed';assert.equal(reviewBlueIndicators(data(unproven)).cohorts[0].status,'resolving');
 const tooSoon=data(rows);tooSoon.exportedAt=rows[99].close+299999;assert.equal(reviewBlueIndicators(tooSoon).cohorts[0].status,'collecting');
});
test('side/comparison signs and explicit missingness keep warnings faithful to original blue evidence',()=>{
 const r=record(0),row={...r,signal:r.blueObservations[0].first};assert.equal(warningFlags(row).emaNotAligned,true);assert.equal(warningFlags(row).stochAgainst,true);assert.equal(warningFlags(row).stochAdverseCross,true);assert.equal(warningFlags(row).stochExtremeTurn,true);
 row.signal.side='no';assert.equal(warningFlags(row).emaNotAligned,false);assert.equal(warningFlags(row).emaSlopesAgainst,false);assert.equal(warningFlags(row).stochAgainst,false);
 row.signal.comparison='less';assert.equal(warningFlags(row).emaNotAligned,true);assert.equal(warningFlags(row).stochAgainst,true);
 const clear=record(1);assert.equal(warningFlags({...clear,signal:clear.blueObservations[0].first}).stochAdverseCross,false,'known adjacent samples with no crossover are clear');
 row.signal.indicators.ema=null;row.signal.indicators.stochRsi=null;row.signal.indicators.liquidity=null;assert.ok(Object.values(warningFlags(row)).every(v=>v===null));
 const malformed=record(0);malformed.blueObservations[0].first.indicators.quoteAt++;assert.equal(reviewBlueIndicators(data([malformed])).audit.invalidIndicators,1);
});
test('validation uses earlier hourly blocks for volume and reports caught losses, rejected winners and original-price returns',()=>{
 const rows=fixtures(),r=reviewBlueIndicators(data(rows)),g=r.cohorts[0];assert.equal(g.training.markets+g.validation.markets,100);assert.ok(g.validation.hourBlocks>=33);assert.ok(g.thresholds.rate['BTC|close'].threshold<20);
 const warning=g.warnings.find(x=>x.rule==='emaNotAligned');assert.ok(warning.flagged.losses>0);assert.ok(warning.flagged.wins>0);assert.equal(warning.known.markets,g.validation.markets);assert.equal(warning.lossRecall,warning.flagged.losses/g.validation.losses);assert.equal(warning.falseAlarmRate,warning.flagged.wins/g.validation.wins);assert.equal(warning.grossProfitChangeIfSkipped,-warning.flagged.grossQuotedProfit);assert.ok(warning.uncertainty?.hourBlocks>0);
 assert.equal(g.validation.markets,34);assert.equal(warning.flagged.markets,17);assert.equal(warning.flagged.losses,6);assert.equal(warning.flagged.wins,11);assert.equal(warning.lossRecall,.5);assert.equal(warning.falseAlarmRate,.5);assert.equal(warning.lossRateDifference,0);assert.ok(Math.abs(warning.grossProfitChangeIfSkipped-4.3)<1e-10,'six losses and eleven 10-cent wins = -4.30 at the original 90-cent asks');
 const changed=plain(rows);for(let i=67;i<100;i++)changed[i].blueObservations[0].first.indicators.liquidity.volume=1000000;const other=reviewBlueIndicators(data(changed)).cohorts[0];assert.deepEqual(other.thresholds,g.thresholds,'held-out volume cannot train its own cutoff');
 const missing=plain(rows);for(const r of missing)r.blueObservations[0].first.indicators.stochRsi=null;const m=reviewBlueIndicators(data(missing)).cohorts[0].warnings.find(x=>x.rule==='stochAgainst');assert.equal(m.missing,g.validation.markets);assert.equal(m.known.markets,0);assert.equal(m.lossRecall,null);assert.equal(m.enoughForReview,false);
 const allWin=rows.map(r=>({...r,outcome:{...r.outcome,result:'yes'}}));assert.equal(reviewBlueIndicators(data(allWin)).cohorts[0].status,'insufficient-losses');assert.equal(r.productionChanged,false);assert.equal(r.automaticPromotion,false);assert.equal(r.feesIncluded,false);
});
test('early, late, follow-up and model cohorts never pool; stale, future, Tracking and duplicate input fail closed',()=>{
 const r=record(0),b=r.blueObservations[0].first;r.blueObservations[0].final2m=plain(b);const f=r.blueObservations[0].final2m;Object.assign(f,{at:r.close-120000,sourceAt:r.close-121000,quoteAt:r.close-120200,seconds:120,horizon:121});Object.assign(f.indicators,{at:f.at,sourceAt:f.sourceAt,quoteAt:f.quoteAt,receivedAt:f.at-500});f.indicators.ema=null;f.indicators.stochRsi=null;f.indicators.liquidity=null;
 const late=record(1,{seconds:120});const input=data([r,late]),before=JSON.stringify(input),result=reviewBlueIndicators(input);assert.deepEqual(result.cohorts.map(g=>g.timing),['first-early','final2m','first-late']);assert.equal(JSON.stringify(input),before);
 const tracking=plain(r);tracking.blueObservations[0].final2m.mode='tracking';assert.equal(reviewBlueIndicators(data([tracking])).audit.tracking,1);
 const other=record(0);other.blueObservations[0].modelVersion+='-custom';assert.equal(reviewBlueIndicators(data([other])).audit.otherModels,1);
 const stale=record(0);stale.blueObservations[0].first.quoteAt-=12001;assert.equal(reviewBlueIndicators(data([stale])).audit.invalid,1);
 const future=record(0);future.blueObservations[0].first.indicators.receivedAt=future.close;assert.equal(reviewBlueIndicators(data([future])).audit.invalidIndicators,1);
 assert.throws(()=>reviewBlueIndicators(data([r,r])),/Duplicate/);r.blueObservations.push(plain(r.blueObservations[0]));assert.throws(()=>reviewBlueIndicators(data([r])),/Duplicate blue/);
});
test('new background observations enter the same fixed protocol with explicit provenance and unchanged original inputs',()=>{
 const rows=fixtures();for(const r of rows)r.blueObservations[0].first.origin='background-watchlist';const before=JSON.stringify(rows),g=reviewBlueIndicators(data(rows)).cohorts[0];assert.equal(g.status,'reviewable');assert.equal(g.all.markets,100);assert.equal(g.all.losses,34);assert.equal(JSON.stringify(rows),before);rows[0].blueObservations[0].first.origin='unknown';assert.equal(reviewBlueIndicators(data(rows)).audit.invalid,1);
});
