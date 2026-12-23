import {matchKey} from '../../packages/core/src/index.ts';

// Independent beta deployment. Enabled in migrations 0014, 0025, 0027 and 0031.
// The beta has no database connection. Apply operator stops to cached rows too.
const reviewed = new Set(['wikimedia','calendars','nyc_parks','local_guide']);
const list = value => (value || '').split(',').map(x=>x.trim()).filter(Boolean);
export function allowed(source, id) {
  const blocked=list(process.env.OUTRN_DISABLED_SOURCES);
  return reviewed.has(source) && !blocked.includes('*') && !blocked.includes(source) && !blocked.includes(id);
}
export function excluded(name) {
  return (process.env.OUTRN_EXCLUDED_VENUES || '').split(/[|\n]/).some(x=>x.trim() && matchKey(x)===matchKey(name));
}
