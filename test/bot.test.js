// Tests for bot initialization - mocked 1Claw

import { describe, it, before } from 'node:test';
import assert from 'node:assert';
import { Bot } from 'grammy';

// Set env BEFORE importing bot - use a mock token and disable 1Claw lookup
process.env.NODE_ENV = 'development';
process.env.ALLOW_LOCAL_FALLBACK = 'true';
process.env.TELEGRAM_BOT_TOKEN = 'test-token-12345';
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
});