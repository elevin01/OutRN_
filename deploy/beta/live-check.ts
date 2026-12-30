import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {AreasResponse, RecommendationResponse} from '../../packages/contracts/src/index.ts';

/** Public, read-only release checks. No account or personal location is used. */
export async function checkRelease(origin: string, commit: string, request: typeof fetch = fetch) {
  const base = new URL(origin);
  assert.equal(base.protocol, 'https:', 'The beta must use HTTPS');
  assert.match(commit, /^[a-f0-9]{40}$/, 'Expected a complete tested commit SHA');
  const get = async (path: string, init: RequestInit = {}) => {
    const response = await request(new URL(path, base), {
      ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
    });
    assert.equal(response.status, 200, `${path} returned ${response.status}`);
    return response;
  };
  const json = async (path: string, init?: RequestInit) => {
    const response = await get(path, init);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/, `${path} is not JSON`);
    return response.json();
  };
  const version = await json(`/beta-version.json?commit=${commit}`);
  assert.equal(version.commit, commit, 'The live beta is not the tested main commit');

  const shell = await get('/');
  assert.match(shell.headers.get('content-type') ?? '', /text\/html/);
  const csp = shell.headers.get('content-security-policy') ?? '';
  assert.ok(csp.includes(`script-src ${base.origin}/_expo/static/js/`), 'Missing production script restrictions');
  const html = await shell.text();
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(match => new URL(match[1]!, base));
  assert.ok(scripts.length, 'The HTML has no application scripts');
  for (const script of scripts) {
    assert.equal(script.origin, base.origin, 'Unexpected external application script');
    assert.ok(script.pathname.startsWith('/_expo/static/js/'), 'Unexpected application script path');
    const asset = await get(script.pathname + script.search);
    assert.match(asset.headers.get('content-type') ?? '', /javascript/);
    assert.ok((await asset.text()).trim().length, 'An application script is empty');
  }

  const areas = AreasResponse.parse(await json('/v1/areas'));
  assert.ok(areas.areas.some(area => area.id === 'yonkers'), 'The beta lost its primary test area');
  const coverage = await json('/v1/coverage');
  assert.ok(Number.isFinite(Date.parse(coverage.asOf)), 'Invalid coverage timestamp');
  assert.ok(Number.isInteger(coverage.venues) && coverage.venues >= 0);
  assert.ok(Number.isInteger(coverage.eventsNext24h) && coverage.eventsNext24h >= 0);
  assert.ok(Array.isArray(coverage.calendars));
  const recommendations = RecommendationResponse.parse(await json('/v1/recommendations', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({areaId: 'yonkers', windowMinutes: 180}),
  }));
  assert.equal(recommendations.area.id, 'yonkers');
  // A quiet hour legitimately has no recommendations. Validate the contract,
  // not a minimum count that could encourage invented or stale listings.
  return {commit, scripts: scripts.length, recommendations: recommendations.items.length};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [origin, commit] = process.argv.slice(2);
  assert.ok(origin && commit, 'Usage: live-check.ts HTTPS_ORIGIN EXPECTED_COMMIT_SHA');
  for (let attempt = 1; ; attempt++) {
    try {
      console.log('Phone beta live checks passed', await checkRelease(origin, commit));
      break;
    } catch (error) {
      if (attempt === 6) throw error;
      console.log(`Waiting for the published release (${attempt}/6)`);
      await delay(5_000);
    }
  }
}
