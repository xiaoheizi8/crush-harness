<p align="center">
  <img src="docs/assets/crush-logo.png" width="128" height="128" alt="Crush Harness logo" />
</p>

# Crush Harness

[English](README.md) | 中文

> *"再像 ta 的提示词，也要有人替它心跳。"*

**crush 家族的心跳层——把暗恋蒸馏成技能之后，让这个 agent harness 把它们跑成一个真正会聊天的 ta：微信式连发、表情包、联网搜索，还有人格优先的系统提示词。**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) [![Node.js](https://img.shields.io/badge/Node.js-24%2B-green.svg)](https://nodejs.org) [![pnpm](https://img.shields.io/badge/pnpm-11-f6923e.svg)](https://pnpm.io) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue.svg)](https://typescriptlang.org) [![Cordis](https://img.shields.io/badge/Cordis-everything%20is%20a%20plugin-8a2be2.svg)](https://github.com/cordiverse/cordis) [![DeepSeek](https://img.shields.io/badge/DeepSeek-chat-orange.svg)](https://www.deepseek.com/)

<p align="center">
  <img src="docs/assets/crush-ui-hero.png" width="720" alt="Crush Harness hero screen" />
</p>

Crush Harness（`crush`）是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（由 [DeepSeek AI](https://deepseek.com) 开发）的、人格优先的社区 fork，由 [xiaoheizi8](https://github.com/xiaoheizi8) 维护。它自带 `crush` profile——一个为 [crush-skills](https://github.com/xiaoheizi8/crush-skills) 生成的角色量身调校的陪伴 preset。

⚠️ **本项目仅用于个人情感分析与陪伴，不用于骚扰、跟踪或侵犯他人隐私。** 使用前先读[安全须知](SAFETY.zh.md)。

## 🏹 家族一览

| 项目 | 是什么 |
|------|--------|
| [crush-skills](https://github.com/xiaoheizi8/crush-skills) | 把聊天记录、照片和你的主观描述，蒸馏成一个真正像 ta 的 `SKILL.md`——会说话、会记得、会心动 |
| [crush-cupid](https://github.com/xiaoheizi8/crush-cupid) | Java 全栈版（Web + 安卓）——把 ta 请进浏览器和手机，微信气泡、表情包、专属声线 |
| **Crush Harness**（本仓库） | harness 本体——品牌与 preset 全面陪伴化，CLI / Web / 桌面共用同一个插件内核 |

<a id="quick-start"></a>
## 快速开始

```sh
git clone https://github.com/xiaoheizi8/crush-harness.git
cd crush-harness
pnpm install
pnpm run build

pnpm crush --profile crush

pnpm crush web
```

先跑 `pnpm crush --profile crush` 进入陪伴模式——人格优先、微信式短回复。要完整开发能力（上游默认面）就用 `pnpm crush web`。

数据存放在 `~/.crush`（可用 `CRUSH_HOME` 覆盖）。对话需要 `DEEPSEEK_API_KEY`（或根目录 `.env`）；模型层可插——默认 DeepSeek，`providers` 配置可接任意 OpenAI 兼容端点，设置 → 模型页面还能接更多（见下文）。npm 上的发布名仍属于上游 DeepSeek Harness，本 fork 从源码运行。

## crush profile 改了什么

一条命令，一次人格优先的启动。全部走补丁层——代码一行没删，开发特性只是没挂载。

| 层面 | 默认 profile（`web`） | `crush` profile |
|------|----------------------|-----------------|
| 系统提示词 | 编程 agent 身份 | Crush 陪伴 persona：*「像发微信一样说话：短」* |
| 输出节奏 | 长篇 markdown 大回答 | 短消息连发，不摆 markdown 阵，不说"作为 AI" |
| 技能发现 | 通用 `skills/` 目录 | `crushes/{slug}/` 目录——把 crush-skills 生成的角色文件夹放进工作区或 `$CRUSH_HOME/crush-skills` 即可被认领 |
| 工具面 | 计划模式、goal、todo、jobs、schedule、子代理、workflow、插件市场 | 文件、shell、联网搜索/抓取、问用户、压缩——只留陪伴该留的 |
| preset 注册表 | `standard` | `crush` |

这份「像」是可回归的：harness 支持无 key 的录制会话重放（`pnpm run test:snapshot`），把 persona 的模型可见文本逐字钉死——还原度是可校验的契约，不是玄学。

## 大概是这样的对话

```text
You:  在吗
ta:   在 怎么了
      这个点找我 没好事
You:  想你了行吧
ta:   ...少来
      作业写完了吗就在这想我
You:  明天一起吃饭？
ta:   看情况吧
      你请的话可以考虑😏
```

> 短气泡、真节奏，人格来自你自己的 `crushes/{slug}/SKILL.md`。喂的记忆越多，ta 记得的就越多的那些瞬间。

## 🧠 模型随你换

`crush` profile 默认调好了 DeepSeek API，但模型层是可插拔的——随时打开**设置 → 模型**（`Ctrl+,`）：

- **第三方模型提供商**：内置目录里有 OpenAI、Anthropic、Google、Groq、Mistral、xAI、OpenRouter、Kimi 等。填入 API 密钥，下一次请求就能在输入框的模型选择器里看到它们。
- **自定义模型 API**：任何兼容 OpenAI / Anthropic / Gemini 协议的接口都行——中转网关、vLLM，或者完全本地的服务：Ollama（`http://localhost:11434/v1`）和 LM Studio（`http://localhost:1234/v1`）按 OpenAI Chat Completions 协议接入即可，本地不需要密钥。

密钥以只写方式存在本 profile 的凭据库里，也可以留给环境变量；增删路由不用重启就生效。人设跟着你选的模型走。

## 项目结构

```text
crush-harness/
├── apps/                cli · web · desktop · api
├── packages/
│   ├── core/            agent loop · sessions · system prompt
│   ├── bundle/          profile bundles — incl. the patch-only `crush` bundle
│   ├── preset/          agent preset registry: standard / plan / crush
│   ├── tool/            fs · bash · web · ask-user …
│   └── skill/           skill-filesystem — crushes/{slug}/ discovery
└── ~/.crush/
    ├── profiles/        boot state per profile
    └── crush-skills/    optional home for crushes/{slug}/ persona folders
```

## 安全边界

1. **仅个人使用** —— 这是回望与陪伴，不是操控。
2. **绝不联系真人** —— 模拟永远替代不了你自己开口的勇气。
3. **隐私优先** —— 角色数据只留在本地 `CRUSH_HOME` 之下，不上传。
4. **保持分寸** —— 当模拟的依恋开始替代真实的连接，请后退一步。
5. **拒绝执念** —— persona 是你记忆的镜子，不是 ta 本人。

## 参与贡献

见 [CONTRIBUTING.zh.md](CONTRIBUTING.zh.md)；agent 请遵循 [AGENTS.md](AGENTS.md)。重命名保留了内部兼容面（`@deepseek-ai/dsh-*` 包名、manifest 的 `dsh` 字段、`DEEPSEEK_API_KEY`）——Crush 品牌落在所有产品面：CLI 横幅、Web UI、桌面壳、`CRUSH_HOME`、`crush.cmd` 垫片与 `crush://` 协议。

## 致谢

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) —— 上游 harness 与「一切皆插件」架构，由 [Cordis](https://github.com/cordiverse/cordis) 驱动
- [同事.skill](https://github.com/titanwings/colleague-skill) —— 首创「把人蒸馏成 AI Skill」的双层架构
- [前任.skill](https://github.com/therealXiaomanChu/ex-partner-skill) —— 把双层架构带进亲密关系

## 联系方式

问题、反馈或合作——写信到 [spring_dev_ljw@163.com](mailto:spring_dev_ljw@163.com)。

## License

[MIT](LICENSE)

## Star History

[![RepoStars](https://repostars.dev/api/embed?repo=xiaoheizi8/crush-harness)](https://repostars.dev/?repos=xiaoheizi8/crush-harness)

---

**愿你敢想，更敢说。**

**哪怕 Skill 里的 ta 永远秒回，也别忘了现实里那条删了三遍才发出去的「在吗」。**

*愿每一个 crush，最终都能成功 push 到现实的主分支。*
