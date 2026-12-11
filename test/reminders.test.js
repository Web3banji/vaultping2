// Tests for reminder service

import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { existsSync, rmSync } from 'node:fs';

describe('reminder service', () => {
  let reminderService;
  let reminderStorage;
  const TEST_STORAGE_FILE = join(homedir(), '.vaultping', 'reminders.json');
  const TEST_STORAGE_DIR = join(homedir(), '.vaultping');

  // Setup test environment
  before(async () => {
    // Set env for tests
    process.env.NODE_ENV = 'development';
    process.env.ALLOW_LOCAL_FALLBACK = 'true';
    process.env.TELEGRAM_BOT_TOKEN = 'test-token';
    process.env.TELEGRAM_OWNER_ID = '123456789';
    
    // Clean up any existing test storage
    if (existsSync(TEST_STORAGE_FILE)) {
      rmSync(TEST_STORAGE_FILE);
    }
    
    const { reminderService: rs } = await import('../src/services/reminders.js');
    const { reminderStorage: rst } = await import('../src/services/reminderStorage.js');
    reminderService = rs;
    reminderStorage = rst;
    
    // Initialize fresh storage for tests
    await reminderStorage.initialize();
  });

  after(async () => {
    // Clean up test storage
    if (existsSync(TEST_STORAGE_FILE)) {
      rmSync(TEST_STORAGE_FILE);
    }
  });

  beforeEach(async () => {
    // Clear all reminders before each test
    await reminderStorage.initialize();
    reminderStorage.reminders.clear();
    await reminderStorage.save();
  });

  describe('date parsing', () => {
    it('should parse ISO format YYYY-MM-DD', () => {
      const date = reminderService.parseDate('2026-12-20');
      assert.ok(date instanceof Date);
      assert.strictEqual(date.getUTCFullYear(), 2026);
      assert.strictEqual(date.getUTCMonth(), 11); // 0-indexed
      assert.strictEqual(date.getUTCDate(), 20);
      assert.strictEqual(date.getUTCHours(), 9); // 9 AM UTC
    });

    it('should parse DD Month YYYY format', () => {
      const date = reminderService.parseDate('20 December 2026');
      assert.ok(date instanceof Date);
      assert.strictEqual(date.getUTCFullYear(), 2026);
      assert.strictEqual(date.getUTCMonth(), 11);
      assert.strictEqual(date.getUTCDate(), 20);
    });

    it('should parse "in N days" format', () => {
      const before = new Date();
      const date = reminderService.parseDate('in 30 days');
      const after = new Date();
      
      assert.ok(date instanceof Date);
      assert.ok(date >= before);
      assert.ok(date <= new Date(after.getTime() + 31 * 24 * 60 * 60 * 1000));
    });

    it('should parse "in N weeks" format', () => {
      const date = reminderService.parseDate('in 2 weeks');
      assert.ok(date instanceof Date);
      const diffDays = Math.round((date.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      assert.ok(diffDays >= 13 && diffDays <= 15);
    });

    it('should parse "in N months" format', () => {
      const date = reminderService.parseDate('in 3 months');
      assert.ok(date instanceof Date);
    });

    it('should return null for invalid format', () => {
      const date = reminderService.parseDate('invalid-date');
      assert.strictEqual(date, null);
    });

    it('should return null for empty string', () => {
      const date = reminderService.parseDate('');
      assert.strictEqual(date, null);
    });
  });

  describe('date validation', () => {
    it('should reject invalid dates', () => {
      const result = reminderService.validateDate(new Date('invalid'));
      assert.strictEqual(result.valid, false);
      assert.ok(result.error.includes('Invalid date'));
    });

    it('should reject past dates by default', () => {
      const pastDate = new Date(Date.now() - 86400000); // 1 day ago
      const result = reminderService.validateDate(pastDate);
      assert.strictEqual(result.valid, false);
      assert.ok(result.error.includes('past'));
    });

    it('should allow past dates when allowPast is true', () => {
      const pastDate = new Date(Date.now() - 86400000);
      const result = reminderService.validateDate(pastDate, true);
      assert.strictEqual(result.valid, true);
    });

    it('should reject dates too far in future', () => {
      const farFuture = new Date();
      farFuture.setFullYear(farFuture.getFullYear() + 11);
      const result = reminderService.validateDate(farFuture);
      assert.strictEqual(result.valid, false);
      assert.ok(result.error.includes('10 years'));
    });

    it('should accept valid future dates', () => {
      const futureDate = new Date(Date.now() + 86400000); // 1 day from now
      const result = reminderService.validateDate(futureDate);
      assert.strictEqual(result.valid, true);
    });
  });

  describe('repeat interval calculations', () => {
    it('should calculate daily repeat', () => {
      const current = new Date('2026-12-20T09:00:00Z');
      const next = reminderService.calculateNextDueDate(current, 'daily');
      assert.strictEqual(next.getUTCDate(), 21);
    });

    it('should calculate weekly repeat', () => {
      const current = new Date('2026-12-20T09:00:00Z');
      const next = reminderService.calculateNextDueDate(current, 'weekly');
      assert.strictEqual(next.getUTCDate(), 27);
    });

    it('should calculate monthly repeat', () => {
      const current = new Date('2026-12-20T09:00:00Z');
      const next = reminderService.calculateNextDueDate(current, 'monthly');
      assert.strictEqual(next.getUTCMonth(), 0); // January
      assert.strictEqual(next.getUTCDate(), 20);
    });

    it('should calculate quarterly repeat', () => {
      const current = new Date('2026-12-20T09:00:00Z');
      const next = reminderService.calculateNextDueDate(current, 'quarterly');
      assert.strictEqual(next.getUTCMonth(), 2); // March
    });

    it('should calculate yearly repeat', () => {
      const current = new Date('2026-12-20T09:00:00Z');
      const next = reminderService.calculateNextDueDate(current, 'yearly');
      assert.strictEqual(next.getUTCFullYear(), 2027);
    });

    it('should calculate custom repeat', () => {
      const current = new Date('2026-12-20T09:00:00Z');
      const next = reminderService.calculateNextDueDate(current, 'custom', 45);
      const diffDays = Math.round((next.getTime() - current.getTime()) / (1000 * 60 * 60 * 24));
      assert.strictEqual(diffDays, 45);
    });

    it('should return null for unknown interval', () => {
      const current = new Date('2026-12-20T09:00:00Z');
      const next = reminderService.calculateNextDueDate(current, 'unknown');
      assert.strictEqual(next, null);
    });
  });

  describe('creating reminders', () => {
    const TEST_USER_ID = 123456789;

    it('should create a basic reminder', async () => {
      const dueDate = new Date(Date.now() + 86400000); // 1 day from now
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'github-token',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: 'Test reminder',
      });

      assert.ok(reminder.id);
      assert.strictEqual(reminder.userId, TEST_USER_ID);
      assert.strictEqual(reminder.credentialName, 'github-token');
      assert.strictEqual(reminder.status, 'active');
      assert.strictEqual(reminder.description, 'Test reminder');
      assert.strictEqual(reminder.repeatInterval, null);
    });

    it('should create a recurring reminder', async () => {
      const dueDate = new Date(Date.now() + 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'aws-key',
        dueDate,
        repeatInterval: 'monthly',
        customDays: null,
        description: '',
      });

      assert.strictEqual(reminder.repeatInterval, 'monthly');
    });

    it('should create a custom interval reminder', async () => {
      const dueDate = new Date(Date.now() + 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'custom-key',
        dueDate,
        repeatInterval: 'custom',
        customDays: 45,
        description: '',
      });

      assert.strictEqual(reminder.repeatInterval, 'custom');
      assert.strictEqual(reminder.customDays, 45);
    });

    it('should persist reminders to storage', async () => {
      const dueDate = new Date(Date.now() + 86400000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'persist-test',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      // Create new storage instance to test persistence
      const { reminderStorage: newStorage } = await import('../src/services/reminderStorage.js');
      await newStorage.initialize();
      const reminders = newStorage.getUserReminders(TEST_USER_ID);
      assert.strictEqual(reminders.length, 1);
      assert.strictEqual(reminders[0].credentialName, 'persist-test');
    });
  });

  describe('listing reminders', () => {
    const TEST_USER_ID = 123456789;

    beforeEach(async () => {
      const dueDate = new Date(Date.now() + 86400000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'cred-1',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'cred-2',
        dueDate: new Date(Date.now() + 2 * 86400000),
        repeatInterval: 'weekly',
        customDays: null,
        description: 'Weekly reminder',
      });
    });

    it('should list all reminders for user', async () => {
      const reminders = await reminderService.getReminders(TEST_USER_ID);
      assert.strictEqual(reminders.length, 2);
    });

    it('should filter by status', async () => {
      const active = await reminderService.getReminders(TEST_USER_ID, 'active');
      assert.strictEqual(active.length, 2);

      const completed = await reminderService.getReminders(TEST_USER_ID, 'completed');
      assert.strictEqual(completed.length, 0);
    });

    it('should return empty for non-existent user', async () => {
      const reminders = await reminderService.getReminders(999999999);
      assert.strictEqual(reminders.length, 0);
    });
  });

  describe('due and overdue detection', () => {
    const TEST_USER_ID = 123456789;

    it('should detect overdue reminders', async () => {
      const pastDate = new Date(Date.now() - 86400000); // 1 day ago
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'overdue-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const due = await reminderService.getDueReminders(TEST_USER_ID);
      assert.strictEqual(due.length, 1);
      assert.strictEqual(due[0].credentialName, 'overdue-cred');
    });

    it('should detect due today reminders', async () => {
      const today = new Date();
      today.setUTCHours(9, 0, 0, 0); // 9 AM UTC
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'due-today',
        dueDate: today,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const due = await reminderService.getDueReminders(TEST_USER_ID);
      assert.strictEqual(due.length, 1);
    });

    it('should not include future reminders in due', async () => {
      const futureDate = new Date(Date.now() + 86400000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'future-cred',
        dueDate: futureDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const due = await reminderService.getDueReminders(TEST_USER_ID);
      assert.strictEqual(due.length, 0);
    });

    it('should not include cancelled reminders in due', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'cancelled-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      await reminderService.cancelReminder(TEST_USER_ID, reminder.id);
      const due = await reminderService.getDueReminders(TEST_USER_ID);
      assert.strictEqual(due.length, 0);
    });

    it('should not include completed reminders in due', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'completed-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      await reminderService.completeReminder(TEST_USER_ID, reminder.id);
      const due = await reminderService.getDueReminders(TEST_USER_ID);
      assert.strictEqual(due.length, 0);
    });

    it('should respect snoozed reminders', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'snoozed-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      await reminderService.snoozeReminder(TEST_USER_ID, reminder.id, 1);
      const due = await reminderService.getDueReminders(TEST_USER_ID);
      assert.strictEqual(due.length, 0);
    });

    it('should get all due reminders across users', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'user1-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const allDue = await reminderService.getAllDueReminders();
      assert.ok(allDue.length >= 1);
      assert.ok(allDue.some(d => d.reminder.credentialName === 'user1-cred'));
    });
  });

  describe('snoozing reminders', () => {
    const TEST_USER_ID = 123456789;

    it('should snooze a reminder', async () => {
      const dueDate = new Date(Date.now() + 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'snooze-test',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const result = await reminderService.snoozeReminder(TEST_USER_ID, reminder.id, 2);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.reminder.status, 'snoozed');
      assert.ok(result.reminder.snoozedUntil);
    });

    it('should return error for non-existent reminder', async () => {
      const result = await reminderService.snoozeReminder(TEST_USER_ID, 'non-existent-id');
      assert.strictEqual(result.success, false);
      assert.ok(result.error.includes('not found'));
    });
  });

  describe('cancelling reminders', () => {
    const TEST_USER_ID = 123456789;

    it('should cancel a reminder', async () => {
      const dueDate = new Date(Date.now() + 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'cancel-test',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const result = await reminderService.cancelReminder(TEST_USER_ID, reminder.id);
      assert.strictEqual(result.success, true);

      const reminders = await reminderService.getReminders(TEST_USER_ID);
      assert.strictEqual(reminders.find(r => r.id === reminder.id).status, 'cancelled');
    });

    it('should return error for non-existent reminder', async () => {
      const result = await reminderService.cancelReminder(TEST_USER_ID, 'non-existent-id');
      assert.strictEqual(result.success, false);
      assert.ok(result.error.includes('not found'));
    });
  });

  describe('marking as rotated (complete)', () => {
    const TEST_USER_ID = 123456789;

    it('should mark one-time reminder as completed', async () => {
      const dueDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'rotate-test',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const result = await reminderService.completeReminder(TEST_USER_ID, reminder.id);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.reminder.status, 'completed');
      assert.ok(result.reminder.completedAt);
    });

    it('should create next cycle for recurring reminder', async () => {
      const dueDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'recurring-rotate',
        dueDate,
        repeatInterval: 'weekly',
        customDays: null,
        description: '',
      });

      const result = await reminderService.completeReminder(TEST_USER_ID, reminder.id);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.reminder.status, 'completed');

      // Check that next reminder was created
      const allReminders = await reminderService.getReminders(TEST_USER_ID);
      const nextReminder = allReminders.find(r => r.status === 'active' && r.credentialName === 'recurring-rotate');
      assert.ok(nextReminder);
      assert.strictEqual(nextReminder.repeatInterval, 'weekly');
    });

    it('should return error for non-existent reminder', async () => {
      const result = await reminderService.completeReminder(TEST_USER_ID, 'non-existent-id');
      assert.strictEqual(result.success, false);
      assert.ok(result.error.includes('not found'));
    });
  });

  describe('deleting reminders', () => {
    const TEST_USER_ID = 123456789;

    it('should delete a reminder', async () => {
      const dueDate = new Date(Date.now() + 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'delete-test',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const result = await reminderService.deleteReminder(TEST_USER_ID, reminder.id);
      assert.strictEqual(result, true);

      const reminders = await reminderService.getReminders(TEST_USER_ID);
      assert.strictEqual(reminders.find(r => r.id === reminder.id), undefined);
    });

    it('should return false for non-existent reminder', async () => {
      const result = await reminderService.deleteReminder(TEST_USER_ID, 'non-existent-id');
      assert.strictEqual(result, false);
    });
  });

  describe('reminder formatting', () => {
    const TEST_USER_ID = 123456789;

    it('should format active future reminder as green', () => {
      const futureDate = new Date(Date.now() + 10 * 86400000); // 10 days
      const reminder = {
        id: 'test-id',
        userId: TEST_USER_ID,
        credentialName: 'test-cred',
        dueDate: futureDate.toISOString(),
        repeatInterval: null,
        customDays: null,
        description: '',
        status: 'active',
        createdAt: new Date().toISOString(),
        completedAt: null,
        lastNotifiedAt: null,
        snoozedUntil: null,
      };

      const formatted = reminderService.formatReminder(reminder);
      assert.strictEqual(formatted.icon, '🟢');
      assert.ok(formatted.status.includes('Due in'));
    });

    it('should format due today as yellow', () => {
      const today = new Date();
      today.setUTCHours(9, 0, 0, 0);
      const reminder = {
        id: 'test-id',
        userId: TEST_USER_ID,
        credentialName: 'test-cred',
        dueDate: today.toISOString(),
        repeatInterval: null,
        customDays: null,
        description: '',
        status: 'active',
        createdAt: new Date().toISOString(),
        completedAt: null,
        lastNotifiedAt: null,
        snoozedUntil: null,
      };

      const formatted = reminderService.formatReminder(reminder);
      assert.strictEqual(formatted.icon, '🟡');
      assert.strictEqual(formatted.status, 'Due today');
    });

    it('should format overdue as red', () => {
      const pastDate = new Date(Date.now() - 2 * 86400000);
      const reminder = {
        id: 'test-id',
        userId: TEST_USER_ID,
        credentialName: 'test-cred',
        dueDate: pastDate.toISOString(),
        repeatInterval: null,
        customDays: null,
        description: '',
        status: 'active',
        createdAt: new Date().toISOString(),
        completedAt: null,
        lastNotifiedAt: null,
        snoozedUntil: null,
      };

      const formatted = reminderService.formatReminder(reminder);
      assert.strictEqual(formatted.icon, '🔴');
      assert.ok(formatted.status.includes('Overdue'));
    });

    it('should format completed as green check', () => {
      const reminder = {
        id: 'test-id',
        userId: TEST_USER_ID,
        credentialName: 'test-cred',
        dueDate: new Date().toISOString(),
        repeatInterval: null,
        customDays: null,
        description: '',
        status: 'completed',
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        lastNotifiedAt: null,
        snoozedUntil: null,
      };

      const formatted = reminderService.formatReminder(reminder);
      assert.strictEqual(formatted.icon, '✅');
      assert.strictEqual(formatted.status, 'Completed');
    });

    it('should format cancelled as red X', () => {
      const reminder = {
        id: 'test-id',
        userId: TEST_USER_ID,
        credentialName: 'test-cred',
        dueDate: new Date().toISOString(),
        repeatInterval: null,
        customDays: null,
        description: '',
        status: 'cancelled',
        createdAt: new Date().toISOString(),
        completedAt: null,
        lastNotifiedAt: null,
        snoozedUntil: null,
      };

      const formatted = reminderService.formatReminder(reminder);
      assert.strictEqual(formatted.icon, '❌');
      assert.strictEqual(formatted.status, 'Cancelled');
    });

    it('should format snoozed with date', () => {
      const snoozedDate = new Date(Date.now() + 86400000);
      const reminder = {
        id: 'test-id',
        userId: TEST_USER_ID,
        credentialName: 'test-cred',
        dueDate: new Date().toISOString(),
        repeatInterval: null,
        customDays: null,
        description: '',
        status: 'snoozed',
        createdAt: new Date().toISOString(),
        completedAt: null,
        lastNotifiedAt: null,
        snoozedUntil: snoozedDate.toISOString(),
      };

      const formatted = reminderService.formatReminder(reminder);
      assert.strictEqual(formatted.icon, '⏸️');
      assert.ok(formatted.status.includes('Snoozed until'));
    });
  });

  describe('persistence across restarts', () => {
    const TEST_USER_ID = 123456789;

    it('should persist reminders across storage reinitialization', async () => {
      const dueDate = new Date(Date.now() + 86400000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'persist-restart',
        dueDate,
        repeatInterval: 'monthly',
        customDays: null,
        description: 'Test persistence',
      });

      // Simulate restart by creating new storage instance
      const { reminderStorage: newStorage } = await import('../src/services/reminderStorage.js');
      const { reminderService: newService } = await import('../src/services/reminders.js');
      await newStorage.initialize();
      
      const reminders = await newService.getReminders(TEST_USER_ID);
      assert.strictEqual(reminders.length, 1);
      assert.strictEqual(reminders[0].credentialName, 'persist-restart');
      assert.strictEqual(reminders[0].repeatInterval, 'monthly');
      assert.strictEqual(reminders[0].description, 'Test persistence');
    });
  });

  describe('duplicate notification prevention', () => {
    const TEST_USER_ID = 123456789;

    it('should not notify twice for same due date', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'notify-test',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      // Mark as notified
      await reminderService.markNotified(TEST_USER_ID, reminder.id);
      
      // Get due reminders - should still be due but marked as notified
      const due = await reminderService.getDueReminders(TEST_USER_ID);
      assert.strictEqual(due.length, 1);
      
      // The scheduler checks lastNotifiedAt before sending
      const reminderAfter = await reminderService.getReminder(TEST_USER_ID, reminder.id);
      assert.ok(reminderAfter.lastNotifiedAt);
    });
  });

  describe('scheduler recovery', () => {
    it('should start and stop scheduler', () => {
      const mockBot = {
        api: {
          sendMessage: async () => true,
        },
      };

      reminderService.startScheduler(mockBot);
      assert.strictEqual(reminderService.running, true);
      assert.ok(reminderService.schedulerTimer);

      reminderService.stopScheduler();
      assert.strictEqual(reminderService.running, false);
      assert.strictEqual(reminderService.schedulerTimer, null);
    });

    it('should not start scheduler twice', () => {
      const mockBot = {
        api: {
          sendMessage: async () => true,
        },
      };

      reminderService.startScheduler(mockBot);
      const firstTimer = reminderService.schedulerTimer;
      
      reminderService.startScheduler(mockBot);
      assert.strictEqual(reminderService.schedulerTimer, firstTimer);
      
      reminderService.stopScheduler();
    });
  });

  describe('Telegram notification failures', () => {
    it('should handle sendMessage failure gracefully', async () => {
      const failingBot = {
        api: {
          sendMessage: async () => {
            throw new Error('Network error');
          },
        },
      };

      const TEST_USER_ID = 123456789;
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'fail-test',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const result = await reminderService.sendNotification(failingBot, TEST_USER_ID, reminder);
      assert.strictEqual(result, false);
    });
  });

  describe('notification delivery reliability', () => {
    const TEST_USER_ID = 123456789;

    it('should only mark as notified after successful delivery', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'reliability-test',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      // Verify initial state
      let reminderState = await reminderService.getReminder(TEST_USER_ID, reminder.id);
      assert.strictEqual(reminderState.lastNotifiedAt, null);

      // Mock bot that succeeds
      const successBot = {
        api: {
          sendMessage: async () => ({ message_id: 1 }),
        },
      };

      // Use the scheduler check logic directly
      const dueReminders = await reminderService.getAllDueReminders();
      for (const { userId, reminder: rem } of dueReminders) {
        const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
        const dueDate = new Date(rem.dueDate);
        
        if (!lastNotified || lastNotified < dueDate) {
          const sent = await reminderService.sendNotification(successBot, userId, rem);
          if (sent) {
            await reminderService.markNotified(userId, rem.id);
          }
        }
      }

      // Verify marked as notified
      reminderState = await reminderService.getReminder(TEST_USER_ID, reminder.id);
      assert.ok(reminderState.lastNotifiedAt !== null);
      assert.ok(new Date(reminderState.lastNotifiedAt) <= new Date());
    });

    it('should NOT mark as notified when delivery fails', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'fail-delivery-test',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      // Mock bot that fails
      const failingBot = {
        api: {
          sendMessage: async () => {
            throw new Error('Network error');
          },
        },
      };

      // Use the scheduler check logic directly
      const dueReminders = await reminderService.getAllDueReminders();
      for (const { userId, reminder: rem } of dueReminders) {
        if (rem.credentialName === 'fail-delivery-test') {
          const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
          const dueDate = new Date(rem.dueDate);
          
          if (!lastNotified || lastNotified < dueDate) {
            const sent = await reminderService.sendNotification(failingBot, userId, rem);
            if (sent) {
              await reminderService.markNotified(userId, rem.id);
            }
          }
        }
      }

      // Verify NOT marked as notified (delivery failed)
      const reminderState = await reminderService.getReminder(TEST_USER_ID, reminder.id);
      assert.strictEqual(reminderState.lastNotifiedAt, null);
    });

    it('should retry failed delivery on next scheduler cycle', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'retry-test',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      let attemptCount = 0;
      const flakyBot = {
        api: {
          sendMessage: async () => {
            attemptCount++;
            if (attemptCount < 2) {
              throw new Error('Temporary network error');
            }
            return { message_id: attemptCount };
          },
        },
      };

      // First scheduler cycle - delivery fails
      let dueReminders = await reminderService.getAllDueReminders();
      for (const { userId, reminder: rem } of dueReminders) {
        if (rem.credentialName === 'retry-test') {
          const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
          const dueDate = new Date(rem.dueDate);
          
          if (!lastNotified || lastNotified < dueDate) {
            const sent = await reminderService.sendNotification(flakyBot, userId, rem);
            if (sent) {
              await reminderService.markNotified(userId, rem.id);
            }
          }
        }
      }

      // Verify not marked as notified after first failure
      let reminderState = await reminderService.getReminder(TEST_USER_ID, reminder.id);
      assert.strictEqual(reminderState.lastNotifiedAt, null);

      // Second scheduler cycle - delivery succeeds
      dueReminders = await reminderService.getAllDueReminders();
      for (const { userId, reminder: rem } of dueReminders) {
        if (rem.credentialName === 'retry-test') {
          const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
          const dueDate = new Date(rem.dueDate);
          
          if (!lastNotified || lastNotified < dueDate) {
            const sent = await reminderService.sendNotification(flakyBot, userId, rem);
            if (sent) {
              await reminderService.markNotified(userId, rem.id);
            }
          }
        }
      }

      // Verify marked as notified after retry
      reminderState = await reminderService.getReminder(TEST_USER_ID, reminder.id);
      assert.ok(reminderState.lastNotifiedAt !== null);
      assert.strictEqual(attemptCount, 2);
    });

    it('should prevent duplicate notifications after successful delivery', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'duplicate-prevention-test',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const successBot = {
        api: {
          sendMessage: async () => ({ message_id: 1 }),
        },
      };

      let notificationCount = 0;
      const countingBot = {
        api: {
          sendMessage: async () => {
            notificationCount++;
            return { message_id: notificationCount };
          },
        },
      };

      // First cycle - should notify
      let dueReminders = await reminderService.getAllDueReminders();
      for (const { userId, reminder: rem } of dueReminders) {
        if (rem.credentialName === 'duplicate-prevention-test') {
          const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
          const dueDate = new Date(rem.dueDate);
          
          if (!lastNotified || lastNotified < dueDate) {
            const sent = await reminderService.sendNotification(countingBot, userId, rem);
            if (sent) {
              await reminderService.markNotified(userId, rem.id);
            }
          }
        }
      }

      // Second cycle - should NOT notify again (lastNotifiedAt is set)
      dueReminders = await reminderService.getAllDueReminders();
      for (const { userId, reminder: rem } of dueReminders) {
        if (rem.credentialName === 'duplicate-prevention-test') {
          const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
          const dueDate = new Date(rem.dueDate);
          
          if (!lastNotified || lastNotified < dueDate) {
            const sent = await reminderService.sendNotification(countingBot, userId, rem);
            if (sent) {
              await reminderService.markNotified(userId, rem.id);
            }
          }
        }
      }

      // Third cycle - should NOT notify again
      dueReminders = await reminderService.getAllDueReminders();
      for (const { userId, reminder: rem } of dueReminders) {
        if (rem.credentialName === 'duplicate-prevention-test') {
          const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
          const dueDate = new Date(rem.dueDate);
          
          if (!lastNotified || lastNotified < dueDate) {
            const sent = await reminderService.sendNotification(countingBot, userId, rem);
            if (sent) {
              await reminderService.markNotified(userId, rem.id);
            }
          }
        }
      }

      // Should only have been called once
      assert.strictEqual(notificationCount, 1);
    });

    it('should not destroy or cancel reminder on delivery failure', async () => {
      const pastDate = new Date(Date.now() - 86400000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'survive-failure-test',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      const failingBot = {
        api: {
          sendMessage: async () => {
            throw new Error('Network error');
          },
        },
      };

      // Attempt delivery multiple times
      for (let i = 0; i < 3; i++) {
        const dueReminders = await reminderService.getAllDueReminders();
        for (const { userId, reminder: rem } of dueReminders) {
          if (rem.credentialName === 'survive-failure-test') {
            const lastNotified = rem.lastNotifiedAt ? new Date(rem.lastNotifiedAt) : null;
            const dueDate = new Date(rem.dueDate);
            
            if (!lastNotified || lastNotified < dueDate) {
              const sent = await reminderService.sendNotification(failingBot, userId, rem);
              if (sent) {
                await reminderService.markNotified(userId, rem.id);
              }
            }
          }
        }
      }

      // Reminder should still exist and be active
      const reminderState = await reminderService.getReminder(TEST_USER_ID, reminder.id);
      assert.ok(reminderState);
      assert.strictEqual(reminderState.status, 'active');
      assert.strictEqual(reminderState.credentialName, 'survive-failure-test');
      assert.strictEqual(reminderState.lastNotifiedAt, null);
    });
  });

  describe('callback authorization', () => {
    it('should only allow owner to access reminders', async () => {
      // This tests the bot's callback query handler which checks isOwner
      const { vaultPingBot } = await import('../src/bot/index.js');
      
      const ownerCtx = {
        from: { id: 123456789 },
        callbackQuery: { data: 'reminder_complete:test-id' },
        answerCallbackQuery: async () => {},
        editMessageText: async () => {},
      };

      const nonOwnerCtx = {
        from: { id: 999999999 },
        callbackQuery: { data: 'reminder_complete:test-id' },
        answerCallbackQuery: async () => {},
        editMessageText: async () => {},
      };

      // Owner should be authorized
      assert.strictEqual(vaultPingBot.isOwner(ownerCtx), true);
      
      // Non-owner should be rejected
      assert.strictEqual(vaultPingBot.isOwner(nonOwnerCtx), false);
    });
  });

  describe('invalid/malformed reminder storage', () => {
    it('should handle corrupted JSON file gracefully', async () => {
      const { reminderStorage: testStorage } = await import('../src/services/reminderStorage.js');
      
      // Write invalid JSON
      const { writeFile, mkdir } = await import('node:fs/promises');
      const { join } = await import('node:path');
      const { homedir } = await import('node:os');
      
      const TEST_DIR = join(homedir(), '.vaultping');
      const TEST_FILE = join(TEST_DIR, 'reminders.json');
      
      await mkdir(TEST_DIR, { recursive: true });
      await writeFile(TEST_FILE, 'invalid json{', 'utf-8');
      
      // Should not throw, should start fresh
      await testStorage.initialize();
      const reminders = testStorage.getUserReminders(123);
      assert.strictEqual(reminders.length, 0);
      
      // Cleanup
      await writeFile(TEST_FILE, '[]', 'utf-8');
    });

    it('should handle missing reminder fields gracefully', async () => {
      const TEST_USER_ID = 123456789;
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'field-test',
        dueDate: new Date(Date.now() + 86400000),
        repeatInterval: null,
        customDays: null,
        description: '',
      });

      // Manually corrupt a field - this tests formatReminder handles invalid data
      reminder.repeatInterval = 'invalid_interval';
      
      const formatted = reminderService.formatReminder(reminder);
      assert.ok(formatted.repeat.includes('invalid_interval'));
    });
  });
});