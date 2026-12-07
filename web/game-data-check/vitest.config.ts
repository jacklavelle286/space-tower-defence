import { defineConfig } from "vitest/config";
import { TAGS } from "../vitest.tags.ts";

export default defineConfig({
  test: {
    tags: TAGS,
    include: ["src/**/*.test.ts"],
    environment: "node",
    testTimeout: 120_000, // the campaign's blocking checks take about 20 s
  },
});
