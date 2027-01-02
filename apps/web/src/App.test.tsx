// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";
import { useWeatherStore } from "./store";

const apiMocks = vi.hoisted(() => ({
  manifest: {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    attribution: "Baseret på data fra DMI og efterfølgende bearbejdet",
    frames: [] as Array<Record<string, unknown>>,
  },
  nowcast: {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    attribution: "Baseret på data fra DMI og efterfølgende bearbejdet",
    method: "adaptive-optical-flow-persistence",
    basedOnObservedAt: "2026-10-10T21:00:00Z",
    sourceFrameCount: 3,
    frames: [] as Array<Record<string, unknown>>,
  },
  quality: {
    schemaVersion: 4,
    generatedAt: "2026-10-12T12:30:00Z",
    latestVerifiedAt: "2026-10-12T12:29:00Z",
    algorithmVersion: "adaptive-optical-flow-persistence-v1",
    thresholdDbz: 20,
    sampleCount: 48,
    totalSampleCount: 48,
    meanCriticalSuccessIndex: null,
    meanCriticalSuccessIndexSkill: null,
    shadowCandidates: [] as Array<Record<string, unknown>>,
    observatory: {
      schemaVersion: 1,
      thresholdDbz: 20,
      overallStatus: "awaiting-rain",
      targetHorizonMinutes: [15, 30, 45, 60],
      qualityGate: {
        minimumSamples: 12,
        minimumEventPixels: 100,
        minimumCriticalSuccessIndex: 0.2,
        minimumSkillOverPersistence: 0,
      },
      verifiedHorizonCount: 0,
      horizons: [15, 30, 45, 60].map((targetLeadMinutes) => ({
        targetLeadMinutes,
        windowStartMinutes: targetLeadMinutes - 5,
        windowEndMinutes: targetLeadMinutes === 60 ? 60 : targetLeadMinutes + 5,
        status: "awaiting-rain",
        meetsQualityGate: false,
        sampleCount: 12,
        eventPixelCount: 0,
        validPixels: 12_000,
        hits: 0,
        misses: 0,
        falseAlarms: 0,
        precision: null,
        recall: null,
        falseAlarmRate: null,
        missRate: null,
        criticalSuccessIndex: null,
        meanDbzMeanAbsoluteError: 0,
        meanCriticalSuccessIndexSkill: null,
        meanPersistenceCriticalSuccessIndex: null,
      })),
    },
    groundGauge: {
      observationCount: 12,
      stationComparisonCount: 1260,
      hits: 1,
      misses: 3,
      falseAlarms: 0,
      precision: 1,
      recall: 0.25,
      criticalSuccessIndex: 0.25,
      calibration: {
        schemaVersion: 1,
        status: "collecting",
        safeToPromote: false,
        minimumObservationCount: 24,
        minimumWetEventCount: 20,
        minimumRadarEventCount: 20,
        minimumHitCount: 5,
        minimumCriticalSuccessIndex: 0.2,
        minimumCriticalSuccessIndexImprovement: 0.05,
        observationCount: 3,
        forecastQualityStatus: "collecting",
        recommendedThresholdDbz: null,
        recommendedSpatialRadiusPixels: null,
        criticalSuccessIndexImprovement: null,
        appliedThresholdDbz: 20,
        appliedSpatialRadiusPixels: 1,
        candidates: [5, 10, 15, 20].map((thresholdDbz) => ({
          thresholdDbz,
          spatialRadiusPixels: 1,
          hits: 1,
          misses: 3,
          falseAlarms: thresholdDbz === 20 ? 0 : 2,
          correctNegatives: 100,
          wetEventCount: 4,
          radarEventCount: thresholdDbz === 20 ? 1 : 3,
          precision: thresholdDbz === 20 ? 1 : 0.33,
          recall: 0.25,
          criticalSuccessIndex: thresholdDbz === 20 ? 0.25 : 0.17,
          falseAlarmRate: thresholdDbz === 20 ? 0 : 0.67,
          missRate: 0.75,
          eligible: false,
        })),
      },
    },
    geographicConsistency: {
      schemaVersion: 1,
      generatedAt: "2026-10-13T10:00:00Z",
      basedOnObservedAt: "2026-10-13T09:55:00Z",
      status: "verified",
      rainThresholdDbz: 20,
      spatialRadiusPixels: 1,
      locationCount: 20,
      frameCount: 13,
      comparisonCount: 260,
      valueMismatchCount: 0,
      rainClassificationMismatchCount: 0,
      maximumReflectivityDifferenceDbz: 0,
      locations: ["Aarhus", "Copenhagen"],
      mismatchExamples: [],
    },
  },
  forecast: {
    latitude: 56.16,
    longitude: 10.2,
    fetchedAt: new Date().toISOString(),
    attribution: "Baseret på data fra DMI og efterfølgende bearbejdet",
    points: [] as Array<Record<string, unknown>>,
  },
  forecastOverride: undefined as
    undefined | ((latitude: number, longitude: number) => Promise<unknown>),
  rain: {
    latitude: 56.16,
    longitude: 10.2,
    fetchedAt: "2026-10-11T08:00:00Z",
    attribution: "Baseret på data fra DMI og efterfølgende bearbejdet",
    source: "open-meteo-dmi",
    model: "DMI HARMONIE AROME",
    displayResolutionMinutes: 15,
    sourceResolutionMinutes: 60,
    isInterpolated: true,
    points: [] as Array<Record<string, unknown>>,
  },
  rainOverride: undefined as undefined | (() => Promise<unknown>),
  locations: [] as Array<{
    id: string;
    name: string;
    context: string;
    latitude: number;
    longitude: number;
    type: "address" | "place";
  }>,
  getPushConfig: vi.fn(async () => ({
    available: true,
    publicKey: "test-key",
  })),
  savePushSubscription: vi.fn(async () => ({ subscribed: true })),
  deletePushSubscription: vi.fn(async () => undefined),
}));

