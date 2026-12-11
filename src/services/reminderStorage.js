// Reminder storage service
// Lightweight JSON file-based persistence for rotation reminders

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';

const STORAGE_DIR = join(homedir(), '.vaultping');
const STORAGE_FILE = join(STORAGE_DIR, 'reminders.json');

export class ReminderStorage {
  constructor() {
    this.reminders = new Map();
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;
    
    try {
      await mkdir(STORAGE_DIR, { recursive: true });
      const data = await readFile(STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      
      // Convert array to Map with userId as key
      for (const reminder of parsed) {
        const userId = reminder.userId;
        if (!this.reminders.has(userId)) {
          this.reminders.set(userId, []);
        }
        this.reminders.get(userId).push(reminder);
      }
    } catch (error) {
      // File doesn't exist or is corrupted - start fresh
      if (error.code !== 'ENOENT') {
        console.warn('Failed to load reminders:', error.message);
      }
    }
    
    this.initialized = true;
  }

  async save() {
    try {
      await mkdir(STORAGE_DIR, { recursive: true });
      
      // Convert Map to array for JSON serialization
      const allReminders = [];
      for (const [userId, userReminders] of this.reminders) {
        for (const reminder of userReminders) {
          allReminders.push({ ...reminder, userId });
        }
      }
      
      // Atomic write: write to temp file then rename
      const tempFile = STORAGE_FILE + '.tmp';
      await writeFile(tempFile, JSON.stringify(allReminders, null, 2), 'utf-8');
      await import('node:fs').then(fs => fs.promises.rename(tempFile, STORAGE_FILE));
    } catch (error) {
      console.error('Failed to save reminders:', error.message);
      throw error;
    }
  }

  getUserReminders(userId) {
    return this.reminders.get(userId) || [];
  }

  addReminder(userId, reminder) {
    if (!this.reminders.has(userId)) {
      this.reminders.set(userId, []);
    }
    this.reminders.get(userId).push(reminder);
  }

  removeReminder(userId, reminderId) {
    const userReminders = this.reminders.get(userId) || [];
    const index = userReminders.findIndex(r => r.id === reminderId);
    if (index !== -1) {
      userReminders.splice(index, 1);
      return true;
    }
    return false;
  }

  updateReminder(userId, reminderId, updates) {
    const userReminders = this.reminders.get(userId) || [];
    const reminder = userReminders.find(r => r.id === reminderId);
    if (reminder) {
      Object.assign(reminder, updates);
      return true;
    }
    return false;
  }

  findReminder(userId, reminderId) {
    const userReminders = this.reminders.get(userId) || [];
    return userReminders.find(r => r.id === reminderId);
  }
}

export const reminderStorage = new ReminderStorage();