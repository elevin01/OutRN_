import {describe,it,expect} from "vitest";
import {handler} from "../../../deploy/beta/api.mjs";
import {readPolicies} from "../../../deploy/beta/policies.mjs";
import {combine, lifetime, venues} from "../../../deploy/beta/catalog.mjs";
import {program, sources} from "../../../deploy/beta/feeds.mjs";
import {RecommendationResponse, PlaceDetails, AreasResponse} from "@outrn/contracts";

const at = new Date("2026-12-19T16:35:00Z");
const origin = "https://example.org/v1/";
const plan = {areaId:"yonkers",windowMinutes:180,company:"friends"};
const serve = handler(new Map(readPolicies()),async()=>[],()=>at);
const post = (body:unknown) => serve(new Request(origin+"recommendations?include=readyVenuePages",
  {method:"POST",body:JSON.stringify(body)}));

describe("unlisted phone pilot",()=>{
  it("estimates the drive at the later departure hour and keeps earlier reachable rink sessions",async()=>{
    const rink=async(time:string)=>{
      const clock=()=>new Date("2026-12-19T"+time+"-05:00");
      const run=handler(new Map(readPolicies()),async()=>[],clock);
      const result=await run(new Request(origin+"recommendations",{method:"POST",
        body:JSON.stringify({...plan,eventsOnly:true})}));
      return RecommendationResponse.parse(await result.json()).items.find(i=>i.name.includes("synthetic rink"))!;
    };
    expect((await rink("13:30:00")).event!.startsAt).toBe("2026-12-19T19:00:00.000Z");
    const later=await rink("15:50:00");
    expect(later.event!.startsAt).toBe("2026-12-19T22:00:00.000Z");
    expect(later.timing.leaveAt).toBe("2026-12-19T21:37:00.000Z");
    expect((await rink("16:37:00")).id).toBe(later.id);
  });
  it("plans the noon White Plains gallery around the actual start", async()=>{
    const find=async(time:string)=>{
      const clock=()=>new Date("2026-12-19T"+time+"-05:00");
      const run=handler(new Map(readPolicies()),async()=>[],clock);
      const result=await run(new Request(origin+"recommendations",{method:"POST",
        body:JSON.stringify({...plan,areaId:"white_plains",eventsOnly:true})}));
      const page=RecommendationResponse.parse(await result.json());
      return page.items.find(i=>i.name.includes("World Builders"))!;
    };
    const morning=await find("10:21:00");
    expect(morning.event!.startsAt).toBe("2026-12-19T17:00:00.000Z");
    expect(morning.timing.arriveAt).toBe(morning.event!.startsAt);
    expect(Date.parse(morning.timing.leaveAt)).toBeGreaterThan(Date.parse("2026-12-19T16:20:00Z"));
    expect(morning.plan.find(p=>p.kind==="leave")?.at).toBe(morning.timing.leaveAt);
    expect(morning.copy.action).toBe("Leave later");
    const midday=await find("12:05:00");
    expect(midday.timing.leaveAt).toBe("2026-12-19T17:05:00.000Z");
    expect(midday.copy.action).toBe("Go now");
  });
  it("serves real guide activities, frozen pages and details with no calendar connection",async()=>{
    const a=AreasResponse.parse(await (await serve(new Request(origin+"areas"))).json());
    expect(a.defaultAreaId).toBe("yonkers");
    const res=await post(plan);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const first=RecommendationResponse.parse(await res.json());
    expect(first.items.length).toBe(3);
    expect(first.items.some(x=>x.actions.websiteUrl?.startsWith("https://"))).toBe(true);
    const id=first.items[0]!.placeId;
    const place=PlaceDetails.parse(await (await serve(new Request(origin+"places/"+id))).json());
    expect(place.id).toBe(id);
    expect(first.page.nextCursor).toBeTruthy();
    const next=RecommendationResponse.parse(await (await post({cursor:first.page.nextCursor})).json());
    expect(next.requestId).toBe(first.requestId);
    expect(next.items.length).toBeGreaterThan(0);
    expect(next.items.every(i=>first.items.every(x=>x.id!==i.id))).toBe(true);
    expect((await post({cursor:"bad"})).status).toBe(400);
    expect((await post({...plan,origin:{lat:20,lon:10}})).status).toBe(400);
    expect((await post({...plan,seenIds:first.items.map(i=>i.id)})).status).toBe(200);
  });
  it("returns only events when requested and enforces guide expiry",async()=>{
    const r=RecommendationResponse.parse(await (await post({...plan,eventsOnly:true})).json());
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.items.every(x=>x.event)).toBe(true);
    expect(venues(new Date("2030-01-01T00:00Z"))).toHaveLength(0);
  });
  it("honors a cancellation, drops stale calendar rows, refuses virtual entries",()=>{
    const host=sources.find(f=>f.id==="leftys")!;
    const gig={uid:"abc",title:"Jazz trio",start:"2026-12-19T18:00Z",end:"2026-12-19T20:00Z",
      allDay:false,location:[],categories:["Live Music"],url:"https://www.uncleleftys.com/event/test/",
      cancelled:false,recurring:false,cost:null,text:""};
    const row=program(host,gig,at,new Date(+at+86400000));
    expect(row.atBar).toBe(true);
    expect(program(host,{...gig,title:"Live Music with Rae",categories:[]},at,new Date(+at+86400000)).kinds).toContain("live_music");
    expect(program(host,{...gig,title:"Online: Music workshop"},at,new Date(+at+86400000))).toBeNull();
    expect(program(host,{...gig,title:"Concert film screening"},at,new Date(+at+86400000))).toBeNull();
    expect(program(host,{...gig,title:"Drop-in pottery workshop",categories:[]},at,new Date(+at+86400000)).kinds).toEqual(["art"]);
    expect(program(host,{...gig,title:"Open mic night",categories:[]},at,new Date(+at+86400000))).toBeNull();
    const source={time:+at,source:"calendars",events:[{...row,status:"cancelled"}]};
    expect(combine([row],[source],at)).toHaveLength(0);
    expect(combine([], [{...source,time:+at-lifetime,events:[row]}],at)).toHaveLength(0);
  });
});