vi.mock("./components/WeatherMap", () => ({
  default: function MockWeatherMap({
    frames,
    activeIndex,
    onFrameReady,
  }: {
    frames: Array<{ id: string }>;
    activeIndex: number;
    onFrameReady: (id: string) => void;
  }) {
    const frameId = frames[activeIndex]?.id;
    useEffect(() => {
      if (frameId) onFrameReady(frameId);
    }, [frameId, onFrameReady]);
    return (
      <div aria-label="test map" data-testid="active-frame">
        {frames[activeIndex]?.id}
      </div>
    );
  },
}));
vi.mock("./api", () => ({
  getRadarManifest: async () => apiMocks.manifest,
  getRadarNowcast: async () => apiMocks.nowcast,
  getPrecisionObservatory: async () => apiMocks.quality,
  getForecast: async (latitude: number, longitude: number) =>
    apiMocks.forecastOverride
      ? apiMocks.forecastOverride(latitude, longitude)
      : apiMocks.forecast,
  getRainNextHour: async () =>
    apiMocks.rainOverride ? apiMocks.rainOverride() : apiMocks.rain,
  getPushConfig: apiMocks.getPushConfig,
  savePushSubscription: apiMocks.savePushSubscription,
  deletePushSubscription: apiMocks.deletePushSubscription,
  searchLocations: async (query: string) => ({
    query,
    results: apiMocks.locations,
  }),
  reverseLocation: async (latitude: number, longitude: number) => ({
    id: "device-location",
    name: "Min placering",
    context: "Aarhus",
    latitude,
    longitude,
    type: "place",
  }),
}));

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  window.localStorage.clear();
  apiMocks.manifest.frames = [];
  apiMocks.nowcast.frames = [];
  apiMocks.forecast.points = [];
  apiMocks.forecastOverride = undefined;
  apiMocks.rain.points = [];
  apiMocks.rainOverride = undefined;
  apiMocks.rain.source = "open-meteo-dmi";
  apiMocks.quality.shadowCandidates = [];
  apiMocks.locations = [];
  apiMocks.getPushConfig.mockClear();
  apiMocks.savePushSubscription.mockClear();
  apiMocks.deletePushSubscription.mockClear();
  useWeatherStore.setState({
    selectedFrame: -1,
    playing: false,
    locale: "da",
    selectedLocation: {
      id: "aarhus",
      name: "Aarhus",
      context: "Region Midtjylland",
      latitude: 56.1629,
      longitude: 10.2039,
    },
    favoriteLocations: [],
  });
});

it("distinguishes empty rain from dry and lets the user retry only the rain query", async () => {
  let resolveRetry!: (value: unknown) => void;
  const rainRequest = vi
    .fn()
    .mockResolvedValueOnce(apiMocks.rain)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRetry = resolve;
        }),
    );
  const temperatureRequest = vi.fn(async () => apiMocks.forecast);
  apiMocks.rainOverride = rainRequest;
  apiMocks.forecastOverride = temperatureRequest;
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );

  expect(
    await screen.findByText("Ingen regnprognose for dette sted endnu."),
  ).toBeVisible();
  expect(screen.queryByText("Tørt den næste time")).not.toBeInTheDocument();
  const retry = screen.getByRole("button", { name: "Hent regnprognosen igen" });
  fireEvent.click(retry);
  await waitFor(() => expect(retry).toBeDisabled());
  fireEvent.click(retry);
  expect(rainRequest).toHaveBeenCalledTimes(2);
  expect(temperatureRequest).toHaveBeenCalledOnce();

  const startsAt = new Date().toISOString();
  await act(async () =>
    resolveRetry({
      ...apiMocks.rain,
      points: [
        {
          startsAt,
          endsAt: new Date(Date.parse(startsAt) + 900_000).toISOString(),
          precipitationMm: 0,
          intensity: "none",
        },
      ],
    }),
  );
  expect(await screen.findByText("Tørt den næste time")).toBeVisible();
  expect(retry).not.toBeInTheDocument();
  view.unmount();
});

