// Tests for health scoring service

import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { existsSync, rmSync } from 'node:fs';
import { HEALTH_CLASSIFICATIONS, DATA_SUFFICIENCY } from '../src/services/health.js';

describe('health service', () => {
  let healthService;
  let reminderService;
  let reminderStorage;
  const TEST_STORAGE_FILE = join(homedir(), '.vaultping', 'reminders.json');
  const TEST_USER_ID = 123456789;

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
    const { healthService: hs } = await import('../src/services/health.js');
    
    reminderService = rs;
    reminderStorage = rst;
    healthService = hs;
    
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

  describe('health score calculation', () => {
    it('should return insufficient-data state when no credentials exist', async () => {
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.totalCredentials, 0);
      assert.strictEqual(health.dataSufficiency, DATA_SUFFICIENCY.NO_CREDENTIALS);
      // No penalty for empty vault - score remains 100 but flagged as insufficient data
      assert.strictEqual(health.score, 100);
      assert.strictEqual(health.classification, 'Excellent');
      assert.strictEqual(health.emoji, '🟢');
      assert.ok(health.issues.includes('No credentials stored in vault'));
    });

    it('should not penalize credentials without rotation reminders', async () => {
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days future
      
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'test-cred',
        dueDate,
        repeatInterval: 'monthly',
        customDays: null,
        description: 'Test credential',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      // With no vault credentials (1Claw not available in test), score should be 100
      // but flagged as no credentials
      assert.strictEqual(health.totalCredentials, 0);
      assert.strictEqual(health.dataSufficiency, DATA_SUFFICIENCY.NO_CREDENTIALS);
    });

    it('should deduct points for overdue reminders', async () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000); // 2 days ago
      
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'overdue-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.overdueReminders, 1);
      // Overdue penalty is 15 points
      assert.strictEqual(health.score, 85);
      assert.ok(health.issues.some(i => i.includes('overdue')));
      assert.ok(health.recommendations.some(r => r.includes('Rotate overdue')));
    });

    it('should deduct points for upcoming reminders (within 7 days)', async () => {
      const soonDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000); // 3 days from now
      
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'upcoming-cred',
        dueDate: soonDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.upcomingReminders, 1);
      // Upcoming penalty is 3 points
      assert.strictEqual(health.score, 97);
      assert.ok(health.issues.some(i => i.includes('due within 7 days')));
    });

    it('should deduct points for snoozed reminders that are now overdue', async () => {
      const dueDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000); // 5 days ago
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'snoozed-cred',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      // Snooze for 1 day
      await reminderService.snoozeReminder(TEST_USER_ID, reminder.id, 1);
      
      // Manually adjust snoozedUntil to be in the past (simulating snooze that expired)
      // The snoozeReminder function sets snoozedUntil to now + days, so we need to override it
      await reminderStorage.initialize();
      const storage = reminderStorage.reminders.get(TEST_USER_ID);
      const snoozedReminder = storage.find(r => r.credentialName === 'snoozed-cred');
      if (snoozedReminder) {
        snoozedReminder.snoozedUntil = new Date(Date.now() - 1000).toISOString();
        await reminderStorage.save();
      }
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      // Snoozed overdue penalty is 10 points
      assert.strictEqual(health.snoozedOverdue, 1);
      assert.strictEqual(health.score, 90);
      assert.ok(health.issues.some(i => i.includes('snoozed reminder')));
    });

    it('should deduct small points for snoozed future reminders', async () => {
      const dueDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000); // 10 days future
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'snoozed-future-cred',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.snoozeReminder(TEST_USER_ID, reminder.id, 2);
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      // Snoozed future penalty is 2 points
      assert.strictEqual(health.snoozedFuture, 1);
      assert.strictEqual(health.snoozedOverdue, 0);
      assert.strictEqual(health.score, 98);
    });

    it('should not penalize cancelled reminders', async () => {
      const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'cancelled-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.cancelReminder(TEST_USER_ID, reminder.id);
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.cancelledReminders, 1);
      assert.strictEqual(health.overdueReminders, 0); // Cancelled should not count as overdue
      assert.strictEqual(health.score, 100); // No penalty
    });

    it('should not penalize completed reminders', async () => {
      const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'completed-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.completeReminder(TEST_USER_ID, reminder.id);
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.completedReminders, 1);
      assert.strictEqual(health.overdueReminders, 0);
      assert.strictEqual(health.score, 100); // No penalty, no bonus
    });

    it('should not give bonus for recently completed reminders', async () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'completed-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.completeReminder(TEST_USER_ID, reminder.id);
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.completedReminders, 1);
      assert.strictEqual(health.score, 100); // No bonus
    });

    it('should not track recurring reminders positively', async () => {
      const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'recurring-cred',
        dueDate,
        repeatInterval: 'monthly',
        customDays: null,
        description: '',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      // No special tracking for recurring - just counts as active reminder
      assert.ok(health.activeReminders >= 1);
      // Score should not have bonus for recurring
    });

    it('should clamp score to 0-100 range', async () => {
      // Create many overdue reminders to push score below 0
      for (let i = 0; i < 10; i++) {
        const pastDate = new Date(Date.now() - (i + 1) * 24 * 60 * 60 * 1000);
        await reminderService.createReminder(TEST_USER_ID, {
          credentialName: `overdue-${i}`,
          dueDate: pastDate,
          repeatInterval: null,
          customDays: null,
          description: '',
        });
      }
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.ok(health.score >= 0);
      assert.ok(health.score <= 100);
    });

    it('should not allow score above 100', async () => {
      // Even with no penalties, score should not exceed 100
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      assert.strictEqual(health.score, 100);
    });
  });

  describe('health classification', () => {
    it('should classify 95 as Excellent', () => {
      const classification = HEALTH_CLASSIFICATIONS.find(
        c => 95 >= c.min && 95 <= c.max
      );
      assert.strictEqual(classification.label, 'Excellent');
      assert.strictEqual(classification.emoji, '🟢');
    });

    it('should classify 80 as Good', () => {
      const classification = HEALTH_CLASSIFICATIONS.find(
        c => 80 >= c.min && 80 <= c.max
      );
      assert.strictEqual(classification.label, 'Good');
      assert.strictEqual(classification.emoji, '🟡');
    });

    it('should classify 65 as Needs Attention', () => {
      const classification = HEALTH_CLASSIFICATIONS.find(
        c => 65 >= c.min && 65 <= c.max
      );
      assert.strictEqual(classification.label, 'Needs Attention');
      assert.strictEqual(classification.emoji, '🟠');
    });

    it('should classify 50 as At Risk', () => {
      const classification = HEALTH_CLASSIFICATIONS.find(
        c => 50 >= c.min && 50 <= c.max
      );
      assert.strictEqual(classification.label, 'At Risk');
      assert.strictEqual(classification.emoji, '🔴');
    });

    it('should classify 20 as Critical', () => {
      const classification = HEALTH_CLASSIFICATIONS.find(
        c => 20 >= c.min && 20 <= c.max
      );
      assert.strictEqual(classification.label, 'Critical');
      assert.strictEqual(classification.emoji, '🚨');
    });
  });

  describe('formatHealthScore', () => {
    it('should format health score with issues and recommendations for overdue', async () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'overdue-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      const formatted = healthService.formatHealthScore(health);
      
      assert.ok(formatted.includes('Security Health Score'));
      assert.ok(formatted.includes(health.score.toString()));
      assert.ok(formatted.includes(health.classification));
      assert.ok(formatted.includes('Issues Detected'));
      assert.ok(formatted.includes('overdue'));
      assert.ok(formatted.includes('Recommended Actions'));
      assert.ok(formatted.includes('Scoring Breakdown'));
      assert.ok(formatted.includes('overdue'));
    });

    it('should show insufficient data message when no credentials', async () => {
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      const formatted = healthService.formatHealthScore(health);
      
      assert.ok(formatted.includes('Insufficient Data'));
      assert.ok(formatted.includes('No credentials in vault'));
      assert.ok(formatted.includes('Add credentials'));
    });

    it('should show scoring breakdown with impact', async () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'overdue-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      const formatted = healthService.formatHealthScore(health);
      
      assert.ok(formatted.includes('Scoring Breakdown'));
      assert.ok(formatted.includes('-15'));
      assert.ok(formatted.includes('Overdue reminders'));
    });
  });

  describe('formatHealthSummary', () => {
    it('should create compact summary for dashboard with overdue', async () => {
      const pastDate = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'overdue-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      const summary = await healthService.getHealthSummary(TEST_USER_ID);
      const formatted = healthService.formatHealthSummary(summary);
      
      assert.ok(formatted.includes('Health:'));
      assert.ok(formatted.includes(summary.score.toString()));
      assert.ok(formatted.includes(summary.classification));
      assert.ok(formatted.includes('overdue'));
    });

    it('should show no credentials message when no credentials', async () => {
      const summary = await healthService.getHealthSummary(TEST_USER_ID);
      const formatted = healthService.formatHealthSummary(summary);
      
      assert.ok(formatted.includes('No credentials to evaluate'));
    });

    it('should show snoozed overdue count when applicable', async () => {
      const dueDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'snoozed-cred',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.snoozeReminder(TEST_USER_ID, reminder.id, 1);
      
      // Manually adjust snoozedUntil to be in the past
      await reminderStorage.initialize();
      const storage = reminderStorage.reminders.get(TEST_USER_ID);
      const snoozedReminder = storage.find(r => r.credentialName === 'snoozed-cred');
      if (snoozedReminder) {
        snoozedReminder.snoozedUntil = new Date(Date.now() - 1000).toISOString();
        await reminderStorage.save();
      }
      
      const summary = await healthService.getHealthSummary(TEST_USER_ID);
      const formatted = healthService.formatHealthSummary(summary);
      
      assert.ok(formatted.includes('snoozed overdue'));
    });
  });

  describe('getHealthSummary', () => {
    it('should return summary with all required fields', async () => {
      const summary = await healthService.getHealthSummary(TEST_USER_ID);
      
      assert.ok('score' in summary);
      assert.ok('classification' in summary);
      assert.ok('emoji' in summary);
      assert.ok('dataSufficiency' in summary);
      assert.ok('overdueCount' in summary);
      assert.ok('upcomingCount' in summary);
      assert.ok('snoozedOverdueCount' in summary);
      assert.ok('totalCredentials' in summary);
      assert.ok('activeReminders' in summary);
    });
  });

  describe('score breakdown structure', () => {
    it('should include all new breakdown fields', async () => {
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.ok('score' in health);
      assert.ok('classification' in health);
      assert.ok('emoji' in health);
      assert.ok('dataSufficiency' in health);
      assert.ok('totalCredentials' in health);
      assert.ok('totalReminders' in health);
      assert.ok('activeReminders' in health);
      assert.ok('overdueReminders' in health);
      assert.ok('upcomingReminders' in health);
      assert.ok('snoozedReminders' in health);
      assert.ok('snoozedOverdue' in health);
      assert.ok('snoozedFuture' in health);
      assert.ok('cancelledReminders' in health);
      assert.ok('completedReminders' in health);
      assert.ok('credentialsWithoutReminders' in health);
      assert.ok('issues' in health);
      assert.ok('recommendations' in health);
      assert.ok('scoringBreakdown' in health);
    });

    it('should include deduction details with factor, impact, and details', async () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'overdue-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.ok(health.scoringBreakdown.length > 0);
      health.scoringBreakdown.forEach(b => {
        assert.ok('factor' in b);
        assert.ok('impact' in b);
        assert.ok('details' in b);
        assert.ok(typeof b.impact === 'number');
        assert.ok(b.impact <= 0); // Only deductions (negative or zero)
      });
    });

    it('should include issues and recommendations', async () => {
      const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'overdue-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.ok(health.issues.length > 0);
      assert.ok(health.recommendations.length > 0);
    });
  });

  describe('inactive credentials not penalized', () => {
    it('should not penalize cancelled reminders as overdue', async () => {
      const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'cancelled-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.cancelReminder(TEST_USER_ID, reminder.id);
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.cancelledReminders, 1);
      assert.strictEqual(health.overdueReminders, 0);
    });

    it('should not penalize completed reminders as overdue', async () => {
      const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'completed-cred',
        dueDate: pastDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.completeReminder(TEST_USER_ID, reminder.id);
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.overdueReminders, 0);
    });

    it('should respect snoozed reminders (not count as overdue if snoozed future)', async () => {
      const dueDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const reminder = await reminderService.createReminder(TEST_USER_ID, {
        credentialName: 'snoozed-cred',
        dueDate,
        repeatInterval: null,
        customDays: null,
        description: '',
      });
      
      await reminderService.snoozeReminder(TEST_USER_ID, reminder.id, 2);
      
      const health = await healthService.calculateHealthScore(TEST_USER_ID);
      
      assert.strictEqual(health.snoozedFuture, 1);
      assert.strictEqual(health.snoozedOverdue, 0);
      assert.strictEqual(health.overdueReminders, 0);
    });
  });
});