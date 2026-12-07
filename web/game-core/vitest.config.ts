import { defineConfig } from "vitest/config";
import { TAGS } from "../vitest.tags";

export default defineConfig({
  test: {
    tags: TAGS,
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
