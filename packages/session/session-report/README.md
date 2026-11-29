---
description: "Cross-session activity, usage, and latency figures for consumers building the stats page, the stats command, or any report over stored session logs."
kind: "package-reference"
---

# @deepseek-ai/dsh-session-report

English | [中文](README.zh.md)

## Summary

This package folds every stored session's durable log into one cross-session report: interaction counts and calendar buckets, token usage and cache hit, model call counts, and LLM, tool, first-token, and decode wall times. It serves the report over the `sessionReport` Remote namespace and renders it as a self-contained dynamic HTML document. Figures derive from event types, timestamps, source kinds, and model identities only — the fold never reads message content, so no conversation text can enter a report.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the plugin in any composition that has a session persistence backend. Consumers then read `ctx.sessionReport.collect()` in process or `remote.sessionReport.collect()` over the gateway, and may pass the result to `renderReportHtml` for a standalone file.

### Composition

```yaml
- name: '@deepseek-ai/dsh-session-persistence'
- name: '@deepseek-ai/dsh-session-report'
```

### Configuration

```yaml
- name: '@deepseek-ai/dsh-session-report'
  config:
    foldConcurrency: 4
```

| Field | Meaning |
|---|---|
| `foldConcurrency` | Sessions one `collect()` opens and folds concurrently (default `4`, allowed `1`–`64`); merged results keep listing order regardless of completion order |

### What the figures mean

| Field | Meaning |
|---|---|
| `sessions` / `unreadable` | Logs folded successfully / logs that could not be opened or read |
| `turns` / `turnsUserStarted` | `turn/start` events / turns containing at least one human `user/message` |
| `userMessages` / `injectedMessages` | Human messages / messages entered by producers (context, schedules, agents) |
| `usage` | Token sums over `assistant/message` usage records: uncached input, output, cache read, cache write |
| `models` | Usage-carrying messages grouped by provider/model source |
| `llmMs` / `toolMs` / `ttftMs` / `decodeMs` | Wall-time sums mirroring the `sessionStats` fold definitions |
| `days` / `hours` / `weekdays` / `streak` | Calendar buckets in the host's IANA time zone; weekday index 0 is Sunday |

### Failures and recovery

A session whose log cannot be opened or read is counted in `totals.unreadable` and logged; the report still serves the readable remainder. `collect()` caches each session's resumable fold at the storage revision: unchanged sessions cost no reads, and a session whose revision grew re-reads only the events appended since the cached prefix — relying on the persistence guarantee that committed events are never rewritten. A cache entry whose storage revision, session listing, or host time zone changed is rebuilt from the log head; entries for sessions no longer listed are dropped.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the fold behind the figures; the observable behavior is fully covered in [Use this package](#use-this-package).

### Design concept

The report is a pure fold over committed session events, reusing the `sessionStats` timing definitions (step boundaries, first stream record, callId pairing) so page, file, and projection figures agree. Calendar bucketing goes through `Intl.DateTimeFormat` in one named IANA zone, so host-local days, hours, and weekdays match what the user's clock shows; each `SessionFoldBuilder` owns one `CalendarProjector` whose formatters are constructed once and reused for every event. A builder accumulates counters and bucket maps only, so its cached state between collects stays small and never retains events.

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | The `SessionReport` Remote service: list, resumable-fold cache, bounded concurrent collect, and unreadable counting |
| [`src/fold.ts`](src/fold.ts) | Resumable per-session `SessionFoldBuilder` and the pure whole-report merge |
| [`src/types.ts`](src/types.ts) | One home of the report field types |
| [`src/report-html.ts`](src/report-html.ts) | Self-contained HTML renderer: embedded JSON, vanilla-JS charts, range tabs, tooltips |

### Fold rules

- Turn initiation tracks the current `turn/start` number, because `user/message` carries no turn field.
- First-token time reads the earliest stream record time; decode time and tokens accrue only over steps carrying both a first token and usage.
- Tool time pairs `tool/call` → `tool/result` by callId; unmatched pairs contribute nothing.
- The HTML renderer escapes `</` in the embedded JSON, so stored ids and model names cannot break out of the data script.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Session package map](../README.md) — adjacent persistence, projection, and stats packages.
- [Session stats package](../session-stats/README.md) — the per-session projection whose timing definitions this fold mirrors.

-----

<a id="model-experience"></a>
## Model Experience

None, as the package folds already-logged events into a client-facing read model and registers nothing model-facing.

#### KV Cache effect

None; the package never assembles or sends provider requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits define what the figures describe and when they are absent. They are current package constraints.

- **Backend re-decodes the whole log per revision change** — the report re-folds only the appended tail, but a persistence backend's `read(offset)` still decodes and parses the complete file before slicing it; frame-resumable decoding is deferred storage-backend work.
- **Host-local time zone** — calendar buckets use the host's resolved IANA zone; a report rendered on another machine keeps the zone it was folded in.
- **Unreadable logs are counted, not explained** — `totals.unreadable` says how many logs failed; the per-session reason goes to the host log only.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

**Collection performance measurement (M2).** `node tests/collect.perf.ts` runs the built `lib/` against an in-memory persistence stand-in, re-executing each sample in a fresh `--expose-gc` child and reporting medians of 3. Workload: 200 sessions × 498 synthetic events (83 turn blocks of `turn/start`, `user/message`, `step/start`, `assistant/message`, `tool/call`, `tool/result`), then 10 further collects. The stand-in returns logical slices, so backend decode and file I/O are excluded and stay measured by their owning lanes.

| Endpoint | Before (pre-M2 revision) | After |
|---|---:|---:|
| Cold collect (full fold, ms) | 4606 | 124 |
| Tail collect (20 sessions grew by 12 events, ms) | 641 | 2.2 |
| Warm collect (zero changes, ms) | 1.8 | 2.9 |
| 10 warm collects (ms) | 9.7 | 15.4 |
| Retained heap after 12 collects (MiB) | 0.7 | 1.8 |

The cold gain is the per-builder `CalendarProjector`: the fold previously constructed three `Intl.DateTimeFormat` instances per message event (~300 000 per corpus). The tail gain is the resumable `SessionFoldBuilder` cache — a revision change now applies 240 events instead of re-folding 9 960. Retained heap stays flat across repeated collects (0.1 MiB drift over 12). Warm-path milliseconds rose slightly and the numbers are within run noise; no read occurs on that path either side.

</details>
