# Crush Harness Upgrade Plan

English | [中文](UPGRADE_PLAN.zh.md)

---

## Scope and Principles

This plan tracks the upgrade work for the `crush-harness` fork beyond the upstream DeepSeek Harness baseline. It records what has already landed, what is scheduled, and the acceptance evidence each milestone requires before it may be marked done. Three principles govern every item:

- **Privacy invariant.** Anything derived from Session logs exposes only counts, timestamps, durations, and model identities. No conversation text may reach a report payload, a remote response, or a rendered surface, in this or any future feature.
- **Gates are the definition of done.** A milestone closes only when its focused tests, the repository typecheck aggregates, the locale and translation-pairing gates, and — for product-visible surfaces — a real browser check have all passed on the committed state.
- **Chinese commit messages.** All commits on this fork carry Chinese messages, following the `type(scope): 描述` form already used on main.

## Landed Baseline (2026-11-28)

| Area | State |
|---|---|
| Brand | V1b heart-bubble mark across UI, icons, and READMEs; contact email in both README languages |
| Cross-session report | `@deepseek-ai/dsh-session-report` folds durable Session logs into companion and usage figures; 11 passing tests |
| CLI | `crush stats --out/--json` writes a self-contained dynamic HTML report or raw JSON; e2e verified on real data |
| GUI | `@deepseek-ai/dsh-client-ui-stats` sidebar page with eight-locale copy, range tabs, heatmap, trend, hour, weekday, model, and token-flow charts; 13 passing tests |
| Stats closure | REAL-composition mount spec (6 tests) landed; browser verification against real history passed — copy, ranges, figures, and hover tooltips all render, with two cosmetic defects deferred to M3 item 5 |
| Quality | Full `pnpm run typecheck` (5 aggregates), staged lint, whitespace, and translation-pairing gates pass on the M1 closure state |

## Milestone M1 — Stats Feature Closure

No new product behavior; closes the debts recorded when the stats feature landed.

1. **REAL-composition mount test for `ui-stats`.** The repository testing policy requires one for every product-visible plugin. Boot the client composition through the loader with `SlotRegistry`, `StaticRemoteAccess`, and the locale service; assert the main-panel entry and the sidebar panel-list entry register while `sessionReport/collect` is accessible, and assert both registrations roll back when the fiber disposes. Reference: `packages/client/ui-schedule/tests/browser-plugin.client.spec.ts`.
2. **Browser visual verification.** Start the web host (`pnpm crush web` on `:520`, or `pnpm run dev:web` on `:521`) and inspect the page against real, sparse history: heatmap column alignment, tooltip positioning at panel edges, dark mode contrast, empty state, and each range tab recompute. Capture a screenshot as evidence.
3. **Coverage pass.** Run `pnpm run test:coverage` scoped to the three new packages and fill any per-file gaps, expected around `report-html.ts` embedded script branches and `startup.ts` argv edge cases.

Acceptance: one commit `test(stats): …` plus this plan updated; CI green on push.

## Milestone M2 — Report Collection Performance

The fold currently re-reads and re-parses an entire session log whenever its storage revision changes, and a cold `collect()` decompresses every session serially. This is documented as a known limitation in both READMEs.

1. **Incremental tail fold.** Persist per-session fold state keyed by revision; on change, resume reading from the stored byte offset instead of the file head. The zstd frames must be re-opened with a streaming decompressor that can start at a frame boundary.
2. **Bounded parallelism.** Fold candidate sessions through a small worker pool (size from a validated `Config` field, not a constant) so multi-core hosts collect large histories faster; preserve the deterministic merge order regardless of completion order.
3. **Memory ceiling.** Prove collection stays bounded on a synthetic history of at least 200 sessions; add the measurement to the expected-output suite.

Acceptance: before/after timings recorded in the package README dev note; the privacy invariant re-verified against the new read path.

Status (2026-11-29): items 1–3 landed at the report layer. `SessionFoldBuilder` resumes each session's fold from the cached event count (`handle.read(applied)`), `foldConcurrency` is a validated class-plugin `Config` field with order-stable merging, and the per-builder `CalendarProjector` cut the cold 200-session collect from 4.6 s to 0.12 s. The README dev note carries the measurement card; the composition spec proves zero warm reads, tail-only resumes, eviction, zone invalidation, and the 200-session bound. Deferred: the JSONL backend still decodes whole logs before slicing, so physical frame-boundary read resume and the process-level memory entry in the expected-output suite remain open.

## Milestone M3 — Stats Surface Enhancements

Product-visible additions, each with locale dictionaries for all eight shipped locales before merge.

1. **Period comparison badges.** KPI tiles gain a previous-period delta (same length immediately before the window) behind the existing badge slot; ranges shorter than history fall back silently.
2. **`crush stats --range 7|30|all`.** The generated HTML opens at the chosen range instead of always all-time; the CLI help pages regenerate through `pnpm run gen-cli-help`.
3. **Heatmap drill-down.** Clicking a day filters the companion and usage sections to that day; the URL keeps no state, and Escape clears the filter.
4. **Empty-state artwork.** A V1b-style illustration for the zero-session state, obtained through the official plugin artwork process rather than drawn ad hoc.
5. **Chart edge handling from browser verification.** Tooltips flip sides near the panel's left edge instead of being clipped by the sidebar, and the activity heatmap renders the full window grid with empty cells rather than only the columns that contain data.

