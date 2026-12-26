import { BridgeDisposedError } from "../errors.js";
import { assertHost, invalid, isObject, isValidEnvelope } from "../internal.js";
import type { BridgeAdapter, BridgeEnvelope, SubscribeMeta } from "../types.js";

/** The peer window that receives outbound envelopes. */
export interface IframePostTarget {
  /** Receives the envelope and exact destination origin. A throw rejects `post()`. */
  postMessage(message: unknown, targetOrigin: string): void;
}

/**
 * Local window that receives messages. Construction throws `BridgeError` if either listener
 * method is missing.
 */
export interface IframeHost {
  /** Registers the adapter's message handler at construction, before any subscription. */
  addEventListener(type: "message", listener: (event: MessageEventLike) => void): void;
  /** Detaches the same handler when the adapter is disposed. */
  removeEventListener(type: "message", listener: (event: MessageEventLike) => void): void;
}

/** Fields the adapter reads from an inbound `message` event. */
export interface MessageEventLike {
  /** Checked for a valid envelope after the sender passes the origin and source checks. */
  readonly data: unknown;
  /** Must match `targetOrigin` exactly or the adapter silently drops the message. */
  readonly origin: string;
  /** Sender reference compared by identity with `expectedSource` when enabled. */
  readonly source: unknown;
}

/** The adapter selects its destination and trusted sender at construction. */
export interface IframeAdapterOptions {
  /**
   * Exact origin for both directions. A wildcard, opaque origin, path or trailing slash
   * causes construction to throw `BridgeError`.
   */
  targetOrigin: string;
  /**
   * Defaults to a distinct `host.parent` with callable `postMessage`, then to `host` if it
   * supports `postMessage`. Without either target, `post()` rejects with `Error`.
   */
  postTarget?: IframePostTarget;
  /**
   * Omitting this or passing `undefined` uses the selected post target. Passing `null` disables
   * the source check, as does omitting this when no target exists.
   */
  expectedSource?: unknown;
}

/**
 * Listens immediately and forwards matching messages with sender metadata. Readiness does
 * not establish that the peer can receive messages. The internal `dispatchTestMessage()`
 * applies the same checks and uses the expected source when `meta.source` is omitted.
 */
export interface IframeAdapter extends BridgeAdapter {
  /** Identifies the transport even when the host posts to itself. */
  readonly platform: "iframe";
  /** @internal Test-only helper. Not part of the public contract. */
  dispatchTestMessage(envelope: unknown, meta: { origin: string; source?: unknown }): void;
}

type Subscriber = (message: BridgeEnvelope, meta?: SubscribeMeta) => void;

function inferPostTarget(host: IframeHost): IframePostTarget | null {
  const parentCandidate = (host as { parent?: unknown }).parent;
  if (
    parentCandidate &&
    parentCandidate !== host &&
    typeof (parentCandidate as { postMessage?: unknown }).postMessage === "function"
  ) {
    return parentCandidate as IframePostTarget;
  }
  const self = host as unknown as { postMessage?: unknown };
  if (typeof self.postMessage === "function") {
    return host as unknown as IframePostTarget;
  }
  return null;
}

/**
 * Create an iframe bridge adapter.
 *
 * Pure-web safety: `pure-web safe` — pure postMessage API; requires exact targetOrigin (wildcard rejected).
 *
 * See the [stability contract](https://github.com/islumina/aibridgejs/blob/main/STABILITY.md).
 *
 * **Security baseline — origin allowlisting:**
 * Every inbound message is checked against `targetOrigin`; messages from any
 * other origin are silently discarded. Exact-origin allowlisting is the
 * primary security gate and cannot be disabled.
 *
 * **`event.source` check — defense-in-depth:**
 * When `expectedSource` is a non-null value the adapter additionally verifies
 * that `event.source` matches exactly, providing a second layer of protection
 * against same-origin pages that share the targetOrigin. This check is
 * defense-in-depth: it can be disabled by passing `expectedSource: null`, in
 * which case only the origin is validated.
 *
 * **Default `expectedSource` derivation:**
 * - If `options.postTarget` is provided, `expectedSource` defaults to that
 *   same object (the target you post to is the source you trust).
 * - If no `postTarget` is given, the adapter tries to infer one from
 *   `host.parent` or `host` itself. If inference succeeds the inferred target
 *   becomes the default `expectedSource`.
 * - If inference fails (no parent, no `postMessage` on host), `expectedSource`
 *   defaults to `null` — origin-only validation applies. Callers in this
 *   configuration accept messages from any `event.source` as long as the
 *   origin matches. This is the safe fallback; pass an explicit
 *   `expectedSource` to re-enable the source check.
 */
export function createIframeAdapter(
  host: IframeHost,
  options: IframeAdapterOptions,
): IframeAdapter {
  assertHost(host);
  // targetOrigin must already be a bare origin, exactly as `event.origin`
  // reports it. The wildcard "*" (fail open), an empty or non-string value, a
  // trailing slash or a path (outbound postMessage succeeds because the browser
  // normalises the URL, but inbound `event.origin !== targetOrigin` never
  // matches, so every call silently times out) and the opaque-origin literal
  // "null" (it would match every sandboxed sender, fail open) are all rejected
  // at construction (BRG-S-03). A missing options object reads as a missing
  // targetOrigin rather than a TypeError.
  const targetOrigin = isObject(options) ? options.targetOrigin : undefined;
  let normalisedOrigin: string | undefined;
  try {
    normalisedOrigin = new URL(targetOrigin as string).origin;
  } catch {
    // Unparseable: normalisedOrigin stays undefined and the check below fails.
  }
  if (
    typeof targetOrigin !== "string" ||
    targetOrigin !== normalisedOrigin ||
    normalisedOrigin === "null"
  ) {
    invalid(
      "targetOrigin",
      `an exact origin without "*", path or trailing slash (got ${JSON.stringify(targetOrigin)})`,
    );
  }

  const postTarget: IframePostTarget | null = options.postTarget ?? inferPostTarget(host);
  const { expectedSource = postTarget } = options;

  const subscribers = new Set<Subscriber>();
  const subCleanups = new Set<() => void>();
  let disposed = false;

  const messageHandler = (event: MessageEventLike): void => {
    if (disposed) return;
    if (event.origin !== targetOrigin) return;
    if (expectedSource != null && event.source !== expectedSource) return;
    if (!isValidEnvelope(event.data)) return;
    for (const sub of Array.from(subscribers)) {
      sub(event.data, { origin: event.origin, source: event.source });
    }
  };

  host.addEventListener("message", messageHandler);

  return {
    platform: "iframe",

    async ready(): Promise<void> {
      if (disposed) throw new BridgeDisposedError();
    },

    async post(message: BridgeEnvelope): Promise<void> {
      if (disposed) throw new BridgeDisposedError();
      if (!postTarget) {
        throw new Error("iframe adapter has no postMessage target");
      }
      postTarget.postMessage(message, targetOrigin);
    },

    subscribe(listener, opts) {
      if (disposed) return () => {};
      const signal = opts?.signal;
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

    /** @internal Test-only helper. Not part of the public contract. */
    dispatchTestMessage(envelope, meta) {
      messageHandler({
        data: envelope,
        origin: meta.origin,
        source: "source" in meta ? meta.source : expectedSource,
      });
    },

    dispose(): void {
      disposed = true;
      host.removeEventListener("message", messageHandler);
      for (const off of Array.from(subCleanups)) off();
      subscribers.clear();
    },
  };
}
