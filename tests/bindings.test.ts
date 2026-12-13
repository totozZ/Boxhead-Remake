import { expect, it } from 'vitest';
import { keyName, parseBindings } from '../src/remake/controls';

it('accepts physical movement and keypad codes but reserves game shortcuts', () => {
  for (const code of ['KeyP', 'KeyR', 'Digit1', 'Escape', 'Tab', 'constructor'])
    expect(keyName(code)).toBe('');
  expect(keyName('Numpad4')).toBe('Num4');
  expect(keyName('KeyZ')).toBe('Z');
});

it('rejects damaged or conflicting saves and returns independent defaults', () => {
  const keys = parseBindings(null);
  keys[0].shoot = 'KeyF';
  expect(parseBindings(JSON.stringify(keys))[0].shoot).toBe('KeyF');
  for (const invalid of ['KeyP', 'KeyW', '', 'ArrowUp']) {
    keys[0].shoot = invalid;
    expect(parseBindings(JSON.stringify(keys))[0].shoot).toBe('Slash');
  }
  expect(parseBindings('{')[1].shoot).toBe('Space');
});
