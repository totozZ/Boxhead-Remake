import { expect, it } from 'vitest';
import { inviteCode } from '../src/remake/invite';
import { roomURL } from '../src/remake/online';

it('accepts shared room numbers and canonical invitations including leading zeroes', () => {
  for (const value of ['https://example.org/?i=010123456'+'b'.repeat(48),'010123456',' ０１０ １２３ ４５６ ','房间号：010-123-456',
    'Boxhead 双人合作 · 010123456','room=010123456',roomURL('010123456'),
    'https://example.org/'+roomURL('010123456')+'&extra=data#fragment'])
    expect(inviteCode(value)).toBe('010123456');
});

it('rejects malformed, ambiguous and out-of-range invites', () => {
  for (const value of ['','010','0101234567','194123456','017123456','?room=18',
    '?online=010123456&online=181123456','?online=010123456&room=010123456',
    'file:///home?online=010123456','https://example.org/#?online=010123456',
    ' '.repeat(512)+'010123456']) expect(inviteCode(value)).toBe('');
});
