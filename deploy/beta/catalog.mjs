import {photoCredit, photosByVenue} from './venue-photos.mjs';
import {allowed, excluded} from './controls.mjs';
import {createHash} from 'node:crypto';
import {websiteUrl, haversineMetres, matchKey, isInterest, withoutStatusLabel} from '../../packages/core/src/index.ts';
import {GUIDE} from '../../packages/ingest/src/guide-data.ts';
import {guideFacts} from '../../packages/ingest/src/guide.ts';
import {guideEvents} from '../../packages/ingest/src/seasonal.ts';
import {eventFacts} from '../../packages/ingest/src/events.ts';
import {directionsUrl, textFrom, priceOf, ageLimitFrom, subtypeFrom, linksFrom} from '../../packages/api/src/map/values.ts';
import {placeHours} from '../../packages/api/src/map/hours.ts';
import {labelOf} from '../../packages/api/src/config.ts';
import {PlaceDetails} from '../../packages/contracts/src/index.ts';

export const timezone = 'America/New_York';
// Cover rounded fixes at the public south gate and along the pier rooftop.
// https://pier57nyc.com/rooftop/ and https://www.openstreetmap.org/node/9680980728
export const pier57OriginCatchments = [
  {lat:40.7428914,lon:-74.0091627,radiusM:150},
  {lat:40.74355,lon:-74.01081,radiusM:120},
];
export const areas = [
  ['yonkers','Yonkers',40.936,-73.878,4500,'drive'],
  // The phone selects the closest center. Leave room for boundary fixes
  // near Wakefield, City Island and Eastchester without moving the origin.
  ['bronx','The Bronx',40.852,-73.880,7500,'transit'],
  ['mount_vernon','Mount Vernon',40.9126,-73.8375,4500,'drive'],
  ['new_rochelle','New Rochelle',40.9115,-73.783,7000,'drive'],
  ['scarsdale','Scarsdale',40.9895,-73.8083,3500,'drive'],
  ['bronxville','Bronxville',40.941,-73.835,2500,'drive'],
  ['white_plains','White Plains',41.034,-73.764,3000,'drive'],
  ['pleasantville','Pleasantville',41.134,-73.793,2500,'drive'],
  ['irvington','Irvington',41.039,-73.868,3000,'drive'],
  ['smithtown','Smithtown',40.8555,-73.1945,10500,'drive'],
  ['les','Lower East Side',40.7185,-73.988,1500,'walk']
].map(([slug,name,lat,lon,radius_m,travel_mode]) =>
  ({slug,name,lat,lon,radius_m,travel_mode,timezone,id:slug,launch_state:'test'}));

