// Tests for bot commands - simplified approach

import { describe, it, before } from 'node:test';
import assert from 'node:assert';
import { Bot } from 'grammy';

// Set env BEFORE importing bot
process.env.NODE_ENV = 'development';
process.env.ALLOW_LOCAL_FALLBACK = 'true';
process.env.TELEGRAM_BOT_TOKEN = 'test-token-12345';
process.env.TELEGRAM_OWNER_ID = '123456789';
process.env.ONECLAW_API_URL = 'http://mock-invalid-url';  // Force 1Claw to fail

const { vaultPingBot } = await import('../src/bot/index.js');

describe('bot initialization', () => {
  before(async () => {
    await vaultPingBot.initialize();
  });

  it('should initialize bot instance', () => {
    assert.ok(vaultPingBot.bot instanceof Bot);
  });

  it('should have bot token set to test value', () => {
    assert.strictEqual(vaultPingBot.bot.token, 'test-token-12345');
  });

  it('should have middleware for logging', () => {
    assert.ok(vaultPingBot.bot.middleware().length > 0);
  });

  it('should have error handler', () => {
    assert.strictEqual(typeof vaultPingBot.bot.errorHandler, 'function');
  });

  it('should have start and stop methods', () => {
    assert.strictEqual(typeof vaultPingBot.start, 'function');
    assert.strictEqual(typeof vaultPingBot.stop, 'function');
  });

  it('should have owner ID set', () => {
    assert.strictEqual(vaultPingBot.ownerId, 123456789);
  });
});

describe('bot authorization', () => {
  it('should have isOwner method', () => {
    assert.strictEqual(typeof vaultPingBot.isOwner, 'function');
  });

  it('should have ownerOnly middleware', () => {
    assert.strictEqual(typeof vaultPingBot.ownerOnly, 'function');
  });

  it('should have conversation state management', () => {
    assert.strictEqual(typeof vaultPingBot.getState, 'function');
    assert.strictEqual(typeof vaultPingBot.setState, 'function');
  });
});

describe('bot commands', () => {
  it('should have conversation handler', () => {
    assert.strictEqual(typeof vaultPingBot.handleConversation, 'function');
  });

  it('should have addCredential method', () => {
    assert.strictEqual(typeof vaultPingBot.addCredential, 'function');
  });

  it('should have deleteCredential method', () => {
    assert.strictEqual(typeof vaultPingBot.deleteCredential, 'function');
  });

  it('should have showDashboard method', () => {
    assert.strictEqual(typeof vaultPingBot.showDashboard, 'function');
  });

  it('should have showStatus method', () => {
    assert.strictEqual(typeof vaultPingBot.showStatus, 'function');
  });

  it('should have listSecrets method', () => {
    assert.strictEqual(typeof vaultPingBot.listSecrets, 'function');
  });
});