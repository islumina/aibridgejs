import { BridgeDisposedError } from "../errors.js";
import { isValidEnvelope } from "../internal.js";
import type { BridgeAdapter, BridgeEnvelope, SubscribeMeta } from "../types.js";

export interface MockAdapter extends BridgeAdapter {
  readonly platform: "mock";
  receive(envelope: BridgeEnvelope): void;
}

type Subscriber = (message: BridgeEnvelope, meta?: SubscribeMeta) => void;

/**
 * Create a mock bridge adapter.
 *
 * Pure-web safety: `dev only` — in-memory loopback; not for production traffic.
 *
 * See the [stability contract](https://github.com/islumina/aibridgejs/blob/main/STABILITY.md).
 */
export function createMockAdapter(): MockAdapter {
  const subscribers = new Set<Subscriber>();
  const subCleanups = new Set<() => void>();
  let disposed = false;

  const dispatch = (envelope: BridgeEnvelope): void => {
    if (!isValidEnvelope(envelope)) return;
    for (const sub of Array.from(subscribers)) {
      sub(envelope);
    }
  };

  return {
    platform: "mock",

    async ready(): Promise<void> {
      if (disposed) throw new BridgeDisposedError();
    },

    async post(message: BridgeEnvelope): Promise<void> {
      if (disposed) throw new BridgeDisposedError();
      dispatch(message);
    },

    subscribe(listener, options) {
      if (disposed) return () => {};
      const signal = options?.signal;
      const unsubscribe = (): void => {
        if (!subCleanups.delete(unsubscribe)) return;
        subscribers.delete(listener);
        signal?.removeEventListener("abort", unsubscribe);
      };
      if (signal?.aborted) return unsubscribe;

      if (signal !== undefined) {
        signal.addEventListener("abort", unsubscribe, { once: true });
      }
      subscribers.add(listener);
      subCleanups.add(unsubscribe);

      return unsubscribe;
    },

    receive(envelope: BridgeEnvelope): void {
      if (disposed) return;
      dispatch(envelope);
    },

    dispose(): void {
      disposed = true;
      for (const off of Array.from(subCleanups)) off();
      subscribers.clear();
    },
  };
}
