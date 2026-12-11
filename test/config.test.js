// Tests for config module

import { describe, it } from 'node:test';
import assert from 'node:assert';

// Set env BEFORE importing config
process.env.NODE_ENV = 'development';
process.env.ALLOW_LOCAL_FALLBACK = 'true';
process.env.TELEGRAM_BOT_TOKEN = 'test-token';

const { config, validateConfig, isDevelopment, isProduction, EnvMode } = await import('../src/config/index.js');

describe('config', () => {
  it('should default to development mode', () => {
    assert.strictEqual(config.env, 'development');
    assert.strictEqual(isDevelopment(), true);
    assert.strictEqual(isProduction(), false);
  });

  it('should validate config with token and fallback enabled', () => {
    assert.doesNotThrow(() => validateConfig());
  });

  it('should export EnvMode constants', () => {
    assert.strictEqual(EnvMode.DEVELOPMENT, 'development');
    assert.strictEqual(EnvMode.PRODUCTION, 'production');
  });

  it('should have correct bot configuration', () => {
    assert.strictEqual(config.bot.name, 'VaultPing');
    assert.strictEqual(config.bot.commands.length, 3);
    assert.ok(config.bot.commands.some(c => c.command === 'start'));
    assert.ok(config.bot.commands.some(c => c.command === 'help'));
    assert.ok(config.bot.commands.some(c => c.command === 'quote'));
  });

  it('should have correct 1Claw configuration', () => {
    assert.strictEqual(config.oneclaw.vaultPath, 'vaultping/telegram-bot-token');
  });
});