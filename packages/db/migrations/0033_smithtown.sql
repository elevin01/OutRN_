-- The phone beta serves its own reviewed guide. Register the same origin for
-- offline ingestion and backtests without changing a database's launch state.
insert into service_areas (slug, name, center, radius_m, timezone, travel_mode, launch_state) values
  ('smithtown', 'Smithtown', ST_SetSRID(ST_MakePoint(-73.1945, 40.8555), 4326)::geography,
   10500, 'America/New_York', 'drive', 'ingest_only')
on conflict (slug) do nothing;

update source_policies set geography = 'New York City, Westchester and Long Island'
where id = 'local_guide' and geography = 'New York City and Westchester';
