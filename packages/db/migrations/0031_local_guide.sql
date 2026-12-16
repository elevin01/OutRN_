-- A small, source-linked local guide. No network access, paid service, photos or third-party copy.
-- A switch set by the operator survives reapplying this migration.
insert into source_policies (id, name, product, license, terms_url, reviewed_at, allowed_ops, retention_days, attribution, geography, rate_limit, enabled, open_conditions, notes) values
 ('local_guide', 'OutRN local guide', 'Manually compiled public venue facts and OutRN outing suggestions',
  'Original editorial notes and factual listings. Map attribution applies to OSM coordinates.', null, '2026-12-15',
  '{retain,derive,display}', null, 'OutRN local guide · Venue websites · Map data © OpenStreetMap contributors',
  'New York City and Westchester', '{}', true, '{}',
  'No fetching. Only explicitly listed facts, map pins with provenance, links, and original ideas. Hours and offers have review deadlines. No evidence of live inventory or founder confirmation.')
on conflict (id) do nothing;
