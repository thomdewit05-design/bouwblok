import { afterEach, describe, expect, it } from 'vitest';
import { fmt, fmtNum, parseLengths } from '../src/engine/units';
import { setLang } from '../src/i18n';

describe('maten inlezen (parseLengths)', () => {
  it.each([
    ['4', [4]],
    ['4;3', [4, 3]],
    ['2,5', [2.5]],
    ['2.5', [2.5]],
    ['350cm x 2,5', [3.5, 2.5]],
    ['1200mm', [1.2]],
    ['4 3', [4, 3]],
    ['4*3*2,8', [4, 3, 2.8]],
    [',5', [0.5]],
    ['-1,5', [-1.5]],
  ])('"%s" -> %j', (text, want) => {
    const got = parseLengths(text)!;
    expect(got).not.toBeNull();
    expect(got.length).toBe(want.length);
    got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 9));
  });

  it.each(['', 'abc', '4 m2', '3;;', '1,2,3', '4km'])('"%s" is geen geldige maat', (text) => {
    const got = parseLengths(text);
    // Lege stukken worden overgeslagen; echte onzin geeft null
    if (text === '3;;') expect(got).toEqual([3]);
    else expect(got).toBeNull();
  });
});

describe('maten tonen (fmtNum)', () => {
  afterEach(() => setLang('nl'));
  it('Nederlands met komma', () => {
    setLang('nl');
    expect(fmtNum(3.2)).toBe('3,20');
    expect(fmt(0.9)).toBe('0,90 m');
    expect(fmtNum(18.24, 1)).toBe('18,2');
  });
  it('Engels met punt', () => {
    setLang('en');
    expect(fmtNum(3.2)).toBe('3.20');
    expect(fmt(0.9)).toBe('0.90 m');
  });
});
