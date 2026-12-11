// Main bot logic for VaultPing
// Handles Telegram commands and integrates with 1Claw for secrets

import { Bot } from 'grammy';
import { config, validateConfig, isProduction, getOwnerId } from '../config/index.js';
import { oneclaw } from '../services/oneclaw.js';
import { getRandomQuote } from '../services/quotes.js';
import { reminderService, DEFAULT_TIMEZONE, REPEAT_INTERVALS } from '../services/reminders.js';
import { healthService } from '../services/health.js';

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

    // Callback query handler for inline buttons
    this.bot.on('callback_query:data', async (ctx) => {
      await this.handleCallbackQuery(ctx);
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
        `/delete — Delete a credential\n` +
        `/remind — Create a rotation reminder\n` +
        `/reminders — List your reminders\n` +
        `/due — Show due and overdue reminders\n` +
        `/health — Show security health score`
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
        `/delete — Delete a credential\n` +
        `/remind — Create a rotation reminder\n` +
        `/reminders — List your reminders\n` +
        `/due — Show due and overdue reminders\n` +
        `/health — Show security health score\n\n` +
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

    // /remind - Create rotation reminder (owner only)
    this.bot.command('remind', this.ownerOnly(), async (ctx) => {
      await this.startCreateReminder(ctx);
    });

    // /reminders - List reminders (owner only)
    this.bot.command('reminders', this.ownerOnly(), async (ctx) => {
      await this.listReminders(ctx);
    });

    // /due - Show due and overdue reminders (owner only)
    this.bot.command('due', this.ownerOnly(), async (ctx) => {
      await this.showDueReminders(ctx);
    });

    // /health - Show security health score (owner only)
    this.bot.command('health', this.ownerOnly(), async (ctx) => {
      await this.showHealth(ctx);
    });

    // /cancel - Cancel current conversation
    this.bot.command('cancel', async (ctx) => {
      const state = this.getState(ctx.from.id);
      if (state) {
        this.setState(ctx.from.id, null);
        await ctx.reply('Conversation cancelled.');
      } else {
        await ctx.reply('No active conversation to cancel.');
      }
    });
  }

  async showDashboard(ctx) {
    try {
      const isAvailable = await oneclaw.isAvailable();
      let vaultStatus = '❌ Disconnected';
      let secretCount = 0;
      let activeReminders = 0;

      if (isAvailable) {
        vaultStatus = '✅ Connected';
        try {
          const secrets = await oneclaw.listSecrets();
          secretCount = secrets.length;
        } catch {
          secretCount = 0;
        }
      }

      try {
        const reminders = await reminderService.getReminders(ctx.from.id, 'active');
        activeReminders = reminders.length;
      } catch {
        activeReminders = 0;
      }

      // Get health summary
      let healthSummary = '';
      try {
        const health = await healthService.getHealthSummary(ctx.from.id);
        healthSummary = healthService.formatHealthSummary(health);
      } catch {
        healthSummary = '🔍 Health: Unable to calculate';
      }

      await ctx.reply(
        `📊 *${config.bot.name} Dashboard*\n\n` +
        `Vault: ${vaultStatus}\n` +
        `Credentials: ${secretCount}\n` +
        `Active Reminders: ${activeReminders}\n\n` +
        `${healthSummary}\n\n` +
        `Quick actions:\n` +
        `/status — Detailed vault status\n` +
        `/secrets — View all credentials\n` +
        `/add — Add new credential\n` +
        `/delete — Remove credential\n` +
        `/remind — Create rotation reminder\n` +
        `/reminders — View reminders\n` +
        `/due — Check due reminders\n` +
        `/health — Full health report`,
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
   * Handle callback queries from inline buttons
   */
  async handleCallbackQuery(ctx) {
    const data = ctx.callbackQuery.data;
    const userId = ctx.from.id;

    // Verify ownership
    if (!this.isOwner(ctx)) {
      await ctx.answerCallbackQuery('Unauthorized');
      return;
    }

    try {
      if (data.startsWith('reminder_complete:')) {
        const reminderId = data.split(':')[1];
        await this.handleReminderComplete(ctx, userId, reminderId);
      } else if (data.startsWith('reminder_snooze:')) {
        const reminderId = data.split(':')[1];
        await this.handleReminderSnooze(ctx, userId, reminderId);
      } else if (data.startsWith('reminder_cancel:')) {
        const reminderId = data.split(':')[1];
        await this.handleReminderCancel(ctx, userId, reminderId);
      } else if (data.startsWith('reminder_delete:')) {
        const reminderId = data.split(':')[1];
        await this.handleReminderDelete(ctx, userId, reminderId);
      } else if (data.startsWith('reminder_view:')) {
        const reminderId = data.split(':')[1];
        await this.handleReminderView(ctx, userId, reminderId);
      }

      await ctx.answerCallbackQuery();
    } catch (error) {
      console.error('Callback query error:', error.message);
      await ctx.answerCallbackQuery('Error processing request');
    }
  }

  async handleReminderComplete(ctx, userId, reminderId) {
    const result = await reminderService.completeReminder(userId, reminderId);
    
    if (result.success) {
      const reminder = result.reminder;
      let message = `✅ *Rotation Completed*\n\n`;
      message += `Credential: \`${reminder.credentialName}\`\n`;
      message += `Marked as rotated on ${new Date().toLocaleDateString()}\n`;
      
      if (reminder.repeatInterval) {
        const nextDue = reminderStorage.findReminder(userId, reminderId);
        if (nextDue && nextDue.dueDate !== reminder.dueDate) {
          message += `\nNext rotation due: ${new Date(nextDue.dueDate).toLocaleDateString()}`;
        }
      }
      
      await ctx.editMessageText(message, { parse_mode: 'Markdown' });
    } else {
      await ctx.editMessageText(`❌ Failed: ${result.error}`);
    }
  }

  async handleReminderSnooze(ctx, userId, reminderId) {
    const result = await reminderService.snoozeReminder(userId, reminderId, 1);
    
    if (result.success) {
      const reminder = result.reminder;
      const snoozedUntil = new Date(reminder.snoozedUntil).toLocaleDateString();
      await ctx.editMessageText(
        `⏰ *Reminder Snoozed*\n\n` +
        `Credential: \`${reminder.credentialName}\`\n` +
        `Will remind again on ${snoozedUntil}`,
        { parse_mode: 'Markdown' }
      );
    } else {
      await ctx.editMessageText(`❌ Failed: ${result.error}`);
    }
  }

  async handleReminderCancel(ctx, userId, reminderId) {
    const result = await reminderService.cancelReminder(userId, reminderId);
    
    if (result.success) {
      await ctx.editMessageText('❌ Reminder cancelled.');
    } else {
      await ctx.editMessageText(`❌ Failed: ${result.error}`);
    }
  }

  async handleReminderDelete(ctx, userId, reminderId) {
    const success = await reminderService.deleteReminder(userId, reminderId);
    
    if (success) {
      await ctx.editMessageText('🗑️ Reminder deleted.');
    } else {
      await ctx.editMessageText('❌ Reminder not found.');
    }
  }

  async handleReminderView(ctx, userId, reminderId) {
    const reminder = await reminderService.getReminder(userId, reminderId);
    
    if (!reminder) {
      await ctx.editMessageText('Reminder not found.');
      return;
    }

    const formatted = reminderService.formatReminder(reminder);
    
    let message = `📋 *Reminder Details*\n\n`;
    message += `Credential: \`${reminder.credentialName}\`\n`;
    message += `Status: ${formatted.icon} ${formatted.status}\n`;
    message += `Due Date: ${formatted.dueDate}\n`;
    message += `Repeat: ${formatted.repeat}\n`;
    
    if (reminder.description) {
      message += `Description: ${reminder.description}\n`;
    }
    
    if (reminder.completedAt) {
      message += `Completed: ${new Date(reminder.completedAt).toLocaleDateString()}\n`;
    }

    const keyboard = {
      inline_keyboard: [
        [
          { text: '✅ Mark Rotated', callback_data: `reminder_complete:${reminder.id}` },
          { text: '⏰ Snooze 1 Day', callback_data: `reminder_snooze:${reminder.id}` }
        ],
        [
          { text: '❌ Cancel', callback_data: `reminder_cancel:${reminder.id}` },
          { text: '🗑️ Delete', callback_data: `reminder_delete:${reminder.id}` }
        ]
      ]
    };

    await ctx.editMessageText(message, { parse_mode: 'Markdown', reply_markup: keyboard });
  }

  /**
   * Handle conversation flows for multi-step commands
   */
  async handleConversation(ctx) {
    const state = this.getState(ctx.from.id);
    if (!state) {
      return false;
    }

    // Handle /cancel command during conversation
    if (ctx.message.text === '/cancel') {
      this.setState(ctx.from.id, null);
      await ctx.reply('Conversation cancelled.');
      return true;
    }

    // Handle waiting for credential name (add credential)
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

    // ===== REMINDER CONVERSATION FLOWS =====

    // Handle waiting for credential name (create reminder)
    if (state.step === 'remind_waiting_credential') {
      const credentialName = ctx.message.text.trim();
      if (!credentialName) {
        await ctx.reply('Credential name cannot be empty. Please try again:');
        return true;
      }

      // Verify credential exists in vault
      try {
        const secrets = await oneclaw.listSecrets();
        const exists = secrets.some(s => 
          s.path.split('/').pop() === credentialName || s.path === `vaultping/${credentialName}`
        );
        
        if (!exists) {
          await ctx.reply(
            `⚠️ Credential "${credentialName}" not found in vault.\n` +
            `Please check the name or use /secrets to see available credentials.`
          );
          return true;
        }
      } catch {
        // If we can't verify, continue anyway
      }

      this.setState(ctx.from.id, { 
        step: 'remind_waiting_date', 
        credentialName 
      });
      
      await ctx.reply(
        `⏰ *Create Reminder for: ${credentialName}*\n\n` +
        `Enter the rotation due date. Supported formats:\n` +
        `• YYYY-MM-DD (e.g., 2026-12-20)\n` +
        `• DD Month YYYY (e.g., 20 December 2026)\n` +
        `• In N days/weeks/months (e.g., "in 30 days", "in 3 months")\n\n` +
        `Example: 2026-12-20`,
        { parse_mode: 'Markdown' }
      );
      return true;
    }

    // Handle waiting for due date
    if (state.step === 'remind_waiting_date') {
      const dateInput = ctx.message.text.trim();
      const parsedDate = reminderService.parseDate(dateInput);
      
      if (!parsedDate) {
        await ctx.reply(
          `❌ Invalid date format. Please try again.\n` +
          `Supported: YYYY-MM-DD, "20 December 2026", "in 30 days"`
        );
        return true;
      }

      const validation = reminderService.validateDate(parsedDate);
      if (!validation.valid) {
        await ctx.reply(`❌ ${validation.error}. Please try again.`);
        return true;
      }

      this.setState(ctx.from.id, { 
        step: 'remind_waiting_repeat', 
        credentialName: state.credentialName,
        dueDate: parsedDate
      });
      
      await ctx.reply(
        `📅 *Due Date Set: ${parsedDate.toLocaleDateString()}*\n\n` +
        `Repeat interval? (optional)\n` +
        `Options:\n` +
        `• daily\n` +
        `• weekly\n` +
        `• monthly\n` +
        `• quarterly (every 3 months)\n` +
        `• yearly\n` +
        `• custom N (e.g., "custom 45" for 45 days)\n` +
        `• none (one-time reminder)\n\n` +
        `Reply with option or "none":`,
        { parse_mode: 'Markdown' }
      );
      return true;
    }

    // Handle waiting for repeat interval
    if (state.step === 'remind_waiting_repeat') {
      const input = ctx.message.text.trim().toLowerCase();
      let repeatInterval = null;
      let customDays = null;

      if (input === 'none' || input === 'no' || input === '') {
        repeatInterval = null;
      } else if (Object.values(REPEAT_INTERVALS).includes(input)) {
        repeatInterval = input;
      } else if (input.startsWith('custom')) {
        const match = input.match(/custom\s+(\d+)/);
        if (match) {
          customDays = parseInt(match[1], 10);
          repeatInterval = REPEAT_INTERVALS.CUSTOM;
        } else {
          await ctx.reply('Invalid custom format. Use "custom N" (e.g., "custom 45").');
          return true;
        }
      } else {
        await ctx.reply(
          `Invalid option. Choose from: daily, weekly, monthly, quarterly, yearly, custom N, or none.`
        );
        return true;
      }

      this.setState(ctx.from.id, { 
        step: 'remind_waiting_description', 
        credentialName: state.credentialName,
        dueDate: state.dueDate,
        repeatInterval,
        customDays
      });
      
      await ctx.reply(
        `🔄 *Repeat: ${repeatInterval ? (customDays ? `Every ${customDays} days` : repeatInterval) : 'None (one-time)'}*\n\n` +
        `Optional description/note for this reminder:\n` +
        `(Reply with text or "none" to skip)`,
        { parse_mode: 'Markdown' }
      );
      return true;
    }

    // Handle waiting for description
    if (state.step === 'remind_waiting_description') {
      const description = ctx.message.text.trim().toLowerCase() === 'none' ? '' : ctx.message.text.trim();
      
      // Create the reminder
      try {
        const reminder = await reminderService.createReminder(ctx.from.id, {
          credentialName: state.credentialName,
          dueDate: state.dueDate,
          repeatInterval: state.repeatInterval,
          customDays: state.customDays,
          description
        });
        
        this.setState(ctx.from.id, null);
        
        const formatted = reminderService.formatReminder(reminder);
        
        await ctx.reply(
          `✅ *Rotation Reminder Created*\n\n` +
          `Credential: \`${reminder.credentialName}\`\n` +
          `Due date: ${formatted.dueDate}\n` +
          `Repeat: ${formatted.repeat}\n` +
          `${description ? `Note: ${description}\n` : ''}` +
          `\nYou will receive a Telegram reminder when it is due.`,
          { parse_mode: 'Markdown' }
        );
      } catch (error) {
        this.setState(ctx.from.id, null);
        await ctx.reply(`❌ Failed to create reminder: ${error.message}`);
      }
      return true;
    }

    return false;
  }

  async startCreateReminder(ctx) {
    // First, show available credentials
    try {
      const secrets = await oneclaw.listSecrets();
      
      if (secrets.length === 0) {
        await ctx.reply(
          `⏰ *Create Rotation Reminder*\n\n` +
          `No credentials in vault yet. Add a credential first with /add.`
        );
        return;
      }

      let message = `⏰ *Create Rotation Reminder*\n\n`;
      message += `Available credentials:\n\n`;
      secrets.forEach((secret, index) => {
        const name = secret.path.split('/').pop() || secret.path;
        message += `${index + 1}. \`${name}\`\n`;
      });
      message += `\nEnter the credential name to create a reminder for:`;

      this.setState(ctx.from.id, { step: 'remind_waiting_credential' });
      
      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      await ctx.reply(`❌ Error: ${error.message}`);
    }
  }

  async listReminders(ctx) {
    try {
      const reminders = await reminderService.getReminders(ctx.from.id);
      
      if (reminders.length === 0) {
        await ctx.reply(
          `📋 *Your Reminders*\n\n` +
          `No reminders set up yet.\n\n` +
          `Use /remind to create your first rotation reminder.`
        );
        return;
      }

      let message = `📋 *Your Reminders* (${reminders.length})\n\n`;
      
      // Sort by due date
      reminders.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
      
      reminders.forEach((reminder, index) => {
        const formatted = reminderService.formatReminder(reminder);
        message += `${index + 1}. ${formatted.icon} \`${reminder.credentialName}\`\n`;
        message += `   Due: ${formatted.dueDate} (${formatted.status})\n`;
        message += `   Repeat: ${formatted.repeat}\n`;
        if (reminder.description) {
          message += `   Note: ${reminder.description}\n`;
        }
        message += '\n';
      });

      message += `Use /due to see overdue reminders.\n` +
        `Tap a reminder in /reminders to manage it.`;

      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      await ctx.reply(`❌ Error: ${error.message}`);
    }
  }

  async showDueReminders(ctx) {
    try {
      const dueReminders = await reminderService.getDueReminders(ctx.from.id);
      const activeReminders = await reminderService.getReminders(ctx.from.id, 'active');
      
      // Also show upcoming (within 7 days)
      const now = new Date();
      const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      
      const upcoming = activeReminders.filter(r => {
        if (r.status !== 'active') return false;
        const dueDate = new Date(r.dueDate);
        return dueDate > now && dueDate <= weekLater;
      });

      let message = `📅 *Due & Upcoming Reminders*\n\n`;

      if (dueReminders.length > 0) {
        message += `🔴 *Overdue / Due Today:*\n`;
        dueReminders.forEach((reminder, index) => {
          const formatted = reminderService.formatReminder(reminder);
          message += `${index + 1}. \`${reminder.credentialName}\` — ${formatted.status}\n`;
        });
        message += '\n';
      } else {
        message += `🔴 *Overdue / Due Today:* None\n\n`;
      }

      if (upcoming.length > 0) {
        message += `🟡 *Due This Week:*\n`;
        upcoming.forEach((reminder, index) => {
          const formatted = reminderService.formatReminder(reminder);
          message += `${index + 1}. \`${reminder.credentialName}\` — ${formatted.status}\n`;
        });
        message += '\n';
      } else {
        message += `🟡 *Due This Week:* None\n\n`;
      }

      if (dueReminders.length === 0 && upcoming.length === 0) {
        message += `All caught up! ✅\n\n`;
      }

      message += `Use /reminders to see all reminders.`;

      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      await ctx.reply(`❌ Error: ${error.message}`);
    }
  }

  async showHealth(ctx) {
    try {
      const health = await healthService.calculateHealthScore(ctx.from.id);
      const message = healthService.formatHealthScore(health);
      await ctx.reply(message, { parse_mode: 'Markdown' });
    } catch (error) {
      await ctx.reply(`❌ Error calculating health score: ${error.message}`);
    }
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
    
    // Initialize reminder storage
    const { reminderStorage } = await import('../services/reminderStorage.js');
    await reminderStorage.initialize();
    
    // Start reminder scheduler
    reminderService.startScheduler(this.bot);
    
    await this.bot.start();
    console.log(`✅ ${config.bot.name} is running!`);
  }

  async stop() {
    if (this.bot) {
      reminderService.stopScheduler();
      await this.bot.stop();
      console.log(`🛑 ${config.bot.name} stopped`);
    }
  }
}

export const vaultPingBot = new VaultPingBot();