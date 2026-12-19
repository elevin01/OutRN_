import { LocationProblem, requestOrigin } from "./location-request";

// Safari can support geolocation even when a permission query is unavailable.
// A tap requests permission and a fix together. Never trigger a prompt on launch.
export function deviceOrigin(askPermission: boolean, signal: AbortSignal) {
  let fix: GeolocationPosition | undefined;
  function locate() {
    return new Promise<GeolocationPosition>((resolve, reject) => {
      if (!navigator.geolocation) return reject(new LocationProblem("disabled"));
      navigator.geolocation.getCurrentPosition(
        resolve,
        (error) => reject(new LocationProblem(
          error.code === 1 ? "denied" : error.code === 3 ? "timeout" : "unavailable",
        )),
        { timeout: 12_000, maximumAge: 0 },
      );
    });
  }
  return requestOrigin(
    {
      async permission() {
        if (askPermission) return { granted: false, canAskAgain: true };
        try {
          const permission = await navigator.permissions.query({ name: "geolocation" });
          return { granted: permission.state === "granted", canAskAgain: false };
        } catch {
          return { granted: false, canAskAgain: false };
        }
      },
      async requestPermission() {
        fix = await locate();
        return { granted: true, canAskAgain: true };
      },
      servicesEnabled: async () => !!navigator.geolocation,
      position: async () => fix ?? locate(),
    },
    askPermission,
    signal,
  );
}
