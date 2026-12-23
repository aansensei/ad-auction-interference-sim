import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { intro, items, updated } from '../src/data/disclaimer';

test('the site and DISCLAIMER.md say the same thing', () => {
  const page = readFileSync(new URL('../../DISCLAIMER.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const parts = items.map(([title, text]) => `## ${title}\n\n${text}\n\n`).join('');
  expect(page).toBe(`# Disclaimer\n\n${intro}\n\n${parts}Last updated: ${updated}.\n`);
});
