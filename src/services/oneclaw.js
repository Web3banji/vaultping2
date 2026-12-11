// 1Claw secret management service
// Provides secure access to secrets using 1Claw CLI

import { spawn } from 'node:child_process';
import { config } from '../config/index.js';

// Default API URL from 1Claw CLI config
const DEFAULT_API_URL = 'https://api.1claw.co';

function getCliCommand() {
  // On Windows, 1claw is a .cmd file that must be run via cmd.exe /c
  // On Unix-like systems, it's directly executable
  if (process.platform === 'win32') {
    return { command: 'cmd.exe', args: ['/c', '1claw'] };
  }
  return { command: '1claw', args: [] };
}

function buildCliArgs(globalArgs, userArgs) {
  const { command, args: baseArgs } = getCliCommand();
  return { command, args: [...baseArgs, ...globalArgs, ...userArgs] };
}

function getGlobalArgs() {
  // Use configured API URL or default
  const apiUrl = config.oneclaw.apiUrl || DEFAULT_API_URL;
  return ['--api-url', apiUrl];
}

export class OneClawService {
  constructor() {
    this.vaultPath = config.oneclaw.vaultPath;
  }

  /**
   * Fetch a secret from 1Claw vault using CLI
   * Uses --json output for structured parsing
   */
  async getSecret(path = this.vaultPath) {
    return new Promise((resolve, reject) => {
      const userArgs = ['secret', 'get', path, '--json'];
      const globalArgs = getGlobalArgs();

      const { command, args } = buildCliArgs(globalArgs, userArgs);

      const child = spawn(command, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, NO_COLOR: '1' },
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (err) => {
        if (err.code === 'ENOENT') {
          reject(new Error('1Claw CLI not found. Install with: npm install -g @1claw/cli'));
        } else {
          reject(new Error(`Failed to execute 1Claw CLI: ${err.message}`));
        }
      });

      child.on('close', (code) => {
        if (code === 0) {
          try {
            const result = JSON.parse(stdout.trim());
            if (result && result.value) {
              resolve(result.value);
            } else {
              reject(new Error('Secret value not found in 1Claw response'));
            }
          } catch (parseErr) {
            reject(new Error(`Failed to parse 1Claw response: ${parseErr.message}`));
          }
        } else {
          // Don't expose secret details in error
          const msg = stderr.includes('Not authenticated')
            ? '1Claw not authenticated. Run `1claw login` first.'
            : stderr.includes('Not found')
            ? `Secret not found at path: ${path}`
            : `1Claw CLI exited with code ${code}: ${stderr.trim()}`;
          reject(new Error(msg));
        }
      });
    });
  }

  /**
   * List secrets in the vault
   */
  async listSecrets() {
    return new Promise((resolve, reject) => {
      const userArgs = ['secret', 'list', '--json'];
      const globalArgs = getGlobalArgs();

      const { command, args } = buildCliArgs(globalArgs, userArgs);

      const child = spawn(command, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, NO_COLOR: '1' },
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (err) => {
        if (err.code === 'ENOENT') {
          reject(new Error('1Claw CLI not found. Install with: npm install -g @1claw/cli'));
        } else {
          reject(new Error(`Failed to execute 1Claw CLI: ${err.message}`));
        }
      });

      child.on('close', (code) => {
        if (code === 0) {
          try {
            const result = JSON.parse(stdout.trim());
            if (Array.isArray(result)) {
              // Return safe metadata only (no values)
              const safeSecrets = result.map(s => ({
                path: s.path,
                type: s.type,
                version: s.version,
                created_at: s.created_at,
              }));
              resolve(safeSecrets);
            } else {
              resolve([]);
            }
          } catch (parseErr) {
            reject(new Error(`Failed to parse 1Claw response: ${parseErr.message}`));
          }
        } else {
          const msg = stderr.includes('Not authenticated')
            ? '1Claw not authenticated. Run `1claw login` first.'
            : `1Claw CLI exited with code ${code}: ${stderr.trim()}`;
          reject(new Error(msg));
        }
      });
    });
  }

  /**
   * Set a secret in the vault using stdin for secure input
   */
  async setSecret(path, value, options = {}) {
    return new Promise((resolve, reject) => {
      const userArgs = ['secret', 'set', path, '--stdin'];
      const globalArgs = getGlobalArgs();

      if (options.type) {
        userArgs.push('--type', options.type);
      }
      if (options.expires) {
        userArgs.push('--expires', options.expires);
      }

      const { command, args } = buildCliArgs(globalArgs, userArgs);

      const child = spawn(command, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, NO_COLOR: '1' },
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (err) => {
        if (err.code === 'ENOENT') {
          reject(new Error('1Claw CLI not found. Install with: npm install -g @1claw/cli'));
        } else {
          reject(new Error(`Failed to execute 1Claw CLI: ${err.message}`));
        }
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve(true);
        } else {
          const msg = stderr.includes('Not authenticated')
            ? '1Claw not authenticated. Run `1claw login` first.'
            : `1Claw CLI exited with code ${code}: ${stderr.trim()}`;
          reject(new Error(msg));
        }
      });

      // Write secret value to stdin securely
      child.stdin.write(value);
      child.stdin.end();
    });
  }

  /**
   * Delete a secret from the vault
   */
  async deleteSecret(path) {
    return new Promise((resolve, reject) => {
      const userArgs = ['secret', 'delete', path, '--yes'];
      const globalArgs = getGlobalArgs();

      const { command, args } = buildCliArgs(globalArgs, userArgs);

      const child = spawn(command, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, NO_COLOR: '1' },
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('error', (err) => {
        if (err.code === 'ENOENT') {
          reject(new Error('1Claw CLI not found. Install with: npm install -g @1claw/cli'));
        } else {
          reject(new Error(`Failed to execute 1Claw CLI: ${err.message}`));
        }
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve(true);
        } else {
          const msg = stderr.includes('Not authenticated')
            ? '1Claw not authenticated. Run `1claw login` first.'
            : stderr.includes('Not found')
            ? `Secret not found at path: ${path}`
            : `1Claw CLI exited with code ${code}: ${stderr.trim()}`;
          reject(new Error(msg));
        }
      });
    });
  }

  /**
   * Check if 1Claw is available and authenticated
   */
  async isAvailable() {
    try {
      const result = await this.runCommand(['whoami']);
      // whoami outputs text like "Email          user@example.com\nUser ID        ..."
      return typeof result === 'string' && result.includes('Email');
    } catch {
      return false;
    }
  }

  /**
   * Run a 1Claw CLI command and return parsed JSON (or text for whoami)
   */
  async runCommand(userArgs) {
    return new Promise((resolve, reject) => {
      const globalArgs = getGlobalArgs();

      const { command, args } = buildCliArgs(globalArgs, userArgs);

      const child = spawn(command, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, NO_COLOR: '1' },
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => { stdout += data.toString(); });
      child.stderr.on('data', (data) => { stderr += data.toString(); });

      child.on('error', (err) => reject(new Error(`CLI error: ${err.message}`)));
      child.on('close', (code) => {
        if (code === 0) {
          // whoami doesn't support --json, so return text for it
          if (userArgs[0] === 'whoami') {
            resolve(stdout.trim());
          } else {
            try {
              resolve(JSON.parse(stdout.trim()));
            } catch {
              resolve(stdout.trim());
            }
          }
        } else {
          reject(new Error(stderr.trim() || `Exit code ${code}`));
        }
      });
    });
  }
}

export const oneclaw = new OneClawService();