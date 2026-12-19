import {describe,it,expect,vi} from "vitest";
import {handler} from "../../../deploy/beta/api.mjs";
import {readPolicies} from "../../../deploy/beta/policies.mjs";
import {combine, lifetime, venues} from "../../../deploy/beta/catalog.mjs";
import {enabled,program,snapshot,sources,update} from "../../../deploy/beta/feeds.mjs";
import {RecommendationResponse, PlaceDetails, AreasResponse} from "@outrn/contracts";

const at = new Date("2026-12-19T16:35:00Z");
const origin = "https://example.org/v1/";
const plan = {areaId:"yonkers",windowMinutes:180,company:"friends"};
const serve = handler(new Map(readPolicies()),async()=>[],()=>at);
const post = (body:unknown) => serve(new Request(origin+"recommendations?include=readyVenuePages",
  {method:"POST",body:JSON.stringify(body)}));

describe("unlisted phone pilot",()=>{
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
  it("honors source and venue stops even for cached records",async()=>{
    expect(enabled("leftys")).toBe(false);
    expect(enabled("emelin")).toBe(false);
    const saved=vi.fn();
    const name=venues(at)[0]!.name;
    try {
      const host="Cross County Center, Center Court";
      const skating=[{place:{name:host}}];
      expect(combine(skating,[],at)).toHaveLength(1);
      vi.stubEnv("OUTRN_EXCLUDED_VENUES", name+"|"+host);
      expect(combine(skating,[],at)).toEqual([]);
      expect(venues(at).some(c=>c.name===name)).toBe(false);
      vi.stubEnv("OUTRN_DISABLED_SOURCES","*");
      expect(venues(at)).toHaveLength(0);
      expect(enabled("nyc-parks")).toBe(false);
      expect(enabled("tuckahoe-library")).toBe(false);
      await update(saved,at);
      expect(saved).not.toHaveBeenCalled();
      expect(combine([],[{source:"calendars",time:+at,events:[{url:"https://example.org/",place:{name:"Test"}}]}],at)).toEqual([]);
    } finally { vi.unstubAllEnvs(); }
  });
  it("honors a cancellation, drops stale calendar rows, refuses virtual entries",()=>{
    const host=sources.find(f=>f.id==="tuckahoe-library")!;
    const gig={uid:"abc",title:"Jazz trio",start:"2026-12-19T18:00Z",end:"2026-12-19T20:00Z",
      allDay:false,location:[],categories:["Live Music"],url:"https://tuckahoelibrary.libcal.com/event/123",
      cancelled:false,recurring:false,cost:null,text:""};
    const row=program(host,gig,at,new Date(+at+86400000));
    expect(row.place.name).toBe("Tuckahoe Public Library");
    const feed={id:host.id,time:+at,source:"calendars",events:[row]};
    expect(snapshot(host.id,feed,+at)?.events).toEqual([row]);
    expect(snapshot(host.id,{...feed,events:[]},+at)?.events).toEqual([]);
    expect(snapshot(host.id,{...feed,time:+at+1},+at)).toBeNull();
    expect(snapshot(host.id,{...feed,events:[{...row,place:null}]},+at)).toBeNull();
    expect(snapshot(host.id,{...feed,events:[{...row,url:"https://example.org/promo"}]},+at)?.events).toEqual([]);
    expect(snapshot(host.id,{...feed,source:"nyc_parks"},+at)).toBeNull();
    expect(snapshot(host.id,{...feed,events:[{...row,kinds:[7]}]},+at)).toBeNull();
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
