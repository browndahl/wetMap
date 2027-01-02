import { afterEach, expect, it, vi } from "vitest";
import { getForecast, getRadarManifest } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("bounds a stalled request so query retries and refresh can recover", async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn(
    (_url, options: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        options.signal?.addEventListener("abort", () =>
          reject(options.signal!.reason),
        );
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const result = expect(getForecast(56.16, 10.2)).rejects.toMatchObject({
    name: "TimeoutError",
  });
  await vi.advanceTimersByTimeAsync(20_000);
  await result;
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps the deadline active until the response body has finished", async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, options: RequestInit) => ({
      ok: true,
      json: () =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener("abort", () =>
            reject(options.signal!.reason),
          );
        }),
    })),
  );
  const result = expect(getForecast(56.16, 10.2)).rejects.toMatchObject({
    name: "TimeoutError",
  });
  await vi.advanceTimersByTimeAsync(20_000);
  await result;
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels radar work without starting a fallback request", async () => {
  const controller = new AbortController();
  const fetchMock = vi.fn(
    (_url, options: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        options.signal!.addEventListener("abort", () =>
          reject(options.signal!.reason),
        );
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const result = expect(
    getRadarManifest(controller.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  controller.abort();
  await result;
  expect(fetchMock).toHaveBeenCalledOnce();
});

it("does not start network work for an already cancelled query", async () => {
  const controller = new AbortController();
  controller.abort();
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  await expect(getRadarManifest(controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("preserves the static radar fallback for a real primary failure", async () => {
  const manifest = { frames: [] };
  const fetchMock = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(Response.json(manifest));
  vi.stubGlobal("fetch", fetchMock);
  await expect(getRadarManifest()).resolves.toEqual(manifest);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[1][0]).toBe("/frames/frames.json");
});

it("cleans up the request timer and cancellation listener after success", async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const remove = vi.spyOn(controller.signal, "removeEventListener");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ points: [] })),
  );
  await expect(getForecast(56.16, 10.2, controller.signal)).resolves.toEqual({
    points: [],
  });
  expect(vi.getTimerCount()).toBe(0);
  expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
});
