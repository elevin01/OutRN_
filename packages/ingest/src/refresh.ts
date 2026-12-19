import { catalogConfigIssue } from "./catalog.js";
import { randomUUID } from "node:crypto";
import { getArea, getSourcePolicy, SERVED_LAUNCH_STATES, isServedArea, listAreas, type Db } from "@outrn/db";
import { ingestCalendars, type CalendarsIngestSummary } from "./calendars.js";
import { refreshFilmPopularity, TMDB_KEY } from "./films.js";
import { discoverSites, runFirstParty } from "./firstparty-job.js";
import { expireGuideFacts } from "./guide.js";
import { guideReview } from "./guide-review.js";
import { ingestNycParksEvents } from "./nyc-parks.js";
import { RETRY_MINUTES } from "./retry.js";
import { AI_ENV, readEventsWithClaude, recheckEventsWithClaude } from "./site-ai.js";
import { ingestTicketedEvents, TICKETING_KEYS } from "./ticketing.js";
import { refreshWeather } from "./weather.js";

/**
 * The live jobs that keep what is happening current, each on its own cadence: the forecast hourly,
 * events and the venues' own sites daily or so. `outrn refresh` runs them in a loop beside the API
 * (`pnpm real` starts it), or once (`--once`) from a scheduler. A job runs only when its source is
 * switched on in source_policies and what it needs from the environment (an API key) is set; a job
 * that can't run is said once and skipped, never forced. A failed job is tried again after
 * RETRY_MINUTES (or its own cadence, if shorter), and the others carry on.
 */

export interface RefreshJob {
  id: string;
  /** What it does, for `outrn refresh --list` and the log. */
  title: string;
  /** The source whose policy must be on, and whose last successful run says when it last ran. */
  sourceId: string;
  everyMinutes: number;
  /** Area-specific catalog imports must never inherit a different area’s checkpoint. */
  areaSlug?: string;
  /** Environment variables it can't run without (an API key). */
  needs?: readonly string[];
  /** Runs the job with the environment the loop checked its needs in; returns a one-line summary. */
  run: (db: Db, log: (line: string) => void, env: Readonly<Record<string, string | undefined>>) => Promise<string>;
}

export { RETRY_MINUTES };

async function acrossAreas(db: Db, run: (slug: string) => Promise<string>) {
  const parts: string[] = [];
  let failed = false;
  for (const slug of await servedSlugs(db)) {
    try { parts.push(slug + " " + await run(slug)); }
    catch (e) { failed = true; parts.push(slug + ": " + (e as Error).message); }
  }
  if (failed) throw new Error(parts.join(" · "));
  return parts.join(" · ") || "no served areas";
}

const servedSlugs = async (db: Db): Promise<string[]> => (await listAreas(db)).filter(isServedArea).map((a) => a.slug);

/** An empty but readable calendar is good news. A complete outage must use the retry cadence.
 * A publisher deliberately disallowing our crawler is not a transient failure. */
export function calendarRefreshResult(s: Pick<CalendarsIngestSummary, "areas" | "reads">): string {
  const ok = s.reads.filter((r) => r.status === "ok").length;
  const failed = s.reads.some((r) => r.status === "failed" || (r.status === "robots" && r.error === "robots.txt could not be read"));
  const written = s.areas.reduce((n, a) => n + a.written, 0);
  const summary = `${ok} of ${s.reads.length} feeds · ${written} events`;
  if ((!ok && failed) || (!written && s.areas.some((a) => a.rejected.length))) throw new Error(summary);
  return summary;
}

