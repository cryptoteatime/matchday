import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

// Audit the actual index, not every untracked file in a personal installation.
const paths=execFileSync('git',['ls-files','--cached','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
if(!paths.length)throw Error('No staged/tracked public files to audit');
const allowedReports=new Set(['reports/prediction-experiment-1.json','reports/fifteen-calibration-candidate-1.json','reports/sports-comparison-plan-1.json','reports/verification-1.63.0.md','reports/verification-1.64.0.md','reports/verification-1.65.0.md','reports/verification-1.66.0.md','reports/verification-1.67.0.md','reports/verification-1.68.0.md','reports/verification-1.69.0.md','reports/verification-1.70.0.md','reports/verification-1.71.0.md','reports/verification-1.72.0.md','reports/verification-1.73.0.md','reports/verification-1.74.0.md','reports/blue-timing-plan-1.json','reports/verification-1.75.0.md','reports/verification-1.76.0.md','reports/verification-1.77.0.md','reports/verification-1.77.1.md','reports/verification-1.77.2.md','reports/verification-1.77.3.md','reports/verification-1.77.4.md']);
const privateValues=new Set();
allowedReports.add('reports/blue-indicator-plan-1.json');
allowedReports.add('reports/verification-1.77.4-blue-indicator-review.md');
allowedReports.add('reports/verification-1.77.5.md');
allowedReports.add('reports/verification-1.77.6.md');
allowedReports.add('reports/verification-1.77.7.md');
allowedReports.add('reports/verification-1.77.8.md');
allowedReports.add('reports/verification-1.77.9.md');
allowedReports.add('reports/verification-1.77.10.md');
allowedReports.add('reports/verification-1.77.11.md');
allowedReports.add('reports/verification-1.77.12.md');
allowedReports.add('reports/verification-1.77.13.md');
allowedReports.add('reports/verification-1.77.16.md');
allowedReports.add('reports/verification-1.77.17.md');
allowedReports.add('reports/verification-1.77.18.md');
allowedReports.add('reports/verification-1.77.19.md');
allowedReports.add('reports/verification-1.77.20.md');
allowedReports.add('reports/verification-1.77.21.md');
allowedReports.add('reports/verification-1.77.22.md');
allowedReports.add('reports/verification-1.77.23.md');
allowedReports.add('reports/verification-1.78.0.md');
allowedReports.add('reports/verification-1.78.1.md');
allowedReports.add('reports/verification-1.78.2.md');
allowedReports.add('reports/verification-1.78.3.md');
allowedReports.add('reports/verification-1.78.4.md');
allowedReports.add('reports/verification-1.78.5.md');
allowedReports.add('reports/verification-1.78.6.md');
allowedReports.add('reports/verification-1.78.7.md');
allowedReports.add('reports/verification-1.78.8.md');
allowedReports.add('reports/verification-1.78.9.md');
allowedReports.add('reports/verification-1.78.10.md');
allowedReports.add('reports/verification-1.78.11.md');
allowedReports.add('reports/verification-1.78.12.md');
allowedReports.add('reports/verification-1.78.13.md');
allowedReports.add('reports/verification-1.79.0.md');
allowedReports.add('reports/verification-1.79.1.md');
allowedReports.add('reports/verification-1.79.2.md');
allowedReports.add('reports/verification-1.79.3.md');
allowedReports.add('reports/verification-1.79.4.md');
allowedReports.add('reports/verification-1.79.5.md');
allowedReports.add('reports/verification-1.79.6.md');
allowedReports.add('reports/verification-1.79.7.md');
function collect(v,key=''){
  if(typeof v==='string'&&/key|token|secret|pem/i.test(key)&&v.length>=12)privateValues.add(v);
  else if(v&&typeof v==='object')for(const [k,value] of Object.entries(v))collect(value,k);
}
for(const name of (existsSync('extension')?readdirSync('extension'):[]).filter(n=>n.endsWith('.local.json'))){try{collect(JSON.parse(readFileSync(join('extension',name),'utf8')));}catch{throw Error('Cannot audit local credential file safely');}}
const failures=[];
for(const name of paths){
  if(/^(?:extension|\.private)\//.test(name)||/(?:^|\/)(?:node_modules|dist|prediction-data|\.env)(?:\/|$)|\.local\.json$|\.(?:pem|key|log)$|^matchday-.*\.(?:jpg|png)$/.test(name)||name.startsWith('reports/')&&!allowedReports.has(name))failures.push(name+': excluded path');
  const bytes=execFileSync('git',['show',':'+name]);if(bytes.includes(0))continue;
  const text=bytes.toString('utf8');
  if(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]{80,}/.test(text))failures.push(name+': private key material');
  if(/\/Users\/|[A-Z0-9._%+-]+@(?:gmail|outlook|hotmail|icloud)\.com\b/i.test(text))failures.push(name+': personal path or email');
  if(/(?:api[_-]?key|auth[_-]?token|secret)\s*[=:]\s*["'][a-f0-9]{32}["']/i.test(text))failures.push(name+': possible embedded token');
  for(const value of privateValues)if(text.includes(value)){failures.push(name+': local credential value');break;}
}
if(failures.length)throw Error('Public audit failed:\n'+failures.join('\n'));
if(existsSync('dist/matchday-kalshi-focus.zip')){
  const sourceRoot='src/';
  const entries=execFileSync('unzip',['-Z1','dist/matchday-kalshi-focus.zip'],{encoding:'utf8'}).split('\n');
  if(entries.some(n=>/\.local\.json$|\.(pem|key)$|prediction-data|^reports\//.test(n)))throw Error('Private file in distributable');
  for(const name of entries.filter(Boolean)){
    if(!/^[a-z0-9-]+\.(?:js|css|html)$/.test(name)&&name!=='manifest.json'&&!/^icons\/(?:icon(?:16|32|48|128)\.png|settings\.svg)$/.test(name))throw Error('Unexpected distributable entry');
    if(!paths.includes(sourceRoot+name))throw Error('Untracked source in distributable');
    const bytes=execFileSync('unzip',['-p','dist/matchday-kalshi-focus.zip',name]);
    if(!bytes.equals(execFileSync('git',['show',':'+sourceRoot+name])))throw Error('ZIP differs from reviewed public index: '+name);
    if(name.endsWith('.js')&&/\/portfolio\/(?:events\/)?orders|MatchdayLiveExits|onExitCandidate/.test(bytes.toString()))throw Error('Execution code in public ZIP');
  }
}
console.log(`Public audit passed: ${paths.length} indexed files; no local credentials, personal paths or excluded exports.`);
