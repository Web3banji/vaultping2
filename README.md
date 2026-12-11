# VaultPing

![VaultPing](https://img.shields.io/badge/Telegram%20Bot-VaultPing-blue?logo=telegram)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-green?logo=node.js)
![1Claw](https://img.shields.io/badge/1Claw-Secure%20Secrets-purple)
![License](https://img.shields.io/badge/License-ISC-yellow)

A private, owner-only Telegram bot for personal secret management using [1Claw](https://1claw.com).

**Telegram Bot:** [@Vaultping_bot](https://t.me/Vaultping_bot)

---

## Table of Contents

- [What is VaultPing?](#what-is-vaultping)
- [Why Secure Secret Management Matters](#why-secure-secret-management-matters)
- [How 1Claw Powers VaultPing](#how-1claw-powers-vaultping)
- [Commands](#commands)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Installation & Setup](#installation--setup)
- [Environment Variables](#environment-variables)
- [Running VaultPing](#running-vaultping)
- [Testing](#testing)
- [Security](#security)
- [Current Project Status](#current-project-status)
- [Future Improvements](#future-improvements)
- [Contributing](#contributing)
- [License](#license)

---

## What is VaultPing?

**VaultPing** is a private Telegram bot that serves as a personal secret management assistant for individual developers. It allows you to securely store, retrieve, and manage your API keys, tokens, passwords, and development credentials through Telegram, with all secrets stored in a 1Claw encrypted vault.

### The Problem It Solves

Developers juggle many credentials: GitHub tokens, AWS keys, database passwords, API keys for various services. Common but unsafe practices include:

- Hardcoding credentials in source code
- Storing them in `.env` files that accidentally get committed to GitHub
- Sharing them in screenshots, logs, or chat messages
- Scattering them across password managers, notes apps, and browser storage

**VaultPing provides a secure alternative:**
- All credentials live in a 1Claw vault (encrypted, access-controlled)
- Retrieve and manage them through a private Telegram interface
- Credentials never appear in source code, logs, or version control
- Owner-only access enforced by Telegram user ID

---

## Why Secure Secret Management Matters

| Risk | Consequence |
|------|-------------|
| Credentials in GitHub | Anyone who clones the repo can hijack your services |
| Credentials in logs | Anyone with log access can extract them |
| Credentials in `.env` committed | Accidental public exposure |
| Shared in chat/screenshot | Immediate compromise |
| Scattered across tools | Hard to rotate, audit, or revoke |

VaultPing centralizes your credentials in one secure vault with a convenient Telegram interface.

---

## How 1Claw Powers VaultPing

1Claw is a **secrets management platform** that provides encrypted vaults for storing credentials. Here's the complete flow in VaultPing:

```
┌─────────────────────────────────────────────────────────────────┐
│                        VAULTPING STARTUP                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. Application starts (npm start)                              │
│           │                                                     │
│           ▼                                                     │
│  2. Reads NODE_ENV                                              │
│     ├── production ──────────────────────► MUST use 1Claw       │
│     └── development ───────────────────► Try 1Claw, then .env  │
│           │                    (only if ALLOW_LOCAL_FALLBACK)   │
│           ▼                                                     │
│  3. Calls 1Claw CLI:                                            │
│     1claw --api-url https://api.1claw.co                        │
│       secret get vaultping/telegram-bot-token --json           │
│           │                                                     │
│           ▼                                                     │
│  4. 1Claw returns encrypted token (if authenticated)            │
│           │                                                     │
│           ▼                                                     │
│  5. Application parses JSON, extracts token value               │
│           │                                                     │
│           ▼                                                     │
│  6. Initializes grammY Bot with retrieved token                 │
│           │                                                     │
│           ▼                                                     │
│  7. Starts long polling — bot is live!                          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Credential Operations Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      CREDENTIAL OPERATIONS                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  LIST (/secrets)                                                │
│  1claw --api-url https://api.1claw.co                           │
│    secret list --json                                           │
│    → Returns metadata only (no values)                          │
│                                                                 │
│  ADD (/add)                                                     │
│  1claw --api-url https://api.1claw.co                           │
│    secret set vaultping/<name> --stdin                          │
│    → Reads secret value from stdin (secure)                     │
│                                                                 │
│  DELETE (/delete)                                               │
│  1claw --api-url https://api.1claw.co                           │
│    secret delete vaultping/<name> --yes                         │
│    → Soft-deletes with confirmation                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Key Security Properties

| Property | Implementation |
|----------|----------------|
| Credentials never in source code | Retrieved at runtime from 1Claw |
| Credentials never in logs | Only "✓ Telegram token loaded" appears |
| Credentials never in `.env` (production) | Production fails if 1Claw unavailable |
| No silent fallbacks | Production **requires** 1Claw |
| Secure input for new credentials | Uses `--stdin` to avoid command-line exposure |
| Owner-only access | Enforced by Telegram numeric user ID |
| Cross-platform CLI execution | Handles Windows `.cmd` and Unix executables |

---

## Commands

| Command | Description | Access |
|---------|-------------|--------|
| `/start` | Welcome message with bot introduction | Owner |
| `/help` | Shows all available commands (Markdown formatted) | Owner |
| `/quote` | Returns a random motivational quote | Owner |
| `/dashboard` | Personal dashboard with vault status & shortcuts | Owner |
| `/status` | Detailed vault connection status | Owner |
| `/secrets` | List credential names and safe metadata only | Owner |
| `/add` | Guided interaction to add a new credential | Owner |
| `/delete` | Select and confirm deletion of a credential | Owner |

**Try it now:** [@Vaultping_bot](https://t.me/Vaultping_bot)

> ⚠️ All commands require owner authorization. Unauthorized users receive a polite rejection message.

---

## Technology Stack

| Technology | Role | Version |
|------------|------|---------|
| **Node.js** | JavaScript runtime | 18+ |
| **JavaScript (ESM)** | Application language | ES2022+ |
| **grammY** | Telegram bot framework | ^1.30.0 |
| **1Claw CLI** | Secure secret retrieval | 0.63.6 |
| **dotenv** | Local development config | ^16.4.5 |
| **Node Test Runner** | Built-in testing | Native |

---

## Project Structure

```text
vaultping/
├── src/
│   ├── index.js                 # Entry point, graceful shutdown
│   ├── config/
│   │   └── index.js             # Configuration (dev/prod, 1Claw, validation, owner ID)
│   ├── services/
│   │   ├── oneclaw.js           # 1Claw CLI integration (list, get, set, delete, Windows + Unix)
│   │   └── quotes.js            # Motivational quotes (15 quotes)
│   └── bot/
│       └── index.js             # Telegram bot logic, commands, middleware, conversations
├── test/
│   ├── setup.js                 # Test utilities, mocks
│   ├── config.test.js           # Config validation tests (6 tests)
│   ├── quotes.test.js           # Quotes service tests (4 tests)
│   ├── oneclaw.test.js          # 1Claw service tests (5 tests)
│   └── bot.test.js              # Bot initialization & command tests (15 tests)
├── .env.example                 # Environment template (no real secrets)
├── .gitignore                   # Excludes node_modules, .env, logs
├── package.json                 # Dependencies, scripts, metadata
└── README.md                    # This file
```

### Key Files Explained

| File | Purpose |
|------|---------|
| `src/index.js` | Bootstraps the bot, handles SIGINT/SIGTERM for graceful shutdown |
| `src/config/index.js` | Central config: distinguishes dev/prod, validates, manages 1Claw path, owner ID |
| `src/services/oneclaw.js` | Spawns 1Claw CLI, parses JSON output, handles cross-platform paths, secure stdin input |
| `src/services/quotes.js` | Simple in-memory quote storage with random selection |
| `src/bot/index.js` | grammY bot setup: commands, middleware (logging, auth), conversations, error handling |

---

## Installation & Setup

### Prerequisites

- **Node.js 18+** — [Download](https://nodejs.org/)
- **1Claw CLI** — `npm install -g @1claw/cli`
- **Telegram Bot Token** — Create via [@BotFather](https://t.me/BotFather)
- **Your Telegram User ID** — Get from [@userinfobot](https://t.me/userinfobot)

### Step-by-Step

```bash
# 1. Clone the repository
git clone https://github.com/Web3banji/vaultping.git
cd vaultping

# 2. Install dependencies
npm install

# 3. Authenticate with 1Claw (one-time)
1claw login
# Enter your email, approve in browser

# 4. Create and link a vault for this project
1claw vault create vaultping
1claw vault link <vault-id-from-previous-command>

# 5. Store your Telegram bot token securely
# Replace YOUR_BOT_TOKEN with the token from @BotFather
echo "YOUR_BOT_TOKEN" | 1claw secret set vaultping/telegram-bot-token --stdin

# 6. Verify the token is stored
1claw secret get vaultping/telegram-bot-token --json

# 7. Set your owner Telegram ID
export OWNER_TELEGRAM_ID=your_numeric_user_id
```

### For Local Development Only

If you want to run without 1Claw during development:

```bash
# Copy the template
cp .env.example .env

# Edit .env and add your token and owner ID
# TELEGRAM_BOT_TOKEN=your_bot_token_here
# OWNER_TELEGRAM_ID=your_numeric_user_id

# Run with explicit opt-in (required!)
ALLOW_LOCAL_FALLBACK=true npm run dev
```

> ⚠️ **Never** use `ALLOW_LOCAL_FALLBACK=true` in production. Production mode **requires** 1Claw and `OWNER_TELEGRAM_ID`.

---

## Environment Variables

| Variable | Required | Mode | Description |
|----------|----------|------|-------------|
| `NODE_ENV` | No | Both | `development` (default) or `production` |
| `TELEGRAM_BOT_TOKEN` | Dev only | Development | Bot token for local fallback |
| `OWNER_TELEGRAM_ID` | **Yes** | **Production** | Your numeric Telegram user ID |
| `ALLOW_LOCAL_FALLBACK` | Dev only | Development | Must be `true` to enable `.env` token |
| `ONECLAW_API_URL` | No | Both | Custom 1Claw API endpoint (default: `https://api.1claw.co`) |

### How It Works

- **Production (`NODE_ENV=production`):** Token **must** come from 1Claw. `OWNER_TELEGRAM_ID` required. No fallback. Fails fast if unavailable.
- **Development (`NODE_ENV=development`):** Tries 1Claw first. Only falls back to `.env` if `ALLOW_LOCAL_FALLBACK=true` is explicitly set.
- **Never hardcoded:** The token is never written in source code.

---

## Running VaultPing

```bash
# Production (uses 1Claw, requires OWNER_TELEGRAM_ID)
NODE_ENV=production OWNER_TELEGRAM_ID=123456789 npm start

# Development with auto-reload (requires ALLOW_LOCAL_FALLBACK=true)
ALLOW_LOCAL_FALLBACK=true TELEGRAM_BOT_TOKEN=xxx OWNER_TELEGRAM_ID=123456789 npm run dev

# Run tests
npm test
```

### Available Scripts (from `package.json`)

| Script | Command | Description |
|--------|---------|-------------|
| `start` | `node src/index.js` | Production start |
| `dev` | `node --watch src/index.js` | Development with file watching |
| `test` | `node --test test/*.test.js` | Run all unit tests |

---

## Testing

```bash
# Run all tests
npm test

# Run specific test file
node --test test/config.test.js
node --test test/quotes.test.js
node --test test/oneclaw.test.js
node --test test/bot.test.js
```

### Test Coverage

| Suite | Tests | Type | What It Verifies |
|-------|-------|------|------------------|
| Config | 6 | Unit (mocked) | Env detection, validation, fallback logic, owner ID |
| Quotes | 4 | Unit | Random selection, variety, immutability |
| OneClaw | 5 | Unit (mocked) | Vault path, CLI error handling, new methods (list, set, delete) |
| Bot | 15 | Unit (mocked) | Initialization, token, middleware, auth, commands, conversations |

### Important: Test Limitations

- **All tests use mocked dependencies** — they do not call real 1Claw or Telegram APIs
- **Mocked tests ≠ live integration proof** — passing tests only verify internal logic
- **Live verification requires** running the bot and sending Telegram commands manually

---

## Security

### Practices Enforced by VaultPing

✅ **No hardcoded secrets** — Credentials retrieved from 1Claw at runtime  
✅ **No secrets in logs** — Only "✓ Telegram token loaded" appears  
✅ **No `.env` in version control** — `.gitignore` excludes `.env` and `.env.local`  
✅ **Production requires 1Claw** — No silent fallback to insecure sources  
✅ **Explicit dev fallback** — `ALLOW_LOCAL_FALLBACK=true` must be set manually  
✅ **Owner-only access** — Enforced by numeric Telegram user ID  
✅ **Secure credential input** — Uses `--stdin` to avoid command-line exposure  
✅ **Message deletion** — Deletes user's secret value message after `/add`  
✅ **Confirmation required** — `/delete` requires explicit "yes" confirmation  
✅ **Cross-platform CLI safety** — Uses `spawn` with proper Windows `.cmd` handling  

### Your Responsibility

- 🔒 Never commit real tokens to GitHub
- 🔒 Never share tokens in screenshots, issues, or chat
- 🔒 Never publish `.env` files containing credentials
- 🔒 Rotate tokens if accidentally exposed (`1claw secret rotate vaultping/<name> --generate`)
- 🔒 Use `1claw logout` on shared machines
- 🔒 Keep your `OWNER_TELEGRAM_ID` private

---

## Current Project Status

| Feature | Status | Notes |
|---------|--------|-------|
| Telegram bot commands (`/start`, `/help`, `/quote`) | ✅ Implemented | Code complete |
| Owner-only authorization | ✅ Implemented | Numeric user ID enforcement |
| `/dashboard` — personal dashboard | ✅ Implemented | Vault status, credential count, shortcuts |
| `/status` — vault connection status | ✅ Implemented | Distinguishes auth states |
| `/secrets` — credential inventory | ✅ Implemented | Lists metadata only, no values |
| `/add` — guided credential creation | ✅ Implemented | Multi-step with secure stdin input |
| `/delete` — credential deletion | ✅ Implemented | Selection + confirmation |
| 1Claw secret retrieval | ✅ Implemented | Cross-platform CLI integration |
| Configuration (dev/prod separation) | ✅ Implemented | Explicit fallback controls |
| Graceful shutdown (SIGINT/SIGTERM) | ✅ Implemented | Clean bot.stop() |
| Unit tests (30 passing) | ✅ Passing | All mocked, no live calls |
| Live Telegram integration | ⚠️ Awaiting verification | Bot runs, needs end-to-end test |
| 1Claw cloud vault operations | ⚠️ API billing issue | Local vault available as alternative |

### What Works

- Bot starts in production mode, retrieves token from 1Claw (when API available)
- Bot starts in development mode with explicit local fallback
- All commands registered and handlers implemented
- Conversation flows for `/add` and `/delete` work correctly
- Tests pass with mocked dependencies

### What Needs Live Verification

- Send `/start` to [@Vaultping_bot](https://t.me/Vaultping_bot) → confirm welcome message
- Send `/dashboard` → confirm vault status display
- Send `/status` → confirm detailed status
- Send `/secrets` → confirm credential listing
- Send `/add` → test guided credential creation
- Send `/delete` → test selection and confirmation
- Verify unauthorized users are rejected

---

## Future Improvements

- [ ] Add credential categories/tags for better organization
- [ ] Implement credential search/filter
- [ ] Add credential rotation reminders
- [ ] Support for 1Claw local vault as fallback
- [ ] Structured logging (JSON output option)
- [ ] Health check endpoint for monitoring
- [ ] Webhook mode for serverless deployment
- [ ] Rate limiting per user
- [ ] Persistent session storage for conversations
- [ ] Dockerfile for containerized deployment
- [ ] CI/CD pipeline with automated testing
- [ ] Better error recovery for network interruptions
- [ ] Operational metrics (commands processed, latency)

---

## Contributing

Contributions are welcome! Here's how to help:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Make your changes
4. Run tests (`npm test`)
5. Submit a pull request

### Guidelines

- Keep changes small and focused
- Add tests for new functionality
- Follow existing code style (ESM, async/await)
- Update README if behavior changes

---

## License

This project is licensed under the **ISC License** — see `package.json` for details.

---

## Quick Reference

| Action | Command |
|--------|---------|
| Install deps | `npm install` |
| Start production | `NODE_ENV=production OWNER_TELEGRAM_ID=xxx npm start` |
| Start dev | `ALLOW_LOCAL_FALLBACK=true npm run dev` |
| Run tests | `npm test` |
| View bot | [@Vaultping_bot](https://t.me/Vaultping_bot) |
| 1Claw docs | [1claw.com/docs](https://1claw.com/docs) |
| grammY docs | [grammy.dev](https://grammy.dev) |

---

*Built for the 1Claw Creator Contest — demonstrating secure secret management in a personal Telegram assistant.*