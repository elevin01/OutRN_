import {randomUUID} from 'node:crypto';
import {AreasResponse, RecommendationRequest, RecommendationResponse, RecommendationsBody} from '../../packages/contracts/src/index.ts';
import {haversineMetres, maxReachMetres, destinationMaxTravel, localClock} from '../../packages/core/src/index.ts';
import {recommend} from '../../packages/engine/src/recommend.ts';
import {FILTERS, LIMITS, PAGE_SIZE, SNAPSHOT_TTL_MINUTES} from '../../packages/api/src/config.ts';
import {ApiProblem, fromZod, invalid, isUuid} from '../../packages/api/src/errors.ts';
import {resolveAreaRequest} from '../../packages/api/src/service/context.ts';
import {toItem} from '../../packages/api/src/map/item.ts';
import {pageOf} from '../../packages/api/src/service/recommendations.ts';
import {photoCredit} from './venue-photos.mjs';
import {areas, catalogue, credits, details, lifetime, pier57OriginCatchments, stableId, timezone, venuePhotos} from './catalog.mjs';

const ttl = SNAPSHOT_TTL_MINUTES*60000;
const response = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}});
const areaList=AreasResponse.parse({
  areas:areas.map(a=>({id:a.slug,name:a.name,timezone,defaultTravelMode:a.travel_mode,center:{lat:a.lat,lon:a.lon}})),
  defaultAreaId:'yonkers',filters:FILTERS,limits:LIMITS,
});

// A cursor is returned only to the requesting phone and only in POST bodies. Never
// store search histories or rely on memory remaining warm between page requests.
// Replay against the same time and expire on any difference in facts or order.
function readPage(body,now) {
  if (!('cursor' in body)) return {request:body,runId:randomUUID(),time:+now,offset:0};
  let c;
  try { c=JSON.parse(Buffer.from(body.cursor,'base64url').toString('utf8')); } catch {}
  if(!c || !Number.isInteger(c.offset) || c.offset<0 || c.offset>300 || c.offset%PAGE_SIZE!==0 ||
    !Number.isSafeInteger(c.time) || c.time>+now || typeof c.runId!=='string' || !isUuid(c.runId) ||
    typeof c.fingerprint!=='string' || !isUuid(c.fingerprint) || !RecommendationRequest.safeParse(c.request).success)
    throw new ApiProblem('CURSOR_INVALID','Start another search.');
  if(c.time+ttl<=+now) throw new ApiProblem('CURSOR_EXPIRED','Refresh to see current plans.',{restart:c.request});
  return c;
}

