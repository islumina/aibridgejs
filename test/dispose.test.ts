import { expect, test, vi } from "vitest";
import { createBridge } from "../src/index.js";
import { createMockAdapter } from "../src/mock/index.js";

test("dispose releases the adapter after removing a large set of listeners", () => {
  const adapter = createMockAdapter();
  const dispose = vi.spyOn(adapter, "dispose");
  const bridge = createBridge({ adapter });
  const listener = () => {};
  // Exceed the argument limit of engines that cap the size of a spread call.
  for (let i = 0; i < 200_000; i++) bridge.on("frame", listener);

  bridge.dispose();
  expect(dispose).toHaveBeenCalledOnce();
});