it("plans a dry window without extra requests and clears it when the place changes", async () => {
  const now = Date.parse("2026-11-18T15:50:00Z");
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  const iso = (offset: number) => new Date(now + offset * 60_000).toISOString();
  const request = vi
    .fn()
    .mockResolvedValueOnce({
      ...apiMocks.rain,
      source: "dmi-radar-nowcast-harmonie",
      basedOnObservedAt: iso(-15),
      radarBasedUntil: iso(45),
      points: [-5, 10, 25, 40].map((offset) => ({
        startsAt: iso(offset),
        endsAt: iso(offset + 15),
        precipitationMm: offset === -5 || offset === 40 ? 0.1 : 0,
        intensity: offset === -5 || offset === 40 ? "light" : "none",
        source: "radar-nowcast",
        confidence: 0.7,
      })),
    })
    .mockResolvedValueOnce(apiMocks.rain);
  apiMocks.rainOverride = request;
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    const toggle = screen.getByRole("button", {
      name: "Find et tørt tidspunkt",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("group", { name: "Hvor længe vil du være ude?" }),
    ).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(
      screen.getByRole("group", {
        name: "Hvor længe vil du være ude?",
      }),
    ).toBeVisible();
    expect(screen.getByRole("radio", { name: /^30 min/ })).toBeChecked();
    expect(
      await screen.findByText(/tørt ud fra kl\. 17[.:]00 til 17[.:]30/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: /^45 min/ }));
    expect(
      screen.getByText("Intet pålideligt tørvejrsvindue i prognosen."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: /^15 min/ }));
    expect(
      screen.getByText(/tørt ud fra kl\. 17[.:]00 til 17[.:]30/),
    ).toBeVisible();
    expect(request).toHaveBeenCalledOnce();

    act(() =>
      useWeatherStore.getState().setSelectedLocation({
        id: "odense",
        name: "Odense",
        context: "Fyn",
        latitude: 55.4,
        longitude: 10.39,
      }),
    );
    expect(
      await screen.findByText(
        "Der mangler en aktuel radarprognose for stedet. Kig igen om lidt.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByText(/tørt ud fra kl\. 17[.:]00 til 17[.:]30/),
    ).not.toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    clock.mockRestore();
  }
});

