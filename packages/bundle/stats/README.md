---
description: "The stats profile: folds stored sessions into a local activity, usage, and latency report file and exits, for anyone who wants the numbers without opening the GUI."
kind: "package-bundle"
---

# @deepseek-ai/dsh-stats

English | [中文](README.zh.md)

## Summary

`crush stats` folds every stored session on this machine into one report and writes a file: a self-contained HTML document with dynamic charts by default, or the raw JSON with `--json`. The figures come from `@deepseek-ai/dsh-session-report`, which reads event types, timestamps, source kinds, and model identities only — the report never contains message content. The process opens no ports and leaves nothing running.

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

Run the profile through the launcher; the first invocation initializes it from the shipped template.

### Commands

| Invocation | Result |
|---|---|
| `crush stats` | Write `crush-stats.html` into the working directory and exit |
| `crush stats --out <path>` | Write the HTML report to the named file (`-` writes to stdout) |
| `crush stats --json --out report.json` | Write the raw report JSON instead of HTML |
| `crush stats --help` | Print this app's flags without running |

The exit code is 0 after the file is written and 1 when collection or writing failed; the failure reason goes to stderr.

### Composition

```yaml
- name: '@deepseek-ai/dsh-base'
- name: '@deepseek-ai/dsh-stats'
```

`stats-startup` parses the options from the launcher-forwarded `cmdlineArgs`; the `stats-runner` row reads them lazily, calls `ctx.sessionReport.collect()`, renders, writes, and requests exit through the launcher's `appExit`.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains how the rows compose; the report figures themselves belong to [session-report](../../session/session-report/README.md).

### Source map

| File | Role |
|---|---|
| [`src/startup.ts`](src/startup.ts) | commander definition for this app; provides `statsStartup` |
| [`src/index.ts`](src/index.ts) | Function plugin entry: config schema and the runner mount |
| [`src/runner.ts`](src/runner.ts) | The operation: collect, render, write, exit |
| [`cordis.patch.yml`](cordis.patch.yml) | The profile layer: startup, session-report, runner; disables HMR, credentials, authorization, and account rows |

### Behavior notes

- Relative `--out` paths resolve against the working directory at parse time; the runner creates missing parent directories.
- The HTML document is static: it embeds the report JSON and renders charts with vanilla JavaScript, so opening it later shows the figures of its generation time.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [session-report package](../../session/session-report/README.md) — the fold, the fields, and the HTML renderer.
- [bundle group](../README.md) — how profile layers stack.

-----

<a id="model-experience"></a>
## Model Experience

None, as the bundle reads stored logs and writes a file; it never assembles or sends provider requests.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits define what one invocation covers. They are current package constraints.

- **Snapshot, not live** — the written file reflects the sessions at collect time; re-run the command to refresh it.
- **Host-local time zone** — calendar figures follow the machine that runs the command, matching the GUI page's source service.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
