---
description: "crush profile：把出厂的 Web 组合重新配音成人格优先的陪伴 profile，用 crush --profile crush 选择。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-crush

[English](README.md) | 中文

## 概述

Crush 捆绑包把出厂的 Web 组合变成人格优先（persona-first）的陪伴 profile。它是一个纯补丁（patch-only）捆绑包：两层 `cordis.patch.yml` 把 agent preset 注册表默认值改为 `crush`，并声明该 preset——Crush persona、`crushes/{slug}` 技能发现、联网搜索、文件与 shell 工具以及压缩（compaction），计划、委派与创作类工具组则刻意不挂载。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延后工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

用 `crush --profile crush` 选择该 profile；首次调用会自动从 base、web-app 与本捆绑包初始化。每个角色的个性化内容放在 [crush-skills](https://github.com/xiaoheizi8/crush-skills) 的 `crushes/{slug}/SKILL.md` 里。

### 组合

```yaml
- name: '@deepseek-ai/dsh-base'
- name: '@deepseek-ai/dsh-web-app'
- name: '@deepseek-ai/dsh-crush'
```

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部——点击展开</summary>

本节解释两层补丁文件；preset 本身的格式归属 agent preset 相关包。

### 源码地图

| 文件 | 职责 |
|---|---|
| `cordis.patch.yml` | 把 agent preset 注册表默认值改为 `crush`，并重新配音 bundle 平面的部署 persona |
| `presets/crush.patch.yml` | 声明 `crush` agent preset：persona、技能发现根目录、挂载的工具组 |

### 补丁规则

- preset 是声明式组合；本捆绑包不注册任何代码或服务。
- 计划模式、goal、todo、jobs、schedule、子代理、workflow、插件编辑与市场工具刻意不在 preset 的挂载列表里。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [stats 捆绑包](../stats/README.zh.md)——随行的报告命令 profile。
- [crush-skills](https://github.com/xiaoheizi8/crush-skills)——按角色的技能与 persona 发现根目录。

-----

<a id="model-experience"></a>
## 模型体验

间接：经由补丁层选定的 `crush` agent preset，它把 persona 文本与挂载的工具集合提供给每一次请求。

#### KV 缓存影响

无；preset 在选定 profile 时即固定，同一会话内保持字节稳定。

## 已知限制与延后工作

<a id="known-limitations-and-deferred-work"></a>

这些限制界定了该 profile 改动与不改动什么，均为当前包约束。

- **persona 随 preset 出厂**——单个 crush 的 `persona.md` 目前只通过技能流程生效，不覆写系统提示词。
- **仅 CLI 与 Web**——桌面端本刀仍使用 `web` profile；crush profile 面向 CLI 与 Web 交付。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>
