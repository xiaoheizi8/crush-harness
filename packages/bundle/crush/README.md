---
description: "The crush profile: the shipped Web composition re-voiced into the persona-first companion, selected with crush --profile crush."
kind: "package-bundle"
---

# @deepseek-ai/dsh-crush

English | [中文](README.zh.md)

## Summary

The Crush bundle turns the shipped Web composition into the persona-first companion profile. It is a patch-only bundle: two `cordis.patch.yml` layers default the agent preset registry to `crush` and declare that preset — the Crush persona, `crushes/{slug}` skill discovery, web search, file and shell tools, and compaction, with the planning, delegation, and authoring tool groups left unmounted.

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

Select the profile with `crush --profile crush`; the first invocation initializes it from base, web-app, and this bundle. Persona customization per character lives in [crush-skills](https://github.com/xiaoheizi8/crush-skills) `crushes/{slug}/SKILL.md`.

### Composition

```yaml
- name: '@deepseek-ai/dsh-base'
- name: '@deepseek-ai/dsh-web-app'
- name: '@deepseek-ai/dsh-crush'
```

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains the two patch layers; the preset format itself belongs to the agent-preset packages.

### Source map

| File | Role |
|---|---|
| `cordis.patch.yml` | Defaults the agent preset registry to `crush` and revoices the bundle-plane deployment persona |
| `presets/crush.patch.yml` | Declares the `crush` agent preset: persona, skill discovery roots, mounted tool groups |

### Patch rules

- The preset is declarative composition; the bundle registers no code and no services.
- Plan mode, goal, todo, jobs, schedule, subagents, workflow, plugin editing, and market tools are deliberately absent from the preset's mount list.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [stats bundle](../stats/README.md) — the profile sibling that ships report commands.
- [crush-skills](https://github.com/xiaoheizi8/crush-skills) — per-character skill and persona discovery root.

-----

<a id="model-experience"></a>
## Model Experience

Indirectly, through the `crush` agent preset its patch layers select, which supplies the persona text and the mounted tool set to every request.

#### KV Cache effect

None; the preset is fixed at profile selection and stays byte-stable within a Session.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits define what the profile does and does not change. They are current package constraints.

- **Inline persona** — the preset persona is shipped inline; a per-crush `persona.md` file overrides it only through the skill flow, not the system prompt.
- **CLI and Web only** — Desktop surfaces keep the `web` profile; the crush profile ships for CLI and Web in this cut.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
