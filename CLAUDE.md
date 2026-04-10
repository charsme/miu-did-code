# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

MIU is a self-hosted MCP server that exposes Telegram bots as tools for Claude Code. Claude Code calls MIU tools to send notifications, request approvals, and receive freetext input from the operator via Telegram — enabling remote human-in-the-loop workflows.

- Hosted at: `miu.chars.me`
- Transport: HTTP + SSE at `/mcp` (same pattern as `mempalace.chars.me/sse`)
- Auth: OAuth 2.0 (same FastAPI pattern as `auth/main.py` in mempalace-http-layer repo)

## Commands

```bash
# Install dependencies
npm install

# Build TypeScript
npm run build

# Run in dev mode (ts-node / tsx watch)
npm run dev

# Run tests
npm test

# Run a single test file
npx jest src/path/to/file.test.ts

# Lint
npm run lint
```

## Environment Variables

```
OAUTH_STATIC_TOKEN   # Static bearer token seeded at startup; used by Claude Code
SQLITE_DB_PATH       # Absolute path to the SQLite database file
BOT_TOKENS_DIR       # Directory where per-bot token files are stored (never log contents)
PORT                 # HTTP listen port (default 3000)
```

## Architecture

```
Claude Code (MCP client)
      ↓  SSE /mcp
  Nginx (miu.chars.me, Cloudflare SSL termination)
      ↓
  MIU server :3000  (Node.js / TypeScript)
      ├─ OAuth 2.0 middleware  (validates Bearer token)
      ├─ MCP tool handlers     (notify, request_approval, ask_input, ...)
      └─ Telegram long-polling (node-telegram-bot-api)
              ↓
          Telegram Bot API
              ↓
          Operator's phone
```

Blocking tools (`request_approval`, `ask_input`) create a `PendingRequest` record in SQLite, send the Telegram message, then await a Promise that resolves when the Telegram polling loop receives the operator's reply — or rejects after the 5-minute timeout. The operator's `chat_id` is captured at bot registration and stored alongside the bot record; the polling loop uses it to route incoming messages to the correct pending Promise.

## Domain Model

### Core Entities
- **Bot** — registered Telegram bot (token, name, project_key, chat_id)
- **PendingRequest** — blocking request awaiting operator reply (has timeout)
- **Notification** — fire-and-forget message (no reply expected)

### Key Invariants
- One bot → one active project at a time
- Bot tokens are never returned in MCP tool responses or logged
- All blocking tools time out after 5 minutes by default
- Routing is by `bot_id` supplied by the MCP caller

## MCP Tools

1. `notify(bot_id, message)` — fire and forget
2. `request_approval(bot_id, question, options: string[])` — inline keyboard buttons, one per option string; blocks until tap or timeout
3. `ask_input(bot_id, prompt)` — blocks until freetext reply or timeout
4. `list_bots()` — list registered bots and status
5. `register_bot(token, name, project_key)` — admin-only; sends a test message to capture the operator's `chat_id`

## Project Structure

```
src/
  domain/         ← entities, value objects, interfaces (no I/O here)
  application/    ← use cases: notify, requestApproval, askInput
  infrastructure/ ← TelegramAdapter, SqliteRepo, OAuthMiddleware
  mcp/            ← MCP server setup, tool definitions, SSE transport
  index.ts        ← entrypoint
```

## Auth Pattern

Reuse the OAuth 2.0 pattern from the mempalace-http-layer repo (`auth/main.py`). Key endpoints to implement:
- `GET  /.well-known/oauth-authorization-server` — discovery metadata
- `GET  /authorize` + `POST /authorize` — Authorization Code + PKCE for claude.ai MCP connector
- `POST /oauth/token` — issue bearer token (supports `authorization_code` + `client_credentials`)
- `GET  /oauth/verify` — token validation (used by Nginx `auth_request`)

**Claude Code SSE transport does NOT auto-convert URL credentials to Basic Auth headers.** Always configure clients with an explicit `Authorization: Bearer <token>` header.

```json
{
  "mcpServers": {
    "miu": {
      "type": "sse",
      "url": "https://miu.chars.me/mcp",
      "headers": { "Authorization": "Bearer <OAUTH_STATIC_TOKEN>" }
    }
  }
}
```

## Deployment

- EC2 (ap-southeast-1), systemd service, Nginx reverse proxy
- Cloudflare DNS + SSL termination for `miu.chars.me`
- Nginx `auth_request /oauth/verify` guards the `/mcp` route (mirrors Traefik ForwardAuth in mempalace-http-layer)
- SQLite DB path and bot token storage location set via env vars

## Key Decisions

- **OAuth 2.0 over Basic Auth** — required for claude.ai MCP connector (uses Authorization Code + PKCE)
- **Static bearer token (`OAUTH_STATIC_TOKEN`)** — seeded at startup, survives restarts; Claude Code uses this
- **`auth_request` over inline Nginx auth** — lets the OAuth handler own all credential logic centrally; mirrors ForwardAuth pattern from mempalace
- **Long-polling over webhooks** — avoids needing a second public endpoint for Telegram to call back into
- **SQLite over Postgres** — single EC2 instance, no replication needed; simpler ops
- **Promise-based blocking** — `request_approval`/`ask_input` await a per-request Promise; the Telegram polling loop resolves it on reply. Timeout rejects after 5 minutes via `setTimeout`

## Key Constraints
- Use `vi` for terminal text editing (applies to editing files via shell commands, not to Claude Code's own file tools)
- All blocking tools must respect timeout — never leave a PendingRequest open indefinitely

## Out of Scope
- Web UI for bot management
- Multi-user / multi-operator support
- Persistent message history beyond active sessions
