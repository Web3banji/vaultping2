// VaultPing - Main entry point
// Telegram bot demonstrating 1Claw secure secret management

import { vaultPingBot } from './bot/index.js';

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Received SIGINT, shutting down gracefully...');
  await vaultPingBot.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
  await vaultPingBot.stop();
  process.exit(0);
});

// Start the bot
async function main() {
  try {
    await vaultPingBot.start();
  } catch (error) {
    console.error('❌ Failed to start bot:', error.message);
    process.exit(1);
  }
}

main();