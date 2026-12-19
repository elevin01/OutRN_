import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { PlaceDetails } from "@outrn/contracts";
import { places } from "@outrn/contracts/fixtures";
import { createApp } from "./app.js";
import { liveMapPage, mapProviders, withLiveMaps } from "./live-maps.js";

const origin = "https://cards.example.org";
const env = { OUTRN_MAP_CARDS_ORIGIN: origin, OUTRN_APPLE_MAPKIT_JS_TOKEN: "a.b.c", OUTRN_GOOGLE_UI_KIT_BROWSER_KEY: "google-browser" };
const providers = mapProviders(env);
const venue = { ...Object.values(places)[0]!, name: "Tea </script><script>oops()</script>", address: "1 Tea Street" };

describe("live listings", () => {
  it("does not advertise disabled providers or send credentials in place JSON", () => {
    expect(withLiveMaps(venue, mapProviders({}))).toBe(venue);
    for (const bad of ["", "http://a.test", "https://a.test/other", "https://user@a.test"]) {
      expect(mapProviders({ ...env, OUTRN_MAP_CARDS_ORIGIN: bad })).toEqual([]);
    }
    expect(mapProviders({ ...env, OUTRN_APPLE_MAPKIT_JS_TOKEN: "PRIVATE KEY" }).map((p) => p.id)).toEqual(["google"]);
    const { liveMaps } = PlaceDetails.parse(withLiveMaps(venue, providers));
    expect(liveMaps).toEqual(providers.map(({ id, label }) => ({ id, label, url: origin + "/v1/places/" + venue.id + "/maps/" + id })));
  });

  it("does not accept an arbitrary provider or bypass the eligible place lookup", async () => {
    const db = vi.fn(() => { throw Object.assign(new Error(), { code: "ECONNREFUSED" }); });
    const app = createApp({ db, providers });
    const path = "/v1/places/" + venue.id + "/maps/";
    expect((await app.request(path + "other")).status).toBe(404);
    expect(db).not.toHaveBeenCalled();
    expect((await app.request(path + "apple")).status).toBe(503);
  });

  it("escapes destination data, isolates providers and runs the browser scripts with stub SDKs", async () => {
    for (const provider of providers) {
      const html = liveMapPage(venue, provider);
      expect(html).not.toContain(venue.name);
      expect(html).not.toContain(provider.id === "apple" ? "google-browser" : "a.b.c");
      const js = html.match(/<script>([\s\S]*?)<\/script>/)![1]!;
      const nodes = new Map<string, any>();
      function element(id: string) {
        const node = { setAttribute: vi.fn(), append: vi.fn(), replaceChildren: vi.fn(), addEventListener: vi.fn() };
        nodes.set(id, node);
        return node;
      }
      const matches = [{ id: "one" }, { id: "two" }];
      const search = vi.fn(async () => ({ places: matches }));
      const detail = vi.fn();
      const start = runInNewContext(js + "\nstart", {
        window: { scrollTo: vi.fn() }, document: { getElementById: element, createElement: element },
        clearTimeout: vi.fn(), setTimeout: vi.fn(),
        mapkit: { Coordinate: class {}, PlaceDetail: detail, Search: class { search = search; } },
        google: { maps: { importLibrary: vi.fn() } },
      });
      await start();
      expect(nodes.get("venue").textContent).toBe(venue.name + ", " + venue.address);
      if (provider.id === "apple") {
        expect(detail).toHaveBeenCalledWith(nodes.get("card"), matches[0], { displaysMap: true });
        nodes.get("change").onclick();
        expect(detail.mock.instances[0]).toHaveProperty("place", matches[1]);
      } else {
        expect(nodes.has("gmp-place-details")).toBe(false);
        const listeners = new Map(nodes.get("gmp-place-search").addEventListener.mock.calls as [string, Function][]);
        listeners.get("gmp-select")!({ place: matches[1] });
        expect(nodes.get("gmp-place-details-place-request").setAttribute).toHaveBeenCalledWith("place", "two");
        expect(nodes.has("gmp-place-all-content")).toBe(true);
      }
    }
  });
});