Acceptance: each item lands with focused tests and a browser screenshot; the `dsh-client-ui-ux` review checklist is applied.

## Milestone M4 — Toolchain and Repository Hygiene

1. **Alias generation for client UI packages.** `gen-tsconfig-paths` cannot derive aliases for packages whose name does not match the group/directory pattern, which is why `@deepseek-ai/dsh-client-ui-stats` sits in the hand-written region of `tsconfig.base.json`. Extend the generator to read each package's `exports` map, or normalize the naming, so hand-written rows stop accumulating.
2. **Typecheck heap.** The gated `pnpm run typecheck` passes 8192 to every `tsc` child it launches; only a hand-run bare `tsc -b` at the repository root (all faces in one program) dies at the default 4 GB heap. Prefer the per-face aggregate commands listed below.
3. **UTF-8 source safety on Windows.** Rewriting a source file containing non-ASCII through PowerShell round-trips it through the console codepage and silently corrupts CJK strings (this destroyed a locale dictionary once). Record the rule in the development docs: files with non-ASCII are edited only through editor tooling, never through shell text pipelines.
4. **Lefthook banner noise.** Script lines whose `$ tsx …` echo triggers a false `NativeCommandError` banner while exiting 0 force manual triage on every commit; suppress the stderr banner or route scripts around the wrapper.

Acceptance: a focused gate or documented repro proving each fix, landed as independent commits.

## Milestone M5 — Backlog Corrections (Pre-existing)

Handed over from earlier work, unrelated to stats, tracked here so they stop being invisible:

- Login flow renders a hardcoded `DSH-DEVICE-PAIRING` string instead of locale-owned copy.
- The resource protocol prefix appears with inconsistent casing (`Crush-RESOURCE://`).
- The workspace picker contains a full-width `ＤＳＨ` literal.
- The license bundle e2e occasionally fails with `ETIMEDOUT`; diagnose or quarantine it, do not silently retry.

Each correction ships with the smallest test that would have caught it.

## Milestone M6 — Channel Plugin Surface (QQ / Discord)

External chat platforms attach through a documented registration surface, never through loop changes, following the `ctx.webhookRuntime` precedent where a runtime service owns the registry and provider adapters mount onto it.

1. **`packages/channel/channel-runtime` (new `channel` group).** A plugin publishing the `channelRuntime` service: `register(contribution)` returns a disposer; the contribution declares inbound handling and platform capabilities (attachments, replies, typing, chunking, markdown degradation). Session mapping (`platform:chat-id` to session id) persists through `ctx.storage`, and outbound projection subscribes to `session/event` and posts through the adapter. The runtime carries no platform vocabulary; group README and package README land with the code.
2. **Adapters as separate optional packages under `experimental`.** `channel-qq` speaks OneBot v11 (HTTP/WebSocket, matching the existing external QQ gateway topology); `channel-discord` speaks the Discord bot gateway. Tokens come from the credentials service, never argv or config literals. Each adapter is an ordinary bundle row so a deployment composes only the channels it needs.
3. **Policy and bounds in the runtime.** Per-channel allowlists, rate limits, and backpressure live on `channelRuntime` as validated `Config` fields (no constants in plugins). Inbound starts or continues sessions through `ctx.agents` exactly as the UI-integration row of the architecture map does; the trusted automation path stays on `webhookRuntime`.
4. **Privacy.** Channel adapters must not export conversation text to telemetry, logs beyond message ids, or any stats surface; this inherits the report privacy invariant.

Acceptance: REAL-composition tests per adapter with a loopback fake transport (fake OneBot server, fake gateway socket), a registry disposal test, README triplets for the group and packages, and bundle rows disabled by default in shipped profiles.

## Scheduling and Verification Commands

Suggested order: M1 (immediately, blocks calling stats "done") → M4 items 2 and 3 (cheap, prevent accidents) → M6 design freeze (the channel seam shapes all later module work) → M2 → M3 → M6 QQ adapter → M4 remainder → M5 and M6 Discord opportunistically.

```sh
pnpm exec vitest run packages/client/ui-stats packages/session/session-report packages/bundle/stats
pnpm exec tsc -b tsconfig.client.json        # client aggregate
pnpm exec tsc -b tsconfig.host.json          # host aggregate (8 GB heap)
pnpm run verify-translation-pairing          # bilingual pairing gate
pnpm exec vitest run scripts/locale-dictionary-parity.spec.ts
pnpm run typecheck                            # full aggregate set
pnpm run test:coverage                        # CI coverage gate, owns per-file 100%
```

## Rollback Posture

Every milestone lands as independent commits, so any item can be reverted without unwinding the others. The stats surface is additive: disabling the `ui-stats` and `stats` rows in `packages/util/official-bundles/src/bundles.ts` and the `web-app` patch removes it from the product without touching the report package that other surfaces may adopt later.

---

*Owner: this fork's maintainer. Update the Landed Baseline and milestone checklists in the same commit that changes the code they describe.*
