import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {readFifteenExport,comparisonRecord} from '../scripts/lib/read-fifteen-export.js';
const chunks=(s,n)=>Readable.from(Array.from({length:Math.ceil(s.length/n)},(_,i)=>s.slice(i*n,(i+1)*n)));
test('large export reader handles every chunk boundary, escapes and exact comparison inputs without retaining journals',async()=>{
 const row={id:'KXBTC15M-A',asset:'BTC',open:1,close:900001,outcome:{at:900002,result:'yes'},modelVersion:'v',anchors:{120:{yes:.9,at:780001,quoteAt:780000,research:{motion:{text:'é🎾\\"hello',huge:'x'.repeat(5000)}}}},models:{v2:{anchors:{60:{at:840001,yes:.8,sourceAt:840000}}}},motionResearch:{samples:['unneeded']}};
 const data={schema:1,kind:'matchday-fifteen-paper',exportedAt:900003,summary:{comparison:{cohortRecords:[comparisonRecord(row)]}},records:[row,row]};const raw=JSON.stringify(data);assert.deepEqual((await readFifteenExport(chunks(raw,13),{projectRecord:r=>({id:r.id,first:r.anchors[120].research})})).records,data.records.map(r=>({id:r.id,first:r.anchors[120].research})));for(const n of [1,2,3,17,1024,raw.length]){const read=await readFifteenExport(chunks(raw,n));assert.deepEqual(read,{...data,records:data.records.map(comparisonRecord)});assert.doesNotMatch(JSON.stringify(read),/unneeded|huge|motion/);}
});
test('export reader rejects truncated, duplicate or malformed inputs instead of manufacturing records',async()=>{
 for(const s of ['{}','{"records":[{}]','{"records":[],"records":[]}','{"records":[{},]}','{"records":[],}','{"records":[]}x','{"records":[null]}','{"records":[],"exportedAt":1e}'])await assert.rejects(readFifteenExport(chunks(s,2)));
});
