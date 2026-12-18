/// <reference types="vitest/globals" />

import { isClientSideEncryptionAvailable } from "./capabilities";

describe("isClientSideEncryptionAvailable", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns false when Web Crypto subtle is unavailable", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: vi.fn()
    });

    expect(isClientSideEncryptionAvailable()).toBe(false);
  });

  it("returns true when the required subtle crypto methods are available", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: vi.fn(),
      subtle: {
        importKey: vi.fn(),
        deriveKey: vi.fn(),
        encrypt: vi.fn(),
        decrypt: vi.fn()
      }
    });

    expect(isClientSideEncryptionAvailable()).toBe(true);
  });
});
