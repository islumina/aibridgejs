import {
  createFlutterAdapter,
  type FlutterAdapterOptions,
  type FlutterHost,
} from "../flutter/index.js";
import { createIframeAdapter, type IframeAdapterOptions } from "../iframe/index.js";
import { invalid, isObject } from "../internal.js";
import { createMockAdapter } from "../mock/index.js";
import type { BridgeAdapter } from "../types.js";

/**
 * `detectBridgeAdapter()` prefers Flutter, then iframe for a distinct parent, then mock.
 * Invalid settings for the selected adapter throw instead of triggering a fallback.
 */
export interface DetectOptions {
  /** Required when iframe wins. Omitting it or its exact `targetOrigin` throws `BridgeError`. */
  iframe?: IframeAdapterOptions;
  /**
   * Used when `flutter_inappwebview.callHandler` is truthy and both host listener methods
   * are callable, even if the host also has a parent.
   */
  flutter?: FlutterAdapterOptions;
}

type ListenerFn = (...args: never[]) => void;

interface DetectHost {
  flutter_inappwebview?: { callHandler?: unknown };
  parent?: unknown;
  // Optional because a pure-web / SSR-shim host may lack them (it then falls
  // back to mock). When the Flutter branch is taken these MUST be callable —
  // createFlutterAdapter registers a platform-ready listener unconditionally —
  // so the branch is guarded by a runtime feature-check below (BRG-B-01).
  addEventListener?: ListenerFn;
  removeEventListener?: ListenerFn;
}

/**
 * Auto-detect and create the most appropriate bridge adapter.
 *
 * Pure-web safety: `pure-web safe (auto-fallback)` — falls back to mock when no shell is detected.
 *
 * See the [stability contract](https://github.com/islumina/aibridgejs/blob/main/STABILITY.md).
 */
export function detectBridgeAdapter(host: DetectHost, options: DetectOptions = {}): BridgeAdapter {
  if (!isObject(options)) invalid("options", "an object");
  // Feature-check, not just a shape probe: createFlutterAdapter registers a
  // platform-ready listener via host.addEventListener and detaches it in
  // dispose() via host.removeEventListener (waitForReadyEvent defaults to
  // true). A host that exposes flutter_inappwebview.callHandler but lacks
  // callable listener methods would raise an uncaught TypeError at adapter
  // construction. Require both methods before taking the Flutter branch; a
  // host that fails the check falls through to the iframe / mock checks below
  // rather than crashing (BRG-B-01).
  if (
    host?.flutter_inappwebview?.callHandler &&
    typeof host.addEventListener === "function" &&
    typeof host.removeEventListener === "function"
  ) {
    return createFlutterAdapter(host as FlutterHost, options.flutter);
  }

  if (host?.parent && host.parent !== host) {
    // createIframeAdapter validates the host's listener methods (DetectHost
    // marks them optional) and options.iframe.targetOrigin before any side
    // effect, so a misconfigured iframe host gets a descriptive BridgeError
    // rather than a raw TypeError (aibridgejs-13).
    return createIframeAdapter(host as never, options.iframe as IframeAdapterOptions);
  }

  return createMockAdapter();
}
