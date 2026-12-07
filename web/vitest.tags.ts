// Test tags shared by every package's Vitest config (Vitest refuses a tag a config does not define).
// "slow": the long simulation tests (5 s or more each: whole campaigns, golden replays, thousands of random waves,
// 150 generated maps). `npm test` leaves them out for a quick run; `npm run test:all` and CI run everything.
// A slow test gets two minutes (Vitest's default is 5 s), as its own options used to say.
export const TAGS = [
  {
    name: "slow",
    description: "a long simulation test (5 s or more); left out by npm test, run by npm run test:all and CI",
    timeout: 120_000,
  },
];
