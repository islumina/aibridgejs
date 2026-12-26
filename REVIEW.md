# aibridgejs Review

Current review state after the 0.7.x patch review. Fixed historical findings are summarised; only still-relevant risks remain expanded.

## Current Known Issues / Backlog

| Priority | Area | Status | Notes |
| --- | --- | --- | --- |
| P3 | Empty or non-string `method` / `event` names | Documented | Kept as the 1.0 behaviour. `call("")`, `emit("")` and `on("")` are accepted, but every conforming peer (and the bridge's own `isValidEnvelope()`) drops envelopes whose `method`/`event` is not a non-empty string, so such a call can only time out and such an emit or listener is a silent no-op. Deferred: the ai*js 0.6.0 argument-validation rule covers options objects, callbacks and numbers, not names; adding the throw is a breaking change best decided with the 1.0 surface freeze. |
| P3 | Disabled timeout | Documented | `timeoutMs <= 0` can leave a call pending indefinitely unless paired with `AbortSignal` (`reset()`/`dispose()` still reclaim it). |
| P3 | Payload shape | Documented | Payloads are JSON-safe by convention, not runtime schema-validated. |
| P3 | iframe source fallback | Documented | When no `postTarget`/`expectedSource` can be inferred, origin-only validation applies. |
| P2 | BR-09 · Cancelled sends on a pending readiness promise | Deferred | A timed-out or aborted send keeps its promise reaction and payload until the round releases them. Replacing promise chaining with a removable queue needs a decision on ordering relative to external waiters. |
| P2 | BR-10 · Cancelled Flutter readiness waiters | Deferred | Until native readiness settles, its shared promise retains reactions for aborted waiters. A removable waiter list needs to preserve completion order relative to direct callers of `ready()`. |
| P2 | BR-11 · Re-entering `ready()` inside `adapter.ready()` | Documented | Kept as the 1.0 behaviour. A synchronous nested call can start a second readiness attempt. Sharing the first promise could make an adapter that awaits its nested call wait on itself. |
| P2 | BR-12 · Sending inside `adapter.ready()` | Documented | Kept as the 1.0 behaviour. A nested send can post ahead of the initiating send. Enforcing FIFO here would reverse the observable order of adapter posts. |
| P3 | BR-13 · Direct adapter subscriber removal during dispatch | Documented | Kept as the 1.0 behaviour. The current adapter snapshot still invokes a sibling after disposal or removal during delivery. Skipping it would change the callback sequence for direct subscribers. |
| P3 | BR-14 · Flutter detection with a non-callable handler | Documented | Kept as the 1.0 behaviour. A truthy non-function `callHandler` selects Flutter. Requiring a function would select a different platform and could expose an iframe construction error. |
| P3 | BR-15 · Unserialisable iframe origin in a misuse diagnostic | Deferred | A bigint or cyclic `targetOrigin` throws `TypeError` during error formatting. Reporting `BridgeError` for these values would change the thrown class. |

## Fixed Summary

- BR-08: both published READMEs, the short LLM index and all four adapter factories now point to the repository copies of the guides omitted from npm.
- BR-07: the emit deadline JSDoc covers `Infinity` and aborting an untimed emit with its own signal.
- BR-06: the public docs now distinguish the bridge-wide 10 s default from the per-call fallback to the configured bridge timeout.
- BR-05: the stable contract, both guides and adapter JSDoc now distinguish pending readiness signals from settled ones.
- BR-04: a caller aborted inside `adapter.ready()` receives its own abort reason. Other waiters can still observe the shared round’s result.
- BR-03: when an adapter resets the bridge during startup, the original waiter observes its reset and the replacement round retains its own cached result.
- BR-02: inactive adapter unsubscribe handles are inert, including handles returned for pre-aborted signals and handles invoked again after resubscribing.
- BR-01: `dispose()` walks the saved listener sets in registration order. A large listener set can no longer interrupt teardown with a stack overflow.
- `subscribe()` on the `iframe`, `flutter`, and `mock` adapters attaches `signal.addEventListener` before adding to `subscribers`/`subCleanups`, so a malformed `signal` never leaks a subscriber or breaks `adapter.dispose()`.
- `bridge.call()` and `bridge.emit()` attach `signal.addEventListener` before adding the operation to `inflight` or starting its timer, so a malformed `signal` rejects without leaking an `inflight` entry into `reset()`/`dispose()`.
- Enabled `minify: true` in `tsup.config.ts` (0.7.0, matching `aiecsjs`); measured gzip closures are `index` 2,411 / 3,500 B, `mock` 1,125 / 1,600 B, `iframe` 1,474 / 2,200 B, `flutter` 1,502 / 2,100 B, and `detect` 2,804 / 4,500 B (budgets unchanged).
- `bridge.on()` attaches `signal.addEventListener` before adding the listener entry to `events`, so a malformed `signal` never leaks a listener (0.7.0).
- The iframe adapter derives the expected source from the post target when optional configuration supplies `expectedSource: undefined`. Explicit `null` still disables the source check (0.7.0).
- Envelope `kind` / response `id` re-read (0.7.0, P3): the bridge reads both once inside a guard after `isValidEnvelope()`, so a getter that throws on a later read no longer escapes the mock/Flutter `receive()` dispatch loop.
- `call()` deadline covers readiness (0.6.0, P1): `timeoutMs`, including the 10 s default, is armed at `call()` entry and bounds the readiness wait, `adapter.post()` and the response wait; a never-ready adapter now rejects with `BridgeTimeoutError`.
- `reset()` listener survival (0.6.0, P2): code now matches the documented contract — `on()` listeners and the adapter subscription survive `reset()`; only `dispose()` removes them. README, README_ZHTW, STABILITY, JSDoc and llms-full agree.
- Reclaimable `emit()` (0.6.0, P3): every in-flight `call()`/`emit()` lives in one registry that `reset()` (`BridgeResetError`) and `dispose()` (`BridgeDisposedError`) settle; a late `adapter.post()` settlement is ignored.
- Per-round readiness signal (0.6.0, P3): each `adapter.ready()` round gets its own `AbortSignal`, aborted by `reset()`/`dispose()`, so reset-and-retry against a hung `adapter.ready()` no longer accumulates orphaned adapter listeners.
- Argument validation (0.6.0): `createBridge()`, `on()` and the iframe/Flutter/detect factories report misuse as `BridgeError` with an `aibridgejs: ` prefix before any side effect, never a bare `TypeError`.
- Pre-ready `call()`/`emit()` post in FIFO order whatever options they pass (0.6.0).
- `adapter.ready()` goes through the same sync-throw/non-promise wrapper as `adapter.post()` (0.6.0).
- `emit()` per-call cancellation (0.5.8): `EmitOptions { signal?, timeoutMs? }`; its `timeoutMs` also bounds the readiness wait.
- Response getters and reset paths no longer produce unhandled promise races; response, event and envelope-validation paths read each field exactly once inside a guard.
- iframe adapter rejects wildcard, pathful, trailing-slash, and opaque `"null"` origins.
- Flutter adapter feature-checks whether the platform is already ready at construction, so a bridge created after the one-shot ready event no longer waits forever.
- Adapter subscription cleanup is idempotent across reset/dispose.
- `timeoutMs` is normalised before arming a timer: `<= 0`/`Infinity` disable it, `NaN` takes the default, and values above 2,147,483,647 are clamped.
- Package `exports` resolve `.d.cts` types under the `require` condition for every subpath.
- The event fan-out loop skips listeners removed during the same dispatch cycle and stops on `dispose()`.
- `detectBridgeAdapter()` feature-checks the Flutter branch and delegates iframe host/`targetOrigin` validation to `createIframeAdapter()`.
- `ready()`'s synchronous-throw behaviour after `dispose()` (like `platform()`) is pinned by a test and documented in README/STABILITY.

## Closed Without Change

- officalsite playground host bridge: `officalsite/src/pages/playground.astro` uses only `createBridge`, `on('studio/ready' | 'studio/context')` and `emit('studio/command', ..., { timeoutMs: 5000 })`; it never calls `call()` or `reset()`, so the 0.6.0 contract changes affect it only in that its emits become reclaimable on `dispose()`. Not a defect; nothing needs porting. The vendored copy under `/playground/editor/vendor/aibridgejs/` must be refreshed after publish.

## Verification Baseline

- `pnpm typecheck`
- `pnpm test`
- `pnpm verify:docs`
- `pnpm verify:exports`
- `pnpm verify:dist`
- `pnpm verify:llms`
- `pnpm check:size`
- `pnpm prepublishOnly` (all of the above plus lint, coverage thresholds and build)
