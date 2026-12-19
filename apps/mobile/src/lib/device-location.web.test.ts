import { afterEach, describe, expect, it, vi } from "vitest";
import { deviceOrigin } from "./device-location.web";

afterEach(() => vi.unstubAllGlobals());

function browser(state?: PermissionState) {
  const getCurrentPosition = vi.fn((ok: PositionCallback, _fail: PositionErrorCallback) =>
    ok({ coords: { latitude: 40.914321, longitude: -73.895623 } } as GeolocationPosition),
  );
  vi.stubGlobal("navigator", {
    geolocation: { getCurrentPosition },
    permissions: state && { query: async () => ({ state }) },
  });
  return getCurrentPosition;
}

describe("location in the installed web app", () => {
  it("needs only one fix after a tap without the Permissions API", async () => {
    const get = browser();
    await expect(deviceOrigin(true, new AbortController().signal))
      .resolves.toEqual({ lat: 40.914, lon: -73.896 });
    expect(get).toHaveBeenCalledOnce();
  });
  it("cannot prompt when opened from the home screen", async () => {
    for (const state of [undefined, "prompt", "denied"] as const) {
      const get = browser(state);
      await expect(deviceOrigin(false, new AbortController().signal)).rejects.toMatchObject({ reason: "denied" });
      expect(get).not.toHaveBeenCalled();
    }
    const get = browser("granted");
    await deviceOrigin(false, new AbortController().signal);
    expect(get).toHaveBeenCalledOnce();
  });
  it("allows manual area selection after denial or timeout", async () => {
    for (const [code, reason] of [[1, "denied"], [3, "timeout"]] as const) {
      browser().mockImplementationOnce((_ok, fail) => fail({ code } as GeolocationPositionError));
      await expect(deviceOrigin(true, new AbortController().signal)).rejects.toMatchObject({ reason });
    }
  });
});