export const REFRESH_JOBS: readonly RefreshJob[] = [
  {
    id: "guide",
    title: "retire expired local guide facts and flag upcoming reviews (offline)",
    sourceId: "local_guide",
    everyMinutes: 60,
    run: async (db) => {
      const now = new Date();
      const refreshed = await expireGuideFacts(db, now);
      return `${refreshed} venues updated · ${guideReview(now).summary}`;
    },
  },
  {
    id: "weather",
    title: "the National Weather Service's hourly forecast for each served area",
    sourceId: "nws",
    everyMinutes: 60,
    run: (db, log) => acrossAreas(db, async (areaSlug) => `${(await refreshWeather(db, { areaSlug, log }))[0]?.hours ?? 0} hours`),
  },
  {
    id: "nyc_parks",
    title: "NYC Parks' events for the next two weeks (NYC Open Data, refreshed daily)",
    sourceId: "nyc_parks",
    everyMinutes: 12 * 60,
    run: async (db, log) => {
      return acrossAreas(db, async (slug) => {
        const s = await ingestNycParksEvents(db, { areaSlug: slug, log });
        return `${s.written} events, ${s.withdrawn} withdrawn`;
      });
    },
  },
  {
    id: "calendars",
    title: "libraries', towns' and nature centers' own calendars (the next 30 days)",
    sourceId: "calendars",
    everyMinutes: 24 * 60,
    run: async (db, log) => calendarRefreshResult(await ingestCalendars(db, { log })),
  },
  {
    id: "venue_sites",
    title: "hours and events on venues’ own websites, including libraries, galleries and bookshops",
    sourceId: "firstparty",
    // Each site keeps its own fetch interval (a day, more after a refusal): this only looks for due
    // ones, sharing each hourly batch between likely event listings and other venues.
    everyMinutes: 60,
    run: async (db, log) => {
      let registered = 0;
      for (const slug of await servedSlugs(db)) registered += (await discoverSites(db, { areaSlug: slug, includeDetails: true })).registered;
      const s = await runFirstParty(db, { limit: 300, log });
      if (s.outcome === "failed") throw new Error(`${s.failed} venue reads failed, none succeeded`);
      return `${registered} new sites · ${s.sites} due · ${s.ok + s.noJsonLd} read · ${s.occurrences} events · ${s.hours} with hours · ${s.failed} failed · ${s.blocked + s.robots} blocked · ${s.deferred} deferred`;
    },
  },
  ...(["ticketmaster", "seatgeek"] as const).map(
    (source): RefreshJob => ({
      id: source,
      title: `${source === "ticketmaster" ? "Ticketmaster's" : "SeatGeek's"} ticketed events for the next two weeks: concerts, comedy, theatre, sports`,
      sourceId: source,
      everyMinutes: 6 * 60,
      needs: [TICKETING_KEYS[source]],
      run: async (db, log, env) => {
        return acrossAreas(db, async (slug) => {
          const s = await ingestTicketedEvents(db, { source, areaSlug: slug, log, env });
          return `${s.written} events, ${s.withdrawn} withdrawn`;
        });
      },
    }),
  ),
  {
    id: "films",
    title: "which screenings are of the films people are going to now (TMDB's most popular)",
    sourceId: "tmdb",
    // After the venues' sites and the ticketing reads, so a new screening is matched within hours.
    everyMinutes: 3 * 60,
    needs: [TMDB_KEY],
    run: async (db, log, env) => {
      const s = await refreshFilmPopularity(db, { log, env });
      return `${s.popular} of ${s.screenings} upcoming screenings are of a popular film`;
    },
  },
  {
    id: "ai_events",
    title: "Claude reads the events pages of venues that list events no other way (each page daily, within the day's cap)",
    sourceId: "site_ai",
    // After the venues' own sites, which list most of what can be listed without it.
    everyMinutes: 2 * 60,
    needs: [AI_ENV.key],
    run: async (db, log, env) => {
      const s = await readEventsWithClaude(db, { log, env });
      return `${s.read} of ${s.pages} pages read · ${s.events} events · $${s.costUsd.toFixed(4)}${s.stoppedForBudget ? " · at the day's cap" : ""}`;
    },
  },
  {
    id: "ai_recheck",
    title: "Claude re-checks the pages of events starting within 36 hours: cancelled or sold out now?",
    sourceId: "site_ai",
    everyMinutes: 2 * 60,
    needs: [AI_ENV.key],
    run: async (db, log, env) => {
      const s = await recheckEventsWithClaude(db, { log, env });
      return `${s.checked} of ${s.events} checked · ${s.marked.cancelled} cancelled · ${s.marked.sold_out} sold out · ${s.cleared} listed again · $${s.costUsd.toFixed(4)}${s.stoppedForBudget ? " · at the day's cap" : ""}`;
    },
  },
];

export interface JobState {
  /** The last time it succeeded (from the run log, so a restart picks up where it was). */
  lastSuccess: Date | null;
  /** The most recent failed attempt, including an earlier process. */
  lastFailure: Date | null;
}

/** When a job is next due: its cadence after its last success, or the retry after a failure since. */
export function nextDue(job: Pick<RefreshJob, "everyMinutes">, state: JobState): Date {
  const after = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);
  const bySuccess = state.lastSuccess ? after(state.lastSuccess, job.everyMinutes) : new Date(0);
  if (state.lastFailure && (!state.lastSuccess || state.lastFailure > state.lastSuccess)) {
    const retry = after(state.lastFailure, Math.min(RETRY_MINUTES, job.everyMinutes));
    return retry > bySuccess ? retry : bySuccess;
  }
  return bySuccess;
}

