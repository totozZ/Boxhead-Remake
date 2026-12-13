// @vitest-environment node
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { discovery } from '../server/discovery';
import { answer, privateIPv4, query, response } from '../src/remake/lan';

it('only accepts literal private IPv4 addresses and versioned probes', () => {
  for (const ip of ['10.0.0.2','172.16.1.1','172.31.255.1','192.168.1.254']) expect(privateIPv4(ip)).toBe(true);
  for (const ip of ['127.0.0.1','8.8.8.8','172.32.0.1','192.168.1.300','10.1.2.01','10.1.2.3:80','10.1.2.3/path'])
    expect(privateIPv4(ip)).toBe(false);
  expect(answer('unknown')).toBeUndefined();
  expect(answer(query('wrong'))).toBeUndefined();
});

it('returns a matching nonce via a real loopback UDP socket', async () => {
  const host = discovery('127.0.0.1','255.0.0.0',0);
  const guest = createSocket('udp4');
  try {
    await once(host,'listening');
    const nonce = 'abc0123456789def';
    const reply = once(guest,'message');
    guest.send(query(nonce),host.address().port,'127.0.0.1');
    const [data,source] = await reply;
    expect(data.toString()).toBe(response(nonce));
    expect(source.port).toBe(host.address().port);
  } finally {
    guest.close();
    host.close();
  }
});
