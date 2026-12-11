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

  // Owner Telegram user ID (required for owner-only access)
  // Use TELEGRAM_OWNER_ID as the environment variable name
  ownerId: process.env.TELEGRAM_OWNER_ID ? parseInt(process.env.TELEGRAM_OWNER_ID, 10) : undefined,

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
      { command: 'dashboard', description: 'Show personal dashboard' },
      { command: 'status', description: 'Check vault connection status' },
      { command: 'secrets', description: 'List your credentials' },
      { command: 'add', description: 'Add a new credential' },
      { command: 'delete', description: 'Delete a credential' },
    ],
  },
};

export function validateConfig() {
  // Validate owner ID is a valid numeric ID if provided
  if (config.ownerId !== undefined && (isNaN(config.ownerId) || config.ownerId <= 0)) {
    throw new Error('TELEGRAM_OWNER_ID must be a valid positive numeric Telegram user ID');
  }

  // In production, token comes from 1Claw at runtime - don't require env var
  if (config.env === EnvMode.PRODUCTION) {
    // Owner ID is required in production
    if (!config.ownerId) {
      throw new Error(
        'TELEGRAM_OWNER_ID not configured. Set it in environment variables for production.'
      );
    }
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

export function getOwnerId() {
  return config.ownerId;
}