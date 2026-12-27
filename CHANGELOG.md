# Changelog

All notable changes to aibridgejs are summarized here. Older release detail was condensed after the 2026-06-10 review wave.

## [1.0.0] - 2026-12-27

The first stable release. The code is the same as in 0.7.3.

### Documentation

- STABILITY.md states what 1.0 covers.

## [0.7.3] - 2026-12-26

- Docs: clarified which listeners survive `reset()` and when the next readiness round starts.
- `engines.node` is now `>=18.0.0` (was `>=22.0.0`). The shipped code runs on Node 18 and 20; only the build and test tools need Node 22. With the old range, `npm install aibridgejs` on Node 18 or 20 installed 0.6.0 without a warning. CI now loads every entry point on Node 18 and 20.
- Docs: showed how to answer `bridge.call()` with a success or error response using the mock adapter's `subscribe()` and `receive()`.
- Docs: every public export now has a comment in the type declarations.
- Docs: `llms.txt` is now a short guide with imports, an example and the rules that signatures do not show. `llms-full.txt` no longer repeats the changelog and the contributor rules.

## [0.7.2] - 2026-12-23

- Fixed: `dispose()` now releases the adapter and its subscriptions even when one event has more listeners than the engine permits as function arguments.
- Fixed: on the mock, iframe and Flutter adapters, an inactive unsubscribe handle now leaves an active subscription using the same callback intact.
- Fixed: a synchronous `reset()` inside `adapter.ready()` no longer restores the cancelled round over the next readiness attempt.
- Fixed: `ready({ signal })` rejects with the caller’s abort reason when the adapter aborts that signal synchronously during startup.
- Docs: clarified when reset and disposal abort a pending adapter readiness signal.
- Docs: specified that omitted and `NaN` call deadlines inherit the timeout configured on the bridge.
- Docs: corrected the emit deadline JSDoc for disabled timers and caller cancellation.
- Docs: fixed guide links in the npm package and adapter JSDoc.

## [0.7.1] - 2026-12-10

- Fixed: `bridge.call()` and `bridge.emit()` now attach `signal.addEventListener` before registering the pending operation in `inflight` or arming its timer, so a malformed `signal` rejects cleanly without leaking an `inflight` entry that would throw during a subsequent `reset()` or `dispose()`.
- Fixed: `subscribe()` on the `iframe`, `flutter`, and `mock` adapters now attaches `signal.addEventListener` before registering the subscriber or cleanup callback, so a malformed `signal` never leaks a subscriber or throws during `adapter.dispose()`.
- Docs: clarified `createIframeAdapter()`'s `expectedSource` default derivation from `postTarget` (and `expectedSource: null` opt-out) across `README.md`, `README_ZHTW.md`, and `STABILITY.md`.

## [0.7.0] - 2026-12-10

### Breaking

- `createIframeAdapter()` now treats `expectedSource: undefined` as omitted and checks inbound messages against the provided or inferred `postTarget` when available. Pass `expectedSource: null` for origin-only validation. Migration: callers that passed `expectedSource: undefined` to skip the source check (the 0.1.3 sentinel) must pass `null` instead.
- `engines.node` is now `>=22.0.0` (was `>=18.0.0`). Node 18 and 20 are end-of-life and were never tested in CI. CI now runs Node 22, 24 and 26; releases publish from Node 26 (Active LTS).

### Changes

- Fixed: the bridge's inbound dispatch now reads an envelope's `kind`, and a response's `id`, exactly once inside a guard after validation, so an in-process envelope whose getter passes `isValidEnvelope()` and throws on a later read is dropped instead of escaping from the mock or Flutter adapter's `receive()` into its dispatch loop. The 0.6.0 envelope-getter fix covered validation and the response/event field reads but not these two re-reads.
- Fixed: `bridge.on()` now attaches `signal.addEventListener` before adding the listener to the internal event set, so a malformed `signal` whose `addEventListener` throws never leaks a registered listener.
- Changed: enabled `minify: true` in `tsup.config.ts` (matching `aiecsjs`); measured gzip closures dropped to `index` 2,411 / 3,500 B, `mock` 1,125 / 1,600 B, `iframe` 1,474 / 2,200 B, `flutter` 1,502 / 2,100 B, and `detect` 2,804 / 4,500 B.

## [0.6.0] - 2026-09-29

### Breaking

- `call()`: `timeoutMs` (including the 10 s default) is now measured from `call()` entry and covers the readiness wait, `adapter.post()` and the response wait, so a never-ready adapter rejects with `BridgeTimeoutError` instead of hanging forever. Migration: callers that intentionally relied on an unbounded readiness wait must pass `timeoutMs: 0` with their own `AbortSignal`.
- `reset()`: registered `on()` listeners and the adapter subscription now survive `reset()`, as README and STABILITY already promised, and only `dispose()` removes them. Migration: code that used `reset()` to drop listeners must call the returned unsubscribe functions or `dispose()`.
- `emit()`: an in-flight `emit()` without `signal`/`timeoutMs` is now rejected by `reset()` (`BridgeResetError`) and `dispose()` (`BridgeDisposedError`) instead of staying pinned on a hung transport and leaking the bridge. Migration: callers awaiting an option-less `emit()` across `reset()`/`dispose()` should catch `BridgeResetError`/`BridgeDisposedError`.
- `createBridge()` / `bridge.on()`: a missing options object or an adapter without `ready`, `post`, `subscribe` and `dispose` functions now throws `BridgeError` at construction, and `on()` throws `BridgeError` for a non-function listener instead of registering it silently. Migration: pass a complete `BridgeAdapter` (stub any method you do not use) and a function listener, and catch `BridgeError` rather than `TypeError`.
- `createIframeAdapter()` / `createFlutterAdapter()` / `detectBridgeAdapter()`: argument misuse (a host without `addEventListener`/`removeEventListener`, a non-object options argument, or a missing, `"*"` or non-exact `targetOrigin`) now throws `BridgeError` with an `aibridgejs: ` message prefix instead of a bare `Error` or `TypeError`. Migration: match these errors with `instanceof BridgeError` (still an `Error` subclass) instead of the old message text.

