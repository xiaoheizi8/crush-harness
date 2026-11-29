---
description: "面向统计页面、统计命令以及任何基于本地会话日志生成报告的消费者，提供跨会话的互动、用量与延迟数据。"
kind: "package-reference"
---

# @deepseek-ai/dsh-session-report

[English](README.md) | 中文

## 概述

本包把每个本地会话的持久日志折叠成一份跨会话报告：互动计数与日历分桶、token 用量与缓存命中、模型调用次数，以及 LLM、工具、首 token 与解码耗时。数据通过 `sessionReport` Remote 命名空间提供，也可以渲染为自包含的动态 HTML 文件。所有数字只来自事件类型、时间戳、来源种类与模型标识——折叠过程从不读取消息内容，报告里不会出现任何对话文本。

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

在包含会话持久化后端的组合中挂载本插件。消费者可以在进程内读取 `ctx.sessionReport.collect()`，或通过网关调用 `remote.sessionReport.collect()`，也可以把结果交给 `renderReportHtml` 生成独立文件。

### 组合

```yaml
- name: '@deepseek-ai/dsh-session-persistence'
- name: '@deepseek-ai/dsh-session-report'
```

### 配置

```yaml
- name: '@deepseek-ai/dsh-session-report'
  config:
    foldConcurrency: 4
```

| 字段 | 含义 |
|---|---|
| `foldConcurrency` | 单次 `collect()` 并发打开并折叠的会话数上限（默认 `4`，允许 `1`–`64`）；合并结果始终保持枚举顺序，与完成顺序无关 |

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

无法打开或读取的会话日志会计入 `totals.unreadable` 并写入主机日志；报告仍会给出可读部分的完整结果。`collect()` 按存储修订号缓存每个会话的可续算折叠：未变更的会话不产生读取，修订号增长的会话只重读缓存前缀之后追加的事件——这依赖持久层「已提交事件永不被改写」的保证。存储修订号、会话枚举或主机时区发生变化时，对应缓存会从日志头部重建；不再出现在枚举中的会话缓存会被丢弃。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部——点击展开</summary>

本节解释数字背后的折叠过程；可观察行为已在[使用本包](#use-this-package)中完整覆盖。

### 设计思路

报告是对已提交会话事件的纯折叠，耗时定义复用 `sessionStats`（步骤边界、首条流记录、callId 配对），使页面、文件与投影三处数字口径一致。日历分桶统一通过 `Intl.DateTimeFormat` 在具名 IANA 时区中计算，主机本地的日、小时、星期与用户时钟一致；每个 `SessionFoldBuilder` 持有一个 `CalendarProjector`，格式化器只构造一次并供全部事件复用。构建器只累计计数与分桶映射，跨 collect 的缓存状态因此保持很小，也从不保留事件本身。

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | `SessionReport` Remote 服务：枚举、可续算折叠缓存、限并发 collect 与不可读计数 |
| [`src/fold.ts`](src/fold.ts) | 可续算的单会话 `SessionFoldBuilder` 与纯函数整报告合并 |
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

- **后端每次修订变化仍全量重解码日志**——报告侧只重折追加的尾部，但持久化后端的 `read(offset)` 会先完整解码并解析文件再切片；按帧续读的解码属于后端的延后工作。
- **主机本地时区**——日历分桶使用主机解析出的 IANA 时区；在另一台机器上渲染的报告保留折叠时所在时区。
- **不可读日志只计数不解释**——`totals.unreadable` 说明失败数量；每个会话的具体原因只写入主机日志。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

**采集性能测量（M2）。** `node tests/collect.perf.ts` 针对构建产物 `lib/` 运行，持久层换成内存替身；每个样本在全新 `--expose-gc` 子进程里重跑，报告 3 个样本的中位数。负载：200 个会话 × 498 条合成事件（83 个轮次块，含 `turn/start`、`user/message`、`step/start`、`assistant/message`、`tool/call`、`tool/result`），随后再 collect 10 次。替身按逻辑偏移返回切片，因此后端解码与文件 I/O 不在本测量内，仍由其归属泳道测量。

| 端点 | 之前（M2 前修订） | 之后 |
|---|---:|---:|
| 冷 collect（全量折叠，ms） | 4606 | 124 |
| 尾部 collect（20 个会话各追加 12 条事件，ms） | 641 | 2.2 |
| 热 collect（零变更，ms） | 1.8 | 2.9 |
| 10 次热 collect（ms） | 9.7 | 15.4 |
| 12 次 collect 后驻留堆（MiB） | 0.7 | 1.8 |

冷路径收益来自每构建器的 `CalendarProjector`：折叠此前每条消息事件要构造三个 `Intl.DateTimeFormat`（本语料约 30 万次）。尾部收益来自可续算的 `SessionFoldBuilder` 缓存——修订变化现在只应用 240 条事件，而不是重折 9 960 条。重复 collect 的驻留堆保持平稳（12 次漂移 0.1 MiB）。热路径毫秒数的轻微上升处于运行噪声内；两侧的该路径都不产生读取。

</details>
