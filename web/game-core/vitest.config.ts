import { defineConfig } from "vitest/config";
import { TAGS } from "../vitest.tags.ts";

export default defineConfig({
  test: {
    tags: TAGS,
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
