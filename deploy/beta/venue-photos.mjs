// Wikimedia is a separate source (0014), not part of a venue's calendar or hours.
// Each file was reviewed on the venue's Wikidata image claim (P18) and its
// Commons file page. The key matches the catalog's exact venue identity.
// Keep a week of verified metadata. Never fetch third-party sites during a search.
import {fromLocal} from '../../packages/core/src/index.ts';
import {allowed} from './controls.mjs';

export const photoCredit = 'Photos: Wikimedia Commons contributors (credited with each photo)';
// Rechecking these same files should preserve reproducible historical searches.
export const firstReviewedOn = '2026-12-22';
export const reviewedOn = '2026-12-22';
const first = +fromLocal(firstReviewedOn,0,'America/New_York');
const expires = +fromLocal(reviewedOn,7*1440,'America/New_York');
const shareAlike = 'CC BY-SA 4.0';
const licenses = new Map([
  [shareAlike, 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
]);

// Only the exact thumbnail path, dated revision and credit checked for each
// venue. These are photos of buildings or spaces, never posters or show art.
export const listings = [
  {
    key:'guide/hudson_river_museum', item:'Q5928856', file:'Hudson River Museum 5BBC jeh.jpg',
    path:'5/5b', height:568, uploaded:'2010-09-30', author:'Jim.henderson', license:'CC0',
    alt:'Hudson River Museum exterior and sign in Yonkers, photographed in 2010.',
  },
  {
    key:'guide/bronxville_library', item:'Q69968388', file:'Bronxville Public Library HDR 2021 jeh.jpg',
    path:'9/93', height:540, uploaded:'2021-06-13', author:'Jim.henderson', license:shareAlike,
    alt:'The front entrance and lawn of Bronxville Public Library.',
  },
  {
    key:'guide/essex_market', item:'Q89280301', file:'Essex Street Market shops.jpg',
    path:'2/2a', height:723, uploaded:'2022-12-13', author:'Sdkb', license:shareAlike,
    alt:'Indoor stalls and mezzanine at Essex Market.',
  },
  {
    key:'guide/katzs_delicatessen', item:'Q2611788', file:'Lozupone katz2.png',
    path:'0/06', height:540, uploaded:'2016-12-25', author:'Alex Lozupone', license:shareAlike,
    edit:'visibility adjustments by Beyond My Ken',
    alt:'The red awning outside Katz’s Delicatessen at dusk.',
  },
  {
    key:'guide/hudson_river_pier_26', item:'Q131567377', file:'Pier 26, Manhattan, New York, US.jpg',
    path:'1/19', height:640, uploaded:'2026-06-05', author:'Clyde Charles Brown', license:shareAlike,
    alt:'Walkway and skyline at Pier 26 in Hudson River Park.',
  },
  {
    key:'site/metrograph/40.7150975/-73.991025', item:'Q45108410', file:'MetrographNight.jpg',
    path:'5/58', height:720, uploaded:'2023-03-06', author:'Shane Fleming', license:shareAlike,
    alt:'The Metrograph cinema entrance on Ludlow Street at night.',
  },
];

// Reuse the exact attributes shown to the user when checking the source.
export function listedPhoto(row) {
  const {file,path,height,author,license,edit,alt}=row;
  const licenseUrl=licenses.get(license);
  if(!licenseUrl || !author || !(first-Date.parse(row.uploaded)>=30*86400000)) return null;
  const name=encodeURIComponent(file.replaceAll(' ','_'));
  return {
    url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/'+path+'/'+name+'/960px-'+name,
    width:960,height,alt,author,license,licenseUrl,
    sourceUrl:'https://commons.wikimedia.org/wiki/File:'+name,
    credit:[author,edit,license,'via Wikimedia Commons'].filter(Boolean).join(', '),
  };
}

export function photosByVenue(stableId) {
  const index = new Map(listings.map(row=>[stableId(row.key),row]));
  return (venueId, now) => {
    const row=index.get(venueId);
    if (!row || !allowed('wikimedia', row.item) || !(+now>=first && +now<expires)) return [];
    const photo=listedPhoto(row);
    return photo ? [photo] : [];
  };
}
