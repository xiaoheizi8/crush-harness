# Crush Harness 升级计划

[English](UPGRADE_PLAN.md) | 中文

---

## 范围与原则

本计划记录 `crush-harness` 分支在上游 DeepSeek Harness 基线之外的升级工作：哪些已经落地、哪些已排期，以及每个里程碑标记完成前必须具备的验收证据。所有条目受三条原则约束：

- **隐私不变量。** 凡是从会话日志派生的数据，只暴露计数、时间戳、耗时与模型标识。本特性及未来任何特性，都不得让聊天正文进入报告负载、远程响应或渲染界面。
- **门禁即完成定义。** 一个里程碑只有在其聚焦测试、仓库聚合类型检查、词条对偶与翻译配对门禁全部在已提交状态下通过之后——对产品可见界面还须有真实浏览器核验——才算关闭。
- **中文提交信息。** 本分支所有提交使用中文，沿用 main 上已有的 `type(scope): 描述` 格式。

## 已落地基线（2026-11-28）

| 领域 | 状态 |
|---|---|
| 品牌 | V1b 心形气泡标志覆盖 UI、图标与 README；双语 README 均已附联系邮箱 |
| 跨会话报告 | `@deepseek-ai/dsh-session-report` 把持久会话日志折叠为陪伴与用量指标；11 个测试通过 |
| 命令行 | `crush stats --out/--json` 写出自包含动态 HTML 报告或原始 JSON；已用真实数据端到端验证 |
| GUI | `@deepseek-ai/dsh-client-ui-stats` 侧栏页面，含八语言词条、范围标签、热力图、趋势、时段、星期、模型与 Token 流向图表；13 个测试通过 |
| 统计收尾 | REAL-composition 挂载测试（6 个）已落地；对真实历史的浏览器核验通过——词条、范围、指标与悬停提示均正确渲染，两处视觉缺陷移入 M3 第 5 项 |
| 质量 | 在 M1 收尾状态上，完整 `pnpm run typecheck`（5 个聚合）、暂存区 lint、空白与翻译配对门禁全部通过 |

## 里程碑 M1 —— 统计特性收尾

不新增产品行为；补上统计特性落地时记录的欠账。

1. **`ui-stats` 的 REAL-composition 挂载测试。** 仓库测试规范要求每个产品可见插件配备一个。用真 Loader 启动客户端组合，接入 `SlotRegistry`、`StaticRemoteAccess` 与语言服务；断言 `sessionReport/collect` 可访问时主面板与侧栏面板列表条目均已注册，并断言 fiber 销毁后两处注册回滚。参照 `packages/client/ui-schedule/tests/browser-plugin.client.spec.ts`。
2. **浏览器视觉核验。** 启动 Web 宿主（`pnpm crush web` 走 `:520`，或 `pnpm run dev:web` 走 `:521`），对真实的稀疏历史检查页面：热力图列对齐、面板边缘处提示框定位、暗色模式对比度、空态、以及每个范围标签的重算。留存截图作为证据。
3. **覆盖率过关。** 对三个新包运行 `pnpm run test:coverage` 并补齐每文件缺口，预计集中在 `report-html.ts` 内嵌脚本分支与 `startup.ts` 的参数边界情形。

验收：一个 `test(stats): …` 提交加上本计划更新；推送后 CI 全绿。

## 里程碑 M2 —— 报告收集性能

当前折叠在会话存储修订号变化时会整份重读重解该日志，冷启动的 `collect()` 还会串行解压每个会话。两份 README 均已将其列为已知限制。

1. **增量续折。** 按修订号为每个会话持久化折叠中间态；修订号变化后从记录的字节偏移续读而非文件头。zstd 帧需换用能从帧边界启动的流式解压器。
2. **有界并行。** 候选会话经小容量工作池折叠（大小取自已校验的 `Config` 字段，而非常量），多核宿主收集大历史更快；无论完成顺序如何，合并结果保持确定序。
3. **内存上限证明。** 证明在至少 200 个会话的合成历史上收集保持内存有界；把该测量加入预期输出套件。

验收：前后耗时对比写入包 README 的开发笔记；对新的读取路径重新核验隐私不变量。

状态（2026-11-29）：第 1–3 项已在报告层落地。`SessionFoldBuilder` 从缓存的事件条数续算每个会话的折叠（`handle.read(applied)`），`foldConcurrency` 是类插件上经过校验的 `Config` 字段、合并顺序与枚举一致，每构建器的 `CalendarProjector` 把 200 会话的冷 collect 从 4.6 秒降到 0.12 秒。测量卡见 README 开发笔记；组合测试证明热路径零读取、修订变化只读尾部、缓存淘汰与时区失效、以及 200 会话的规模上限。延后项：JSONL 后端切片前仍会完整解码日志，物理帧边界的续读与 expected-output 套件中的进程级内存测量尚未完成。

## 里程碑 M3 —— 统计界面增强

产品可见的新增项，每项在合并前必须齐备全部八种内置语言的词条。

1. **环比徽章。** KPI 卡片在既有徽章插槽内显示上一等长周期的对比增量；历史不足窗口长度时静默省略。
2. **`crush stats --range 7|30|all`。** 生成的 HTML 从指定范围打开，而非固定全部时间；CLI 帮助页通过 `pnpm run gen-cli-help` 再生成。
3. **热力图钻取。** 点击某天即把陪伴与用量各节过滤到当日；URL 不保存状态，按 Escape 清除过滤。
4. **空态插画。** 为零会话状态配一张 V1b 风格插图，按官方插件美术流程取得，而非随手绘制。
5. **浏览器核验发现的图表边缘问题。** 提示框靠近面板左缘时改为向对侧翻转，而不是被侧栏裁切；活动热力图渲染完整窗口网格并以空格子填充无数据日，而不是只画有数据的列。

