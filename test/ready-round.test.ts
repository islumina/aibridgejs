import { expect, test, vi } from "vitest";
import { BridgeResetError, createBridge } from "../src/index.js";
import { createMockAdapter } from "../src/mock/index.js";

test("a synchronous reset in adapter.ready() leaves the next readiness round cached", async () => {
  const adapter = createMockAdapter();
  const bridge = createBridge({ adapter });
  let retry: Promise<void> | undefined;
  const start = vi.spyOn(adapter, "ready").mockImplementationOnce(async () => {
    bridge.reset();
    retry = bridge.ready();
  });

  const first = bridge.ready();
  await expect(first).rejects.toBeInstanceOf(BridgeResetError);
  await expect(retry).resolves.toBeUndefined();
  await expect(bridge.ready()).resolves.toBeUndefined();
  expect(start).toHaveBeenCalledTimes(2);
  bridge.dispose();
});
