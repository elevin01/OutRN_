import { afterEach, expect, it, vi } from "vitest";

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup }));
import { guardedFetch, FetchBlocked } from "./fetch.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  lookup.mockReset();
});

it("spaces actual starts after a slow lookup without waiting for response bodies or blocking other keys", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  const answers = [{ address: "93.184.216.34", family: 4 }];
  lookup.mockResolvedValue(answers).mockImplementationOnce(async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return answers;
  });
  const starts: [string, number][] = [];
  const origin = Date.now();
  vi.stubGlobal("fetch", async (url: URL) => {
    starts.push([url.pathname, Date.now() - origin]);
    await new Promise((resolve) => setTimeout(resolve, 500));
    return new Response("ok");
  });
  const get = (path: string, key = "files") => guardedFetch("https://site.example.com/" + path, {
    sourceId: key, minIntervalMs: 200, retries: 0, timeoutMs: 1000,
  });
  const reads = Promise.all([get("one"), get("two"), get("three"), get("other", "other")]);
  await vi.advanceTimersByTimeAsync(1500);
  await reads;
  expect(starts).toEqual([["/other", 0], ["/one", 350], ["/two", 550], ["/three", 750]]);
});

it("releases queued reads even if the preceding host check fails", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  lookup.mockResolvedValueOnce([{ address: "127.0.0.1", family: 4 }]).mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  const send = vi.fn(async () => new Response("ok"));
  vi.stubGlobal("fetch", send);
  const get = () => guardedFetch("https://site.example.com/", { sourceId: "blocked", minIntervalMs: 200, retries: 0 });
  const reads = Promise.allSettled([get(), get()]);
  await vi.advanceTimersByTimeAsync(500);
  const [first, second] = await reads;
  expect(first).toMatchObject({ status: "rejected", reason: expect.any(FetchBlocked) });
  expect(second.status).toBe("fulfilled");
  expect(send).toHaveBeenCalledOnce();
});

it("times out a stuck lookup and allows the next request on that key", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  lookup.mockImplementationOnce(() => new Promise(() => {}))
    .mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  const send = vi.fn(async () => new Response("ok"));
  vi.stubGlobal("fetch", send);
  const get = () => guardedFetch("https://site.example.com/", { sourceId: "slow", timeoutMs: 100, minIntervalMs: 200, retries: 0 });
  const reads = Promise.allSettled([get(), get()]);
  await vi.advanceTimersByTimeAsync(400);
  const [first, second] = await reads;
  expect(first).toMatchObject({ status: "rejected", reason: { name: "AbortError" } });
  expect(second.status).toBe("fulfilled");
  expect(send).toHaveBeenCalledOnce();
});