/** Why a job can't run at all right now (its source is off, a key is missing), or null when it can. */
export async function blockedBecause(db: Db, job: RefreshJob, env: Readonly<Record<string, string | undefined>>): Promise<string | null> {
  const missing = (job.needs ?? []).filter((k) => !env[k]?.trim());
  if (missing.length) return `needs ${missing.join(", ")} in the environment`;
  if (job.areaSlug) {
    const issue = catalogConfigIssue(job.sourceId, env);
    if (issue) return issue;
    if (!isServedArea(await getArea(db, job.areaSlug))) return "area no longer served";
    if (job.sourceId === "curated") {
      const overture = await getSourcePolicy(db, "overture");
      if (!overture.enabled || overture.kill_switch) return "source overture is switched off";
    }
  }
  const p = await getSourcePolicy(db, job.sourceId);
  if (p.kill_switch) return `source ${job.sourceId}: kill switch is on`;
  if (!p.enabled) return `source ${job.sourceId} is switched off in source_policies`;
  return null;
}

/** The last time each source's live run succeeded (replays don't count: they are not news). */
async function lastSuccesses(db: Db, sourceIds: readonly string[]): Promise<Map<string, Date>> {
  const r = await db.query<{ source_id: string; at: Date }>(
    `select source_id, max(coalesce(finished_at, started_at)) as at from ingestion_runs
      where source_id = any($1::text[]) and status = 'succeeded' and kind <> 'replay' group by source_id`,
    [[...sourceIds]],
  );
  return new Map(r.rows.map((x) => [x.source_id, new Date(x.at)]));
}

export interface RefreshOptions {
  jobs?: readonly RefreshJob[];
  /** Run each due job once and return, instead of looping. */
  once?: boolean;
  env?: Readonly<Record<string, string | undefined>>;
  clock?: () => Date;
  /** Waits between checks; resolves early when the signal aborts. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
  log?: (line: string) => void;
  /** How often the loop looks for due jobs. */
  checkEveryMs?: number;
}

export interface RefreshRun {
  job: string;
  outcome: "succeeded" | "failed" | "skipped";
  detail: string;
}

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    if (signal?.aborted) done();
    else signal?.addEventListener("abort", done, { once: true });
  });

/** Runs the due jobs, once or until the signal aborts. Returns the latest runs (a skip once per reason). */
export async function runRefresh(db: Db, opts: RefreshOptions = {}): Promise<RefreshRun[]> {
  const jobs = opts.jobs ?? REFRESH_JOBS;
  const env = opts.env ?? process.env;
  const clock = opts.clock ?? (() => new Date());
  const sleep = opts.sleep ?? defaultSleep;
  const log = opts.log ?? (() => undefined);
  // Only bootstrap unambiguous legacy jobs. The completed read of a single
  // area, or a sibling using the same source, cannot finish a whole job.
  const multi = new Set(["weather", "nyc_parks", "ticketmaster", "seatgeek", "ai_events", "ai_recheck", "guide", "venue_sites"]);
  const known = await lastSuccesses(db, jobs.map((j) => j.sourceId));
  const tracked = new Set((await db.query<{ job: string }>("select job from refresh_state")).rows.map((row) => row.job));
  const legacy = new Map(jobs.map((j) => [j.id, !j.areaSlug && !tracked.has(j.id) && !multi.has(j.id) && jobs.filter((x) => x.sourceId === j.sourceId).length === 1
    ? known.get(j.sourceId) ?? null : null]));
  // Said once per reason, not on every check.
  const said = new Map<string, string>();
  // The latest runs only: a loop that runs for weeks keeps no history of its own (ingestion_runs does).
  const runs: RefreshRun[] = [];
  const record = (r: RefreshRun) => {
    runs.push(r);
    if (runs.length > 200) runs.shift();
  };

  for (;;) {
    for (const job of jobs) {
      if (opts.signal?.aborted) return runs;
      const lastSuccess = legacy.get(job.id) ?? null;
      if (lastSuccess && nextDue(job, { lastSuccess, lastFailure: null }) > clock()) continue;
      let blocked: string | null;
      try { blocked = await blockedBecause(db, job, env); }
      catch (error) {
        const detail = (error as Error).message;
        log(job.id + ": source check failed, " + detail);
        record({ job: job.id, outcome: "failed", detail });
        continue;
      }
      if (blocked) {
        if (said.get(job.id) !== blocked) {
          log(`${job.id}: skipped, ${blocked}`);
          record({ job: job.id, outcome: "skipped", detail: blocked });
        }
        said.set(job.id, blocked);
        continue;
      }
      said.delete(job.id);
      const token = randomUUID();
      const started = clock();
      // One atomic claim, even through a transaction pooler. Never hold a
      // transaction open during HTTP requests or sleep.
      const claim = await db.query(
        `insert into refresh_state(job, started_at, next_due, owner, lease_until)
         values ($1, $2, $2, $3, $2::timestamptz + interval '10 minutes')
         on conflict (job) do update set started_at=excluded.started_at, owner=excluded.owner,
           lease_until=excluded.lease_until
         where refresh_state.next_due <= excluded.started_at
           and (refresh_state.lease_until is null or refresh_state.lease_until <= excluded.started_at)`,
        [job.id, started, token],
      );
      if (!claim.rowCount) continue;
      legacy.delete(job.id);
      const heartbeat = setInterval(() => {
        void db.query("update refresh_state set lease_until=$3::timestamptz + interval '10 minutes' where job=$1 and owner=$2",
          [job.id, token, clock()]).catch(() => log(job.id + ": could not renew refresh lease"));
      }, 60_000);
      const t0 = Date.now();
      let ok = false;
      try {
        const detail = await job.run(db, (line) => log(`${job.id}: ${line}`), env);
        ok = true;
        log(`${job.id}: ${detail} (${Math.round((Date.now() - t0) / 1000)} s)`);
        record({ job: job.id, outcome: "succeeded", detail });
      } catch (e) {
        const detail = (e as Error).message;
        log(`${job.id}: failed, ${detail}; trying again in ${Math.min(RETRY_MINUTES, job.everyMinutes)} min`);
        record({ job: job.id, outcome: "failed", detail });
      } finally {
        clearInterval(heartbeat);
        const end = clock();
        const due = nextDue(job, { lastSuccess: ok ? end : null, lastFailure: ok ? null : end });
        const saved = await db.query(
          `update refresh_state set last_success=case when $3 then $4 else last_success end,
            last_failure=case when $3 then last_failure else $4 end,
            next_due=$5, owner=null, lease_until=null where job=$1 and owner=$2`,
          [job.id, token, ok, end, due],
        );
        if (!saved.rowCount) throw new Error(job.id + ": refresh lease lost");
      }
    }
    if (opts.once || opts.signal?.aborted) return runs;
    await sleep(opts.checkEveryMs ?? 60_000, opts.signal);
  }
}

