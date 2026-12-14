import { describe, expect, test, vi } from "vitest";
import { createFlutterAdapter } from "../src/flutter/index.js";
import { createIframeAdapter } from "../src/iframe/index.js";
import { createMockAdapter } from "../src/mock/index.js";
import type { EventEnvelope } from "../src/types.js";

const event: EventEnvelope = { kind: "event", event: "ping", timestamp: 1 };

function setup(platform: "flutter" | "iframe" | "mock") {
  if (platform === "iframe") {
    const origin = "https://host.example";
    const adapter = createIframeAdapter(
      { addEventListener() {}, removeEventListener() {} },
      { targetOrigin: origin },
    );
    return { adapter, deliver: () => adapter.dispatchTestMessage(event, { origin }) };
  }
  const adapter =
    platform === "flutter"
      ? createFlutterAdapter(new EventTarget(), { waitForReadyEvent: false })
      : createMockAdapter();
  return { adapter, deliver: () => adapter.receive(event) };
}

describe.each(["flutter", "iframe", "mock"] as const)("%s adapter unsubscribe", (platform) => {
  test("a pre-aborted subscription handle leaves an existing subscription active", () => {
    const { adapter, deliver } = setup(platform);
    const listener = vi.fn();
    adapter.subscribe(listener);
    const off = adapter.subscribe(listener, { signal: AbortSignal.abort() });

    off();
    deliver();

    expect(listener).toHaveBeenCalledTimes(1);
    adapter.dispose();
  });

  test("an old unsubscribe handle leaves a later subscription active", () => {
    const { adapter, deliver } = setup(platform);
    const listener = vi.fn();
    const off = adapter.subscribe(listener);
    off();
    adapter.subscribe(listener);

    off();
    deliver();

    expect(listener).toHaveBeenCalledTimes(1);
    adapter.dispose();
  });
});
