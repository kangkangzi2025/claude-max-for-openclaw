import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

/**
 * Trigger emoji — matches messages that start with U+2699 (⚙, gear),
 * optionally followed by U+FE0F (emoji variation selector).
 *
 * We match on the base codepoint so the plugin works whether the source
 * channel renders ⚙ (text) or ⚙️ (emoji presentation).
 */
const GEAR = "\u{2699}";
const GEAR_PATTERN = /^\u{2699}\u{FE0F}?\s*/u;

const DEFAULT_CHANNEL_LABEL = "inbound";

/**
 * Extract a short, human-friendly channel label from whatever the gateway
 * reports. Examples:
 *   "openclaw-weixin"   -> "weixin"
 *   "telegram-bot:123"  -> "telegram"
 *   "whatsapp"          -> "whatsapp"
 *   ""                  -> "inbound"
 */
function channelLabel(raw) {
  const s = (raw ?? "").toString().toLowerCase().trim();
  if (!s) return DEFAULT_CHANNEL_LABEL;
  // Drop common prefixes / suffixes, keep the first alpha token.
  const m = s.match(/[a-z][a-z0-9_-]*/);
  if (!m) return DEFAULT_CHANNEL_LABEL;
  return m[0].replace(/^openclaw-?/, "") || DEFAULT_CHANNEL_LABEL;
}

function stripGear(body) {
  return body.replace(GEAR_PATTERN, "").trim();
}

async function tmuxList() {
  const { stdout } = await execFileP("tmux", [
    "ls",
    "-F",
    "#{session_name}: #{session_windows} win, #{?session_attached,attached,detached}, last=#{t:session_activity}",
  ], { timeout: 5000 });
  return stdout.trim() || "(no sessions)";
}

async function tmuxInfo() {
  const { stdout } = await execFileP("tmux", ["info"], { timeout: 5000 });
  return stdout.trim();
}

async function sessionExists(session) {
  try {
    await execFileP("tmux", ["has-session", "-t", session], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

async function tmuxSend(session, tagged) {
  // `-l` sends literal text (no key-name interpretation), so pasted content
  // with special chars is safe. Then press Enter separately.
  await execFileP("tmux", ["send-keys", "-t", session, "-l", "--", tagged], { timeout: 5000 });
  await execFileP("tmux", ["send-keys", "-t", session, "Enter"], { timeout: 5000 });
}

function parseTarget(msg) {
  const colonIdx = msg.indexOf(":");
  const spaceIdx = msg.search(/\s/);
  let sepIdx = -1;
  if (colonIdx >= 0 && (spaceIdx < 0 || colonIdx < spaceIdx)) sepIdx = colonIdx;
  else if (spaceIdx >= 0) sepIdx = spaceIdx;

  if (sepIdx < 0) {
    return { session: msg.trim(), message: "" };
  }
  return {
    session: msg.slice(0, sepIdx).trim(),
    message: msg.slice(sepIdx + 1).trim(),
  };
}

const HELP_TEXT = `⚙️ tmux-passthrough usage:
• ⚙️ls              list tmux sessions
• ⚙️ls -a           detailed tmux info
• ⚙️<sess>:<msg>    send <msg> into session (prefixed with [<channel>])
• ⚙️<sess> <msg>    space separator also works

Replies must flow back through your messaging channel's own outbound API
(this plugin only handles inbound). See README.md for the reply pattern.`;

export default {
  id: "tmux-passthrough",
  name: "TMux Passthrough",
  description: "⚙️ Bridge incoming chat messages into tmux sessions — zero-LLM routing.",

  register(api) {
    api.on("before_dispatch", async (event, ctx) => {
      const body = (event.content ?? event.body ?? "").toString();

      if (!body.startsWith(GEAR)) {
        return;
      }

      const msg = stripGear(body);
      const rawChannel = event.channel ?? ctx?.channelId ?? "";
      const label = channelLabel(rawChannel);
      api.logger?.info?.(`[tmux] intercepted: channel=${rawChannel} label=${label} msg=${msg.slice(0, 80)}`);

      if (!msg || msg === "help" || msg === "-h" || msg === "--help" || msg === "?") {
        return { handled: true, text: HELP_TEXT };
      }

      if (msg === "ls") {
        try {
          const list = await tmuxList();
          return { handled: true, text: `⚙️ tmux sessions:\n${list}` };
        } catch (err) {
          return { handled: true, text: `⚙️ tmux ls failed: ${err.message}` };
        }
      }
      if (msg === "ls -a" || msg === "info") {
        try {
          const info = await tmuxInfo();
          const truncated = info.length > 2000 ? info.slice(0, 2000) + "\n... (truncated)" : info;
          return { handled: true, text: `⚙️ tmux info:\n${truncated}` };
        } catch (err) {
          return { handled: true, text: `⚙️ tmux info failed: ${err.message}` };
        }
      }

      const { session, message } = parseTarget(msg);
      if (!session) {
        return { handled: true, text: HELP_TEXT };
      }
      if (!message) {
        return {
          handled: true,
          text: `⚙️ No message body. Usage: ⚙️${session}:<text>`,
        };
      }

      if (!(await sessionExists(session))) {
        try {
          const list = await tmuxList();
          return {
            handled: true,
            text: `⚙️ session "${session}" not found.\nAvailable sessions:\n${list}`,
          };
        } catch {
          return { handled: true, text: `⚙️ session "${session}" not found, and tmux ls also failed.` };
        }
      }

      const tagged = `[${label}] ${message}`;
      try {
        await tmuxSend(session, tagged);
        api.logger?.info?.(`[tmux] dispatched label=${label} session=${session} msg=${message.slice(0, 60)}`);
        return {
          handled: true,
          text: `⚙️ Delivered to session "${session}". Reply (if any) will come through ${label}'s outbound channel.`,
        };
      } catch (err) {
        api.logger?.error?.(`[tmux] send-keys failed: ${err.message}`);
        return { handled: true, text: `⚙️ Delivery failed: ${err.message}` };
      }
    });
  },
};