export function search(body, now, feeds, policies, includeIndex) {
  const {request,runId,time,offset,fingerprint}=readPage(body,now);
  const area=areas.find(a=>a.slug===request.areaId);
  if(!area) throw invalid('areaId','Choose a supported area.');
  const generatedAt=new Date(time);
  const plan=resolveAreaRequest(area,request,generatedAt,{
    originCatchments:area.slug==='les'?pier57OriginCatchments:undefined,
  });
  const {ctx,resolved}=plan;
  if(Math.abs(+ctx.now-time)>86400000) throw invalid('at','Search for an outing within a day of now.');
  if(ctx.mode==='drive') {
    const h=localClock(ctx.now,timezone).hour;
    // Mirror the downtown and street parking rules in the Westchester and Bronx migration.
    if(area.slug==='bronx') ctx.parkingBufferMinutes=h>=1 && h<6 ? 10 : 15;
    else if(area.slug==='bronxville') ctx.parkingBufferMinutes=h>=18 || h<6 ? 5 : 8;
    else ctx.parkingBufferMinutes=area.slug==='scarsdale' ? 8 : 10;
  }
  // Match the engine’s longer reach for destination outings. Ordinary stops still use its local cap.
  const radius=maxReachMetres(ctx.mode,destinationMaxTravel(ctx.mode,ctx.windowMinutes),
    ctx.mode==='drive'?{parkingBufferForHour:()=>ctx.parkingBufferMinutes}:{})*1.05;
  const end=+ctx.now+ctx.windowMinutes*60000;
  const candidates=catalogue(ctx.now,now,feeds).filter(c=>haversineMetres(c.point,ctx.origin)<=radius &&
    (!c.occurrence || +c.occurrence.start<end));
  const slate=recommend(candidates,ctx,policies,{size:PAGE_SIZE,offset:0});
  const items=slate.ordered.slice(0,90).map(e=>toItem(e,ctx,venuePhotos(e.candidate.venueId,now)));
  const stamp=stableId(JSON.stringify(items));
  if(fingerprint && (stamp!==fingerprint || offset>=items.length))
    throw new ApiProblem('CURSOR_EXPIRED','Plans changed. Refresh for the latest listings.',{restart:plan.request});
  const cursor=o=>Buffer.from(JSON.stringify({request:plan.request,runId,time,offset:o,fingerprint:stamp})).toString('base64url');
  const tags=feeds.filter(f=>f && +now-f.time>=0 && +now-f.time<lifetime);
  const attributions=[...credits];
  if(tags.some(t=>t.source==='nyc_parks')) attributions.push('Events: NYC Parks (NYC Open Data)');
  if(tags.some(t=>t.source==='calendars')) attributions.push("Events: each library’s, town’s or park’s own calendar (linked on the event)");
  if(!tags.length) attributions.push('Venue guide only · live feeds unavailable');
  const result=pageOf({runId,request:plan.request,resolved,items,area:{id:area.slug,name:area.name,timezone},
    generatedAt,asOf:ctx.now,expiresAt:new Date(time+ttl),attributions,
    insufficient:slate.fewerThanThree ? {found:slate.items.length,wanted:PAGE_SIZE,relaxations:slate.relaxations}:null},offset);
  if(result.items.some(item=>item.photos.length)) result.attributions.push(photoCredit);
  if(result.page.nextCursor) result.page.nextCursor=cursor(offset+PAGE_SIZE);
  if(result.page.prevCursor) result.page.prevCursor=cursor(offset-PAGE_SIZE);
  if(includeIndex && !('cursor' in body)) {
    result.page.readyVenuePages=[];
    for(let i=PAGE_SIZE;i<items.length;i+=PAGE_SIZE){
      const placeIds=items.slice(i,i+PAGE_SIZE).filter(x=>x.status==='ready'&&x.kind==='venue').map(x=>x.placeId);
      if(placeIds.length) result.page.readyVenuePages.push({offset:i,cursor:cursor(i),placeIds});
    }
  }
  return RecommendationResponse.parse(result);
}

export function handler(policies, readFeeds, clock=()=>new Date()) {
  return async function serve(req) {
    try {
      const url=new URL(req.url), path=url.pathname;
      if(path==='/v1/areas' && req.method==='GET') return response(areaList);
      const now=clock();
      if(path==='/v1/recommendations' && req.method==='POST') {
        if(Number(req.headers.get('content-length'))>65536) throw invalid('body','Too large');
        const raw=await req.text();
        if(raw.length>65536) throw invalid('body','Too large');
        let body;
        try { body=JSON.parse(raw); } catch { throw invalid('body','Invalid JSON'); }
        const parsed=RecommendationsBody.safeParse(body);
        if(!parsed.success) throw fromZod(parsed.error);
        return response(search(parsed.data,now,await readFeeds(),policies,url.searchParams.get('include')==='readyVenuePages'));
      }
      if(req.method==='GET' && path.startsWith('/v1/places/')) {
        const id=path.slice('/v1/places/'.length);
        if(isUuid(id)){
          const c=catalogue(now,now,await readFeeds()).find(x=>x.venueId===id);
          if(c) return response(details(c,now));
        }
      }
      if(req.method==='GET' && path==='/v1/coverage') {
        const feeds=await readFeeds();
        const pool=catalogue(now,now,feeds);
        return response({asOf:now.toISOString(),venues:pool.filter(c=>c.kind==='venue').length,
          eventsNext24h:pool.filter(c=>c.occurrence && +c.occurrence.start>=+now && +c.occurrence.start<+now+86400000).length,
          calendars:feeds.filter(Boolean).map(f=>({id:f.id,updatedAt:new Date(f.time).toISOString(),active:+now>=f.time && +now-f.time<lifetime}))});
      }
      throw new ApiProblem('NOT_FOUND','This listing is unavailable.');
    } catch(err) {
      const issue=err instanceof ApiProblem ? err : new ApiProblem('INTERNAL','Search unavailable. Please try again.');
      return response(issue.body(),issue.status);
    }
  };
}
