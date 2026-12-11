// Main bot logic for VaultPing
// Handles Telegram commands and integrates with 1Claw for secrets

import { Bot } from 'grammy';
import { config, validateConfig, isProduction } from '../config/index.js';
import { oneclaw } from '../services/oneclaw.js';
import { getRandomQuote } from '../services/quotes.js';

class VaultPingBot {
  constructor() {
    this.bot = null;
    this.token = null;
  }

  async initialize() {
    // Validate configuration
    validateConfig();

    // Get token from 1Claw (production) or environment (development with explicit opt-in)
    this.token = await this.resolveToken();

    if (!this.token) {
      throw new Error('No Telegram bot token available. See configuration error above.');
    }

    this.bot = new Bot(this.token);
    this.setupCommands();
    this.setupMiddleware();

    return this.bot;
  }

  async resolveToken() {
    // In production, MUST use 1Claw
    if (isProduction()) {
      try {
        const token = await oneclaw.getSecret();
        console.log('✓ Telegram token loaded from 1Claw vault');
        return token;
      } catch (error) {
        throw new Error(
          `Production mode: Failed to retrieve token from 1Claw: ${error.message}. ` +
          `Ensure 1Claw is authenticated and secret exists at ${config.oneclaw.vaultPath}`
        );
      }
    }

    // Development mode: try 1Claw first, then allow explicit local fallback
    try {
      const token = await oneclaw.getSecret();
      console.log('✓ Telegram token loaded from 1Claw vault');
      return token;
    } catch (error) {
      if (config.allowLocalFallback && config.telegramToken) {
        console.log('⚠ Development mode: Using token from .env (ALLOW_LOCAL_FALLBACK=true)');
        return config.telegramToken;
      }
      
      throw new Error(
        `Failed to retrieve token from 1Claw: ${error.message}. ` +
        `For local development, set ALLOW_LOCAL_FALLBACK=true and TELEGRAM_BOT_TOKEN in .env. ` +
        `For production, ensure 1Claw is configured.`
      );
    }
  }

  setupMiddleware() {
    // Log incoming updates (without sensitive data)
    this.bot.use(async (ctx, next) => {
      const start = Date.now();
      await next();
      const ms = Date.now() - start;
      console.log(`${ctx.updateType} processed in ${ms}ms`);
    });

    // Error handling
    this.bot.catch((err) => {
      console.error('Bot error:', err.message);
    });
  }

  setupCommands() {
    // /start - Welcome message
    this.bot.command('start', async (ctx) => {
      const name = ctx.from?.first_name || 'there';
      await ctx.reply(
        `👋 Welcome to ${config.bot.name}, ${name}!\n\n` +
        `This bot demonstrates secure secret management with 1Claw.\n\n` +
        `Available commands:\n` +
        `/help — Show this help message\n` +
        `/quote — Get a random motivational quote`
      );
    });

    // /help - Show available commands
    this.bot.command('help', async (ctx) => {
      await ctx.reply(
        `📋 *${config.bot.name} Commands*\n\n` +
        `/start — Welcome message\n` +
        `/help — Show this help message\n` +
        `/quote — Get a random motivational quote\n\n` +
        `_Powered by 1Claw for secure secret management_`,
        { parse_mode: 'Markdown' }
      );
    });

    // /quote - Return a random motivational quote
    this.bot.command('quote', async (ctx) => {
      const quote = getRandomQuote();
      await ctx.reply(`💬 *${quote}*`, { parse_mode: 'Markdown' });
    });

    // Handle unknown commands
    this.bot.on('message:text', async (ctx) => {
      const text = ctx.message.text;
      if (text.startsWith('/')) {
        await ctx.reply(
          `Unknown command: ${text}\nUse /help to see available commands.`
        );
      }
    });
  }

  async start() {
    if (!this.bot) {
      await this.initialize();
    }

    console.log(`🚀 ${config.bot.name} is starting in ${config.env} mode...`);
    await this.bot.start();
    console.log(`✅ ${config.bot.name} is running!`);
  }

  async stop() {
    if (this.bot) {
      await this.bot.stop();
      console.log(`🛑 ${config.bot.name} stopped`);
    }
  }
}

export const vaultPingBot = new VaultPingBot();