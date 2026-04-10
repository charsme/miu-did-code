# MIU — Design Spec

**Date:** 2026-04-10
**Status:** Approved

## Problem

Claude Code runs long autonomous tasks. There is no way for it to notify a human operator, request a decision, or ask for freetext input without a full back-and-forth in the chat window. The operator needs to stay near the machine to catch blocking moments.

## Solution

MIU is a self-hosted MCP server that exposes Telegram bots as tools. Claude Code calls MIU tools to fire notifications, request inline-keyboard approvals, or ask freetext questions. Blocking tools (approval, input) await the operator's Telegram reply before returning — enabling remote human-in-the-loop workflows from any device.

## Architecture

```
Claude Code (MCP client)
      ↓  Bearer token
  Traefik (miu.chars.me, ForwardAuth → miu-oauth)
      ↓
  MIU server :3000  (Node.js / TypeScript)
      ├─ MCP SSE transport   (/mcp)
      ├─ MCP tool handlers
      └─ Telegram long-polling (one TelegramBot instance per registered bot)
              ↓
          Telegram Bot API
              ↓
          Operator's phone
```

### Deployment

Two Docker Compose services on the existing `traefik-public` network on the EC2 instance (ap-southeast-1, same server as mempalace):

| Service | Image | Purpose |
|---|---|---|
| `miu-oauth` | Python 3.12 + FastAPI | OAuth 2.0: issues tokens, verifies requests |
| `miu` | Node.js 22 | MCP server + Telegram polling |

Traefik routes:
- `/oauth/*`, `/.well-known/*`, `/authorize` → `miu-oauth:8080` (no auth, priority 10)
- All other `miu.chars.me` traffic → `miu:3000`, guarded by ForwardAuth middleware calling `miu-oauth:8080/oauth/verify`

### Auth

Copied directly from `mempalace-http-layer/auth/main.py` with branding changed to MIU. Identical behaviour:

- `GET /.well-known/oauth-authorization-server` — discovery metadata
- `GET/POST /authorize` — Authorization Code + PKCE login form (for claude.ai connector)
- `POST /oauth/token` — issues bearer token (`authorization_code` + `client_credentials`)
- `GET /oauth/verify` — Traefik ForwardAuth endpoint; validates Bearer token against `_issued` set

`OAUTH_STATIC_TOKEN` is seeded into `_issued` at startup. Claude Code uses this static token. Tokens are in-memory; `OAUTH_STATIC_TOKEN` ensures the token survives restarts.

## Domain Model

### Entities

**Bot**
```
id           TEXT  — uuid
name         TEXT  — human label
project_key  TEXT  — which project this bot serves
chat_id      TEXT  — operator's Telegram chat ID (captured at registration)
created_at   INTEGER
```
Token is stored in the `bots` SQLite table but is NOT part of the domain `Bot` entity returned to callers.

**PendingRequest** (in-memory only, not persisted)
```
id           string  — uuid
botId        string
type         'approval' | 'input'
resolve      (value: string) => void
reject       (err: Error) => void
timeoutHandle NodeJS.Timeout
```

### Invariants

- One bot → one active `project_key` at a time
- Bot tokens are never returned in MCP tool responses or logs
- All blocking tools reject after 5 minutes via `setTimeout`
- Routing is by `bot_id` supplied by the MCP caller
- `chat_id` is captured lazily: `register_bot` starts polling and returns immediately. The operator sends any message (or `/start`) to the bot on Telegram. The first incoming update stores the `chat_id`. Blocking tools called before `chat_id` is set return an MCP error: "Bot not yet activated — send any message to the bot on Telegram first."

## MCP Tools

| Tool | Signature | Behaviour |
|---|---|---|
| `notify` | `(bot_id, message)` | Fire-and-forget Telegram message |
| `request_approval` | `(bot_id, question, options: string[])` | Sends inline keyboard; blocks until operator taps or timeout |
| `ask_input` | `(bot_id, prompt)` | Sends message; blocks until operator replies with freetext or timeout |
| `list_bots` | `()` | Returns registered bots (id, name, project_key, chat_id present?) |
| `register_bot` | `(token, name, project_key)` | Stores bot, starts polling, returns immediately. `chat_id` captured on first Telegram message from operator. |

