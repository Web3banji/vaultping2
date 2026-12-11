# VaultPing

A beginner-friendly Telegram bot demonstrating secure secret management with [1Claw](https://1claw.com).

## Features

- `/start` — Welcome users
- `/help` — Show available commands  
- `/quote` — Return a random motivational quote

## Security

- **No hardcoded secrets** — Telegram token stored in 1Claw vault
- **No secrets in logs** — Configuration validates without exposing values
- **No credentials in git** — `.env` is gitignored, use 1Claw for production
- **Explicit local fallback** — Development mode requires `ALLOW_LOCAL_FALLBACK=true`

## Prerequisites

- Node.js 18+
- [1Claw CLI](https://1claw.com/docs/cli) installed and authenticated
- Telegram bot token from [@BotFather](https://t.me/BotFather)

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure secrets

**Production (using 1Claw) - Required**

```bash
# Authenticate with 1Claw (one-time setup)
1claw login

# Create and link a vault for this project
1claw vault create vaultping
1claw vault link <vault-id>

# Store your bot token securely
1claw secret set vaultping/telegram-bot-token <your-bot-token>
```

**Local Development (explicit opt-in only)**

```bash
# Copy environment template
cp .env.example .env

# Edit .env and add your token
# Then enable local fallback explicitly
ALLOW_LOCAL_FALLBACK=true TELEGRAM_BOT_TOKEN=your_token npm run dev
```

### 3. Run the bot

```bash
# Development with auto-reload (requires ALLOW_LOCAL_FALLBACK=true)
npm run dev

# Production (uses 1Claw only)
npm start
```

## Project Structure

```
vaultping/
├── src/
│   ├── index.js           # Entry point
│   ├── config/
│   │   └── index.js       # Configuration management (dev/prod)
│   ├── services/
│   │   ├── oneclaw.js     # 1Claw secret management via CLI
│   │   └── quotes.js      # Motivational quotes
│   └── bot/
│       └── index.js       # Bot command handlers
├── test/
│   ├── setup.js           # Test utilities
│   ├── config.test.js     # Configuration tests
│   ├── quotes.test.js     # Quotes service tests
│   ├── oneclaw.test.js    # 1Claw service tests
│   └── bot.test.js        # Bot initialization tests
├── .env.example           # Environment template
├── .gitignore
├── package.json
└── README.md
```

## 1Claw Integration

The bot uses 1Claw for secure secret management:

1. **Vault path**: `vaultping/telegram-bot-token`
2. **CLI commands**:
   - `1claw secret get vaultping/telegram-bot-token` — Retrieve token
   - `1claw secret set vaultping/telegram-bot-token <value>` — Store token
   - `1claw secret rotate vaultping/telegram-bot-token --generate` — Rotate token

### How it works

- **Production** (`NODE_ENV=production`): Bot **requires** 1Claw. Fails fast if secret unavailable.
- **Development** (`NODE_ENV=development`): Tries 1Claw first. Only falls back to `.env` if `ALLOW_LOCAL_FALLBACK=true` is explicitly set.

The 1Claw service (`src/services/oneclaw.js`) uses the CLI via `child_process.spawn()` with `--json` output for reliable parsing. No SDK is required.

## Configuration

| Variable | Required | Description |
|----------|----------|-------------|
| `NODE_ENV` | No | `development` (default) or `production` |
| `TELEGRAM_BOT_TOKEN` | Dev only | Bot token for local fallback |
| `ALLOW_LOCAL_FALLBACK` | Dev only | Must be `true` to allow `.env` token |
| `ONECLAW_API_URL` | No | Custom 1Claw API endpoint |

## Testing

```bash
# Run all tests
npm test

# Run specific test file
node --test test/config.test.js
```

Tests use Node's built-in test runner with mocked dependencies. No real Telegram or 1Claw calls are made during tests.

### Test Coverage

- **Config**: Environment detection, validation, fallback logic
- **Quotes**: Random selection, variety, immutability
- **OneClaw**: Vault path, CLI error handling
- **Bot**: Initialization, token setting, middleware, error handling

## Development

### Adding new commands

1. Add command to `config.bot.commands` in `src/config/index.js`
2. Add handler in `src/bot/index.js` `setupCommands()`
3. Add any new services in `src/services/`

### Testing 1Claw integration manually

```bash
# Check authentication status
1claw whoami

# List secrets in vault
1claw secret list

# Verify token is stored
1claw secret get vaultping/telegram-bot-token
```

## Production Deployment

1. Ensure `NODE_ENV=production` is set
2. Ensure 1Claw is authenticated in the deployment environment
3. Ensure the vault `vaultping` exists and is linked
4. Ensure secret `vaultping/telegram-bot-token` exists
5. Run `npm start`

The bot will fail to start if any of these conditions are not met — no silent fallbacks.

## License

ISC