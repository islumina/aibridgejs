import { BridgeDisposedError } from "../errors.js";
import { assertHost, invalid, isObject, isValidEnvelope } from "../internal.js";
import type { BridgeAdapter, BridgeEnvelope, SubscribeMeta } from "../types.js";

/** Native interface used for outbound messages and their replies. */
export interface FlutterInAppWebView {
  /**
   * Receives the handler name followed by one envelope. Return a response envelope to answer
   * a request or `null` for no reply. Rejection propagates through `post()`.
   */
  callHandler(name: string, ...args: unknown[]): Promise<unknown>;
}

/**
 * Construction throws `BridgeError` if the host lacks either listener method, even when
 * waiting for readiness is disabled.
 */
export interface FlutterHost {
  /** Looked up on each send. A missing interface or handler makes `post()` reject with `Error`. */
  flutter_inappwebview?: FlutterInAppWebView;
  /** Registers a one-shot readiness listener at construction if waiting is necessary. */
  addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
  /** Called on disposal even if the readiness event has already fired. */
  removeEventListener(type: string, listener: () => void): void;
}

/** Native handler and readiness settings read at construction. */
export interface FlutterAdapterOptions {
  /** Dart handler to invoke, defaulting to `"aibridgejs"`. */
  handlerName?: string;
  /**
   * Defaults to true. The adapter is ready immediately if this is false or the native
   * `_platformReady` flag is already true. Disable waiting if the event has passed without a flag.
   */
  waitForReadyEvent?: boolean;
  /** Defaults to `"flutterInAppWebViewPlatformReady"`. */
  readyEventName?: string;
}

/** `post()` awaits `callHandler` and forwards any valid envelope it returns to subscribers. */
export interface FlutterAdapter extends BridgeAdapter {
  /** Identifies the native transport even before the readiness event. */
  readonly platform: "flutter";
  /**
   * Host integration code calls this for native pushes outside `callHandler` replies.
   * It delivers valid envelopes synchronously to subscribers and ignores messages after disposal.
   */
  receive(envelope: BridgeEnvelope): void;
}

type Subscriber = (message: BridgeEnvelope, meta?: SubscribeMeta) => void;

const DEFAULT_HANDLER_NAME = "aibridgejs";
const DEFAULT_READY_EVENT = "flutterInAppWebViewPlatformReady";

/**
 * Create a Flutter bridge adapter.
 *
 * Pure-web safety: `requires native shell` — needs `host.flutter_inappwebview.callHandler`.
 *
 * See the [stability contract](https://github.com/islumina/aibridgejs/blob/main/STABILITY.md).
 */
export function createFlutterAdapter(
  host: FlutterHost,
  options: FlutterAdapterOptions = {},
): FlutterAdapter {
  assertHost(host);
  if (!isObject(options)) invalid("options", "an object");
  const handlerName = options.handlerName ?? DEFAULT_HANDLER_NAME;
  const waitForReady = options.waitForReadyEvent ?? true;
  const readyEventName = options.readyEventName ?? DEFAULT_READY_EVENT;

  const subscribers = new Set<Subscriber>();
  const subCleanups = new Set<() => void>();
  let disposed = false;

  let resolveReady: (() => void) | undefined;
  let rejectReady: ((err: Error) => void) | undefined;
  const readyPromise = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  // The readyPromise is created eagerly, but with waitForReadyEvent: true no
  // caller attaches a handler until ready() is invoked. The documented
  // teardown path createFlutterAdapter(...) → dispose() WITHOUT a prior
  // ready()/call()/emit() rejects this promise (BridgeDisposedError) with zero
  // handlers, surfacing as an unhandledRejection (fatal under Node
  // --unhandled-rejections=strict, a suite failure under vitest). Attach a
  // no-op rejection sink so the promise is never handler-less. Real ready()
  // callers attach their own handlers to the same promise and still observe
  // the rejection (BRG-R-01).
  readyPromise.catch(() => {});

  const onReadyEvent = (): void => {
    if (resolveReady) {
      const r = resolveReady;
      resolveReady = undefined;
      rejectReady = undefined;
      r();
    }
  };

  // Feature-check readiness: the platform-ready event is one-shot, so an
  // adapter created after it fired (lazy bundle, SPA route) would otherwise
  // wait forever. flutter_inappwebview's Android / Windows builds set
  // `flutter_inappwebview._platformReady = true` when they dispatch the event;
  // iOS / macOS expose no such flag, so there pass `waitForReadyEvent: false`
  // when the platform is known to be ready already.
  const platformReady =
    (host.flutter_inappwebview as { _platformReady?: unknown } | undefined)?._platformReady ===
    true;

  if (waitForReady && !platformReady) {
    host.addEventListener(readyEventName, onReadyEvent, { once: true });
  } else {
    onReadyEvent();
  }

  const dispatch = (envelope: unknown): void => {
    if (disposed) return;
    if (!isValidEnvelope(envelope)) return;
    for (const sub of Array.from(subscribers)) {
      sub(envelope);
    }
  };

  return {
    platform: "flutter",

    ready(signal?: AbortSignal): Promise<void> {
      if (disposed) return Promise.reject(new BridgeDisposedError());
      if (signal?.aborted) return Promise.reject(signal.reason);
      if (!signal) return readyPromise;

      return new Promise<void>((resolve, reject) => {
        const onAbort = (): void => {
          signal.removeEventListener("abort", onAbort);
          reject(signal.reason);
        };
        signal.addEventListener("abort", onAbort, { once: true });
        readyPromise.then(
          () => {
            signal.removeEventListener("abort", onAbort);
            resolve();
          },
          (err) => {
            signal.removeEventListener("abort", onAbort);
            reject(err);
          },
        );
      });
    },

    async post(message: BridgeEnvelope): Promise<void> {
      if (disposed) throw new BridgeDisposedError();
      const handler = host.flutter_inappwebview;
      if (!handler?.callHandler) {
        throw new Error("flutter_inappwebview.callHandler is not available");
      }

      const result = await handler.callHandler(handlerName, message);

      // For 'request' envelopes Dart returns a 'response' envelope which we
      // route back through subscribers so the bridge's pending map resolves.
      // For 'event' envelopes Dart returns null and we skip dispatch.
      if (result !== null && result !== undefined) {
        dispatch(result);
      }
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

    receive(envelope: BridgeEnvelope): void {
      dispatch(envelope);
    },

    dispose(): void {
      disposed = true;
      host.removeEventListener(readyEventName, onReadyEvent);
      if (rejectReady) {
        const r = rejectReady;
        resolveReady = undefined;
        rejectReady = undefined;
        r(new BridgeDisposedError());
      }
      for (const off of Array.from(subCleanups)) off();
      subscribers.clear();
    },
  };
}
