---
description: "统计 profile：把本地会话折叠为一份互动、用量与延迟报告文件后退出，供不想打开 GUI 的人直接拿数字。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-stats

[English](README.md) | 中文

## 概述

`crush stats` 把本机所有本地会话折叠成一份报告并写出文件：默认是带动态图表的自包含 HTML 文档，加 `--json` 则输出原始 JSON。数据来自 `@deepseek-ai/dsh-session-report`，它只读取事件类型、时间戳、来源种类与模型标识——报告里不会出现任何消息内容。进程不开端口，也不留下任何在跑的东西。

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

通过启动器运行该 profile；首次调用会从随附模板初始化它。

### 命令

| 调用 | 结果 |
|---|---|
| `crush stats` | 在工作目录写出 `crush-stats.html` 并退出 |
| `crush stats --out <path>` | 把 HTML 报告写到指定文件（`-` 写标准输出） |
| `crush stats --json --out report.json` | 输出原始报告 JSON 而非 HTML |
| `crush stats --help` | 只打印本应用的参数说明，不运行 |

文件写出后退出码为 0；收集或写入失败时为 1，失败原因写入 stderr。

### 组合

```yaml
- name: '@deepseek-ai/dsh-base'
- name: '@deepseek-ai/dsh-stats'
```

`stats-startup` 从启动器转发的 `cmdlineArgs` 解析选项；`stats-runner` 行惰性读取这些选项，调用 `ctx.sessionReport.collect()`，渲染、写文件，并通过启动器提供的 `appExit` 请求退出。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部——点击展开</summary>

本节解释各配置行如何组合；报告数字本身属于 [session-report](../../session/session-report/README.zh.md)。

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/startup.ts`](src/startup.ts) | 本应用的 commander 定义；提供 `statsStartup` |
| [`src/index.ts`](src/index.ts) | 函数插件入口：配置 schema 与运行器挂载 |
| [`src/runner.ts`](src/runner.ts) | 具体操作：收集、渲染、写出、退出 |
| [`cordis.patch.yml`](cordis.patch.yml) | profile 层：startup、session-report、runner；禁用 HMR、凭据、授权与账号行 |

### 行为说明

- 相对 `--out` 路径在解析时按工作目录展开；runner 会创建缺失的父目录。
- HTML 文档是静态的：内嵌报告 JSON，并用原生 JavaScript 渲染图表，之后打开看到的是生成时刻的数字。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [session-report 包](../../session/session-report/README.zh.md)——折叠、字段与 HTML 渲染器。
- [bundle 组](../README.zh.md)——profile 层的叠放方式。

-----

<a id="model-experience"></a>
## 模型体验

无：本组合包只读取存储的日志并写出文件，从不组装或发送模型请求。

#### KV 缓存影响

无。

## 已知限制与延后工作

<a id="known-limitations-and-deferred-work"></a>

这些限制界定了单次调用的覆盖范围，均为当前包约束。

- **快照而非实时**——写出的文件反映 collect 时刻的会话；重新运行命令即可刷新。
- **主机本地时区**——日历数字跟随执行命令的机器，与 GUI 页面的数据源服务一致。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>
