import { defineConfig } from "vitest/config";
import { TAGS } from "./vitest.tags.ts";

// Every package's tests in one run (owner ask 2026-12-07: the tests took about 80 s): one pool of workers for all five,
// so the player's and admin's tests run beside the game engine's long ones instead of after them. Each package keeps
// its own config (environment, includes, timeouts). `npm test` adds --tagsFilter='!slow'; `npm run test:all` does not.
export default defineConfig({
  test: {
    tags: TAGS,
    projects: ["game-core", "shared", "player", "admin", "game-data-check"],
  },
});
