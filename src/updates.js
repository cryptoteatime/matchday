(() => {
  'use strict';
  const KEY='matchdayUpdateCheck',API='https://api.github.com/repos/cryptoteatime/matchday/releases/latest',BASE='https://github.com/cryptoteatime/matchday/releases/tag/',INTERVAL=12*3600000;
  const parts=v=>typeof v==='string'&&/^\d{1,4}(?:\.\d{1,4}){2,3}$/.test(v)?v.split('.').map(Number):null;
  function newer(a,b){const x=parts(a),y=parts(b);if(!x||!y)return false;for(let i=0;i<4;i++){if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0);}return false;}
  function release(raw){const v=typeof raw?.tag_name==='string'?raw.tag_name.replace(/^v/,''):'';return raw?.draft===false&&raw.prerelease===false&&parts(v)&&raw.html_url===BASE+raw.tag_name?{version:v,url:raw.html_url}:null;}
  function create({storage,fetch:request,version,now=Date.now}){
    let saved={},flight;
    const ready=storage.get(KEY).then(v=>{saved=v[KEY]||{};});
    const status=()=>({current:version,available:!!release(saved.release)&&newer(release(saved.release).version,version),...(release(saved.release)||{}),checkedAt:Number.isFinite(saved.checkedAt)?saved.checkedAt:null,error:saved.error===true});
    async function read(){await ready;return status();}
    async function check({force=false}={}){
      await ready;if(flight)return flight;if(Number.isFinite(saved.cooldownUntil)&&now()<saved.cooldownUntil)return status();
      if(Number.isFinite(saved.nextAt)&&now()<saved.nextAt&&(!force||now()-(saved.attemptAt||0)<300000))return status();
      flight=(async()=>{
        const at=now();saved={...saved,attemptAt:at,nextAt:at+INTERVAL};await storage.set({[KEY]:saved});
        try{
          const response=await request(API,{credentials:'omit',redirect:'error',cache:'no-cache',signal:AbortSignal.timeout(8000),headers:{Accept:'application/vnd.github+json'}});
          if(!response.ok){const retry=Number(response.headers?.get('retry-after')),reset=Number(response.headers?.get('x-ratelimit-reset'))*1000;if([403,429].includes(response.status)){saved.nextAt=Math.max(saved.nextAt,Number.isFinite(retry)?at+retry*1000:0,Number.isFinite(reset)?reset:0);saved.cooldownUntil=saved.nextAt;}throw Error('Unavailable');}
          const data=await response.json(),valid=release(data);if(!valid)throw Error('Invalid release');saved={...saved,release:{tag_name:data.tag_name,html_url:valid.url,draft:false,prerelease:false},checkedAt:at,error:false,cooldownUntil:0};
        }catch{saved.error=true;}await storage.set({[KEY]:saved});return status();
      })().finally(()=>flight=undefined);return flight;
    }
    return {read,check};
  }
  globalThis.MatchdayUpdates=Object.freeze({create,newer,release,KEY,INTERVAL});
})();
