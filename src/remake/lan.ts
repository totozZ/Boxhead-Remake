export const discoveryPort = 4175;
export const roomPort = 4174;

export function privateIPv4(ip: string) {
  const fields = ip.split('.');
  if (fields.length !== 4 || fields.some(x => !/^(0|[1-9]\d{0,2})$/.test(x) || Number(x) > 255)) return false;
  const [a,b] = fields.map(Number);
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

export function query(nonce: string) { return 'BOXHEAD/1 FIND ' + nonce; }
export function response(nonce: string) { return 'BOXHEAD/1 HERE ' + nonce; }
export function answer(message: string) {
  const nonce = message.slice(-16);
  if (/^[a-f0-9]{16}$/.test(nonce) && message === query(nonce)) return response(nonce);
}
