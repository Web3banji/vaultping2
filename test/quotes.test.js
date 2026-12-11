// Tests for quotes service

import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('quotes service', () => {
  it('should return a random quote', async () => {
    const { getRandomQuote } = await import('../src/services/quotes.js');
    const quote = getRandomQuote();
    assert.ok(typeof quote === 'string');
    assert.ok(quote.length > 0);
  });

  it('should return different quotes on multiple calls', async () => {
    const { getRandomQuote } = await import('../src/services/quotes.js');
    const quotes = new Set();
    for (let i = 0; i < 50; i++) {
      quotes.add(getRandomQuote());
    }
    // Should have some variety (at least 2 different quotes in 50 calls)
    assert.ok(quotes.size >= 2);
  });

  it('should return all quotes', async () => {
    const { getAllQuotes } = await import('../src/services/quotes.js');
    const quotes = getAllQuotes();
    assert.ok(Array.isArray(quotes));
    assert.ok(quotes.length > 0);
    quotes.forEach(q => assert.ok(typeof q === 'string'));
  });

  it('should not modify original array', async () => {
    const { getAllQuotes } = await import('../src/services/quotes.js');
    const quotes1 = getAllQuotes();
    const quotes2 = getAllQuotes();
    quotes1.push('test');
    assert.strictEqual(quotes2.length, quotes1.length - 1);
  });
});