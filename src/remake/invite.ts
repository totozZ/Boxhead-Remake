export const roomPrefix = (value: string) => /^(0[1-9]|1[0-8])[0-6]$/.test(value);
export const validRoom = (value: string) => roomPrefix(value.slice(0,3)) && /^[0-9]{6}$/.test(value.slice(3));

// Extract only a room number. Never navigate to a pasted host or forward its other parameters.
export function inviteCode(text: string): string {
  if (text.length > 512) return '';
  const input = text.trim().replace(/[０-９]/g, c => String(c.charCodeAt(0)-0xff10));
  const direct = /^(?:Boxhead [双多]人合作 · |房间[号]?\s*[:：]?\s*)?(\d{3}[ -]?\d{3}[ -]?\d{3})$/i.exec(input);
  if (direct) {
    const code = direct[1].replace(/[ -]/g,'');
    return validRoom(code) ? code : '';
  }
  const link = /^(?:https?:\/\/[^\s/?#]+\/)?\?([^\s#?]+)(?:#\S*)?$/i.exec(input);
  const compact=link?.[1].match(/^i=(\d{9})[a-f0-9]{48}$/);
  if (compact) return validRoom(compact[1])?compact[1]:'';
  const fields = (link?.[1] ?? input).split('&');
  if (!link && !/^room=\d{9}$/.test(input)) return '';
  const codes = fields.filter(field => /^(online|room)=/.test(field) && !/^room=\d{1,2}$/.test(field));
  const code = codes.length === 1 ? codes[0].slice(codes[0].indexOf('=')+1) : '';
  return validRoom(code) ? code : '';
}
