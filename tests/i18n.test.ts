import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('vertalingen', () => {
  it('elke tekst in de app heeft een Engelse vertaling', () => {
    const out = execFileSync(process.execPath, ['scripts/check-i18n.mjs'], { encoding: 'utf8' });
    expect(out).toMatch(/^OK/m);
  });
});
