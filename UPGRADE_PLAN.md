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
| Quality | Full `pnpm run typecheck` (5 aggregates), staged lint, whitespace, and translation-pairing gates pass at `0d7c57a8` |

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

## Milestone M3 — Stats Surface Enhancements

Product-visible additions, each with locale dictionaries for all eight shipped locales before merge.

1. **Period comparison badges.** KPI tiles gain a previous-period delta (same length immediately before the window) behind the existing badge slot; ranges shorter than history fall back silently.
2. **`crush stats --range 7|30|all`.** The generated HTML opens at the chosen range instead of always all-time; the CLI help pages regenerate through `pnpm run gen-cli-help`.
3. **Heatmap drill-down.** Clicking a day filters the companion and usage sections to that day; the URL keeps no state, and Escape clears the filter.
4. **Empty-state artwork.** A V1b-style illustration for the zero-session state, obtained through the official plugin artwork process rather than drawn ad hoc.

Acceptance: each item lands with focused tests and a browser screenshot; the `dsh-client-ui-ux` review checklist is applied.

## Milestone M4 — Toolchain and Repository Hygiene

1. **Alias generation for client UI packages.** `gen-tsconfig-paths` cannot derive aliases for packages whose name does not match the group/directory pattern, which is why `@deepseek-ai/dsh-client-ui-stats` sits in the hand-written region of `tsconfig.base.json`. Extend the generator to read each package's `exports` map, or normalize the naming, so hand-written rows stop accumulating.
2. **Typecheck heap.** The pre-push `pnpm run typecheck` and a bare `pnpm exec tsc -b` OOM at the default 4 GB heap; `build:check` already passes 8192. Inject the same limit at the hook and script entry points.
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

## Scheduling and Verification Commands

Suggested order: M1 (immediately, blocks calling stats "done") → M4 items 2 and 3 (cheap, prevent accidents) → M2 → M3 → M4 remainder → M5 opportunistically.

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
