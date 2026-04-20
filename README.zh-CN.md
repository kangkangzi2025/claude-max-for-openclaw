# 🔓 claude-max-for-openclaw

**语言：** [English](./README.md) | [简体中文](./README.zh-CN.md)

> **Claude Max / Pro 订阅不能直接用于 OpenClaw。** Anthropic 的订阅绑定在终端里的 Claude Code CLI 上，不会通过 OpenClaw 的 API 层路由。所以重度 OpenClaw 用户往往要么付两份钱（Claude Code 订阅 + OpenClaw API 额度），要么把 OpenClaw 降级到免费的 Gemini / Copilot 档位。
>
> **这是一个约 100 行的临时解决方案。** 与其和订阅模型硬碰硬，不如顺着它来：正常在 tmux 里运行 Claude Code 并使用你的 Max 订阅，安装这个插件后，OpenClaw 就能通过 `⚙️` 前缀从任意聊天渠道把消息塞进那个 tmux 会话。两个进程，一层很薄的桥。你的订阅可以被充分利用，OpenClaw 仍然可以使用便宜模型负责路由，并且你可以从手机控制它们。
>
> 可以把它理解为：**Anthropic 没有卖给你一个兼容 OpenClaw 的 API 附加包，所以这里给你一个免费的。**

---

## ⚠️ 想找更完整的版本？→ [`openclaw-claude-code`](https://github.com/Enderfga/openclaw-claude-code)

**这个仓库是周末 hack。** 约 100 行代码，一个晚上写完，零维护。它能用，但有意保持极简。

**如果你真的想在日常开发中通过 OpenClaw 使用 Claude Code**，请看作者的主项目：

> ### 🔗 [**Enderfga/openclaw-claude-code**](https://github.com/Enderfga/openclaw-claude-code)
>
> 一个更完整的可编程桥接工具，可以把 Claude Code（以及其他 coding CLI）变成 headless agentic engine：支持持久会话、多引擎编排、多 agent council、动态运行时控制。真正的工作都在那个项目里。

当前这个仓库适合这些人：

- 只想让手机能发一句“Claude，帮我看看训练跑到哪了”
- 不需要 agent 团队、编排或生产级功能
- 想读完 100 行代码，并且完全理解它做了什么

如果你是这种场景，请继续阅读。否则建议点上面的主项目。

---

