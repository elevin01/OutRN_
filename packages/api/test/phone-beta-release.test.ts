import {describe, expect, it} from 'vitest';
import {checkRelease} from '../../../deploy/beta/live-check.ts';
import {handler} from '../../../deploy/beta/api.mjs';
import {readPolicies} from '../../../deploy/beta/policies.mjs';

const origin = 'https://phone.example.invalid';
const commit = 'a'.repeat(40);
// Deliberately expired inventory: an empty but valid response must be allowed.
const serve = handler(new Map(readPolicies()), async () => [], () => new Date('2030-01-01T05:00:00Z'));

function site(overrides: Record<string, () => Response> = {}): typeof fetch {
  return async (input, init) => {
    const url = new URL(String(input));
    if (overrides[url.pathname]) return overrides[url.pathname]!();
    if (url.pathname === '/beta-version.json') return Response.json({commit});
    if (url.pathname === '/') return new Response('<html><script src="/_expo/static/js/web/app.js" defer></script></html>', {
      headers: {'Content-Type': 'text/html', 'Content-Security-Policy': `script-src ${origin}/_expo/static/js/`},
    });
    if (url.pathname === '/_expo/static/js/web/app.js') return new Response('console.log("app")', {
      headers: {'Content-Type': 'application/javascript'},
    });
    return serve(new Request(url, init));
  };
}

describe('phone beta release smoke checks', () => {
  it('accepts the tested commit with working assets and valid empty inventory', async () => {
    await expect(checkRelease(origin, commit, site())).resolves.toEqual({commit, scripts: 1, recommendations: 0});
  });
  it('rejects a stale deployment even when its API works', async () => {
    await expect(checkRelease(origin, commit, site({
      '/beta-version.json': () => Response.json({commit: 'b'.repeat(40)}),
    }))).rejects.toThrow('not the tested main commit');
  });
  it('rejects an app shell returned instead of its JavaScript bundle', async () => {
    await expect(checkRelease(origin, commit, site({
      '/_expo/static/js/web/app.js': () => new Response('<html>fallback</html>', {headers: {'Content-Type': 'text/html'}}),
    }))).rejects.toThrow();
  });
  it('rejects an API error disguised as a successful HTTP response', async () => {
    await expect(checkRelease(origin, commit, site({
      '/v1/recommendations': () => Response.json({error: 'INTERNAL'}),
    }))).rejects.toThrow();
  });
  it('rejects a production shell without its script restrictions', async () => {
    await expect(checkRelease(origin, commit, site({
      '/': () => new Response('<html></html>', {headers: {'Content-Type': 'text/html'}}),
    }))).rejects.toThrow('Missing production script restrictions');
  });
});