验收：每项带聚焦测试与浏览器截图落地；套用 `dsh-client-ui-ux` 评审清单。

## 里程碑 M4 —— 工具链与仓库卫生

1. **客户端 UI 包的别名生成。** `gen-tsconfig-paths` 无法为包名不符合组/目录推导模式的包生成别名，因此 `@deepseek-ai/dsh-client-ui-stats` 落在 `tsconfig.base.json` 的手写区。扩展生成器读取各包的 `exports` 映射，或统一命名规范，停止积累手写行。
2. **类型检查堆内存。** 受门禁的 `pnpm run typecheck` 已为每个派生的 `tsc` 子进程传入 8192；只有手动裸跑仓库根 `tsc -b`（单一程序编译全部 face）才会在默认 4 GB 堆下终止。优先使用下文列出的分 face 聚合命令。
3. **Windows 上的 UTF-8 源文件安全。** 用 PowerShell 重写含非 ASCII 字符的源文件会经由控制台代码页往返，静默损坏中日韩文本（曾毁掉一份词条字典）。在开发文档中定规：含非 ASCII 的文件只用编辑器工具修改，禁止走 shell 文本管道。
4. **lefthook 假告警噪声。** 脚本行回显 `$ tsx …` 会触发 `NativeCommandError` 假横幅而实际退出码为 0，迫使人每次提交人工甄别；抑制该 stderr 横幅或让脚本绕开包装器。

验收：每项以聚焦门禁或成文复现步骤证明修复，独立提交落地。

## 里程碑 M5 —— 既有问题修正（历史遗留）

此前移交、与统计无关，记录在此以免继续隐身：

- 登录流程渲染硬编码的 `DSH-DEVICE-PAIRING` 字符串，未走语言词条。
- 资源协议前缀大小写不一致（`Crush-RESOURCE://`）。
- 工作区选择器中存在全角 `ＤＳＨ` 字面量。
- license bundle 端到端测试偶发 `ETIMEDOUT`；要诊断或隔离，不得静默重试。

每条修正附带一个「本可拦住它」的最小测试。

## 里程碑 M6 —— 渠道插件面（QQ / Discord）

外部聊天平台一律经文档化注册面接入，不改 agent-loop，沿用 `ctx.webhookRuntime` 的先例：运行时服务持有注册表，提供方适配器往上挂。

1. **`packages/channel/channel-runtime`（新建 `channel` 组）。** 插件发布 `channelRuntime` 服务：`register(contribution)` 返回释放器；贡献项声明入站处理与平台能力（附件、引用回复、输入状态、消息分段、Markdown 降级）。`平台:会话号` 到 session id 的映射经 `ctx.storage` 持久化；出站投影订阅 `session/event` 并经适配器回发。运行时不含任何平台词汇；组 README 与包 README 随代码同落地。
2. **适配器为独立可选包，置于 `experimental`。** `channel-qq` 说 OneBot v11（HTTP/WebSocket，与现有外部 QQ 网关拓扑一致）；`channel-discord` 说 Discord bot gateway。凭据一律走 credentials 服务，不进 argv 或配置字面量。每个适配器都是普通 bundle 行，部署时按需组合渠道。
3. **策略与上界在运行时。** 每渠道白名单、频率限制与背压都是 `channelRuntime` 上经校验的 `Config` 字段（插件内无常量调参）。入站经 `ctx.agents` 新建或续接会话，与架构映射表「UI/编辑器集成」一行完全同路；受信自动化路径仍归 `webhookRuntime`。
4. **隐私。** 渠道适配器不得把聊天正文导出到遥测、超出消息 id 范围的日志或任何统计面；继承报告的隐私不变量。

验收：每个适配器有基于回环假传输（假 OneBot 服务、假 gateway socket）的 REAL-composition 测试、注册表销毁测试、组与包的 README 三联，且出厂 profile 中默认停用。

## 排期与核验命令

建议顺序：M1（立即，统计的“完成”判定以此为前提）→ M4 第 2、3 项（便宜、防事故）→ M6 设计定稿（渠道接缝决定后续所有模块开发的插件化形态）→ M2 → M3 → M6 QQ 适配器 → M4 其余 → M5 与 M6 Discord 见缝插针。

```sh
pnpm exec vitest run packages/client/ui-stats packages/session/session-report packages/bundle/stats
pnpm exec tsc -b tsconfig.client.json        # 客户端聚合
pnpm exec tsc -b tsconfig.host.json          # 宿主聚合（8 GB 堆）
pnpm run verify-translation-pairing          # 双语配对门禁
pnpm exec vitest run scripts/locale-dictionary-parity.spec.ts
pnpm run typecheck                            # 完整聚合集
pnpm run test:coverage                        # CI 覆盖率门禁，负责每文件 100%
```

## 回退策略

每个里程碑都以独立提交落地，任何单项都可单独回退而不牵动其余。统计界面是纯增量：在 `packages/util/official-bundles/src/bundles.ts` 与 `web-app` 补丁中停用 `ui-stats` 与 `stats` 两行即可将其从产品面移除，报告包可留给后续其他界面复用。

---

*负责人：本分支维护者。改动代码的同一提交里，须同步更新“已落地基线”与本计划中被触及的里程碑清单。*