it("retries the point forecast after a failed refresh without refetching rain", async () => {
  const forecastRequest = vi
    .fn()
    .mockResolvedValueOnce(apiMocks.forecast)
    .mockRejectedValue(new Error("synthetic upstream error"));
  const rainRequest = vi.fn(async () => apiMocks.rain);
  apiMocks.forecastOverride = forecastRequest;
  apiMocks.rainOverride = rainRequest;
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  fireEvent.click(
    screen.getByRole("button", {
      name: "Vis prognosedetaljer · Temperatur og vind",
    }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Hent punktprognosen igen" }),
  );
  expect(
    await screen.findByText(
      "Prognosen er midlertidigt utilgængelig.",
      {},
      { timeout: 6000 },
    ),
  ).toBeVisible();
  expect(forecastRequest).toHaveBeenCalledTimes(5); // initial empty response + one fetch with three existing retries
  expect(rainRequest).toHaveBeenCalledOnce();
  forecastRequest.mockResolvedValueOnce({
    ...apiMocks.forecast,
    points: [
      { step: new Date().toISOString(), temperatureC: 7, windSpeedMs: 2 },
    ],
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Hent punktprognosen igen" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("status", { name: "Temperatur" }),
    ).toHaveTextContent("7°C"),
  );
  expect(forecastRequest).toHaveBeenCalledTimes(6);
  expect(rainRequest).toHaveBeenCalledOnce();
  view.unmount();
});

it("shows one phone view at a time and keeps extra controls in More", async () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  const forecast = await screen.findByRole("button", {
    name: /^Vis prognosedetaljer · Regndetaljer og varsler$/,
  });
  expect(forecast).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.queryByRole("button", { name: "Vis seneste observation" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Skift sprog" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Åbn Precision Observatory" }),
  ).not.toBeInTheDocument();
  fireEvent.click(forecast);
  expect(forecast).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(screen.getByRole("button", { name: "Tidslinje" }));
  expect(
    screen.queryByRole("button", { name: /^Skjul prognosedetaljer/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Minimer seneste observation" }),
  ).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(
    screen.getByRole("button", { name: "Kort og indstillinger" }),
  );
  expect(
    screen.getByRole("button", { name: "Skift sprog" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Åbn Precision Observatory" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Regnoverblik" }));
  expect(
    screen.getByRole("button", { name: /^Vis prognosedetaljer/ }),
  ).toHaveAttribute("aria-expanded", "false");
  view.unmount();
  client.clear();
});

it("keeps rain visible before hourly details on desktop without hiding radar", async () => {
  apiMocks.rain.points = [
    {
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 900_000).toISOString(),
      intensity: "none",
      precipitationMm: 0,
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Tørt den næste time")).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "Punktprognose" }),
  ).not.toBeInTheDocument();
  const toggle = screen.getByRole("button", {
    name: "Vis prognosedetaljer · Temperatur og vind",
  });
  const rainPanel = document.getElementById("rain-outlook")!;
  expect(
    rainPanel.compareDocumentPosition(toggle) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  fireEvent.click(toggle);
  expect(screen.getByRole("heading", { name: "Punktprognose" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Minimer seneste observation" }),
  ).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("Tørt den næste time")).toBeVisible();
});

it.each([
  [0, "0°C"],
  [-2.6, "-3°C"],
  [7.6, "8°C"],
])(
  "highlights the hourly temperature without opening details (%s)",
  async (value, expected) => {
    apiMocks.forecast.points = [
      { step: new Date().toISOString(), temperatureC: value },
    ];
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("status", { name: "Temperatur" }),
      ).toHaveTextContent(expected),
    );
    expect(
      screen.getByRole("status", { name: "Temperatur" }),
    ).toHaveTextContent("Timeprognose");
    expect(
      screen.getByRole("button", { name: /^Vis prognosedetaljer/ }),
    ).toHaveAttribute("aria-expanded", "false");
  },
);

it("does not turn a missing temperature into zero", async () => {
  apiMocks.forecast.points = [
    { step: new Date().toISOString(), temperatureC: null },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("status", { name: "Temperatur" }),
    ).toHaveTextContent("Ikke tilgængelig"),
  );
  expect(screen.getByRole("status", { name: "Temperatur" })).toHaveTextContent(
    "–°C",
  );
});

it("never shows the previous city's headline temperature while loading a new location", async () => {
  const step = new Date().toISOString();
  let finish: (value: unknown) => void = () => {
    throw new Error("No pending forecast");
  };
  const pending = new Promise<unknown>((resolve) => {
    finish = resolve;
  });
  apiMocks.forecastOverride = async (latitude) =>
    latitude === 56.16
      ? { ...apiMocks.forecast, points: [{ step, temperatureC: 5 }] }
      : pending;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("status", { name: "Temperatur" }),
    ).toHaveTextContent("5°C"),
  );
  act(() =>
    useWeatherStore.getState().setSelectedLocation({
      id: "odense",
      name: "Odense",
      context: "Fyn",
      latitude: 55.4,
      longitude: 10.39,
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("status", { name: "Temperatur" }),
    ).toHaveTextContent("Henter prognose"),
  );
  expect(
    screen.getByRole("status", { name: "Temperatur" }),
  ).not.toHaveTextContent("5°C");
  fireEvent.click(screen.getByRole("button", { name: /Vis prognosedetaljer/ }));
  expect(screen.queryByText("5°")).not.toBeInTheDocument();
  await act(async () => {
    finish({
      ...apiMocks.forecast,
      latitude: 55.4,
      longitude: 10.39,
      points: [{ step, temperatureC: 13 }],
    });
    await pending;
  });
  await waitFor(() =>
    expect(
      screen.getByRole("status", { name: "Temperatur" }),
    ).toHaveTextContent("13°C"),
  );
});

