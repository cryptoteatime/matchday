import {createReadStream} from 'node:fs';
// Read one record at a time: raw motion journals may exceed V8's string limit.
// Retain only the original fields used by comparison replay, without changing timestamps.
export function comparisonRecord(r){
 const sample=s=>s&&Object.fromEntries(['at','seconds','yes','sourceAt','quoteAt','horizon','value','strike','sigma','df','effective','yesBid','yesAsk'].filter(k=>Object.hasOwn(s,k)).map(k=>[k,s[k]]));
 const model=m=>({anchors:Object.fromEntries(Object.entries(m.anchors||{}).map(([k,v])=>[k,sample(v)]))});
 return {id:r.id,asset:r.asset,open:r.open,close:r.close,outcome:r.outcome,modelVersion:r.modelVersion,...model(r),...(r.models?{models:Object.fromEntries(Object.entries(r.models).map(([k,m])=>[k,model(m)]))}:{})};
}
export async function readFifteenExport(input,{projectRecord=comparisonRecord}={}){
 const stream=typeof input==='string'?createReadStream(input,{encoding:'utf8'}):input;
 const out={},keys=new Set();let state='start',key,parts=[],depth=0,string=false,escape=false,kind;
 function start(next){parts=[];depth=0;string=false;escape=false;kind=next;state='token';}
 function finish(){const value=JSON.parse(parts.join(''));parts=[];
  if(kind==='key'){if(typeof value!=='string'||keys.has(value))throw Error('Invalid or duplicate export property');key=value;keys.add(key);state='colon';}
  else if(kind==='record'){out.records.push(projectRecord(value));state='record-separator';}
  else {out[key]=value;state='separator';}
 }
 for await(const chunk of stream){if(typeof chunk!=='string')throw Error('Expected UTF-8 JSON text');let from=-1;
  for(let i=0;i<chunk.length;i++){const ch=chunk[i];
   if(state!=='token'){
    if(/\s/.test(ch))continue;
    if(state==='start'){if(ch!=='{')throw Error('Expected export object');state='key-or-end';continue;}
    if(state==='end')throw Error('Trailing export data');
    if(state==='key-or-end'&&ch==='}'){state='end';continue;}
    if(state==='key-or-end'||state==='key'){if(ch!=='"')throw Error('Expected export property');start('key');from=i;}
    else if(state==='colon'){if(ch!==':')throw Error('Expected colon');state='value';continue;}
    else if(state==='value'){if(key==='records'){if(ch!=='[')throw Error('Expected records array');out.records=[];state='record-or-end';continue;}start('value');from=i;}
    else if(state==='record-or-end'&&ch===']'){state='separator';continue;}
    else if(state==='record-or-end'||state==='record'){if(ch!=='{')throw Error('Expected record object');start('record');from=i;}
    else if(state==='record-separator'){if(ch===','){state='record';continue;}if(ch===']'){state='separator';continue;}throw Error('Invalid records separator');}
    else if(state==='separator'){if(ch===','){state='key';continue;}if(ch==='}'){state='end';continue;}throw Error('Invalid export separator');}
   }
   if(from<0)from=i;
   if(!string&&depth===0&&(parts.length>0||i>from)&&/[\s,}]/.test(ch)){
    parts.push(chunk.slice(from,i));finish();from=-1;i--;continue;
   }
   let complete=false;
   if(string){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"'){string=false;if(depth===0)complete=true;}}
   else if(ch==='"')string=true;
   else if(ch==='{'||ch==='[')depth++;
   else if(ch==='}'||ch===']'){depth--;if(depth<0)throw Error('Invalid export nesting');if(depth===0)complete=true;}
   if(complete){parts.push(chunk.slice(from,i+1));finish();from=-1;}
  }
  if(state==='token'&&from>=0)parts.push(chunk.slice(from));
 }
 if(state!=='end'||!Array.isArray(out.records))throw Error('Incomplete export');return out;
}
