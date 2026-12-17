/// <reference types="vitest/globals" />

import { fetchUploadConfig } from "./client";

const FALLBACK_CONFIG = {
  minRetentionMinutes: 1,
  maxRetentionMinutes: 1440,
  maxFileSizeMb: 50
};

describe("fetchUploadConfig", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps backend limits to the frontend shape", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            min_retention_minutes: 10,
            max_retention_minutes: 720,
            max_file_size_mb: 25
          }),
          { status: 200 }
        )
      )
    );

    await expect(fetchUploadConfig()).resolves.toEqual({
      minRetentionMinutes: 10,
      maxRetentionMinutes: 720,
      maxFileSizeMb: 25
    });
  });

  it("falls back to defaults when the endpoint is unavailable or returns invalid limits", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(fetchUploadConfig()).resolves.toEqual(FALLBACK_CONFIG);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not-json", { status: 500 })));
    await expect(fetchUploadConfig()).resolves.toEqual(FALLBACK_CONFIG);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            min_retention_minutes: 20,
            max_retention_minutes: 10,
            max_file_size_mb: 50
          }),
          { status: 200 }
        )
      )
    );
    await expect(fetchUploadConfig()).resolves.toEqual(FALLBACK_CONFIG);
  });
});
