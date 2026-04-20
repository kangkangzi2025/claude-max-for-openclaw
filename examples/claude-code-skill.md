# Example: teaching Claude Code to handle `[weixin]` inbound

Drop this into a Claude Code skill (`~/.claude/skills/chat-reply/SKILL.md`) or a project CLAUDE.md. It trains Claude Code to recognize the inbound prefix and reply via the correct outbound channel.

---

```markdown
---
name: chat-reply
description: When a tmux message arrives prefixed with `[<channel>]`, the user is messaging remotely from that chat app and cannot see tmux stdout. Reply must go back through the channel's outbound API, not stdout.
---

# Remote chat inbound handler

## Trigger

A user message whose first line starts with `[weixin]`, `[telegram]`, `[whatsapp]`, `[discord]`, `[slack]`, or `[inbound]`.

This means: the user is on their phone / another device. They sent a message through a chat channel. An `⚙️` tmux-passthrough plugin stripped the prefix and injected the text here. **They cannot see your stdout.**

## Rules

1. **Reply must go out through the same channel** — use the channel's outbound API.
2. **Reply must be short** — they are reading on a phone. One screen max.
3. **Still do the work in tmux normally** — logs, tool calls, file edits all happen as usual. The push is only for the user-facing answer.
4. **If the task will take a while**, push back "working on it, will ping when done" first, then push the result later.

## Outbound commands by channel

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

### `[discord]` / `[slack]` — see `openclaw message send --help`

## Examples

| Inbound | Action | Outbound |
|---------|--------|----------|
| `[weixin] what's the training loss?` | `tail -n 5 ~/train.log` | `🔔 epoch 12/50 loss=0.21, still converging` |
| `[weixin] merge PR 42` | `gh pr merge 42 --squash` | `✅ PR #42 merged` |
| `[telegram] kill the experiment` | `kill $(cat /tmp/exp.pid)` | `🔕 killed (pid 12345)` |
| `[weixin] what are you doing` | — | `Running the nightly regression suite. ~5 min left.` |

## Anti-patterns

- ❌ Just `echo "ok"` — they won't see it.
- ❌ Paste a full log into chat — unreadable on mobile.
- ❌ Silence — they'll assume the message got lost.
```

---

## Configuration hints

- Store your per-channel recipient IDs in env vars (`WEIXIN_RECIPIENT`, `TELEGRAM_CHAT_ID`) rather than hardcoding, so the skill is portable across machines.
- If you have a team bot, gate the command parser by sender ID inside OpenClaw, not inside tmux-passthrough — the plugin fires for anyone who can reach the channel.
