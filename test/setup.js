// Test setup and utilities

import { mock } from 'node:test';
import assert from 'node:assert';

// Mock environment variables
export function setEnv(env) {
  const original = { ...process.env };
  Object.assign(process.env, env);
  return () => {
    process.env = original;
  };
}

// Create a mock context for grammY
export function createMockContext(overrides = {}) {
  return {
    from: { first_name: 'TestUser', id: 123456 },
    message: { text: '/start' },
    reply: async () => {},
    api: {
      deleteMessage: async () => {},
    },
    ...overrides,
  };
}

// Mock 1Claw service
export function createMockOneClaw(responses = {}) {
  return {
    getSecret: async (path) => {
      if (responses.getSecret !== undefined) {
        if (responses.getSecret instanceof Error) {
          throw responses.getSecret;
        }
        return responses.getSecret;
      }
      throw new Error('Secret not found');
    },
    isAvailable: async () => responses.isAvailable ?? false,
    listSecrets: async () => responses.listSecrets ?? [],
    setSecret: async () => responses.setSecret ?? true,
    deleteSecret: async () => responses.deleteSecret ?? true,
  };
}