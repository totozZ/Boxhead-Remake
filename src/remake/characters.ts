export const baseCharacters = ['Swat', 'Bond', 'GIJOE', 'Bambo'] as const;
export const characters = [...baseCharacters, 'Frost', 'Ember'] as const;
export type Character = typeof characters[number];
// Card captions in sprite 520 differ from the XSI material identifiers.
export const captions = { Swat: 'BON', Bond: 'BIND', GIJOE: 'BERT', Bambo: 'BAMBO', Frost: '霜刃', Ember: '熔岩' };
export function isCharacter(value: unknown): value is Character {
  return characters.some(name => name === value);
}
export function nextCharacter(current: Character, choices: readonly Character[] = characters) {
  return choices[(choices.indexOf(current) + 1) % choices.length];
}
