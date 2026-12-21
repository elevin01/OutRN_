import {allowed, excluded} from './controls.mjs';
import {EventsFile,eventInputSchema} from '../../packages/ingest/src/events.ts';
import {websiteUrl,isInterest} from '../../packages/core/src/index.ts';
import {readCalendar} from '../../packages/sources/src/calendars.ts';
import {fetchNycParksEvents} from '../../packages/sources/src/nycparks.ts';
import {nycParksEvents} from '../../packages/ingest/src/nyc-parks.ts';
import {CALENDAR_FEEDS, calendarEventInput, namesAnotherPlace} from '../../packages/ingest/src/calendars.ts';
import {timezone} from './catalog.mjs';

export const sources=[
  ...CALENDAR_FEEDS.filter(f=>['tuckahoe-library','eastchester-library','greenburgh-library',
    'dobbs-ferry-library','sheldrake','mamaroneck-library','read-sanctuary',
    'irvington-library','harrison-library','briarcliff-library'].includes(f.id)),
];
export const ids=['nyc-parks',...sources.map(f=>f.id)];
export function enabled(id) {
  return id==='nyc-parks' ? allowed('nyc_parks',id) :
    sources.some(f=>f.id===id && !excluded(f.name)) && allowed('calendars',id);
}

// A malformed or misplaced snapshot cannot replace a good seed. A valid empty feed can.
export function snapshot(id,row,now=Date.now()) {
  if(!enabled(id) || row?.id!==id || !Number.isSafeInteger(row.time) || row.time>now ||
      row.source!==(id==='nyc-parks'?'nyc_parks':'calendars')) return null;
  const feed=sources.find(f=>f.id===id);
  const file=EventsFile.safeParse({source:row.source,events:row.events});
  if(!file.success) return null;
  const events=[];
  for(const raw of file.data.events) {
    const parsed=eventInputSchema.safeParse(raw);
    if(!parsed.success) return null;
    const e=parsed.data;
    if(!e.place?.name || e.kinds?.some(k=>!isInterest(k)) ||
       (e.end && Date.parse(e.end)<=Date.parse(e.start))) return null;
    const link=websiteUrl(e.url);
    if(!link?.startsWith('https://') || excluded(e.place.name)) continue;
    const host=new URL(link).hostname.replace(/^www[.]/,'');
    if(feed) {
      if(e.place.name!==feed.name || e.place.lat!==feed.venue.at.lat || e.place.lon!==feed.venue.at.lon ||
          !e.id.startsWith(id+'/')) return null;
      if(host!==new URL(feed.url).hostname.replace(/^www[.]/,'')) continue;
    } else if(!['nycgovparks.org','nycparks.gov'].includes(host)) continue;
    events.push(e);
  }
  return {id,source:row.source,time:row.time,events};
}
export function program(feed, event, now, until) {
  // A calendar may label the entry only as "Events". Preserve an explicit
  // program kind in its title without treating every listing in a bar as music.
  const categories=event.categories.slice();
  const recorded=/\b(screening|film|record(?:ed|ing)|live[ -]?stream|listening party|movie|documentary|simulcast|karaoke|dj set)\b/i.test(event.title);
  if (!recorded && /\b(live music|live jazz|live band|jazz (?:trio|quartet|night)|concert|jam session|piano recital|open mic music)\b/i.test(event.title))
    categories.push('Live music');
  for(const [re, tag] of [
    [/\b(pottery|ceramics|wheel throwing|watercolor workshop|paint (?:and|&) sip|printmaking)\b/i,'art'],
    [/\b(archery|tai chi|yoga|pickleball|bouldering|rock climbing|open skate)\b/i,'sports'],
    [/\b(trivia|chess|board games?|mahjong|mah jongg)\b/i,'games'],
    [/\b(birding|bird walk|nature walk|guided hike|wildlife walk)\b/i,'outdoors'],
    [/\b(pop[- ]?up market|craft fair|farmers['’]? market)\b/i,'markets'],
    [/\b(stand[- ]?up comedy|improv comedy)\b/i,'comedy'],
  ]) if(re.test(event.title)) categories.push(tag);
  const row=calendarEventInput(feed,{...event,categories},now,until);
  if('skip' in row || !row.url || namesAnotherPlace(event.location,feed.venue.aliases)) return null;
  if(recorded && row.kinds) row.kinds=row.kinds.filter(k=>k!=='live_music');
  if(!row.status && (!row.kinds?.length || /\b(closed|cancelled|postponed|rescheduled)\b/i.test(row.title))) return null;
  return {...row,place:{name:feed.name,...feed.venue.at}};
}

// Public event records only. Every host has its own checkpoint, no user data or credentials.
export async function update(save, now=new Date()) {
  const until=new Date(+now+14*86400000);
  const robots=new Map();
  const jobs=sources.filter(feed=>enabled(feed.id)).map(feed=>async()=>{
    const data=await readCalendar(feed,{timeZone:timezone,from:now,until,robots});
    if(data.status!=='ok'||!data.complete) { console.warn('Incomplete source',feed.id,data.status,data.pages); return; }
    const events=data.events.map(e=>program(feed,e,now,until)).filter(Boolean);
    await save({id:feed.id,source:'calendars',time:+now,events});
  });
  if(enabled('nyc-parks')) jobs.unshift(async()=>{
    const capture=await fetchNycParksEvents();
    if(capture.unreadable || !capture.rows.length) return;
    const {events}=nycParksEvents(capture.rows,{center:{lat:40.835,lon:-73.9},radiusM:35000,timezone},now);
    await save({id:'nyc-parks',source:'nyc_parks',time:+now,events});
  });
  // Match the calendar source's four-reader limit. Rotate which hosts start first
  // so a slow endpoint cannot always crowd out the same feeds.
  const offset=Math.floor(+now/14400000)%Math.max(1,jobs.length);
  jobs.push(...jobs.splice(0,offset));
  await Promise.all(Array.from({length:4},async()=>{
    while(jobs.length) {
      const job=jobs.shift();
      try { await job(); } catch(error) { console.warn('Feed unavailable',error?.name); }
    }
  }));
}
