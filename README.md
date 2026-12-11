# VaultPing

![VaultPing](https://img.shields.io/badge/Telegram%20Bot-VaultPing-blue?logo=telegram)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-green?logo=node.js)
![1Claw](https://img.shields.io/badge/1Claw-Secure%20Secrets-purple)
![License](https://img.shields.io/badge/License-ISC-yellow)

A beginner-friendly Telegram bot that demonstrates **secure secret management** using [1Claw](https://1claw.com).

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

**VaultPing** is a simple Telegram bot built to show how an application can retrieve sensitive credentials (like API tokens) from a secure vault instead of hardcoding them in source code.

### The Problem It Solves

When developers build Telegram bots, they need a **bot token** from [@BotFather](https://t.me/BotFather) to communicate with Telegram's API. This token is sensitive — anyone who has it can control your bot.

**Common but unsafe practices:**
- Hardcoding the token directly in JavaScript files
- Storing it in `.env` files that accidentally get committed to GitHub
- Sharing it in screenshots, logs, or chat messages

**VaultPing demonstrates the secure alternative:**
- The token lives in a 1Claw vault (encrypted, access-controlled)
- The application retrieves it at runtime through the 1Claw CLI
- The token never appears in source code, logs, or version control

---

## Why Secure Secret Management Matters

| Risk | Consequence |
|------|-------------|
| Token in GitHub | Anyone who clones the repo can hijack your bot |
| Token in logs | Anyone with log access can extract it |
| Token in `.env` committed | Accidental public exposure |
| Shared in chat/screenshot | Immediate compromise |

VaultPing shows how to avoid all of these by keeping secrets out of the codebase entirely.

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

### Key Security Properties

| Property | Implementation |
|----------|----------------|
| Token never in source code | Retrieved at runtime from 1Claw |
| Token never in logs | Only "✓ Telegram token loaded" appears |
| Token never in `.env` (production) | Production fails if 1Claw unavailable |
| No silent fallbacks | Production **requires** 1Claw |
| Cross-platform CLI execution | Handles Windows `.cmd` and Unix executables |

---

## Commands

| Command | Description |
|---------|-------------|
| `/start` | Welcome message with bot introduction |
| `/help` | Shows all available commands (Markdown formatted) |
| `/quote` | Returns a random motivational quote |

**Try it now:** [@Vaultping_bot](https://t.me/Vaultping_bot)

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
│   │   └── index.js             # Configuration (dev/prod, 1Claw, validation)
│   ├── services/
│   │   ├── oneclaw.js           # 1Claw CLI integration (Windows + Unix)
│   │   └── quotes.js            # Motivational quotes (15 quotes)
│   └── bot/
│       └── index.js             # Telegram bot logic, commands, middleware
├── test/
│   ├── setup.js                 # Test utilities, mocks
│   ├── config.test.js           # Config validation tests (5 tests)
│   ├── quotes.test.js           # Quotes service tests (4 tests)
│   ├── oneclaw.test.js          # 1Claw service tests (2 tests)
│   └── bot.test.js              # Bot initialization tests (5 tests)
├── .env.example                 # Environment template (no real secrets)
├── .gitignore                   # Excludes node_modules, .env, logs
├── package.json                 # Dependencies, scripts, metadata
└── README.md                    # This file
```

### Key Files Explained

| File | Purpose |
|------|---------|
| `src/index.js` | Bootstraps the bot, handles SIGINT/SIGTERM for graceful shutdown |
| `src/config/index.js` | Central config: distinguishes dev/prod, validates, manages 1Claw path |
| `src/services/oneclaw.js` | Spawns 1Claw CLI, parses JSON output, handles cross-platform paths |
| `src/services/quotes.js` | Simple in-memory quote storage with random selection |
| `src/bot/index.js` | grammY bot setup: commands, middleware (logging), error handling |

---

## Installation & Setup

### Prerequisites

- **Node.js 18+** — [Download](https://nodejs.org/)
- **1Claw CLI** — `npm install -g @1claw/cli`
- **Telegram Bot Token** — Create via [@BotFather](https://t.me/BotFather)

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
```

### For Local Development Only

If you want to run without 1Claw during development:

```bash
# Copy the template
cp .env.example .env

# Edit .env and add your token
# TELEGRAM_BOT_TOKEN=your_bot_token_here

# Run with explicit opt-in (required!)
ALLOW_LOCAL_FALLBACK=true npm run dev
```

> ⚠️ **Never** use `ALLOW_LOCAL_FALLBACK=true` in production. Production mode **requires** 1Claw.

---

## Environment Variables

| Variable | Required | Mode | Description |
|----------|----------|------|-------------|
| `NODE_ENV` | No | Both | `development` (default) or `production` |
| `TELEGRAM_BOT_TOKEN` | Dev only | Development | Bot token for local fallback |
| `ALLOW_LOCAL_FALLBACK` | Dev only | Development | Must be `true` to enable `.env` token |
| `ONECLAW_API_URL` | No | Both | Custom 1Claw API endpoint (default: `https://api.1claw.co`) |

### How It Works

- **Production (`NODE_ENV=production`):** Token **must** come from 1Claw. No fallback. Fails fast if unavailable.
- **Development (`NODE_ENV=development`):** Tries 1Claw first. Only falls back to `.env` if `ALLOW_LOCAL_FALLBACK=true` is explicitly set.
- **Never hardcoded:** The token is never written in source code.

---

## Running VaultPing

```bash
# Production (uses 1Claw)
NODE_ENV=production npm start

# Development with auto-reload (requires ALLOW_LOCAL_FALLBACK=true)
ALLOW_LOCAL_FALLBACK=true npm run dev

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
| Config | 5 | Unit (mocked) | Env detection, validation, fallback logic |
| Quotes | 4 | Unit | Random selection, variety, immutability |
| OneClaw | 2 | Unit (mocked) | Vault path, CLI error handling |
| Bot | 5 | Unit (mocked) | Initialization, token setting, middleware |

### Important: Test Limitations

- **All tests use mocked dependencies** — they do not call real 1Claw or Telegram APIs
- **Mocked tests ≠ live integration proof** — passing tests only verify internal logic
- **Live verification requires** running the bot and sending Telegram commands manually

---

## Security

### Practices Enforced by VaultPing

✅ **No hardcoded secrets** — Token retrieved from 1Claw at runtime  
✅ **No secrets in logs** — Only "✓ Telegram token loaded" appears  
✅ **No `.env` in version control** — `.gitignore` excludes `.env` and `.env.local`  
✅ **Production requires 1Claw** — No silent fallback to insecure sources  
✅ **Explicit dev fallback** — `ALLOW_LOCAL_FALLBACK=true` must be set manually  
✅ **Cross-platform CLI safety** — Uses `spawn` with proper Windows `.cmd` handling  

### Your Responsibility

- 🔒 Never commit real tokens to GitHub
- 🔒 Never share tokens in screenshots, issues, or chat
- 🔒 Never publish `.env` files containing credentials
- 🔒 Rotate tokens if accidentally exposed (`1claw secret rotate vaultping/telegram-bot-token --generate`)
- 🔒 Use `1claw logout` on shared machines

---

## Current Project Status

| Feature | Status | Notes |
|---------|--------|-------|
| Telegram bot commands (`/start`, `/help`, `/quote`) | ✅ Implemented | Code complete |
| 1Claw secret retrieval | ✅ Implemented | Cross-platform CLI integration |
| Configuration (dev/prod separation) | ✅ Implemented | Explicit fallback controls |
| Graceful shutdown (SIGINT/SIGTERM) | ✅ Implemented | Clean bot.stop() |
| Unit tests (16 passing) | ✅ Passing | All mocked, no live calls |
| Live Telegram integration | ⚠️ Awaiting verification | Bot runs, but message delivery not confirmed |
| Deployment | ❌ Not deployed | Runs locally only |

### What Works

- Bot starts in production mode, retrieves token from 1Claw
- Bot starts in development mode with explicit local fallback
- All commands registered and handlers implemented
- Tests pass with mocked dependencies

### What Needs Live Verification

- Send `/start` to [@Vaultping_bot](https://t.me/Vaultping_bot) → confirm welcome message
- Send `/help` → confirm command list
- Send `/quote` → confirm random quote
- Verify long polling receives updates correctly

---

## Future Improvements

- [ ] Add more Telegram commands (e.g., `/about`, `/stats`)
- [ ] Implement structured logging (JSON output option)
- [ ] Add health check endpoint for monitoring
- [ ] Support webhook mode for serverless deployment
- [ ] Add rate limiting per user
- [ ] Implement persistent session storage
- [ ] Add Dockerfile for containerized deployment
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
| Start production | `NODE_ENV=production npm start` |
| Start dev | `ALLOW_LOCAL_FALLBACK=true npm run dev` |
| Run tests | `npm test` |
| View bot | [@Vaultping_bot](https://t.me/Vaultping_bot) |
| 1Claw docs | [1claw.com/docs](https://1claw.com/docs) |
| grammY docs | [grammy.dev](https://grammy.dev) |

---

*Built for the 1Claw Creator Contest — demonstrating secure secret management in a real Telegram bot.*