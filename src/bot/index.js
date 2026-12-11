// Main bot logic for VaultPing
// Handles Telegram commands and integrates with 1Claw for secrets

import { Bot } from 'grammy';
import { config, validateConfig, isProduction, getOwnerId } from '../config/index.js';
import { oneclaw } from '../services/oneclaw.js';
import { getRandomQuote } from '../services/quotes.js';

class VaultPingBot {
  constructor() {
    this.bot = null;
    this.token = null;
    this.ownerId = getOwnerId();
    
    // Conversation state
    this.conversationState = new Map();
  }

  /**
   * Check if the user is the authorized owner
   */
  isOwner(ctx) {
    if (!this.ownerId) {
      return false;
    }
    return ctx.from?.id === this.ownerId;
  }

  /**
   * Middleware to enforce owner-only access
   */
  ownerOnly() {
    return async (ctx, next) => {
      if (!this.isOwner(ctx)) {
        await ctx.reply(
          '🔒 This bot is private. Only the owner can use it.'
        );
        return;
      }
      await next();
    };
  }

  /**
   * Get conversation state for a user
   */
  getState(userId) {
    return this.conversationState.get(userId);
  }

  /**
   * Set conversation state for a user
   */
  setState(userId, state) {
    if (state === null) {
      this.conversationState.delete(userId);
    } else {
      this.conversationState.set(userId, state);
    }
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

    // Conversation handler - must be before command handlers
    this.bot.on('message:text', async (ctx, next) => {
      const handled = await this.handleConversation(ctx);
      if (!handled) {
        await next();
      }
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
        `/quote — Get a random motivational quote\n` +
        `/dashboard — Show personal dashboard\n` +
        `/status — Check vault connection status\n` +
        `/secrets — List your credentials\n` +
        `/add — Add a new credential\n` +
        `/delete — Delete a credential`
      );
    });

    // /help - Show available commands
    this.bot.command('help', async (ctx) => {
      await ctx.reply(
        `📋 *${config.bot.name} Commands*\n\n` +
        `/start — Welcome message\n` +
        `/help — Show this help message\n` +
        `/quote — Get a random motivational quote\n` +
        `/dashboard — Show personal dashboard\n` +
        `/status — Check vault connection status\n` +
        `/secrets — List your credentials\n` +
        `/add — Add a new credential\n` +
        `/delete — Delete a credential\n\n` +
        `_Powered by 1Claw for secure secret management_`,
        { parse_mode: 'Markdown' }
      );
    });

    // /quote - Return a random motivational quote
    this.bot.command('quote', async (ctx) => {
      const quote = getRandomQuote();
      await ctx.reply(`💬 *${quote}*`, { parse_mode: 'Markdown' });
    });

    // /dashboard - Personal dashboard (owner only)
    this.bot.command('dashboard', this.ownerOnly(), async (ctx) => {
      await this.showDashboard(ctx);
    });

    // /status - Vault status (owner only)
    this.bot.command('status', this.ownerOnly(), async (ctx) => {
      await this.showStatus(ctx);
    });

    // /secrets - List credentials (owner only)
    this.bot.command('secrets', this.ownerOnly(), async (ctx) => {
      await this.listSecrets(ctx);
    });

    // /add - Add credential (owner only)
    this.bot.command('add', this.ownerOnly(), async (ctx) => {
      await this.startAddCredential(ctx);
    });

