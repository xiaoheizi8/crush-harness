# @deepseek-ai/dsh-crush

English | [中文](README.zh.md)

The Crush bundle: turns the shipped Web composition into the persona-first
companion profile. It is a patch-only bundle — its substance is the two
`cordis.patch.yml` layers.

- `cordis.patch.yml` defaults the agent preset registry to `crush` and revoices
  the bundle-plane deployment persona.
- `presets/crush.patch.yml` declares the `crush` agent preset: the Crush
  persona (short WeChat-style answers), `crushes/{slug}` skill discovery from
  the open workspace and `$CRUSH_HOME/crush-skills`, web search, file and shell
  tools, and compaction. Plan mode, goal, todo, jobs, schedule, subagents,
  workflow, plugin editing, and market tools are not mounted.

Select it with `crush --profile crush` (auto-initialized from base, web-app,
and this bundle). Persona customization per character lives in
[crush-skills](https://github.com/xiaoheizi8/crush-skills) `crushes/{slug}/SKILL.md`.

## Known Limitations and Deferred Work

- The preset persona is shipped inline; per-crush `persona.md` files override it
  only through the skill flow, not the system prompt.
- Desktop surfaces keep the `web` profile; the crush profile ships for CLI and
  Web in this cut.
