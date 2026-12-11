// Configuration management for VaultPing
// Uses 1Claw for production secrets, dotenv for local development

import { config as dotenvConfig } from 'dotenv';

// Load .env for local development only
dotenvConfig();

export const EnvMode = {
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
};

export const config = {
  // Current environment mode
  env: process.env.NODE_ENV || EnvMode.DEVELOPMENT,

  // Telegram bot token - fetched from 1Claw in production, .env in development
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || '',

  // Allow local fallback (must be explicitly enabled)
  allowLocalFallback: process.env.ALLOW_LOCAL_FALLBACK === 'true',

  // 1Claw configuration
  oneclaw: {
    vaultPath: 'vaultping/telegram-bot-token',
    apiUrl: process.env.ONECLAW_API_URL || undefined,
  },

  // Bot settings
  bot: {
    name: 'VaultPing',
    commands: [
      { command: 'start', description: 'Welcome message' },
      { command: 'help', description: 'Show available commands' },
      { command: 'quote', description: 'Get a random motivational quote' },
    ],
  },
};

export function validateConfig() {
  // In production, token comes from 1Claw at runtime - don't require env var
  if (config.env === EnvMode.PRODUCTION) {
    return true;
  }

  // In development, require token with explicit opt-in
  if (!config.telegramToken && !config.allowLocalFallback) {
    throw new Error(
      'TELEGRAM_BOT_TOKEN not configured. ' +
      'For production: store in 1Claw vault at ' + config.oneclaw.vaultPath + '. ' +
      'For local development: set ALLOW_LOCAL_FALLBACK=true and TELEGRAM_BOT_TOKEN in .env'
    );
  }
  return true;
}

export function isProduction() {
  return config.env === EnvMode.PRODUCTION;
}

export function isDevelopment() {
  return config.env === EnvMode.DEVELOPMENT;
}