这是一个 [OpenClaw](https://openclaw.ai) 插件。它会拦截以 `⚙️` 开头的消息，并通过 `tmux send-keys` 直接路由到 tmux。配合一个长期运行的 [Claude Code](https://claude.com/claude-code) 会话（或者 aider，或者你自己的 REPL），你就可以在出门喝咖啡时用手机远程戳它。

---

## 💸 为什么需要这个

```text
┌──────────────────────┐        ┌──────────────────────────────┐
│ OpenClaw             │        │ tmux session "dev"           │
│ 路由 + 聊天渠道       │        │ Claude Code (--dangerously-  │
│                      │   ⚙️   │   skip-permissions)          │
│ 跑便宜/免费模型      │──────▶ │                              │
│ 只负责路由，不思考   │        │ 使用你的 Max/Pro 订阅        │
│                      │◀──推送─│ 执行真正的工作               │
└──────────▲───────────┘        └──────────────────────────────┘
           │                                   │
           │  ⚙️dev:fix the failing test       │  通过
           │                                   │  openclaw message send 回复
           │                                   ▼
           └──────────── 你的手机 ─────────────┘
                       WeChat / Telegram / ...
```

**你会得到：**

- **OpenClaw** 处理聊天渠道、邮箱轮询、定时提醒、邮件分拣等适合便宜模型做的事。模型不需要很强，只要会路由。
- **Claude Code** 在 tmux 里执行真正的开发工作，并使用你的订阅额度。
- **这个插件** 用 `⚙️` 前缀和约 100 行代码把两者接起来。入站：`⚙️dev:<task>` → Claude Code 的 stdin。出站：Claude Code 自己通过 OpenClaw outbound API 把回复推回去。

---

## 工作原理

```text
phone/desktop chat app
        │  用户发送：⚙️mybox:what's the training loss?
        ▼
OpenClaw gateway  ──[before_dispatch hook]──▶  claude-max-for-openclaw plugin
                                                       │
                                                       ├─ 去掉 ⚙️ 前缀
                                                       ├─ 解析 session + body
                                                       └─ tmux send-keys -t mybox -l -- "[weixin] what's the training loss?"
                                                                │
                                                                ▼
                                                     tmux session "mybox"
                                                     Claude Code / agent / human 读取 stdin
                                                                │
                                                                ▼
                                                     agent 通过聊天渠道的 outbound API 回复
                                                                │
                                                                ▼
                                                        用户手机里的聊天窗口
```

关键特性：

- **零 token 路由。** `before_dispatch` hook 会短路正常的 LLM dispatch，直接返回结果。
- **保留渠道标签。** 发到 tmux 时，消息会带上 `[<channel>]` 前缀，例如 `[weixin]`、`[telegram]`，方便接收方知道消息来自哪里。
- **回复是 out-of-band。** 插件只负责入站。接收消息的 agent 需要调用对应聊天渠道的 outbound API 回消息，否则 tmux 里的 stdout 不会回到手机。

## 安装

1. **克隆** 到 OpenClaw extensions 目录（插件内部 `id` 是 `tmux-passthrough`）：

   ```bash
   cd ~/.openclaw/extensions/
   git clone https://github.com/Enderfga/claude-max-for-openclaw.git tmux-passthrough
   ```

2. 在 `~/.openclaw/openclaw.json` 中**注册**插件：

   ```jsonc
   {
     "plugins": {
       "entries": {
         "tmux-passthrough": { "enabled": true }
       },
       "allow": [
         "tmux-passthrough"
       ]
     }
   }
   ```

3. **重启** OpenClaw gateway：

   ```bash
   # macOS (launchd)
   launchctl kickstart -k gui/$(id -u)/ai.openclaw.gateway

   # 或使用你所在平台的重启方式
   ```

4. **确认**插件已加载。gateway 日志的 ready 行应该出现它：

   ```text
   [gateway] ready (N plugins: ..., tmux-passthrough, ...)
   ```

5. 在一个有名字的 tmux 会话里启动 Claude Code，并按需开启 bypass permissions：

   ```bash
   tmux new -s dev
   claude --dangerously-skip-permissions
   ```

## 使用

从任意接入 OpenClaw 的聊天渠道发送：

| 消息 | 效果 |
|------|------|
| `⚙️ls` | 列出 tmux sessions，并回复到同一个聊天渠道。 |
| `⚙️ls -a` / `⚙️info` | 返回完整 `tmux info` 输出。 |
| `⚙️help` / `⚙️?` | 显示帮助。 |
| `⚙️<session>:<message>` | 把 `[<channel>] <message>` 注入指定 session，使用冒号分隔。 |
| `⚙️<session> <message>` | 同上，但使用空格分隔。 |

示例：

```text
⚙️ls
→ ⚙️ tmux sessions:
  dev: 1 win, attached, last=...
  worker-1: 1 win, detached, last=...

⚙️dev:what's the training loss right now?
→ ⚙️ Delivered to session "dev". Reply will come through weixin's outbound channel.
→ 片刻后，你的 "dev" 会话里的 Claude Code 会从 stdin 读到：
   "[weixin] what's the training loss right now?"
   然后检查日志，并通过 openclaw message send 把结果推回去。
```

## 💌 回复模式

**这个插件只处理一个方向。** 如果 tmux 会话里的程序要回答你，它需要自己调用聊天渠道的 outbound API。

**为什么这样设计：** tmux 里的 stdout 不会路由回聊天渠道。即使 agent 在终端里输出 `"the loss is 0.21"`，那也只会显示在自己的终端窗口里，你的手机看不到。agent 必须显式推送消息。

### 示例：教 agent 回复

可以在系统提示词、`CLAUDE.md`、skill 等位置告诉你的 agent：

> 当你收到以 `[<channel>]` 开头的消息时（例如 `[weixin] ...`、`[telegram] ...`），说明用户正在从那个聊天渠道远程联系你。用户看不到 tmux stdout。你必须使用该渠道的 outbound API 回复。
>
> 对于 `weixin` 渠道（OpenClaw）：
> ```bash
> openclaw message send \
>   --channel openclaw-weixin \
>   --account <YOUR_ACCOUNT_ID> \
>   -t "<YOUR_RECIPIENT_ID>" \
>   -m "the loss is 0.21, still converging"
> ```
>
> 对于 `telegram` 渠道：
> ```bash
> openclaw message send --channel telegram -t "<chat_id>" -m "..."
> ```
>
> 回复要短，因为用户通常是在手机上看。

可直接使用的 Claude Code skill 模板见 [`examples/claude-code-skill.md`](./examples/claude-code-skill.md)。中文版本见 [`examples/claude-code-skill.zh-CN.md`](./examples/claude-code-skill.zh-CN.md)。

### 渠道标签

插件会从 gateway 的 channel name 中提取一个短标签：

| Gateway channel | 使用的标签 |
|-----------------|------------|
| `openclaw-weixin` | `weixin` |
| `openclaw-whatsapp` | `whatsapp` |
| `telegram-bot:1234` | `telegram` |
| `discord` | `discord` |
| 未知 / 空值 | `inbound` |

## 安全注意事项

⚠️ **这个插件本质上就是一个远程代码执行入口。** 任何能给 OpenClaw 监听渠道发消息的人，都可以向你的 tmux sessions 注入按键。

启用前请注意：

- 把每个聊天渠道都当成你笔记本上的 shell prompt。
- 只允许可信账号访问 OpenClaw 渠道。每个渠道的 ACL 应该由 gateway 处理，不是这个插件处理。
- 不要把 secret 粘进 `⚙️session:msg`，它们会原样进入 session。
- **如果你用 `--dangerously-skip-permissions` 运行 Claude Code，记住 `⚙️` 现在给了你的手机同样的 bypass 能力。** 为了方便可以这么做，但需要知道风险。

## 依赖要求

- **OpenClaw** gateway，需要支持 `before_dispatch` hook，版本约为 2026.3+。
- 已安装 **tmux**，并且在 `PATH` 中。
- 一个或多个接入 OpenClaw 的聊天渠道，例如 WeChat、WhatsApp、Telegram、Discord、Slack 等。

没有其他 runtime 依赖。插件只使用 Node.js 的 `node:child_process`。

## 状态

**这是一次性发布，作者不维护。**

它大约 100 行，MIT 许可，简单到很容易 fork。如果想要功能，可以 fork。如果想要生产级方案，请看 [**`openclaw-claude-code`**](https://github.com/Enderfga/openclaw-claude-code)，那才是更正式的项目。

## License

MIT — 见 [`LICENSE`](./LICENSE)。

---

### TL;DR

- **周末 hack？** 你找对地方了。读完 100 行，安装，使用。
- **想认真用 Claude Code + OpenClaw 做开发？** → [**`Enderfga/openclaw-claude-code`**](https://github.com/Enderfga/openclaw-claude-code) 才是你真正要看的项目。
