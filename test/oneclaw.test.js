// Tests for 1Claw service

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { setEnv } from './setup.js';

describe('oneclaw service', () => {
  it('should have correct vault path from config', async () => {
    const { OneClawService } = await import('../src/services/oneclaw.js');
    const service = new OneClawService();
    assert.strictEqual(service.vaultPath, 'vaultping/telegram-bot-token');
  });

  it('should have listSecrets method', async () => {
    const { OneClawService } = await import('../src/services/oneclaw.js');
    const service = new OneClawService();
    assert.strictEqual(typeof service.listSecrets, 'function');
  });

  it('should have setSecret method', async () => {
    const { OneClawService } = await import('../src/services/oneclaw.js');
    const service = new OneClawService();
    assert.strictEqual(typeof service.setSecret, 'function');
  });

  it('should have deleteSecret method', async () => {
    const { OneClawService } = await import('../src/services/oneclaw.js');
    const service = new OneClawService();
    assert.strictEqual(typeof service.deleteSecret, 'function');
  });

  it('should have isAvailable method', async () => {
    const { OneClawService } = await import('../src/services/oneclaw.js');
    const service = new OneClawService();
    assert.strictEqual(typeof service.isAvailable, 'function');
  });
});