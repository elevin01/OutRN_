import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));

// Exercise the shell scripts without accessing a developer's containers or database.
function preview(command: string, marker = "f", failSeed = false) {
  const bin = mkdtempSync(join(tmpdir(), "preview test "));
  try {
    const log = join(bin, "calls");
    const stub = `#!/bin/bash
echo "$*" >> "$LOG"
if [[ "$*" == *"to_regclass"* ]]; then echo "$MARKER"; fi
if [[ "$*" == *"preview-seed.sh"* ]]; then
  if [ "$FAIL" = yes ]; then exit 9; fi
  if [[ "$*" == *"preview-seed.sh guide" ]]; then bash scripts/preview-seed.sh guide
  else bash scripts/preview-seed.sh; fi
fi
`;
    writeFileSync(join(bin, "docker"), stub, { mode: 0o755 });
    writeFileSync(join(bin, "node"), '#!/bin/bash\necho "$*" >> "$LOG"\n', { mode: 0o755 });
    const run = spawnSync("bash", ["scripts/preview.sh", command], { cwd: root, encoding: "utf8",
      env: { PATH: bin + ":/bin:/usr/bin", LOG: log, MARKER: marker, FAIL: failSeed ? "yes" : "no",
        DATABASE_URL: "postgres://outrn:outrn@db:5432/outrn", OUTRN_PREVIEW_SEED: "local-only" } });
    return { code: run.status, calls: readFileSync(log, "utf8") };
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
}

describe("local Expo backend lifecycle", () => {
  it("seeds a new project, checks API readiness and starts both workers", () => {
    const { code, calls } = preview("up");
    expect(code).toBe(0);
    expect(calls).toContain("compose -p outrn-preview");
    expect(calls).toContain("ingest osm --area bronxville --from-file");
    expect(calls).toContain("areas launch yonkers --state test");
    expect(calls).toContain("create table outrn_preview.seeded");
    expect(calls).toContain("up -d --wait api");
    expect(calls).toContain("up -d refresh catalog");
  });
  it("never marks failed imports ready or replays old captures on resume", () => {
    const failed = preview("up", "f", true);
    expect(failed.code).not.toBe(0);
    expect(failed.calls).not.toMatch(/create table|--wait api/);
    const resumed = preview("up", "t");
    expect(resumed.code).toBe(0);
    expect(resumed.calls).toContain("ingest guide --area yonkers");
    expect(resumed.calls).not.toMatch(/--from-file|drop database|create table/);
  });
  it("checks both workers without updates and stops without removing volumes", () => {
    const status = preview("status").calls;
    expect(status).toContain("refresh --status");
    expect(status).toContain("refresh --catalog --status");
    expect(status).not.toMatch(/migrate|--once|--wait/);
    expect(preview("stop").calls).toContain("stop refresh catalog api db");
  });
});
