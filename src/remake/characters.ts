export const characters = ['Swat', 'Bond', 'GIJOE', 'Bambo'] as const;
export type Character = typeof characters[number];
// Card captions in sprite 520 differ from the XSI material identifiers.
export const captions = { Swat: 'BON', Bond: 'BIND', GIJOE: 'BERT', Bambo: 'BAMBO' };
export function isCharacter(value: unknown): value is Character {
  return characters.some(name => name === value);
}
export function nextCharacter(current: Character) {
  return characters[(characters.indexOf(current) + 1) % characters.length];
}