### Changes

- Changed: the signal passed to `adapter.ready()` is now per readiness round and aborts on `reset()` (reason `BridgeResetError`) as well as `dispose()` (reason `BridgeDisposedError`), so repeated reset-and-retry against a hung `adapter.ready()` no longer accumulates orphaned adapter listeners; adapters must detach their listeners on abort (the Flutter adapter already does).
- Changed: argument-misuse messages follow the ai*js shape `aibridgejs: <subject> must be <constraint>`; the three iframe `targetOrigin` messages are merged into one.
- Fixed: `emit()`'s `timeoutMs` now also bounds the readiness wait, not just the post-readiness phase, matching the documented `EmitOptions.timeoutMs` contract.
- Fixed: the Flutter adapter now feature-checks whether the platform is already ready at construction, so a bridge created after the one-shot `flutterInAppWebViewPlatformReady` event no longer waits forever.
- Fixed: `timeoutMs` (the `createBridge` default, per-call, and per-emit) is normalized before arming a timer — non-finite values (e.g. `Infinity`) and values above the 32-bit timer limit no longer fire almost immediately, and `NaN` falls back to the default instead of silently disabling the timer.
- Fixed: package.json `exports` now resolve `.d.cts` types under the `require` condition for every subpath, so CommonJS consumers on `node16`/`nodenext` module resolution can typecheck against the package.
- Fixed: the event fan-out loop no longer invokes listeners removed during the same dispatch cycle, via `dispose()`, `reset()`, their own `unsubscribe()`, or a sibling's signal abort.
- Fixed: `adapter.post()` is now called through a safe wrapper in `call()` and `emit()`, so a custom adapter that throws synchronously or returns a non-promise no longer leaks the pending entry's timer and abort listener.
- Fixed: `isValidEnvelope()` and the event dispatch path now read each envelope field exactly once inside a guard, so a throwing or value-varying getter on an in-process envelope can no longer escape into the adapter's dispatch loop or hand different listeners different payload values.
- Fixed: `detectBridgeAdapter()` now feature-checks the iframe branch the same way it already does for Flutter, so a host with a `parent` but no `addEventListener`/`removeEventListener` gets a descriptive error instead of a raw `TypeError`.
- Fixed: `call()` and `emit()` made before readiness now post in the order they were made whatever options they pass; a `signal` or `timeoutMs` used to add a microtask hop that let a later option-less operation overtake.
- Fixed: `adapter.ready()` is now called through the same wrapper as `adapter.post()`, so a custom adapter whose `ready()` throws synchronously or returns a non-promise no longer leaves a listener behind or rejects every call with a `TypeError`.
- Docs: STABILITY documents the ai*js re-entrancy clause for inbound event fan-out, the `timeoutMs` normalisation rule and that a rejected `adapter.ready()` is cached until `reset()`; README/README_ZHTW describe the per-round adapter signal; CONTRIBUTING no longer calls the `emit()` API unexpanded.

## [0.5.9] - 2026-06-29

- Docs: corrected the stale `emit()` cancellation backlog row (per-call `signal` / `timeoutMs` shipped in 0.5.8) and documented that event-listener throws are isolated/discarded by design; refreshed a stale build-script comment.

## [0.5.8] - 2026-06-14

- Added: `emit(event, payload?, options?)` accepts an optional `EmitOptions { signal?, timeoutMs? }` for per-call cancellation and timeout, mirroring `call()`. Opt-in and fully backwards-compatible — omitting the options preserves the prior fire-and-forget behaviour. A positive `timeoutMs` rejects with `BridgeTimeoutError`; a `signal` abort rejects with its reason; `timeoutMs <= 0` disables the timer.
- Documentation-only slimming pass across README, stability notes, review backlog, and LLM context.

## [0.5.6] - 2026-06-10

- Hardened iframe origin/source checks and Flutter readiness behavior.
- Clarified pending-call reset semantics, response getter safety, and adapter isolation.
- Regenerated the generated LLM context from canonical docs.

## Older releases

- `0.5.5` through `0.5.1` fixed docs drift, slow-ready reset handling, iframe origin normalization, and Flutter unhandled rejection handling.
- `0.4.x` declared the 1.0-track stability surface and removed repo-only baggage from the shipped tarball.
- `0.3.x` focused on resource leak fixes and adapter correctness.
- `0.2.x` added security hardening for iframe origin checks and shaped the public protocol.
- `0.1.x` introduced `createBridge`, typed envelopes, mock/iframe adapters, errors, and CI gates.
