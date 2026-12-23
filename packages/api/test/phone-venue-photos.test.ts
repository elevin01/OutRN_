import { afterEach, expect, it, vi } from "vitest";
import { PlaceDetails, RecommendationResponse } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { stableId, venuePhotos } from "../../../deploy/beta/catalog.mjs";
import { firstReviewedOn, listings, photoCredit, reviewedOn } from "../../../deploy/beta/venue-photos.mjs";
import { checkVenuePhotos } from "../../../deploy/beta/check-venue-photos.mjs";
import { fromLocal } from "@outrn/core";

const policies = new Map(readPolicies());
const now = new Date("2026-12-22T17:15:00-05:00");
const details = async (id: string, at: Date) => {
  const serve = handler(policies, async () => [], () => at);
  const res = await serve(new Request("https://example.org/v1/places/" + id));
  return PlaceDetails.parse(await res.json());
};
const plans = [
  ["yonkers", 40.95422, -73.89635, "2026-12-23T12:15", "family", 10, "museum", 180, 40, "Hudson River Museum"],
  ["bronxville", 40.9359, -73.8307, "2026-12-23T10:30", "alone", 24, "library", 60, 0, "Bronxville Public Library"],
  ["les", 40.7179, -73.988, "2026-12-22T17:15", "friends", 24, "market", 90, 0, "Essex Market"],
  ["les", 40.7223, -73.9873, "2026-12-22T18:30", "date", 24, "restaurant", 90, 25, "Katz's Delicatessen"],
  ["les", 40.72123, -74.01445, "2026-12-23T12:25", "alone", 24, "waterfront", 90, 0, "Pier 26 at Hudson River Park"],
  ["les", 40.7185, -73.988, "2026-12-22T20:00", "date", 24, "cinema", 180, 30, "The Metrograph"],
] as const;

afterEach(() => vi.unstubAllEnvs());

it("uses a real photo and the same linked credit on the card and place details, even for a film or later page", async () => {
  const seen = new Set<string>();
  for (const [areaId,lat,lon,at,company,youngestAge,category,windowMinutes,dollars,placeName] of plans) {
    const time = new Date(at+":00-05:00");
    const body = {areaId,origin:{lat,lon},company,youngestAge,travelMode:"walk",windowMinutes,categories:[category],
      budget:dollars ? {kind:"max",maxCents:dollars*100,currency:"USD"} : {kind:"free"}};
    let page = RecommendationResponse.parse(search(body,time,[],policies,false));
    while(!page.items.some(i=>i.placeName===placeName) && page.page.nextCursor) {
      expect(page.attributions.includes(photoCredit)).toBe(page.items.some(i=>i.photos.length));
      page=RecommendationResponse.parse(search({cursor:page.page.nextCursor},time,[],policies,false));
    }
    const item=page.items.find(i=>i.placeName===placeName)!;
    expect(item, placeName).toBeDefined();
    if(category==="cinema") expect(item.name).toContain("The Day She Returns");
    expect(page.attributions).toContain(photoCredit);
    const place=await details(item.placeId,time);
    expect(place.photos).toEqual(item.photos);
    expect(place.attributions).toContain(photoCredit);
    expect(item.photos).toHaveLength(1);
    const photo=item.photos[0]!;
    expect(photo.url).toMatch(/^https:\/\/thumb\.wikimedia\.org\/wikipedia\/commons\/thumb\//);
    expect(photo.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    expect(photo.credit).toContain(photo.author!);
    expect(photo.credit).toContain(photo.license);
    expect(photo.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\//);
    expect(photo.width).toBe(960);
    seen.add(photo.url);
  }
  expect(seen.size).toBe(plans.length);
});

it("respects source controls and the actual review window without removing the place or changing its ranking", async () => {
  const key=stableId("guide/essex_market");
  const first=fromLocal(firstReviewedOn,0,"America/New_York");
  const end=fromLocal(reviewedOn,7*1440,"America/New_York");
  expect(venuePhotos(key,new Date(+first-1))).toEqual([]);
  expect(venuePhotos(key,new Date(+end-1))).toHaveLength(1);
  expect(venuePhotos(key,end)).toEqual([]);
  expect(venuePhotos(stableId("site/metrograph/40.7/-73.99"),now)).toEqual([]);
  const plan={areaId:"les",windowMinutes:90,categories:["market"],travelMode:"walk"};
  const before=search(plan,now,[],policies,false);
  expect(before.items.find((i:{placeId:string})=>i.placeId===key).photos).toHaveLength(1);
  for(const source of ["Q89280301","wikimedia"]) {
    vi.stubEnv("OUTRN_DISABLED_SOURCES",source);
    const page=search(plan,now,[],policies,false);
    expect(page.items).toEqual(before.items.map((i:{placeId:string})=>i.placeId===key?{...i,photos:[]}:i));
    expect(page.attributions).not.toContain(photoCredit);
    const place=await details(key,now);
    expect(place.photos).toEqual([]);
    expect(place.attributions).not.toContain(photoCredit);
  }
});

it("rechecks exact P18 links, credits, revisions and deletion warnings through the approved metadata APIs", async () => {
  const row=listings.find(r=>r.item==="Q89280301")!;
  const [photo]=venuePhotos(stableId(row.key),now);
  const info={timestamp:row.uploaded+"T06:17:00Z",mime:"image/jpeg",thumburl:photo.url,
    thumbwidth:photo.width,thumbheight:photo.height,descriptionurl:photo.sourceUrl,
    extmetadata:{Artist:{value:row.author},LicenseShortName:{value:row.license},LicenseUrl:{value:photo.licenseUrl}}};
  const page={title:"File:"+row.file,imageinfo:[info],templates:[] as {title:string}[]};
  const value={value:row.file};
  const get=vi.fn(async (url:string)=>new URL(url).hostname==="www.wikidata.org"
    ? {entities:{[row.item]:{claims:{P18:[{mainsnak:{datavalue:value}}]}}}} : {query:{pages:[page]}});
  const check=async()=> (await checkVenuePhotos({get},now,[row]))[0].status;
  expect(await check()).toBe("verified");
  info.thumbheight++;
  expect(await check()).toBe("review changes");
  info.thumbheight--;
  info.extmetadata.LicenseUrl.value="https://creativecommons.org/licenses/by/4.0/";
  expect(await check()).toBe("review changes");
  info.extmetadata.LicenseUrl.value=photo.licenseUrl;
  info.extmetadata.Artist.value="Someone else";
  expect(await check()).toBe("review changes");
  info.extmetadata.LicenseShortName.value="All rights reserved";
  expect(await check()).toBe("missing or ineligible");
  info.extmetadata.LicenseShortName.value=row.license;
  page.templates.push({title:"Template:Delete"});
  expect(await check()).toBe("missing or ineligible");
  value.value="Unrelated poster.jpg";
  expect(await check()).toBe("listing image changed");
  vi.stubEnv("OUTRN_DISABLED_SOURCES","wikimedia");
  get.mockClear();
  expect(await check()).toBe("disabled");
  expect(get).not.toHaveBeenCalled();
});