it("reveals the temperature overview after a location selection from mobile radar", async () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
  apiMocks.forecast.points = [
    { step: new Date().toISOString(), temperatureC: 7 },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("status", { name: "Temperatur" }),
    ).toHaveTextContent("7°C"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Tidslinje" }));
  expect(
    screen.queryByRole("status", { name: "Temperatur" }),
  ).not.toBeInTheDocument();
  act(() =>
    useWeatherStore
      .getState()
      .setSelectedLocation(useWeatherStore.getState().selectedLocation),
  );
  expect(screen.getByRole("button", { name: "Regnoverblik" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getByRole("status", { name: "Temperatur" })).toBeVisible();
});

it("chooses observed/future radar explicitly and pauses playback on manual navigation", async () => {
  const time = Date.now();
  const observedAt = new Date(time - 300_000).toISOString();
  apiMocks.manifest.frames = ["old", "latest"].map((id, index) => ({
    id,
    observedAt: new Date(
      time - (index === 0 ? 600_000 : 300_000),
    ).toISOString(),
    fetchedAt: new Date(time).toISOString(),
    url: `/frames/${id}.webp`,
    bounds: [7, 54, 13, 58],
    product: "DBZH",
    unit: "dBZ",
  }));
  apiMocks.nowcast.basedOnObservedAt = observedAt;
  apiMocks.nowcast.frames = [
    {
      id: "future",
      generatedAt: new Date(time).toISOString(),
      predictedAt: new Date(time + 300_000).toISOString(),
      basedOnObservedAt: observedAt,
      leadMinutes: 10,
      confidence: 0.42,
      url: "/nowcast/future.webp",
      bounds: [7, 54, 13, 58],
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Prognose" }));
  expect(useWeatherStore.getState().playing).toBe(false);
  expect(screen.getByTestId("active-frame")).toHaveTextContent("future");
  expect(screen.getByRole("button", { name: "Prognose" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Minimer seneste observation" }),
  );
  expect(screen.getByText("Estimeret sikkerhed 42%")).toBeVisible();
  act(() => useWeatherStore.setState({ playing: true }));
  fireEvent.click(
    screen.getByRole("button", { name: "Gå til seneste observation" }),
  );
  expect(useWeatherStore.getState().playing).toBe(false);
  expect(screen.getByTestId("active-frame")).toHaveTextContent("latest");
});

it("does not offer a forecast shortcut when there are no matching future frames", async () => {
  apiMocks.manifest.frames = [
    {
      id: "latest",
      observedAt: new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole("button", { name: "Prognose" }),
  ).toBeDisabled();
  expect(screen.getByRole("button", { name: "Historik" })).toBeDisabled();
});

it("explains radar age with keyboard-accessible details and labels empty data unavailable", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Radar utilgængelig")).toBeVisible();
  const disclosure = document.querySelector(".freshness-details")!;
  expect(disclosure.tagName).toBe("DETAILS");
  expect(disclosure.querySelector("summary")).toHaveTextContent(
    "Radar utilgængelig",
  );
  expect(disclosure).toHaveTextContent("DMI-radar udgives normalt");
  expect(
    screen.getByRole("button", { name: "Gå til seneste observation" }),
  ).toBeDisabled();
});

it("labels future optical-flow frames as nowcasts with confidence", async () => {
  const observedAt = new Date(Date.now() - 5 * 60_000).toISOString();
  const predictedAt = new Date(Date.now() + 5 * 60_000).toISOString();
  apiMocks.manifest.frames = [
    {
      id: "latest",
      observedAt,
      fetchedAt: new Date().toISOString(),
      url: "/frames/latest.webp",
      bounds: [7, 54, 13, 58],
      product: "DBZH",
      unit: "dBZ",
      sha256: "observed",
    },
  ];
  apiMocks.nowcast.basedOnObservedAt = observedAt;
  apiMocks.nowcast.frames = [
    {
      id: "latest-plus-05m",
      predictedAt,
      generatedAt: new Date().toISOString(),
      basedOnObservedAt: observedAt,
      leadMinutes: 5,
      url: "/nowcast/latest-plus-05m.webp",
      bounds: [7, 54, 13, 58],
      product: "DBZH_NOWCAST",
      unit: "dBZ",
      confidence: 0.88,
      forecastMethod: "optical-flow",
      sha256: "predicted",
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  await waitFor(
    () =>
      expect(screen.getByTestId("active-frame")).toHaveTextContent(
        "latest-plus-05m",
      ),
    { timeout: 1_500 },
  );
  expect(screen.getByText("Radar-nowcast · +5 min")).toBeInTheDocument();
  expect(
    screen.getByText("Estimeret sikkerhed 88% · Optisk flow"),
  ).toBeInTheDocument();
  expect(screen.getByText(/optisk flow/)).toBeInTheDocument();
});

it("opens the precision observatory with honest dry-weather status", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  fireEvent.click(
    await screen.findByRole("button", { name: "Åbn Precision Observatory" }),
  );

  expect(
    screen.getByRole("heading", { name: "Precision Observatory" }),
  ).toBeInTheDocument();
  expect(screen.getAllByText("Afventer regnhændelser")).toHaveLength(5);
  expect(screen.getByText("+15 min")).toBeInTheDocument();
  expect(screen.getAllByText("Falske varsler")).toHaveLength(4);
  expect(screen.getByText("1.260 stationssammenligninger")).toBeInTheDocument();
  expect(screen.getByText("Målt regn fanget")).toBeInTheDocument();
  expect(screen.getByText("25%")).toBeInTheDocument();
  expect(screen.getByText("Målt regn overset")).toBeInTheDocument();
  expect(screen.getByText("75%")).toBeInTheDocument();
  expect(screen.getByText("Tærskelkalibrering")).toBeInTheDocument();
  expect(screen.getByText("Indsamler nyt datasæt")).toBeInTheDocument();
  expect(screen.getByText("5 dBZ")).toBeInTheDocument();
  expect(screen.getAllByText("20 dBZ").length).toBeGreaterThanOrEqual(2);
  expect(screen.getByText("Kort og punktprognose")).toBeInTheDocument();
  expect(screen.getByText("Geografisk konsistent")).toBeInTheDocument();
  expect(
    screen.getByText(/260 kort\/punkt-sammenligninger/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/0 uoverensstemmelser i regnstatus/),
  ).toBeInTheDocument();
});

it("shows both independently measured long-range shadow candidates", async () => {
  const promotionGate = {
    minimumSamples: 48,
    minimumEventPixels: 1000,
    minimumCriticalSuccessIndex: 0.2,
    minimumCriticalSuccessIndexImprovement: 0.02,
    minimumSkillOverPersistence: 0,
    maximumFalseAlarmRateIncrease: 0.02,
  };
  const lead = {
    leadMinutes: 60,
    status: "collecting",
    safeToPromote: false,
    sampleCount: 1,
    eventPixelCount: 10,
    falseAlarmRate: 0.2,
    baselineFalseAlarmRate: 0.2,
    falseAlarmRateIncrease: 0,
    baselineCriticalSuccessIndex: 0.3,
    criticalSuccessIndexImprovement: 0,
  };
  apiMocks.quality.shadowCandidates = [
    {
      candidateId: "trajectory-recency-flow-v1",
      forecastMethod: "trajectory-optical-flow",
      minimumLeadMinutes: 40,
      promotionGate,
      safeToPromoteLeadMinutes: [],
      byLeadMinutes: [lead],
    },
    {
      candidateId: "trajectory-speed-bias-v2",
      forecastMethod: "trajectory-speed-corrected",
      minimumLeadMinutes: 40,
      promotionGate,
      safeToPromoteLeadMinutes: [],
      byLeadMinutes: [lead],
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  fireEvent.click(
    await screen.findByRole("button", { name: "Åbn Precision Observatory" }),
  );

  expect(
    screen.getByText(/Langtids-nowcast eksperiment · Banemodel/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      /Langtids-nowcast eksperiment · Hastighedskorrigeret banemodel/,
    ),
  ).toBeInTheDocument();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, "serviceWorker");
});

it("guides an iPhone browser to installation without asking for notification permission", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
  );
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes("max-width"),
  })) as unknown as typeof window.matchMedia;
  const requestPermission = vi.fn(async () => "granted");
  vi.stubGlobal("Notification", { permission: "default", requestPermission });
  apiMocks.rain.points = [
    {
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 900_000).toISOString(),
      intensity: "light",
      precipitationMm: 0.1,
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /^Vis prognosedetaljer/ }),
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Installer for at få regnvarsler",
    }),
  );
  expect(
    document.querySelector("#weather-panel .iphone-install-help"),
  ).toHaveAttribute("open");
  expect(requestPermission).not.toHaveBeenCalled();
  expect(apiMocks.getPushConfig).not.toHaveBeenCalled();
  expect(apiMocks.savePushSubscription).not.toHaveBeenCalled();
  view.unmount();
  client.clear();
});

