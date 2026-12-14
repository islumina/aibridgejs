import { expect, test, vi } from "vitest";
import { createBridge } from "../src/index.js";
import { createMockAdapter } from "../src/mock/index.js";

test("ready({ signal }) observes a synchronous abort from adapter.ready()", async () => {
  const adapter = createMockAdapter();
  const bridge = createBridge({ adapter });
  const caller = new AbortController();
  const reason = new Error("caller cancelled");
  const start = vi.spyOn(adapter, "ready").mockImplementation(async () => {
    caller.abort(reason);
  });

  await expect(bridge.ready({ signal: caller.signal })).rejects.toBe(reason);
  await expect(bridge.ready()).resolves.toBeUndefined();
  expect(start).toHaveBeenCalledTimes(1);
  bridge.dispose();
});

test("a caller aborted during adapter.ready() keeps its reason when the shared round fails", async () => {
  const adapter = createMockAdapter();
  const bridge = createBridge({ adapter });
  const caller = new AbortController();
  const reason = new Error("caller cancelled");
  const failure = new Error("adapter failed");
  vi.spyOn(adapter, "ready").mockImplementation(async () => {
    caller.abort(reason);
    throw failure;
  });

  await expect(bridge.ready({ signal: caller.signal })).rejects.toBe(reason);
  await expect(bridge.ready()).rejects.toBe(failure);
  bridge.dispose();
});
