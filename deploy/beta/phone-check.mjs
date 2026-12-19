// Use Playwright's mobile WebKit engine against the published JS and real function.
// Fulfill the synthetic origin in-process to avoid sending test requests to a live site.
import {webkit,devices} from 'playwright';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import handle from './output/nearby.mjs';
import {mock} from 'node:test';

const origin='https://phone.example.invalid';
const dist=resolve('apps/mobile/dist');
// Exercise the exported app under the same script restrictions as the phone link.
const config=await readFile('netlify.toml','utf8');
const csp=config.match(/^\s*Content-Security-Policy\s*=\s*"([^"]+)"/m)?.[1];
assert.match(csp ?? '',/(?:^|;)\s*script-src 'self'\s*(?:;|$)/);
const browser=await webkit.launch();
const page=await browser.newPage({...devices['iPhone 15'],timezoneId:'America/New_York'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
const searches=[];
await page.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==origin) return route.abort();
  if(u.pathname.startsWith('/v1/')){
    const response=await handle(new Request(r.url(),{method:r.method(),body:r.postData()??undefined}));
    const body=await response.text();
    console.log('Phone API',r.method(),u.pathname,response.status);
    if(u.pathname==='/v1/recommendations') searches.push(JSON.parse(body));
    return route.fulfill({status:response.status,contentType:'application/json',body});
  }
  const file=resolve(dist,r.isNavigationRequest()?'index.html':decodeURIComponent(u.pathname.slice(1)));
  if(!file.startsWith(dist+sep)) return route.abort();
  const headers=r.isNavigationRequest() ? {'Content-Security-Policy':csp} : {};
  return route.fulfill({path:file,headers}).catch(()=>route.abort());
});
try {
  // Fix both clocks so overnight CI also exercises real daytime inventory.
  const midday=new Date('2026-12-19T16:35:00Z');
  mock.timers.enable({apis:['Date'],now:+midday});
  await page.clock.setFixedTime(midday);
  page.setDefaultTimeout(18000);
  await page.goto(origin+'/');
  const tap=label=>page.getByText(label,{exact:true}).first().tap();
  await tap('Surprise me');
  await tap('Drive');
  await tap('Choose an area instead');
  const answer=page.waitForResponse(r=>r.url().startsWith(origin+'/v1/recommendations'));
  await tap('Yonkers');
  assert.equal((await answer).status(),200);
  assert.ok(searches[0].items.length>0);
  await page.waitForTimeout(1400);
  for(const family of ['feather','material-community']) {
    const count=await page.evaluate(async name=>(await document.fonts.load('20px "'+name+'"')).length,family);
    assert.ok(count>0,'Missing icon font: '+family);
  }
  console.log('Mobile WebKit after setup', (await page.locator('body').innerText()).slice(0,350));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.goto(origin+'/');
  await page.waitForTimeout(2500);
  const body=await page.locator('body').innerText();
  console.log('Mobile WebKit after relaunch',body.slice(0,350));
  assert.ok(body.trim() && !body.includes('Surprise me') && !body.includes('Try again'));
  assert.deepEqual(errors,[]);
} catch(e) {
  console.log((await page.locator('body').innerText()).slice(0,450));
  throw e;
} finally { mock.timers.reset(); await browser.close(); }
