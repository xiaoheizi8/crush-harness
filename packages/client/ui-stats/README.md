---
description: "Cross-session stats page in the existing Web UI."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-stats

English | [中文](README.zh.md)

## Summary

The sidebar's stats page renders the Host's cross-session report: companion KPIs, an activity heatmap, message trends, hour and weekday distributions, model usage, and token accounting. Range tabs and hover details are recomputed in the browser from the single collected report; the report carries counts, timestamps, and model identities only, never conversation content.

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

The page mounts for the whole history rather than the selected Session. Opening the sidebar entry triggers one `sessionReport/collect` read; Refresh re-reads. The 7 days / 30 days / All tabs refilter the collected report with the same cutoff semantics as the `crush stats` HTML file, so no second request is issued per tab.

The Companion section shows sessions, active days, the current and longest streak, message and turn counts, and tool calls, with the injected-message share explained beneath the message count. The Activity section holds the day heatmap, the user-versus-assistant trend (one bar per day, merged into weekly bars past 120 days), and the hour and weekday distributions. Hovering a heatmap cell, bar, model row, or token segment shows a localized tooltip with that bucket's figures. The Usage section shows output tokens, cache hit rate, average first-token and response latencies, decode speed, average tool time, the token-flow bar, and a per-model call ranking.

When the Host cannot read a Session log, the page states the unreadable count without naming the file. An empty history, a failed read, and a rejection by access control each show a distinct localized state with a retry action.

<a id="understand-the-implementation"></a>
## Understand the implementation

`derive.ts` mirrors the cutoff rules embedded in the Host's HTML report: sessions filter by `lastActiveAt`, day rows filter by end-of-day in the report's time zone, and hour, weekday, model, and usage tables re-merge from the surviving sessions. Streaks count consecutive calendar days in that zone, and the current streak breaks when the newest active day is not today. The page component reads no other Host service; the sidebar and main-panel registrations exist only while `remoteAccess` grants the collect endpoint to the current Peer.

<a id="further-exploration"></a>
## Further Exploration

- [Session report](../../session/session-report/README.md) owns the fold, the Remote endpoint, and the standalone HTML report.
- [Slots](../../../docs/subsystems/slots.md) defines the sidebar and main-panel contributions.

<a id="model-experience"></a>
## Model Experience

None, as the page reads durable Session logs through one Remote call and never adds anything to a model request.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Figures cover Sessions the Host can still read; logs pruned or lost on disk are counted as unreadable rather than estimated.
- The page is a live view over the latest collect, not a streaming dashboard; sessions updated after the read appear on the next Refresh.
- Model latency and tool-duration figures come from the event log's recorded steps; runs that never persisted a step contribute counts but no timings.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Maintenance context — click to expand</summary>

None.

</details>
