---
description: "面向统计页面、统计命令以及任何基于本地会话日志生成报告的消费者，提供跨会话的互动、用量与延迟数据。"
kind: "package-reference"
---

# @deepseek-ai/dsh-session-report

[English](README.md) | 中文

## 摘要

本包把每个本地会话的持久日志折叠成一份跨会话报告：互动计数与日历分桶、token 用量与缓存命中、模型调用次数，以及 LLM、工具、首 token 与解码耗时。数据通过 `sessionReport` Remote 命名空间提供，也可以渲染为自包含的动态 HTML 文件。所有数字只来自事件类型、时间戳、来源种类与模型标识——折叠过程从不读取消息内容，报告里不会出现任何对话文本。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延后工作](#known-limitations-and-deferred-work)
- [开发笔记](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

在包含会话持久化后端的组合中挂载本插件。消费者可以在进程内读取 `ctx.sessionReport.collect()`，或通过网关调用 `remote.sessionReport.collect()`，也可以把结果交给 `renderReportHtml` 生成独立文件。

### 组合

```yaml
- name: '@deepseek-ai/dsh-session-persistence'
- name: '@deepseek-ai/dsh-session-report'
```

### 数字的含义

| 字段 | 含义 |
|---|---|
| `sessions` / `unreadable` | 成功折叠的日志数 / 无法打开或读取的日志数 |
| `turns` / `turnsUserStarted` | `turn/start` 事件数 / 至少包含一条人类 `user/message` 的轮次数 |
| `userMessages` / `injectedMessages` | 人类消息数 / 由各生产者注入的消息数（上下文、定时任务、代理） |
| `usage` | 基于 `assistant/message` 用量记录的 token 合计：新输入、输出、缓存读取、缓存写入 |
| `models` | 按 provider/model 来源分组的用量消息数 |
| `llmMs` / `toolMs` / `ttftMs` / `decodeMs` | 与 `sessionStats` 折叠定义一致的耗时合计 |
| `days` / `hours` / `weekdays` / `streak` | 以主机 IANA 时区计算的日历分桶；星期索引 0 为周日 |

### 失败与恢复

无法打开或读取的会话日志会计入 `totals.unreadable` 并写入主机日志；报告仍会给出可读部分的完整结果。`collect()` 按存储修订号缓存每个会话的折叠结果，未变更的会话不产生读取。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部——点击展开</summary>

本节解释数字背后的折叠过程；可观察行为已在[使用本包](#use-this-package)中完整覆盖。

### 设计思路

报告是对已提交会话事件的纯折叠，耗时定义复用 `sessionStats`（步骤边界、首条流记录、callId 配对），使页面、文件与投影三处数字口径一致。日历分桶统一通过 `Intl.DateTimeFormat` 在具名 IANA 时区中计算，主机本地的日、小时、星期与用户时钟一致。

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | `SessionReport` Remote 服务：枚举、按修订号缓存、折叠与不可读计数 |
| [`src/fold.ts`](src/fold.ts) | 纯函数：单会话折叠与整报告合并 |
| [`src/types.ts`](src/types.ts) | 报告字段类型的唯一归属 |
| [`src/report-html.ts`](src/report-html.ts) | 自包含 HTML 渲染器：内嵌 JSON、原生 JS 图表、范围切换与悬浮提示 |

### 折叠规则

- 轮次发起方跟踪当前 `turn/start` 编号，因为 `user/message` 不带 turn 字段。
- 首 token 时间取最早流记录时间；解码时间与 token 只统计同时具备首 token 和用量记录的步骤。
- 工具耗时按 callId 配对 `tool/call` → `tool/result`；配不上的不贡献任何值。
- HTML 渲染器会转义内嵌 JSON 中的 `</`，存储 id 与模型名无法跳出数据脚本。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [会话包地图](../README.zh.md)——相邻的持久化、投影与统计包。
- [session-stats 包](../session-stats/README.zh.md)——本折叠所对齐的每会话投影。

-----

<a id="model-experience"></a>
## 模型体验

无：本包只把已记录的事件折叠成面向客户端的读模型，不注册任何面向模型的内容。

#### KV 缓存影响

无；本包从不组装或发送模型请求。

## 已知限制与延后工作

<a id="known-limitations-and-deferred-work"></a>

这些限制界定了数字描述的范围与缺失场景，均为当前包约束。

- **冷折叠读取完整日志**——修订号变化后的首次 collect 会解压并解析该会话的全部日志；借助投影缓存的加速读取延后实现。
- **主机本地时区**——日历分桶使用主机解析出的 IANA 时区；在另一台机器上渲染的报告保留折叠时所在时区。
- **不可读日志只计数不解释**——`totals.unreadable` 说明失败数量；每个会话的具体原因只写入主机日志。

<a id="dev-note"></a>
### 开发笔记

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>
