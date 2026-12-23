// Run from the repository root with an identifying OUTRN_USER_AGENT set:
// node --conditions=outrn-src --import tsx deploy/beta/check-venue-photos.mjs
// Inspect any changes and remove ineligible rows before renewing reviewedOn.
// Maintenance only. Read the approved listing APIs, never a user-supplied URL.
// No writes, automatic extensions, network work in search, or database connection.
import {pathToFileURL} from 'node:url';
import {wikidataImages, commonsFiles, liveWikimediaFetcher, commonsTitleFrom} from '../../packages/sources/src/wikimedia.ts';
import {photoFrom} from '../../packages/ingest/src/photos.ts';
import {allowed} from './controls.mjs';
import {listedPhoto, listings} from './venue-photos.mjs';

export async function checkVenuePhotos(fetcher, now = new Date(), rows = listings) {
  const enabled=rows.filter(r=>allowed('wikimedia', r.item));
  const images=await wikidataImages(fetcher,enabled.map(r=>r.item));
  const matched=enabled.filter(r=>images.get(r.item)?.includes('File:'+r.file));
  const files=await commonsFiles(fetcher,matched.map(r=>'File:'+r.file));
  return rows.map(r=>{
    const title='File:'+r.file;
    if(!enabled.includes(r)) return {key:r.key, status:'disabled'};
    if(!matched.includes(r)) return {key:r.key, status:'listing image changed'};
    const file=files.get(title);
    const photo=file && photoFrom(file,'wikidata:P18',now);
    if(!photo || photo.width<800 || !photo.licenseUrl || !photo.author ||
        commonsTitleFrom(photo.url)!==title || commonsTitleFrom(photo.sourceUrl)!==title)
      return {key:r.key, status:'missing or ineligible'};
    const expected=listedPhoto(r);
    const same=expected && photo.author===expected.author && photo.license===expected.license &&
      photo.width===expected.width && photo.height===expected.height &&
      photo.licenseUrl.replace(/\/$/,'')===expected.licenseUrl.replace(/\/$/,'') &&
      photo.url===expected.url && file.uploadedAt?.slice(0,10)===r.uploaded;
    return {key:r.key, status:same?'verified':'review changes', photo};
  });
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const rows=await checkVenuePhotos(liveWikimediaFetcher());
  console.log(JSON.stringify(rows,null,2));
  if(rows.some(r=>r.status!=='verified')) process.exitCode=1;
}