export const credits = ['OutRN local guide · check venue links for changes', '© OpenStreetMap contributors'];
export const lifetime = 12 * 60 * 60 * 1000;
export function stableId(key) {
  // RFC 9562 v8 layout for opaque, stable ids across cold starts and rebuilds.
  const s = createHash('sha256').update(key).digest('hex');
  return [s.slice(0,8),s.slice(8,12),'8'+s.slice(13,16),'a'+s.slice(17,20),s.slice(20,32)].join('-');
}
export const venuePhotos = photosByVenue(stableId);
function values(rows) {
  return Object.fromEntries(rows.map(f=>[f.attribute,{
    value:f.value, confidence:f.confidence, evidenceClass:f.evidenceClass, validUntil:f.validUntil ?? null,
    independentSources:1, sources:[f.sourceId], verifiedAt:null, conflict:false,
  }]));
}
const defaults = {timezone, boost:0, excluded:false, hasLandmarkId:false};
export function venues(now) {
  if(!allowed('local_guide')) return [];
  return GUIDE.flatMap(v=>{
    if(excluded(v.name)) return [];
    const id=stableId('guide/'+v.key);
    const facts=guideFacts(v,id,'guide',now);
    return facts.length ? [{...defaults, kind:'venue', id, venueId:id, name:v.name, category:v.category,
      point:{lat:v.lat,lon:v.lon}, facts:values(facts)}] : [];
  });
}
function sameRoom(a,b) {
  return haversineMetres(a.place,b.place)<100 && matchKey(a.place.name)===matchKey(b.place.name);
}
function sameShow(a,b) {
  if (Math.abs(Date.parse(a.start)-Date.parse(b.start))>60000 || !sameRoom(a,b)) return false;
  const url = e => e.url?.split(/[?#]/)[0].replace(/\/$/,'');
  const short = s => matchKey(withoutStatusLabel(s)).replace(/^(live music |concert |canceled |cancelled |sold out )+/,'');
  const x=short(a.title), y=short(b.title);
  return (url(a) && url(a)===url(b)) || x===y ||
    (Math.min(x.length,y.length)>=8 && (x.includes(y)||y.includes(x)));
}
export function combine(guide, feeds, now) {
  const shows = (allowed('local_guide') ? guide : []).filter(e=>e.place?.name && !excluded(e.place.name)).map(e=>({...e, source:'local_guide'}));
  const available = feeds.filter(f=>f && allowed(f.source,f.id) && f.time<=+now && +now-f.time < lifetime);
  for (const f of available) for (const e of f.events) {
    if (!e.place?.name || excluded(e.place.name) || !e.url || !websiteUrl(e.url) || !e.url.startsWith('https://')) continue;
    const i=shows.findIndex(a=>(a.source===f.source && a.id===e.id) || sameShow(a,e));
    // Keep cancellations as tombstones until all sources have been compared.
    if (i<0) shows.push({...e,source:f.source});
    else if (e.status==='cancelled'||e.status==='sold_out') shows[i]={...shows[i],status:e.status};
  }
  return shows.filter(e=>!e.status || e.status==='scheduled');
}
export function catalogue(at, actualNow, feeds) {
  const guide=areas.flatMap(a=>guideEvents(at,a.slug));
  const events=combine(guide,feeds,actualNow).flatMap(e=>{
    if (!e.place?.name) return [];
    const start=new Date(e.start), end=e.end ? new Date(e.end) : null;
    if (!Number.isFinite(+start) || (end && !(end>start)) || +(end ?? start)<=+at) return [];
    const {lat,lon,name}=e.place;
    const id=stableId(e.source+'/'+e.id);
    const venueId=stableId('site/'+matchKey(name)+'/'+lat+'/'+lon);
    const checked={input:e,start,end,url:websiteUrl(e.url),kinds:(e.kinds??[]).filter(isInterest),venueId:null,index:0};
    const facts=values(eventFacts(checked,id,true,e.source,'published',actualNow));
    return [{...defaults,kind:'occurrence',id,venueId,venueName:name,name:e.title,category:'event_site',
      point:{lat,lon},facts,occurrence:{id,title:e.title,start,end,entryCutoff:e.entryCutoff ? new Date(e.entryCutoff) : null,
        lateEntry:e.lateEntry??null,status:'scheduled'}}];
  });
  return [...venues(at),...events];
}

export function details(c, now) {
  const f=c.facts;
  const website=websiteUrl(textFrom(f.website?.value));
  const event=c.kind==='occurrence';
  const hours=event ? undefined : f.opening_hours;
  const schedule=hours?.value?.osm;
  const summary=schedule ? 'Published schedule · check exceptions with the venue' : 'Check the listing for admission times';
  const hoursNow=hours?.validUntil && hours.evidenceClass==='published' && !hours.conflict
    ? placeHours(hours.value,now,timezone,c.point,hours.validUntil) : null;
  const photos=venuePhotos(c.venueId,now);
  return PlaceDetails.parse({
    id:c.venueId,name:c.venueName??c.name,category:{id:c.category,label:labelOf(c.category)},
    subtype:subtypeFrom(f.subtype?.value),timezone,location:c.point,address:textFrom(f.address?.value),
    photos,aerial:null,status:'unknown',hoursNow:hoursNow && hoursNow.state!=='unknown' ? hoursNow : {state:'unknown',closesAt:null,opensAt:null,summary},
    price:priceOf(event ? undefined : f.price),ageLimit:ageLimitFrom(event ? undefined : f.age_limit),
    facts:[{attribute:'opening_hours',label:'Hours',value:schedule??'Not listed',detail:summary,
      provenance:{sources:schedule?[{id:'local_guide',label:'OutRN local guide'}]:[],evidence:schedule?'published':'missing',
        confidence:schedule ? f.opening_hours.confidence : null,verifiedAt:null,sourceUpdatedAt:null,
        retrievedAt:null,dueForRecheck:false,conflict:false,freshness:null,summary}}],
    contact:{websiteUrl:event?null:website,phone:textFrom(f.phone?.value)},parkingNearby:null,
    actions:{directionsUrls:Object.fromEntries(['walk','transit','drive'].map(m=>[m,directionsUrl(c.point,m)])),
      links:linksFrom(f.links?.value,website)},asOf:now.toISOString(),attributions:photos.length?[...credits,photoCredit]:credits,
  });
}
