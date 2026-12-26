/** Base class for bridge failures. Argument checks use the prefix `aibridgejs: `. */
export class BridgeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BridgeError";
  }
}

/** Permanent teardown rejects pending work and prevents further use of the bridge. */
export class BridgeDisposedError extends BridgeError {
  constructor(message = "Bridge has been disposed") {
    super(message);
    this.name = "BridgeDisposedError";
  }
}

/** Reset interrupted a pending wait or send. The next operation can start a new readiness round. */
export class BridgeResetError extends BridgeError {
  constructor(message = "Bridge has been reset") {
    super(message);
    this.name = "BridgeResetError";
  }
}

/** A call or emit exceeded its deadline, possibly while still waiting for readiness. */
export class BridgeTimeoutError extends BridgeError {
  constructor(message = "Bridge call timed out") {
    super(message);
    this.name = "BridgeTimeoutError";
  }
}

/**
 * A matching response reported failure or the bridge could not read its result. The host's
 * `error.code`, `error.message` and `error.detail` become `code`, `message` and `detail`.
 * Missing or non-string codes and messages default to `"REMOTE_ERROR"` and `"Remote error"`.
 */
export class BridgeRemoteError extends BridgeError {
  readonly code: string;
  readonly detail: unknown;

  constructor(message: string, code: string, detail?: unknown) {
    super(message);
    this.name = "BridgeRemoteError";
    this.code = code;
    this.detail = detail;
  }
}
