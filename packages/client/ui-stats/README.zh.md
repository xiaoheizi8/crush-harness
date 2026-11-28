---
description: "在现有 Web UI 中提供跨会话统计页面。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-stats

[English](README.md) | 中文

## 摘要

侧栏的统计页面渲染 Host 的跨会话报告：陪伴指标、活动热力图、消息趋势、时段与星期分布、模型用量和 Token 统计。范围切换与悬停详情都在浏览器中基于一次收集的报告重新计算；报告只包含计数、时间戳和模型标识，绝不含会话内容。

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

页面面向全部历史而非当前选中的会话。打开侧栏入口会触发一次 `sessionReport/collect` 读取；点击刷新会重新读取。7 天 / 30 天 / 全部标签用与 `crush stats` HTML 报告相同的截断语义过滤已收集的报告，切换标签不会发起第二次请求。

陪伴部分展示会话数、活跃天数、当前与最长连续天数、消息与回合数、工具调用数，消息计数下方说明注入消息的占比。活动部分包含每日热力图、用户与助手消息趋势（每天一根柱子，超过 120 天合并为按周柱子）、时段与星期分布。悬停热力格、柱子、模型行或 Token 分段都会显示该数据桶的本地化提示。用量部分展示输出 Token、缓存命中率、平均首 Token 延迟与响应耗时、解码速度、平均工具耗时、Token 流向条和按模型的调用排行。

当 Host 无法读取某个会话日志时，页面只说明不可读的会话数量，不展示文件名。历史为空、读取失败、访问控制拒绝分别显示各自的本地化状态，并提供重试操作。

<a id="understand-the-implementation"></a>
## 理解实现

`derive.ts` 与 Host 的 HTML 报告中内嵌的截断规则保持一致：会话按 `lastActiveAt` 过滤，每日数据按报告时区的当天结束时刻过滤，时段、星期、模型与用量表由过滤后存留的会话重新合并。连续天数按该时区的日历日计数，最新活跃日不是今天时当前连续归零。页面组件不读取其他 Host 服务；侧栏与主面板的注册只在 `remoteAccess` 向当前 Peer 授予 collect 端点期间存在。

<a id="further-exploration"></a>
## 延伸阅读

- [会话统计报告](../../session/session-report/README.zh.md) 负责事件折叠、Remote 端点和独立 HTML 报告。
- [槽位](../../../docs/subsystems/slots.zh.md) 定义侧栏与主面板的贡献方式。

<a id="model-experience"></a>
## 模型体验

无。页面通过一次 Remote 调用读取持久化的会话日志，绝不会向模型请求添加任何内容。

#### KV 缓存影响

无。

## 已知限制与延后工作

<a id="known-limitations-and-deferred-work"></a>

- 数字只覆盖 Host 仍能读取的会话；磁盘上已被清理或丢失的日志按不可读计数，而非估算。
- 页面是基于最近一次 collect 的实时视图，不是流式仪表盘；读取之后更新的会话要等下次刷新才会出现。
- 模型延迟与工具耗时数字来自事件日志记录的步骤；没有落盘步骤的运行只贡献计数、不贡献耗时。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护背景 — 点击展开</summary>

无。

</details>
