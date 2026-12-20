import {build} from 'esbuild';
import {mkdir, writeFile} from 'node:fs/promises';
import {readPolicies} from './policies.mjs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const cwd=fileURLToPath(new URL('.',import.meta.url));
const dir=resolve(cwd,'output');
const bundles=resolve(cwd,'bundles');
await Promise.all([dir,bundles].map(d=>mkdir(d,{recursive:true})));
const policies=readPolicies();
const banner="import { createRequire as makeRequire } from 'node:module'; const require = makeRequire(import.meta.url);";
async function pack(name,source,config){
  await build({
    stdin:{contents:source,resolveDir:cwd,loader:'js'}, bundle:true,format:'esm',platform:'node',
    target:'node22',conditions:['outrn-src'],external:['pg-native'],banner:{js:banner},
    outfile:resolve(bundles,name+'.mjs'),
  });
  if(name!=='seed') await writeFile(resolve(dir,name+'.mjs'),
    "import run from '../bundles/"+name+".mjs';\nexport default run;\nexport const config = "+config+";\n");
}
// Seed a best-effort snapshot so the first search need not wait for a scheduled run.
await pack('seed',`export {update} from './feeds.mjs';`,'{}');
const seed=[];
const production=process.env.NETLIFY==='true' && process.env.CONTEXT==='production';
if(production){
  const {update}=await import('./bundles/seed.mjs');
  await Promise.race([update(async row=>seed.push(row)),new Promise(done=>setTimeout(done,45000).unref())]);
}
const {unlink}=await import('node:fs/promises');
await unlink(resolve(bundles,'seed.mjs'));
const common=`import {getDeployStore} from '@netlify/blobs';
import {enabled,ids,snapshot} from './feeds.mjs';
const production=${production};
const store=()=>getDeployStore("outrn-public-events");`;
await pack('nearby',common+`
  import {handler} from './api.mjs';
  const seed=`+JSON.stringify(seed)+`;
  let cached;
  async function feeds(){
    if(!production) return [];
    if(cached && Date.now()<cached.until) return cached.rows.filter(row=>enabled(row.id));
    const timeout=new Promise(done=>setTimeout(()=>done(null),3500).unref());
    const rows=(await Promise.all(ids.filter(enabled).map(async id=>{
      const initial=snapshot(id,seed.find(x=>x.id===id));
      try{
        const value=snapshot(id,await Promise.race([store().get(id,{type:'json'}),timeout]));
        if(value && (!initial || value.time>=initial.time)) return value;
      }catch { /* The build snapshot has the same 12-hour expiry. */ }
      return initial;
    }))).filter(Boolean);
    cached={until:Date.now()+300000,rows};
    return rows;
  }
  export default handler(new Map(`+JSON.stringify(policies)+`), feeds);`,
  '{ path: "/v1/*" }');
await pack('refresh',common+`
  import {update} from './feeds.mjs';
  export default async () => {
    if(!production || !ids.some(enabled)) return;
    process.env.OUTRN_USER_AGENT ??= "OutRN/0.1 (+https://getoutrn.com)";
    const saved=[];
    // Persist each complete feed immediately. Do not let a slow host exceed
    // the scheduled function's 30-second ceiling or overwrite a later run.
    const deadline=Date.now()+24000;
    await Promise.race([
      update(async row=>{
        if(Date.now()>=deadline) return;
        const clean=snapshot(row.id,row);
        if(!clean) return;
        await store().setJSON(row.id,clean);
        saved.push(row.id);
      }),
      new Promise(done=>setTimeout(done,25000).unref()),
    ]);
    console.log("Refreshed public feeds",saved);
    if(!saved.length) throw new Error("No complete calendar reads");
  };`, '{ schedule: "8 */4 * * *" }');
const {default:serve}=await import('./output/nearby.mjs');
const areas=await serve(new Request('https://example.org/v1/areas'));
assert.equal(areas.status,200);
assert.equal((await areas.json()).defaultAreaId,'yonkers');
const {default:refresh}=await import('./output/refresh.mjs');
assert.equal(typeof refresh,'function');
const health=await serve(new Request('https://example.org/v1/coverage'));
assert.equal(health.status,200);
const status=await health.json();
console.log('Feed check',JSON.stringify({venues:status.venues,nextDay:status.eventsNext24h,feeds:seed.map(f=>[f.id,f.events.length])}));
// Exercise the actual packaged endpoint at several local hours. A late-night
// build must not treat the overnight lull as representative of the whole day.
const now=Date.now();
const hour=Number(new Intl.DateTimeFormat('en-US',{hourCycle:'h23',hour:'numeric',timeZone:'America/New_York'}).format(now));
const cases=[{}, {eventsOnly:true}];
for (const target of [11,17,20]){
  const delta=(24+target-hour)%24;
  const at=new Date(Math.floor((now+delta*3600000)/3600000)*3600000+30*60000).toISOString();
  cases.push({at,company:'friends'},{at,eventsOnly:true},{at,categories:['activity']},{at,categories:['live_music']});
}
for (const params of cases){
  const query=await serve(new Request('https://example.org/v1/recommendations',{
    method:'POST',body:JSON.stringify({areaId:'yonkers',windowMinutes:180,...params})
  }));
  assert.equal(query.status,200);
  const page=await query.json();
  console.log('Yonkers check',JSON.stringify(params),JSON.stringify(page.items.map(i=>[i.name,i.status])));
  if (page.page.nextCursor) {
    const more=await serve(new Request('https://example.org/v1/recommendations',{
      method:'POST',body:JSON.stringify({cursor:page.page.nextCursor})
    }));
    assert.equal(more.status,200);
  }
}
