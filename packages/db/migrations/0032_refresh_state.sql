-- Per-job checkpoints survive separate cron processes. The token fences a late
-- completion if a crashed worker's lease has already been claimed by another.
create table if not exists refresh_state (
  job text primary key,
  started_at timestamptz not null,
  last_success timestamptz,
  last_failure timestamptz,
  next_due timestamptz not null,
  owner uuid,
  lease_until timestamptz,
  check ((owner is null) = (lease_until is null))
);
alter table refresh_state enable row level security;

-- Stable, staggered checks of a venue's own site within the existing robot,
-- opt-out and request limits, including when hours already exist.
update source_policies set geography = 'Venues’ own websites, including places with incomplete details or older listings',
  updated_at = now() where id in ('firstparty', 'firstparty_found');
