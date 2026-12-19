import { readFileSync } from 'node:fs';

// Read the repository's versioned seed values at build time. No SQL or database in the phone client.
export function readPolicies() {
  const rows = [];
  for (const name of ['0002_seed_policies', '0007_activity_categories', '0019_event_sites']) {
    const sql = readFileSync(new URL('../../packages/db/migrations/' + name + '.sql', import.meta.url), 'utf8');
    for (const [,category,a,b,c,d,activityType] of sql.matchAll(/\('(\w+)',\s*(\d+),\s*(\d+),\s*(null|\d+),\s*(null|\d+),\s*'(\w+)'/g)) {
      rows.push([category,{category, minUsefulMinutes:+a, admissionBufferMinutes:+b,
        kitchenCloseOffsetMinutes:c === 'null' ? null : +c,
        lastEntryDefaultMinutes:d === 'null' ? null : +d, activityType}]);
    }
  }
  for (const kind of ['activity','event_site','park','restaurant','bowling']) {
    if (!new Map(rows).has(kind)) throw new Error('Missing policy ' + kind);
  }
  return rows;
}
