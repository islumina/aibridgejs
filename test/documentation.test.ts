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

test("EmitOptions documents Infinity and signal cancellation without a timer", () => {
  const types = readFileSync(new URL("../src/types.ts", import.meta.url), "utf8");
  const deadline = types.split("export interface EmitOptions {")[1]?.split("timeoutMs?: number")[0];
  expect(deadline).toContain("Infinity");
  expect(deadline).toMatch(/`signal`/);
  expect(deadline).not.toContain("only `reset()`");
});
