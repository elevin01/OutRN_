import {readCalendar} from '../../packages/sources/src/calendars.ts';
import {fetchNycParksEvents} from '../../packages/sources/src/nycparks.ts';
import {nycParksEvents} from '../../packages/ingest/src/nyc-parks.ts';
import {CALENDAR_FEEDS, calendarEventInput, namesAnotherPlace} from '../../packages/ingest/src/calendars.ts';
import {timezone} from './catalog.mjs';

export const sources=[
  ...CALENDAR_FEEDS.filter(f=>['tuckahoe-library','eastchester-library','greenburgh-library',
    'dobbs-ferry-library','sheldrake','mamaroneck-library','read-sanctuary',
    'irvington-library','harrison-library','briarcliff-library'].includes(f.id)),
  {id:'emelin',name:'Emelin Theatre',format:'tec',url:'https://emelin.org/wp-json/tribe/events/v1/events',
   venue:{aliases:['Emelin Theatre','Emelin Theater'],at:{lat:40.9492597,lon:-73.7340167}}},
  {id:'leftys',name:'Uncle Lefty’s',format:'tec',url:'https://www.uncleleftys.com/wp-json/tribe/events/v1/events',
   venue:{aliases:['Uncle Lefty’s',"Uncle Lefty's"],at:{lat:40.996193,lon:-73.882310}}},
];
export const ids=['nyc-parks',...sources.map(f=>f.id)];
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
  return {...row,place:{name:feed.name,...feed.venue.at},...(feed.id==='leftys'?{atBar:true}:{})};
}

// Public event records only. Every host has its own checkpoint, no user data or credentials.
export async function update(save, now=new Date()) {
  const until=new Date(+now+14*86400000);
  const jobs=sources.map(async feed=>{
    const data=await readCalendar(feed,{timeZone:timezone,from:now,until,robots:new Map()});
    if(data.status!=='ok'||!data.complete) { console.warn('Incomplete source',feed.id,data.status,data.pages); return; }
    const events=data.events.map(e=>program(feed,e,now,until)).filter(Boolean);
    await save({id:feed.id,source:'calendars',time:+now,events});
  });
  jobs.push((async()=>{
    const capture=await fetchNycParksEvents();
    if(capture.unreadable || !capture.rows.length) return;
    const {events}=nycParksEvents(capture.rows,{center:{lat:40.835,lon:-73.9},radiusM:35000,timezone},now);
    await save({id:'nyc-parks',source:'nyc_parks',time:+now,events});
  })());
  const results=await Promise.allSettled(jobs);
  results.forEach((result,i)=>{
    if(result.status==='rejected') console.warn('Read unavailable',sources[i]?.id??'nyc-parks',result.reason?.name);
  });
  return results;
}
