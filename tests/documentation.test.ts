import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const stability = readFileSync(new URL("../STABILITY.md", import.meta.url), "utf8");

test("the stability contract limits readiness-signal cancellation to pending rounds", () => {
  const clause = stability
    .split("\n")
    .find((line) => line.includes("signal passed to `adapter.ready()`"));
  expect(clause).toMatch(/pending|until .*settles|unsettled/i);
});

test("the stability contract documents the bridge timeout inherited by calls", () => {
  const clause = stability.split("\n").find((line) => line.startsWith("- `timeoutMs` "));
  expect(clause).toMatch(/bridge.{0,32}(timeout|deadline)/i);
});