`register_bot` is not access-controlled beyond the ForwardAuth bearer token — any authenticated MCP caller can register a bot.

## Project Structure

```
miu-did-code/
├── auth/
│   ├── main.py          ← Python FastAPI OAuth (adapted from mempalace)
│   ├── Dockerfile
│   └── requirements.txt
├── src/
│   ├── domain/
│   │   ├── Bot.ts
│   │   ├── PendingRequest.ts
│   │   └── interfaces/
│   │       ├── IBotRepo.ts
│   │       └── ITelegramAdapter.ts
│   ├── application/
│   │   ├── NotifyUseCase.ts
│   │   ├── RequestApprovalUseCase.ts
│   │   ├── AskInputUseCase.ts
│   │   ├── ListBotsUseCase.ts
│   │   └── RegisterBotUseCase.ts
│   ├── infrastructure/
│   │   ├── SqliteBotRepo.ts    ← better-sqlite3; stores token here
│   │   └── TelegramAdapter.ts  ← Map<botId, TelegramBot>; manages polling
│   ├── mcp/
│   │   ├── server.ts           ← McpServer, tool registrations
│   │   └── transport.ts        ← SSEServerTransport on /mcp
│   └── index.ts                ← wire deps, restore polling, start HTTP server
├── docker-compose.yml
├── .env.example
├── Dockerfile
├── package.json
└── tsconfig.json
```

## Data Layer

**SQLite** via `better-sqlite3` (synchronous — no async complexity for simple CRUD).

```sql
CREATE TABLE bots (
  id          TEXT    PRIMARY KEY,
  token       TEXT    NOT NULL,
  name        TEXT    NOT NULL,
  project_key TEXT    NOT NULL,
  chat_id     TEXT,
  created_at  INTEGER NOT NULL
);
```

PendingRequests are in-memory only. On server restart all in-flight requests expire; Claude Code callers receive a timeout error, which is acceptable given the 5-minute window.

## Telegram Polling Strategy

`TelegramAdapter` maintains `Map<botId, TelegramBot>`. On startup, `index.ts` loads all bots from SQLite and calls `adapter.startPolling(bot)` for each. On `register_bot`, a new instance is added to the map.

Each `TelegramBot` instance registers a `message` event handler:
1. Extract `chat_id` and `text` from the update
2. If the bot has no `chat_id` stored yet, persist this one (first-message capture during registration)
3. Look up open `PendingRequest` for this `(botId, chat_id)` pair
4. If approval: match text against the options list, resolve with matched option or reject if unrecognised
5. If input: resolve with raw text
6. If no pending request: ignore (operator sent unsolicited message)

For `request_approval`, `sendMessage` is called with `reply_markup: { inline_keyboard: [[...]] }`. Callback query updates (button taps) are handled via the `callback_query` event, not the `message` event.

## Error Handling

- Timeout: `setTimeout(5 * 60 * 1000)` calls `reject(new Error('Request timed out'))`. The use case catches this and returns an MCP error response.
- Telegram send failure: propagated immediately as MCP error (no retry).
- Bot not found: MCP tool returns structured error before attempting Telegram call.
- Unrecognised approval option: reject with descriptive error so Claude Code can surface it.

## Environment Variables

| Variable | Purpose |
|---|---|
| `OAUTH_CLIENT_ID` | OAuth client ID (given to claude.ai + Claude Code) |
| `OAUTH_CLIENT_SECRET` | OAuth client secret |
| `OAUTH_STATIC_TOKEN` | Persistent bearer token for Claude Code |
| `DOMAIN` | Public hostname (`miu.chars.me`) |
| `SQLITE_DB_PATH` | Absolute path to SQLite file |
| `PORT` | MCP server port (default 3000) |

## Out of Scope

- Web UI for bot management
- Multi-user / multi-operator support
- Persistent message history beyond active sessions
- Bot CLI registration tool (MCP tool call only)