it("updates the radar age after resuming and revalidates a restored page", async () => {
  const initialNow = Date.now();
  apiMocks.manifest.frames = [
    {
      id: "resume",
      observedAt: new Date(initialNow - 300_000).toISOString(),
      fetchedAt: new Date(initialNow).toISOString(),
      url: "/frames/resume.webp",
      bounds: [7, 54, 13, 58],
      product: "DBZH",
      unit: "dBZ",
      sha256: "resume",
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const revalidate = vi.spyOn(client, "refetchQueries");
  const view = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  await screen.findByText(/^Opdateret · 5 min siden$/);
  vi.spyOn(Date, "now").mockReturnValue(initialNow + 2_400_000);
  fireEvent(document, new Event("visibilitychange"));
  await screen.findByText(/^Forsinket · 45 min siden$/);
  const restored = new Event("pageshow");
  Object.defineProperty(restored, "persisted", { value: true });
  fireEvent(window, restored);
  expect(revalidate).toHaveBeenCalledWith(
    expect.objectContaining({ type: "active" }),
    { cancelRefetch: false },
  );
  view.unmount();
  client.clear();
});

it("shows an honest empty radar state", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Venter på radardata")).toBeInTheDocument();
  expect(screen.getByText(/Baseret på data fra DMI/)).toBeInTheDocument();
});

it("automatically plays recent radar history and finishes on the latest observation", async () => {
  const base = {
    fetchedAt: "2026-10-10T21:01:00Z",
    url: "/frames/frame.webp",
    bounds: [7, 54, 13, 58],
    product: "DBZH",
    unit: "dBZ",
    sha256: "test",
  };
  apiMocks.manifest.frames = [
    { ...base, id: "older", observedAt: "2026-10-10T20:55:00Z" },
    { ...base, id: "latest", observedAt: "2026-10-10T21:00:00Z" },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  await waitFor(() => {
    expect(screen.getByTestId("active-frame")).toHaveTextContent("older");
    expect(
      screen.getByRole("button", { name: "Sæt radar på pause" }),
    ).toBeInTheDocument();
  });
  await waitFor(
    () =>
      expect(screen.getByTestId("active-frame")).toHaveTextContent("latest"),
    { timeout: 1_500 },
  );
  expect(screen.getByRole("slider", { name: "Radar-tidspunkt" })).toHaveValue(
    "1",
  );
  expect(screen.getByText("Seneste observation")).toBeInTheDocument();

  fireEvent.click(await screen.findByRole("button", { name: "Afspil radar" }));
  expect(useWeatherStore.getState().playing).toBe(true);
  fireEvent.change(screen.getByRole("slider", { name: "Radar-tidspunkt" }), {
    target: { value: "1" },
  });
  expect(useWeatherStore.getState().playing).toBe(false);

  fireEvent.change(screen.getByRole("slider", { name: "Radar-tidspunkt" }), {
    target: { value: "0" },
  });
  expect(useWeatherStore.getState().playing).toBe(false);
  await waitFor(() =>
    expect(screen.getByTestId("active-frame")).toHaveTextContent("older"),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Gå til seneste observation" }),
  );
  await waitFor(() =>
    expect(screen.getByTestId("active-frame")).toHaveTextContent("latest"),
  );
});

it("minimizes the latest observation panel and remembers the preference", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  const minimize = await screen.findByRole("button", {
    name: "Minimer seneste observation",
  });

  fireEvent.click(minimize);

  expect(screen.queryByText("Radar-gennemsigtighed")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Vis seneste observation" }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(window.localStorage.getItem("wetmap:timeline-collapsed")).toBe("true");

  view.unmount();
  const nextClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={nextClient}>
      <App />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole("button", { name: "Vis seneste observation" }),
  ).toBeInTheDocument();
});

it("keeps the document language in sync with the selected locale", async () => {
  document.documentElement.lang = "da";
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  expect(document.documentElement.lang).toBe("da");
  fireEvent.click(screen.getByRole("button", { name: "Skift sprog" }));
  expect(document.documentElement.lang).toBe("en");
  fireEvent.click(screen.getByRole("button", { name: "Change language" }));
  expect(document.documentElement.lang).toBe("da");
});

it("searches for a place, moves the forecast location, and saves a favorite", async () => {
  apiMocks.locations = [
    {
      id: "photon:N:1",
      name: "København",
      context: "Region Hovedstaden",
      latitude: 55.6761,
      longitude: 12.5683,
      type: "place",
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  const input = await screen.findByRole("searchbox", {
    name: "Søg efter by eller adresse",
  });
  fireEvent.change(input, { target: { value: "København" } });
  const resultLabel = await screen.findByText(
    "København",
    {},
    { timeout: 2_000 },
  );
  fireEvent.click(resultLabel.closest("button")!);

  await waitFor(() =>
    expect(useWeatherStore.getState().selectedLocation.name).toBe("København"),
  );
  expect(screen.getByRole("searchbox")).toHaveValue("København");

  // A map/favorite selection must replace a partially typed search immediately,
  // without preserving stale results or triggering another old-query request.
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Odense" },
  });
  act(() =>
    useWeatherStore.getState().setSelectedLocation({
      id: "map:55.403,10.402",
      name: "Odense valgt på kortet",
      context: "Kort",
      latitude: 55.403,
      longitude: 10.402,
    }),
  );
  expect(screen.getByRole("searchbox")).toHaveValue("Odense valgt på kortet");
  expect(screen.queryByText("Region Hovedstaden")).not.toBeInTheDocument();
  act(() =>
    useWeatherStore.getState().setSelectedLocation({
      id: "photon:N:1",
      name: "København",
      context: "Region Hovedstaden",
      latitude: 55.6761,
      longitude: 12.5683,
    }),
  );

  fireEvent.click(screen.getByRole("button", { name: "Gem sted som favorit" }));
  expect(useWeatherStore.getState().favoriteLocations).toHaveLength(1);
  expect(window.localStorage.getItem("wetmap:favorite-locations")).toContain(
    "København",
  );

  fireEvent.click(screen.getByRole("button", { name: "Find min placering" }));
  expect(
    screen.getByText("Din browser understøtter ikke placering."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Skift sprog" }));
  expect(
    screen.getByText("Your browser does not support location services."),
  ).toBeInTheDocument();
});

it("explains the next-hour rain estimate and handles blocked alerts", async () => {
  apiMocks.rain.points = [
    {
      startsAt: "2026-10-11T08:15:00Z",
      endsAt: "2026-10-11T08:30:00Z",
      precipitationMm: 0,
      intensity: "none",
    },
    {
      startsAt: "2026-10-11T08:30:00Z",
      endsAt: "2026-10-11T08:45:00Z",
      precipitationMm: 0.2,
      intensity: "light",
    },
    {
      startsAt: "2026-10-11T08:45:00Z",
      endsAt: "2026-10-11T09:00:00Z",
      precipitationMm: 0.4,
      intensity: "light",
    },
    {
      startsAt: "2026-10-11T09:00:00Z",
      endsAt: "2026-10-11T09:15:00Z",
      precipitationMm: 0.3,
      intensity: "light",
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  expect(
    await screen.findByText("Regn forventes 10.30–10.45"),
  ).toBeInTheDocument();
  expect(screen.getByText("Forventet 0,90 mm")).toBeInTheDocument();
  expect(screen.getByText("Sikkerhed ikke opgjort")).toBeInTheDocument();
  expect(screen.getByText("HARMONIE-model")).toBeInTheDocument();
  expect(screen.getByText("45 min regn")).toBeInTheDocument();
  expect(screen.getByText(/interpoleret fra DMI/)).toBeInTheDocument();
  expect(screen.getAllByText("Let")).toHaveLength(4);
  expect(
    screen.getByText((_, element) => element?.textContent === "0,20 mm"),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Varsl mig" }));
  expect(
    screen.getByText(/Baggrundsvarsler kunne ikke aktiveres/),
  ).toBeInTheDocument();
});

it("labels radar-backed intervals and weak echoes without claiming ground rain", async () => {
  apiMocks.rain.source = "dmi-radar-nowcast-harmonie";
  apiMocks.rain.points = [
    {
      startsAt: "2026-10-11T08:15:00Z",
      endsAt: "2026-10-11T08:30:00Z",
      precipitationMm: 0.01,
      intensity: "trace",
      source: "radar-nowcast",
      reflectivityDbz: 14,
      confidence: 0.94,
      forecastMethod: "persistence",
    },
    {
      startsAt: "2026-10-11T08:30:00Z",
      endsAt: "2026-10-11T08:45:00Z",
      precipitationMm: 0,
      intensity: "none",
      source: "harmonie",
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  expect(await screen.findByText("Radar + model")).toBeInTheDocument();
  expect(screen.getByText("14 dBZ")).toBeVisible();
  expect(
    screen.getByTitle("Radar · 14 dBZ · Stabilitetsmodel"),
  ).toBeInTheDocument();
  expect(screen.getByText("Model")).toBeInTheDocument();
  expect(
    screen.getByText("Svagt radarekko · regn ved jorden er usikkert"),
  ).toBeInTheDocument();
  expect(screen.getByText("Høj sikkerhed · 94%")).toBeInTheDocument();
  expect(screen.getByText("Radar-nowcast")).toBeInTheDocument();
  expect(
    screen.getByText(/Nærmeste intervaller følger DMI-radar/),
  ).toBeInTheDocument();
});

it("creates a server-backed push subscription from a user gesture", async () => {
  const subscription = {
    endpoint: "https://push.example/subscription",
    toJSON: () => ({
      endpoint: "https://push.example/subscription",
      keys: { auth: "auth", p256dh: "key" },
    }),
    unsubscribe: vi.fn(async () => true),
  };
  const pushManager = {
    getSubscription: vi.fn(async () => null),
    subscribe: vi.fn(async () => subscription),
  };
  Object.defineProperty(window.navigator, "serviceWorker", {
    configurable: true,
    value: { ready: Promise.resolve({ pushManager }) },
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "granted" });
  apiMocks.rain.points = [
    {
      startsAt: "2026-10-11T08:15:00Z",
      endsAt: "2026-10-11T08:30:00Z",
      precipitationMm: 0.1,
      intensity: "light",
    },
  ];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );

  fireEvent.click(await screen.findByRole("button", { name: "Varsl mig" }));

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Regnvarsel slået til" }),
    ).toBeInTheDocument(),
  );
  expect(pushManager.subscribe).toHaveBeenCalledWith(
    expect.objectContaining({ userVisibleOnly: true }),
  );
  expect(apiMocks.savePushSubscription).toHaveBeenCalledWith(
    subscription,
    56.1629,
    10.2039,
    "Aarhus",
    "da",
  );
  expect(
    screen.getByText(
      "Virker også, når WetMap er lukket. Forsinkede varsler kasseres automatisk.",
    ),
  ).toBeInTheDocument();
});
