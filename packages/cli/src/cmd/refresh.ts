import type { Command } from "commander";
import { getDb, listAreas } from "@outrn/db";
import { catalogJobs, REFRESH_JOBS, refreshHealth, venueCoverage, runRefresh } from "@outrn/ingest";

export function registerRefresh(program: Command): void {
  program
    .command("refresh")
    .description("Keep events, venues' own sites, calendars and the forecast current: each job on its own cadence, in a loop (or --once)")
    .option("--catalog", "run or inspect heavy map, destination and photo imports by served area")
    .option("--once", "run each due job once and exit (for a scheduler such as cron)")
    .option("--only <jobs>", "only these jobs, comma-separated (see --list)")
    .option("--status", "print job health and venue coverage by area as JSON, without fetching")
    .option("--health", "exit nonzero for a failed, abandoned, overdue or missing worker job")
    .option("--list", "list the jobs and their cadence")
    .action(async (o: { catalog?: boolean; once?: boolean; only?: string; list?: boolean; status?: boolean; health?: boolean }) => {
      const pool = o.catalog ? catalogJobs(await listAreas(getDb())) : REFRESH_JOBS;
      if (o.list) {
        for (const j of pool) console.log(`${j.id.padEnd(13)} every ${j.everyMinutes >= 60 ? `${j.everyMinutes / 60} h` : `${j.everyMinutes} min`}  ${j.title}${j.needs?.length ? ` (needs ${j.needs.join(", ")})` : ""}`);
        return;
      }
      const only = o.only?.split(",").map((x) => x.trim()).filter(Boolean);
      const unknown = only?.filter((id) => !pool.some((j) => j.id === id)) ?? [];
      if (unknown.length) throw new Error(`no such job: ${unknown.join(", ")} (outrn refresh --list)`);
      const jobs = only ? pool.filter((j) => only.includes(j.id)) : pool;
      if (!jobs.length) throw new Error(o.catalog ? "No served areas for catalog refresh" : "choose at least one refresh job");
      if (o.status || o.health) {
        const checks = await refreshHealth(getDb(), jobs);
        const active = checks.filter((j) => j.state !== "disabled");
        const healthy = active.length > 0 && active.every((j) => j.state === "running" || j.state === "healthy");
        console.log(JSON.stringify({ healthy, jobs: checks, ...(o.status && { coverage: await venueCoverage(getDb()) }) }, null, 2));
        if (o.health && !healthy) process.exitCode = 1;
        return;
      }
      const stop = new AbortController();
      for (const sig of ["SIGINT", "SIGTERM"] as const) process.once(sig, () => stop.abort());
      const stamp = () => new Date().toISOString().slice(11, 19);
      if (!o.once) console.log(`refresh: ${jobs.map((j) => j.id).join(", ")} (ctrl-c stops it)`);
      const runs = await runRefresh(getDb(), { jobs, once: o.once ?? false, signal: stop.signal, log: (l) => console.log(`${stamp()} ${l}`) });
      if (o.once && runs.some((r) => r.outcome === "failed")) process.exitCode = 1;
    });
}
