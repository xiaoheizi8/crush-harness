# @deepseek-ai/dsh-crush

[English](README.md) | 中文

Crush 捆绑包：把出厂的 Web 组合变成人格优先（persona-first）的陪伴
profile。它是一个纯补丁（patch-only）捆绑包——实质内容就是两层
`cordis.patch.yml`。

- `cordis.patch.yml` 把 agent preset 注册表默认值改为 `crush`，并重新配音
  bundle 平面的部署 persona。
- `presets/crush.patch.yml` 声明 `crush` agent preset：Crush persona（微信式
  短消息回复）、从打开的工作区与 `$CRUSH_HOME/crush-skills` 发现
  `crushes/{slug}` 技能、联网搜索、文件与 shell 工具，以及压缩（compaction）。
  不挂载计划模式、goal、todo、jobs、schedule、子代理、workflow、插件编辑与
  市场工具。

用 `crush --profile crush` 选择它（首次使用会自动从 base、web-app 与本捆绑包
初始化）。每个角色的个性化内容放在
[crush-skills](https://github.com/xiaoheizi8/crush-skills) 的 `crushes/{slug}/SKILL.md` 里。

## 已知限制与后续工作

- persona 随 preset 出厂；单个 crush 的 `persona.md` 目前只通过技能流程生效，
  不覆写系统提示词。
- 桌面端本刀仍使用 `web` profile；crush profile 面向 CLI 与 Web 交付。
