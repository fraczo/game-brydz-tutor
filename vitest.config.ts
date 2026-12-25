import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Testy serwera czekają na ruchy botów z opóźnieniem (ms) i na sieć.
    testTimeout: 20_000,
  },
});
