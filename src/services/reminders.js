// Reminder service
// Business logic for rotation reminders including parsing, validation, and scheduling

import { reminderStorage } from './reminderStorage.js';

// Default timezone
export const DEFAULT_TIMEZONE = 'Africa/Lagos';

// Supported repeat intervals
export const REPEAT_INTERVALS = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  QUARTERLY: 'quarterly',
  YEARLY: 'yearly',
  CUSTOM: 'custom',
};

export class ReminderService {
  constructor() {
    this.checkInterval = 60 * 1000; // Check every minute
    this.schedulerTimer = null;
    this.running = false;
  }

  /**
   * Parse various date formats into a Date object
   * Supports: YYYY-MM-DD, "DD Month YYYY", "in N days", "in N weeks", "in N months"
   */
  parseDate(input, timezone = DEFAULT_TIMEZONE) {
    const trimmed = input.trim();
    
    // Try ISO format: YYYY-MM-DD
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      const date = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day), 9, 0, 0));
      if (!isNaN(date.getTime())) {
        return date;
      }
    }
    
    // Try "DD Month YYYY" format
    const monthNames = [
      'january', 'february', 'march', 'april', 'may', 'june',
      'july', 'august', 'september', 'october', 'november', 'december'
    ];
    const monthMatch = trimmed.match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/);
    if (monthMatch) {
      const [, day, monthStr, year] = monthMatch;
      const monthIndex = monthNames.findIndex(m => m.startsWith(monthStr.toLowerCase()));
      if (monthIndex !== -1) {
        const date = new Date(Date.UTC(parseInt(year), monthIndex, parseInt(day), 9, 0, 0));
        if (!isNaN(date.getTime())) {
          return date;
        }
      }
    }
    
    // Try "in N days/weeks/months" format
    const relativeMatch = trimmed.match(/^in\s+(\d+)\s+(day|week|month|year)s?$/i);
    if (relativeMatch) {
      const [, amount, unit] = relativeMatch;
      const num = parseInt(amount);
      const now = new Date();
      const date = new Date(now);
      
      switch (unit.toLowerCase()) {
        case 'day':
          date.setDate(date.getDate() + num);
          break;
        case 'week':
          date.setDate(date.getDate() + num * 7);
          break;
        case 'month':
          date.setMonth(date.getMonth() + num);
          break;
        case 'year':
          date.setFullYear(date.getFullYear() + num);
          break;
      }
      
      // Set to 9 AM in the target timezone
      date.setHours(9, 0, 0, 0);
      return date;
    }
    
    return null;
  }

  /**
   * Validate a due date
   */
  validateDate(date, allowPast = false) {
    if (!date || isNaN(date.getTime())) {
      return { valid: false, error: 'Invalid date format' };
    }
    
    const now = new Date();
    if (!allowPast && date < now) {
      return { valid: false, error: 'Date cannot be in the past' };
    }
    
    // Limit to reasonable future (10 years)
    const maxFuture = new Date();
    maxFuture.setFullYear(maxFuture.getFullYear() + 10);
    if (date > maxFuture) {
      return { valid: false, error: 'Date too far in the future (max 10 years)' };
    }
    
    return { valid: true };
  }

  /**
   * Calculate next due date based on repeat interval
   */
  calculateNextDueDate(currentDueDate, repeatInterval, customDays = null) {
    const nextDate = new Date(currentDueDate);
    
    switch (repeatInterval) {
      case REPEAT_INTERVALS.DAILY:
        nextDate.setDate(nextDate.getDate() + 1);
        break;
      case REPEAT_INTERVALS.WEEKLY:
        nextDate.setDate(nextDate.getDate() + 7);
        break;
      case REPEAT_INTERVALS.MONTHLY:
        nextDate.setMonth(nextDate.getMonth() + 1);
        break;
      case REPEAT_INTERVALS.QUARTERLY:
        nextDate.setMonth(nextDate.getMonth() + 3);
        break;
      case REPEAT_INTERVALS.YEARLY:
        nextDate.setFullYear(nextDate.getFullYear() + 1);
        break;
      case REPEAT_INTERVALS.CUSTOM:
        if (customDays && customDays > 0) {
          nextDate.setDate(nextDate.getDate() + customDays);
        }
        break;
      default:
        return null; // No repeat
    }
    
    return nextDate;
  }

  /**
   * Create a new reminder
   */
  async createReminder(userId, data) {
    await reminderStorage.initialize();
    
    const reminder = {
      id: crypto.randomUUID(),
      userId,
      credentialName: data.credentialName,
      dueDate: data.dueDate.toISOString(),
      repeatInterval: data.repeatInterval || null,
      customDays: data.customDays || null,
      description: data.description || '',
      status: 'active', // active, completed, cancelled, snoozed
      createdAt: new Date().toISOString(),
      completedAt: null,
      lastNotifiedAt: null,
      snoozedUntil: null,
    };
    
    reminderStorage.addReminder(userId, reminder);
    await reminderStorage.save();
    
    return reminder;
  }

  /**
   * Get all reminders for a user
   */
  async getReminders(userId, status = null) {
    await reminderStorage.initialize();
    let reminders = reminderStorage.getUserReminders(userId);
    
    if (status) {
      reminders = reminders.filter(r => r.status === status);
    }
    
    return reminders;
  }

  /**
   * Get a specific reminder
   */
  async getReminder(userId, reminderId) {
    await reminderStorage.initialize();
    return reminderStorage.findReminder(userId, reminderId);
  }

  /**
   * Update a reminder
   */
  async updateReminder(userId, reminderId, updates) {
    await reminderStorage.initialize();
    const success = reminderStorage.updateReminder(userId, reminderId, updates);
    if (success) {
      await reminderStorage.save();
    }
    return success;
  }

  /**
   * Delete a reminder
   */
  async deleteReminder(userId, reminderId) {
    await reminderStorage.initialize();
    const success = reminderStorage.removeReminder(userId, reminderId);
    if (success) {
      await reminderStorage.save();
    }
    return success;
  }

  /**
   * Mark reminder as completed and create next cycle if repeating
   */
  async completeReminder(userId, reminderId) {
    await reminderStorage.initialize();
    const reminder = reminderStorage.findReminder(userId, reminderId);
    
    if (!reminder) {
      return { success: false, error: 'Reminder not found' };
    }
    
    const completedAt = new Date().toISOString();
    reminder.status = 'completed';
    reminder.completedAt = completedAt;
    
    // If repeating, create next cycle
    if (reminder.repeatInterval) {
      const currentDue = new Date(reminder.dueDate);
      const nextDue = this.calculateNextDueDate(
        currentDue,
        reminder.repeatInterval,
        reminder.customDays
      );
      
      if (nextDue) {
        const nextReminder = {
          id: crypto.randomUUID(),
          userId,
          credentialName: reminder.credentialName,
          dueDate: nextDue.toISOString(),
          repeatInterval: reminder.repeatInterval,
          customDays: reminder.customDays,
          description: reminder.description,
          status: 'active',
          createdAt: new Date().toISOString(),
          completedAt: null,
          lastNotifiedAt: null,
          snoozedUntil: null,
        };
        
        reminderStorage.addReminder(userId, nextReminder);
      }
    }
    
    await reminderStorage.save();
    return { success: true, reminder };
  }

  /**
   * Snooze a reminder (postpone notification)
   */
  async snoozeReminder(userId, reminderId, days = 1) {
    await reminderStorage.initialize();
    const reminder = reminderStorage.findReminder(userId, reminderId);
    
    if (!reminder) {
      return { success: false, error: 'Reminder not found' };
    }
    
    const snoozedUntil = new Date();
    snoozedUntil.setDate(snoozedUntil.getDate() + days);
    snoozedUntil.setHours(9, 0, 0, 0);
    
    reminder.status = 'snoozed';
    reminder.snoozedUntil = snoozedUntil.toISOString();
    
    await reminderStorage.save();
    return { success: true, reminder };
  }

  /**
   * Cancel a reminder
   */
  async cancelReminder(userId, reminderId) {
    await reminderStorage.initialize();
    const reminder = reminderStorage.findReminder(userId, reminderId);
    
    if (!reminder) {
      return { success: false, error: 'Reminder not found' };
    }
    
    reminder.status = 'cancelled';
    await reminderStorage.save();
    return { success: true };
  }

  /**
   * Get due and overdue reminders
   */
  async getDueReminders(userId) {
    await reminderStorage.initialize();
    const now = new Date();
    const reminders = reminderStorage.getUserReminders(userId);
    
    return reminders.filter(r => {
      if (r.status !== 'active') return false;
      if (r.snoozedUntil && new Date(r.snoozedUntil) > now) return false;
      return new Date(r.dueDate) <= now;
    });
  }

  /**
   * Get all reminders that need notification (due or overdue)
   */
  async getAllDueReminders() {
    await reminderStorage.initialize();
    const now = new Date();
    const allDue = [];
    
    for (const [userId, userReminders] of reminderStorage.reminders) {
      for (const reminder of userReminders) {
        if (reminder.status !== 'active') continue;
        if (reminder.snoozedUntil && new Date(reminder.snoozedUntil) > now) continue;
        
        const dueDate = new Date(reminder.dueDate);
        if (dueDate <= now) {
          allDue.push({ userId, reminder });
        }
      }
    }
    
    return allDue;
  }

  /**
   * Mark reminder as notified
   */
  async markNotified(userId, reminderId) {
    await reminderStorage.initialize();
    const reminder = reminderStorage.findReminder(userId, reminderId);
    
    if (reminder) {
      reminder.lastNotifiedAt = new Date().toISOString();
      await reminderStorage.save();
    }
  }

  /**
   * Start the notification scheduler
   */
  startScheduler(bot, intervalMs = 60000) {
    if (this.running) {
      return;
    }
    
    this.checkInterval = intervalMs;
    this.running = true;
    
    const check = async () => {
      if (!this.running) return;
      
      try {
        const dueReminders = await this.getAllDueReminders();
        
        for (const { userId, reminder } of dueReminders) {
          // Check if already notified for this cycle
          const lastNotified = reminder.lastNotifiedAt ? new Date(reminder.lastNotifiedAt) : null;
          const dueDate = new Date(reminder.dueDate);
          
          // Only notify if not already notified for this due date
          if (!lastNotified || lastNotified < dueDate) {
            const sent = await this.sendNotification(bot, userId, reminder);
            if (sent) {
              await this.markNotified(userId, reminder.id);
            }
          }
        }
      } catch (error) {
        console.error('Scheduler error:', error.message);
      }
    };
    
    // Initial check
    check();
    
    // Periodic checks
    this.schedulerTimer = setInterval(check, this.checkInterval);
  }

  /**
   * Stop the notification scheduler
   */
  stopScheduler() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.running = false;
  }

  /**
   * Send notification to user
   */
  async sendNotification(bot, userId, reminder) {
    try {
      const dueDate = new Date(reminder.dueDate);
      const now = new Date();
      const isOverdue = dueDate < now;
      const daysOverdue = Math.floor((now - dueDate) / (1000 * 60 * 60 * 24));
      
      let statusText = isOverdue 
        ? `Overdue by ${daysOverdue} day${daysOverdue !== 1 ? 's' : ''}`
        : 'Due today';
      
      const message = 
        `⏰ *Rotation Reminder*\n\n` +
        `Credential: \`${reminder.credentialName}\`\n` +
        `Status: ${statusText}\n` +
        `Due date: ${dueDate.toLocaleDateString()}\n` +
        `${reminder.repeatInterval ? `Repeat: Every ${reminder.repeatInterval}` : ''}\n` +
        `${reminder.description ? `Note: ${reminder.description}` : ''}\n\n` +
        `Have you rotated this credential?`;
      
      // Create inline keyboard
      const keyboard = {
        inline_keyboard: [
          [
            { text: '✅ Mark as rotated', callback_data: `reminder_complete:${reminder.id}` },
            { text: '⏰ Remind me later', callback_data: `reminder_snooze:${reminder.id}` }
          ],
          [
            { text: '❌ Cancel reminder', callback_data: `reminder_cancel:${reminder.id}` }
          ]
        ]
      };
      
      await bot.api.sendMessage(userId, message, {
        parse_mode: 'Markdown',
        reply_markup: keyboard
      });
      
      return true;
    } catch (error) {
      console.error(`Failed to send notification to ${userId}:`, error.message);
      return false;
    }
  }

  /**
   * Format reminder for display
   */
  formatReminder(reminder) {
    const dueDate = new Date(reminder.dueDate);
    const now = new Date();
    const diffMs = dueDate - now;
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    
    let statusIcon = '🔵';
    let statusText = 'Active';
    
    switch (reminder.status) {
      case 'completed':
        statusIcon = '✅';
        statusText = 'Completed';
        break;
      case 'cancelled':
        statusIcon = '❌';
        statusText = 'Cancelled';
        break;
      case 'snoozed':
        statusIcon = '⏸️';
        statusText = `Snoozed until ${new Date(reminder.snoozedUntil).toLocaleDateString()}`;
        break;
      case 'active':
        if (diffDays < 0) {
          statusIcon = '🔴';
          statusText = `Overdue by ${Math.abs(diffDays)} day${Math.abs(diffDays) !== 1 ? 's' : ''}`;
        } else if (diffDays === 0) {
          statusIcon = '🟡';
          statusText = 'Due today';
        } else if (diffDays <= 7) {
          statusIcon = '🟠';
          statusText = `Due in ${diffDays} day${diffDays !== 1 ? 's' : ''}`;
        } else {
          statusIcon = '🟢';
          statusText = `Due in ${diffDays} days`;
        }
        break;
    }
    
    return {
      icon: statusIcon,
      status: statusText,
      dueDate: dueDate.toLocaleDateString(),
      daysRemaining: diffDays,
      repeat: reminder.repeatInterval ? `Every ${reminder.repeatInterval}` : 'No repeat',
    };
  }
}

export const reminderService = new ReminderService();