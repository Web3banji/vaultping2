# VaultPing 🔐

### Your Personal Security Operations Assistant

**VaultPing** is an owner-only Telegram security assistant powered by [1Claw](https://1claw.co). It helps individuals manage their credentials, maintain security hygiene, track credential rotation schedules, and understand the health of their personal digital environment.

Instead of simply storing API keys and passwords, VaultPing helps you stay aware of the credentials you depend on and the security actions that need your attention.

**Telegram Bot:** [@Vaultping_bot](https://t.me/Vaultping_bot)  
**GitHub:** [Web3banji/vaultping](https://github.com/Web3banji/vaultping)  
**Powered by:** [1Claw](https://1claw.co)

---

## What Is VaultPing?

VaultPing is a personal security management assistant designed for developers, builders, and individuals who work with digital services, API keys, access tokens, passwords, and other sensitive credentials.

It combines secure credential management with reminders and security intelligence through a simple Telegram interface.

VaultPing helps answer important questions:

- What credentials am I currently managing?
- Which credentials need attention?
- When should I review or rotate a credential?
- What is the current health of my credential environment?
- Which security maintenance actions have I completed?

The goal is to make personal credential management more organised, understandable, and proactive.

## Core Features

### 1. Secure Credential Management

VaultPing integrates with 1Claw to manage sensitive credentials.

Users can:

- Add credentials to their vault.
- View stored credential names and references.
- Delete credentials through a guided confirmation process.
- Manage credentials without displaying their actual values in ordinary Telegram responses.

Credential values are managed through 1Claw rather than being stored in VaultPing's ordinary application data.

### 2. Personal Security Health Score

VaultPing evaluates the hygiene and maintenance status of your credential environment.

The health scoring system produces a score from 0 to 100 and provides an explanation of the factors affecting it.

Health classifications:

| Score | Classification |
|---|---|
| 90–100 | Excellent |
| 75–89 | Good |
| 60–74 | Needs Attention |
| 40–59 | At Risk |
| 0–39 | Critical |

The assessment considers available credential and reminder metadata, including overdue maintenance, upcoming reviews, and incomplete credential information.

VaultPing also explains recommended actions so users can understand what needs attention.

An insufficient-data state is used when there is not enough information to establish a meaningful assessment.

**Important:** The health score measures credential-management hygiene. It does not prove that a credential is valid, uncompromised, or free from exposure.

### 3. Credential Rotation Reminders

VaultPing helps users maintain credential review and rotation schedules.

Users can:

- Create reminders for credentials.
- Set due dates and repeat intervals.
- View active reminders.
- Identify overdue and upcoming reminders.
- Snooze reminders.
- Mark a rotation as completed.
- Cancel reminders.

The reminder scheduler checks for due reminders automatically and sends Telegram notifications.

Marking a credential as rotated records the user's confirmation. It does not automatically modify or replace the actual credential in 1Claw.

### 4. Personal Security Dashboard

The `/dashboard` command provides a quick overview of the user's security environment.

It brings together:

- Vault status.
- Credential count.
- Active reminder information.
- Personal Security Health Score.
- Overdue and upcoming maintenance indicators.

### 5. Owner-Only Access

VaultPing is designed for one configured Telegram owner.

It uses the owner's numeric Telegram user ID for authorization.

Unauthorized users cannot use the protected bot commands or access the owner's credential-management functions.

### 6. Security Activity and Maintenance

VaultPing brings credential management and scheduled maintenance into one place, helping users keep track of important security actions without needing to remember every review date manually.

---

## Telegram Commands

| Command | Description |
|---|---|
| `/start` | Start VaultPing |
| `/help` | View available commands |
| `/quote` | Receive a motivational quote |
| `/dashboard` | View your personal security dashboard |
| `/health` | View your Personal Security Health Score |
| `/status` | Check integration and vault status |
| `/secrets` | List stored credential names |
| `/add` | Add a credential |
| `/delete` | Delete a credential with confirmation |
| `/remind` | Create a credential reminder |
| `/reminders` | View your reminders |
| `/due` | View overdue and upcoming reminders |
| `/cancel` | Cancel an active guided conversation |

Reminder notifications also include interactive actions for managing reminder status.

---

## Technology Stack

VaultPing uses:

- **Node.js** — Application runtime.
- **JavaScript** — Application implementation.
- **grammY** — Telegram Bot framework.
- **1Claw** — Credential and secret management.
- **dotenv** — Environment configuration.
- **JSON-based local storage** — Reminder metadata persistence.

## Architecture

VaultPing keeps credential storage separate from its application workflows.

```text
                 TELEGRAM USER
                       |
                       v
                VAULTPING BOT
                  (grammY)
                       |
          +------------+-------------+
          |            |             |
          v            v             v
     Credential     Reminder      Security
     Management     Service       Health
          |            |             |
          v            v             v
       1Claw       Local JSON     Health Score
       Vault        Storage       Calculation
          |
          v
     Secure Credential
        Management
```

The Telegram bot acts as the interaction layer.

The credential service communicates with 1Claw, while the reminder service maintains scheduling metadata locally. The health service evaluates available metadata and produces a security hygiene assessment.

Actual credential values are not required for health score calculations.

---

## Installation and Setup

### Requirements

- Node.js 24 or compatible Node.js runtime.
- npm.
- A Telegram bot created through [@BotFather](https://t.me/BotFather).
- 1Claw CLI installed and configured.
- A 1Claw vault for credential management.

### 1. Clone the repository

```bash
git clone https://github.com/Web3banji/vaultping.git
cd vaultping
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file using `.env.example` as your reference.

Required configuration includes:

```env
NODE_ENV=development
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_OWNER_ID=your_numeric_telegram_user_id
```

Never commit your real `.env` file or expose your Telegram bot token.

### 4. Configure 1Claw

Authenticate with the 1Claw CLI and configure the vault used by VaultPing.

The application uses the 1Claw integration to retrieve and manage credentials.

Production operation requires a functioning 1Claw account and available API access.

### 5. Start VaultPing

```bash
node src/index.js
```

Development fallback, when explicitly enabled and supported by the application configuration:

```bash
NODE_ENV=development ALLOW_LOCAL_FALLBACK=true node src/index.js
```

Local fallback is intended for development and testing. It must not silently replace production 1Claw integration.

---

## Testing

Run the automated test suite:

```bash
npm test
```

The latest reported development test run completed with:

- 121 tests passing.
- 0 tests failing.
- Coverage across configuration, bot commands, credential integration, reminders, health scoring, and notification reliability.

Automated tests use mocked or local test environments where appropriate. Passing tests do not by themselves establish successful live Telegram delivery or live 1Claw operations.

---

## Security Principles

VaultPing is built around a few important principles:

1. **Keep secrets protected:** Actual credential values belong in 1Claw, not ordinary application storage.
2. **Owner-only access:** Only the configured Telegram owner should access protected functions.
3. **No accidental exposure:** Credential values must not appear in ordinary bot responses, application logs, or error messages.
4. **Separate metadata from secrets:** Reminder records and health assessments use credential references and metadata rather than copying secret values.
5. **Explicit credential management:** Completing a reminder does not automatically rotate, revoke, or overwrite a credential.
6. **Safe production configuration:** Development fallbacks must not silently become production storage mechanisms.

---

## Current Development Status

VaultPing currently includes:

- Owner-only Telegram bot access.
- 1Claw credential management integration.
- Guided credential creation and deletion.
- Credential listing.
- Personal Security Health Score.
- Security dashboard.
- Credential rotation reminders.
- Automated reminder scheduling.
- Interactive reminder actions.
- Local reminder persistence.
- Automated tests.

Live production verification remains dependent on valid Telegram credentials and available 1Claw service access.

### Future Development

Planned areas of expansion include:

- Credential exposure monitoring.
- GitHub repository secret scanning.
- Credential dependency mapping.
- Security incident response workflows.
- Personal account recovery readiness.
- More advanced personal security intelligence.

These are future capabilities, not claims about currently implemented functionality.

---

## Project Vision

VaultPing aims to make personal security maintenance easier and more proactive.

It is not simply a place to keep API keys. It is an assistant that helps people understand the credentials they depend on, organise their security responsibilities, and take action before small maintenance issues become bigger problems.

**VaultPing — Know what you depend on. Protect what matters.**

---

## Links

- **Telegram:** [@Vaultping_bot](https://t.me/Vaultping_bot)
- **GitHub Repository:** [Web3banji/vaultping](https://github.com/Web3banji/vaultping)
- **1Claw:** [https://1claw.co](https://1claw.co)