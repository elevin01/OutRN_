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
const config=await readFile(resolve(dist,'_headers'),'utf8');
const csp=config.match(/^\s*Content-Security-Policy:\s*(.+)$/m)?.[1];
assert.ok(csp?.includes('script-src '+origin+'/_expo/static/js/'));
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
  if(r.isNavigationRequest()) {
    const html=await readFile(file,'utf8');
    const overlay='<script src="/hosting-overlay.js"></script>';
    return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':csp},body:html+overlay});
  }
  if(u.pathname==='/hosting-overlay.js') return route.fulfill({contentType:'application/javascript',
    body:'document.body.appendChild(document.createElement("iframe")).title="Test overlay"'});
  return route.fulfill({path:file}).catch(()=>route.abort());
});
async function checkVisibleIcons() {
  // A loaded face alone won't catch a missing character or a control using the body font.
  for(const [role,name,family,glyph] of [
    ['button','Save activity','feather','\uF124'], // bookmark
    ['tab','Every kind of place','material-community','\u{F018C}'], // compass-outline
  ]) {
    const control=page.getByRole(role,{name,exact:true});
    const icon=control.getByText(glyph,{exact:true});
    await icon.waitFor({state:'visible'});
    const count=await page.evaluate(async name=>(await document.fonts.load('20px "'+name+'"')).length,family);
    assert.ok(count>0,'Missing icon font: '+family);
    assert.ok(await icon.evaluate((el,family)=>{
      const style=getComputedStyle(el);
      const box=el.getBoundingClientRect();
      const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
      return style.fontFamily.split(',')[0].replace(/["']/g,'').trim()===family &&
        el.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
        el.closest('[role="button"],[role="tab"]')?.contains(hit);
    },family),'Expected a visible '+family+' glyph in '+name);
  }
}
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
  assert.equal(await page.locator('iframe[title="Test overlay"]').count(),0);
  await checkVisibleIcons();
  console.log('Mobile WebKit after setup', (await page.locator('body').innerText()).slice(0,350));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.goto(origin+'/');
  await page.waitForTimeout(2500);
  const body=await page.locator('body').innerText();
  console.log('Mobile WebKit after relaunch',body.slice(0,350));
  assert.ok(body.trim() && !body.includes('Surprise me') && !body.includes('Try again'));
  await checkVisibleIcons();
  assert.deepEqual(errors,[]);
} catch(e) {
  console.log((await page.locator('body').innerText()).slice(0,450));
  throw e;
} finally { mock.timers.reset(); await browser.close(); }