/** Safe to log. Never stores configuration values, URLs, provider responses or errors. */
export async function refreshHealth(db: Db, jobs = REFRESH_JOBS, now = new Date(), env: Readonly<Record<string, string | undefined>> = process.env) {
  const { rows } = await db.query<{ job: string; last_success: Date | null; last_failure: Date | null; next_due: Date; lease_until: Date | null }>(
    "select job,last_success,last_failure,next_due,lease_until from refresh_state",
  );
  return Promise.all(jobs.map(async (job) => {
    const blocked = await blockedBecause(db, job, env);
    const row = rows.find((r) => r.job === job.id);
    const state = blocked ? "disabled" : !row ? "never" : row.lease_until
      ? row.lease_until > now ? "running" : "abandoned"
      : row.last_failure && (!row.last_success || row.last_failure > row.last_success) ? "failed"
      : +now > +row.next_due + 10 * 60_000 ? "overdue" : "healthy";
    return { job: job.id, state, blocked, lastSuccess: row?.last_success ?? null, lastFailure: row?.last_failure ?? null, nextDue: row?.next_due ?? null };
  }));
}

/** Count distinct current facts per service area. Missing and conflicting information are separate. */
export async function venueCoverage(db: Db) {
  return (await db.query(
    `with listed as (
       select a.slug, v.id,
         bool_or(f.attribute='opening_hours' and f.evidence_class='published' and not f.conflict) as hours,
         bool_or(f.attribute='website') as website, bool_or(f.attribute='phone') as phone,
         bool_or(f.attribute='price' and not coalesce((f.value->>'unknown')::boolean,false)) as price,
         bool_or(f.attribute='menu_preview') as menu, bool_or(f.conflict) as conflict
       from service_areas a join venues v on v.area_id=a.id and v.publish_state='eligible'
       left join current_facts f on f.subject_kind='venue' and f.subject_id=v.id
         and (f.valid_until is null or f.valid_until>now())
       where a.launch_state=any($1::text[]) group by a.slug, v.id
     ) select slug, count(*)::int as venues, count(*) filter(where hours)::int as published_hours,
       count(*) filter(where website)::int as websites, count(*) filter(where phone)::int as phones,
       count(*) filter(where price)::int as prices, count(*) filter(where menu)::int as menus,
       count(*) filter(where conflict)::int as conflicts,
       count(*) filter(where exists (select 1 from firstparty_sites s where s.venue_id=listed.id and s.enabled
          and (s.last_fetched_at is null or s.last_fetched_at+make_interval(hours=>s.fetch_interval_h)<=now())))::int as sites_due
     from listed group by slug order by slug`, [SERVED_LAUNCH_STATES],
  )).rows;
}
