import type {
  ForecastResponse,
  LocationResult,
  LocationSearchResponse,
  NowcastManifest,
  PrecisionObservatoryResponse,
  RadarManifest,
  RainNextHourResponse,
} from "@wetmap/shared";

const apiBase = import.meta.env.VITE_API_BASE_URL ?? "";
const framesBase = import.meta.env.VITE_FRAMES_BASE_URL ?? apiBase;
const forecastApiVersion = "2";
const precipitationApiVersion = "2";

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const cancel = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", cancel, { once: true });
  // A stalled connection/body must release TanStack Query's in-flight request
  // so its existing bounded retry and refresh policy can run again. Forward
  // cancellation without relying on AbortSignal.any (older installed PWAs).
  const timer = setTimeout(
    () =>
      controller.abort(new DOMException("Request timed out", "TimeoutError")),
    20_000,
  );
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok)
      throw new Error(`${response.status} ${response.statusText}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

async function mutateJson<T>(
  url: string,
  method: "POST" | "DELETE",
  body: unknown,
): Promise<T | undefined> {
  const response = await fetch(url, {
    method,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`${response.status} ${response.statusText}`);
  if (response.status === 204) return undefined;
  return response.json() as Promise<T>;
}

export const getRadarManifest = (signal?: AbortSignal) =>
  getJson<RadarManifest>(`${framesBase}/api/v1/radar/frames`, signal).catch(
    (error: unknown) => {
      if (signal?.aborted) throw error;
      return getJson<RadarManifest>("/frames/frames.json", signal);
    },
  );

export const getRadarNowcast = (signal?: AbortSignal) =>
  getJson<NowcastManifest>(`${framesBase}/api/v1/radar/nowcast`, signal);

export const getPrecisionObservatory = (signal?: AbortSignal) =>
  getJson<PrecisionObservatoryResponse>(
    `${framesBase}/api/v1/radar/nowcast/observatory`,
    signal,
  );

export const getForecast = (
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
) =>
  getJson<ForecastResponse>(
    `${apiBase}/api/v1/weather/forecast?lat=${latitude.toFixed(5)}&lon=${longitude.toFixed(5)}&v=${forecastApiVersion}`,
    signal,
  );

export const getRainNextHour = (
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
) =>
  getJson<RainNextHourResponse>(
    `${apiBase}/api/v1/weather/precipitation?lat=${latitude.toFixed(5)}&lon=${longitude.toFixed(5)}&v=${precipitationApiVersion}`,
    signal,
  );

export const getPushConfig = (signal?: AbortSignal) =>
  getJson<{ available: boolean; publicKey: string | null }>(
    `${apiBase}/api/v1/push/config`,
    signal,
  );

export const savePushSubscription = (
  subscription: PushSubscription,
  latitude: number,
  longitude: number,
  locationName: string,
  locale: "da" | "en",
) =>
  mutateJson<{ subscribed: true }>(
    `${apiBase}/api/v1/push/subscriptions`,
    "POST",
    {
      subscription: subscription.toJSON(),
      latitude,
      longitude,
      locationName,
      locale,
    },
  );

export const deletePushSubscription = (endpoint: string) =>
  mutateJson(`${apiBase}/api/v1/push/subscriptions`, "DELETE", { endpoint });

export const searchLocations = (
  query: string,
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
) => {
  const parameters = new URLSearchParams({
    q: query,
    lat: latitude.toFixed(5),
    lon: longitude.toFixed(5),
  });
  return getJson<LocationSearchResponse>(
    `${apiBase}/api/v1/locations/search?${parameters}`,
    signal,
  );
};

export const reverseLocation = (
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
) => {
  const parameters = new URLSearchParams({
    lat: latitude.toFixed(5),
    lon: longitude.toFixed(5),
  });
  return getJson<LocationResult>(
    `${apiBase}/api/v1/locations/reverse?${parameters}`,
    signal,
  );
};