    // /delete - Delete credential (owner only)
    this.bot.command('delete', this.ownerOnly(), async (ctx) => {
      await this.startDeleteCredential(ctx);
    });
  }

  async showDashboard(ctx) {
    try {
      const isAvailable = await oneclaw.isAvailable();
      let vaultStatus = '❌ Disconnected';
      let secretCount = 0;

      if (isAvailable) {
        vaultStatus = '✅ Connected';
        try {
          const secrets = await oneclaw.listSecrets();
          secretCount = secrets.length;
        } catch {
          secretCount = 0;
        }
      }

      await ctx.reply(
        `📊 *${config.bot.name} Dashboard*\n\n` +
        `Vault: ${vaultStatus}\n` +
        `Credentials: ${secretCount}\n\n` +
        `Quick actions:\n` +
        `/status — Detailed vault status\n` +
        `/secrets — View all credentials\n` +
        `/add — Add new credential\n` +
        `/delete — Remove credential`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      await ctx.reply(
        `📊 *${config.bot.name} Dashboard*\n\n` +
        `Vault: ❌ Error checking status\n` +
        `Credentials: Unknown\n\n` +
        `Try /status for more details.`,
        { parse_mode: 'Markdown' }
      );
    }
  }

  async showStatus(ctx) {
    try {
      const isAvailable = await oneclaw.isAvailable();

      if (!isAvailable) {
        await ctx.reply(
          `🔍 *Vault Status*\n\n` +
          `Status: ❌ Not authenticated\n\n` +
          `Run \`1claw login\` to authenticate.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      // Try to list secrets to verify full access
      try {
        const secrets = await oneclaw.listSecrets();
        await ctx.reply(
          `🔍 *Vault Status*\n\n` +
          `Status: ✅ Authenticated and accessible\n` +
          `Credentials stored: ${secrets.length}\n` +
          `Vault path: \`${config.oneclaw.vaultPath}\``,
          { parse_mode: 'Markdown' }
        );
      } catch (listError) {
        await ctx.reply(
          `🔍 *Vault Status*\n\n` +
          `Status: ⚠️ Authenticated but vault access failed\n` +
          `Error: ${listError.message}`,
          { parse_mode: 'Markdown' }
        );
      }
    } catch (error) {
      await ctx.reply(
        `🔍 *Vault Status*\n\n` +
        `Status: ❌ Unknown error\n` +
        `Error: ${error.message}`,
        { parse_mode: 'Markdown' }
      );
    }
  }

  async listSecrets(ctx) {
    try {
      const secrets = await oneclaw.listSecrets();

      if (secrets.length === 0) {
        await ctx.reply(
          `📦 *Your Credentials*\n\n` +
          `No credentials saved yet.\n\n` +
          `Use /add to add your first credential.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      let message = `📦 *Your Credentials* (${secrets.length})\n\n`;
      secrets.forEach((secret, index) => {
        const name = secret.path.split('/').pop() || secret.path;
        message += `${index + 1}. \`${name}\` (${secret.type})\n`;
        if (secret.created_at) {
          const date = new Date(secret.created_at).toLocaleDateString();
          message += `   Created: ${date}\n`;
        }
        message += '\n';
      });

      message += `Use /delete to remove a credential.`;

      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      await ctx.reply(
        `📦 *Your Credentials*\n\n` +
        `Unable to list credentials: ${error.message}`,
        { parse_mode: 'Markdown' }
      );
    }
  }

  async startAddCredential(ctx) {
    this.setState(ctx.from.id, { step: 'waiting_for_name' });
    
    await ctx.reply(
      `➕ *Add New Credential*\n\n` +
      `Please provide the credential name (e.g., "github-token", "aws-access-key"):`,
      { parse_mode: 'Markdown' }
    );
  }

  async startDeleteCredential(ctx) {
    try {
      const secrets = await oneclaw.listSecrets();

      if (secrets.length === 0) {
        await ctx.reply(
          `🗑️ *Delete Credential*\n\n` +
          `No credentials to delete.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      let message = `🗑️ *Delete Credential*\n\n`;
      message += `Select a credential to delete:\n\n`;
      secrets.forEach((secret, index) => {
        const name = secret.path.split('/').pop() || secret.path;
        message += `${index + 1}. \`${name}\`\n`;
      });
      message += `\nReply with the number of the credential to delete.`;

      this.setState(ctx.from.id, { step: 'waiting_for_delete_selection', secrets });
      
      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      await ctx.reply(
        `🗑️ *Delete Credential*\n\n` +
        `Error: ${error.message}`,
        { parse_mode: 'Markdown' }
      );
    }
  }

  /**
   * Handle conversation flows for multi-step commands
   */
  async handleConversation(ctx) {
    const state = this.getState(ctx.from.id);
    if (!state) {
      return false;
    }

    // Handle waiting for credential name
    if (state.step === 'waiting_for_name') {
      const name = ctx.message.text.trim();
      if (!name) {
        await ctx.reply('Name cannot be empty. Please try again:');
        return true;
      }
      
      // Validate name (alphanumeric, hyphens, underscores)
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
        await ctx.reply(
          'Invalid name. Use only letters, numbers, hyphens, and underscores.'
        );
        return true;
      }

      this.setState(ctx.from.id, { step: 'waiting_for_value', name });
      
      await ctx.reply(
        `➕ *Add Credential: ${name}*\n\n` +
        `Now enter the secret value (it will not be stored in chat history):`,
        { parse_mode: 'Markdown' }
      );
      return true;
    }

    // Handle waiting for credential value
    if (state.step === 'waiting_for_value') {
      const value = ctx.message.text.trim();
      if (!value) {
        await ctx.reply('Value cannot be empty. Please try again:');
        return true;
      }

      const name = state.name;
      this.setState(ctx.from.id, null);
      
      // Delete the user's message containing the secret value for security
      try {
        await ctx.api.deleteMessage(ctx.chat.id, ctx.message.message_id);
      } catch {
        // Ignore if deletion fails
      }
      
      await this.addCredential(ctx, name, value);
      return true;
    }

    // Handle waiting for delete selection
    if (state.step === 'waiting_for_delete_selection') {
      const selection = parseInt(ctx.message.text.trim(), 10);
      if (isNaN(selection) || selection < 1 || selection > state.secrets.length) {
        await ctx.reply('Invalid selection. Please enter a valid number:');
        return true;
      }

      const secret = state.secrets[selection - 1];
      this.setState(ctx.from.id, { step: 'waiting_for_delete_confirm', secret });
      
      const name = secret.path.split('/').pop() || secret.path;
      await ctx.reply(
        `⚠️ *Confirm Deletion*\n\n` +
        `Are you sure you want to delete \`${name}\`?\n\n` +
        `Reply with "yes" to confirm, or anything else to cancel.`,
        { parse_mode: 'Markdown' }
      );
      return true;
    }

    // Handle delete confirmation
    if (state.step === 'waiting_for_delete_confirm') {
      const confirmed = ctx.message.text.toLowerCase().trim() === 'yes';
      const secret = state.secret;
      this.setState(ctx.from.id, null);
      
      if (confirmed) {
        await this.deleteCredential(ctx, secret);
      } else {
        await ctx.reply('Deletion cancelled.');
      }
      return true;
    }

    return false;
  }

  async addCredential(ctx, name, value) {
    try {
      const path = `vaultping/${name}`;
      await oneclaw.setSecret(path, value);
      
      await ctx.reply(
        `✅ *Credential Added*\n\n` +
        `Name: \`${name}\`\n` +
        `Stored securely in 1Claw.`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      await ctx.reply(
        `❌ *Failed to Add Credential*\n\n` +
        `Error: ${error.message}`,
        { parse_mode: 'Markdown' }
      );
    }
  }

  async deleteCredential(ctx, secret) {
    try {
      await oneclaw.deleteSecret(secret.path);
      const name = secret.path.split('/').pop() || secret.path;
      
      await ctx.reply(
        `✅ *Credential Deleted*\n\n` +
        `\`${name}\` has been removed from the vault.`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      await ctx.reply(
        `❌ *Failed to Delete Credential*\n\n` +
        `Error: ${error.message}`,
        { parse_mode: 'Markdown' }
      );
    }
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