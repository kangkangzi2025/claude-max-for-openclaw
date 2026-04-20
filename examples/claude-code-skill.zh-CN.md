# 示例：教 Claude Code 处理 `[weixin]` 入站消息

把下面内容放进一个 Claude Code skill（例如 `~/.claude/skills/chat-reply/SKILL.md`），或者放进项目的 `CLAUDE.md`。它会教 Claude Code 识别入站前缀，并通过正确的 outbound channel 回复。

---

````markdown
---
name: chat-reply
description: 当 tmux 消息以 `[<channel>]` 前缀到达时，表示用户正在从聊天应用远程联系你，并且看不到 tmux stdout。回复必须通过该渠道的 outbound API 发回去，不能只输出到 stdout。
---

# 远程聊天入站处理器

## 触发条件

用户消息的第一行以 `[weixin]`、`[telegram]`、`[whatsapp]`、`[discord]`、`[slack]` 或 `[inbound]` 开头。

这表示：用户正在手机或另一台设备上，通过聊天渠道给你发消息。一个 `⚙️` tmux-passthrough 插件已经去掉原始前缀，并把文本注入到这里。**用户看不到你的 stdout。**

## 规则

1. **必须通过同一个渠道回复**：使用该渠道的 outbound API。
2. **回复必须简短**：用户通常在手机上阅读，控制在一屏内。
3. **正常在 tmux 里完成工作**：日志、工具调用、文件编辑照常进行。push 只负责用户可见的答复。
4. **如果任务需要一段时间**：先推送“正在处理，完成后通知你”，之后再推送结果。

## 各渠道 outbound 命令

### `[weixin]` → OpenClaw WeChat

```bash
openclaw message send \
  --channel openclaw-weixin \
  --account <YOUR_ACCOUNT_ID> \
  -t "<YOUR_RECIPIENT_ID>" \
  -m "your reply here"
```

### `[whatsapp]` → WhatsApp

```bash
openclaw message send \
  --channel whatsapp \
  -t "+<E164_NUMBER>" \
  -m "your reply here"
```

### `[telegram]` → Telegram

```bash
openclaw message send \
  --channel telegram \
  -t "<chat_id_or_@username>" \
  -m "your reply here"
```

### `[discord]` / `[slack]`

查看：

```bash
openclaw message send --help
```

## 示例

| 入站消息 | 动作 | 出站回复 |
|----------|------|----------|
| `[weixin] what's the training loss?` | `tail -n 5 ~/train.log` | `🔔 epoch 12/50 loss=0.21, still converging` |
| `[weixin] merge PR 42` | `gh pr merge 42 --squash` | `✅ PR #42 merged` |
| `[telegram] kill the experiment` | `kill $(cat /tmp/exp.pid)` | `🔕 killed (pid 12345)` |
| `[weixin] what are you doing` | 查看当前任务 | `Running the nightly regression suite. ~5 min left.` |

## 反模式

- ❌ 只执行 `echo "ok"`：用户看不到。
- ❌ 把完整日志粘进聊天：手机上不可读。
- ❌ 沉默：用户会以为消息丢了。
````

---

## 配置提示

- 把每个渠道的 recipient ID 放到环境变量里，例如 `WEIXIN_RECIPIENT`、`TELEGRAM_CHAT_ID`，不要硬编码。这样 skill 更容易跨机器复用。
- 如果你使用团队 bot，请在 OpenClaw 里按 sender ID 做命令权限控制，不要放在 tmux-passthrough 里做。这个插件会对任何能触达该渠道的人触发。
