import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));

function cloud(command: string, ready = "f", failure = "none") {
  const dir = mkdtempSync(join(tmpdir(), "cloud test "));
  try {
    const log = join(dir, "calls");
    const stub = `#!/bin/bash
echo "$*" >> "$LOG"
case "$*" in
  *"app.getoutrn.com/manifest.webmanifest"*) echo '{"display":"standalone"}';;
  *"app.getoutrn.com/"|*"app.getoutrn.com/saved") echo '/manifest.webmanifest /_expo/static/js/web/entry.js';;
  *"api.getoutrn.com/v1/"*)
    if [ "$FAIL" != cors ]; then echo 'Access-Control-Allow-Origin: https://app.getoutrn.com'; fi
    echo 'Access-Control-Allow-Methods: GET,POST'
    echo 'Access-Control-Allow-Headers: content-type';;
  *to_regclass*) echo "$READY";;
  *"select exists"*"slug='bronxville'"*) echo t;;
  *"select exists"*) echo f;;
  *"deploy/import.mjs white_plains"*) if [ "$FAIL" = import ]; then exit 9; fi;;
  *"refresh --health"*) if [ "$FAIL" = health ]; then exit 1; fi;;
esac
`;
    for (const name of ["docker", "curl"]) writeFileSync(join(dir, name), stub, { mode: 0o755 });
    const run = spawnSync("bash", ["scripts/cloud.sh", command], { cwd: root, encoding: "utf8",
      env: { PATH: dir + ":/bin:/usr/bin", LOG: log, READY: ready, FAIL: failure } });
    return { code: run.status, calls: readFileSync(log, "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("cloud backend lifecycle", () => {
  it("resumes an interrupted import and starts both workers after a healthy API", () => {
    const { calls, code } = cloud("init");
    expect(code).toBe(0);
    expect(calls).toContain("-p outrn-cloud -f compose.cloud.yaml");
    expect(calls).toMatch(/build app.*build proxy.*app migrate/s);
    expect(calls).toContain("deploy/import.mjs yonkers");
    expect(calls).not.toContain("deploy/import.mjs bronxville");
    expect(calls).toMatch(/areas launch les.*create table outrn_cloud.initialized.*--wait api.*up -d refresh catalog.*--force-recreate proxy/s);
  });
  it("keeps a failed or unverified initial load offline", () => {
    for (const run of [cloud("init", "f", "import"), cloud("up", "f"), cloud("init", "t"), cloud("up", "")]) {
      expect(run.code).not.toBe(0);
      expect(run.calls).not.toMatch(/create table outrn_cloud.initialized|--wait api|--force-recreate proxy/);
    }
  });
  it("preserves the existing database on updates", () => {
    const { code, calls } = cloud("up", "t");
    expect(code).toBe(0);
    expect(calls).toContain("app migrate");
    expect(calls).toContain("ingest guide --area yonkers");
    expect(calls).not.toMatch(/import.mjs|areas launch|reset|down -v|ingest osm/);
  });
  it("checks both workers and the public API even when one worker fails", () => {
    const { code, calls } = cloud("health", "t", "health");
    expect(code).toBe(1);
    expect(calls).toContain("refresh --catalog --health");
    expect(calls).toContain("https://api.getoutrn.com/v1/areas");
    expect(calls).toContain("https://app.getoutrn.com/saved");
    expect(calls).toContain("https://api.getoutrn.com/v1/recommendations");
    expect(cloud("health", "t", "cors").code).not.toBe(0);
    expect(cloud("health").code).toBe(0);
    expect(cloud("backup").calls).toContain("pg_dump -Fc");
  });
});
