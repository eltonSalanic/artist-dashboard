import { clientIp } from './client-ip.js';

describe('clientIp', () => {
  it("uses Railway's X-Real-IP", () => {
    expect(clientIp({ 'x-real-ip': '203.0.113.7' }, '10.0.0.1')).toBe(
      '203.0.113.7',
    );
  });

  it('ignores X-Forwarded-For, whose entries a caller or a proxy wrote', () => {
    expect(
      clientIp(
        {
          'x-forwarded-for': '1.2.3.4, 151.101.1.1',
          'x-real-ip': '203.0.113.7',
        },
        '10.0.0.1',
      ),
    ).toBe('203.0.113.7');
    expect(clientIp({ 'x-forwarded-for': '1.2.3.4' }, '127.0.0.1')).toBe(
      '127.0.0.1',
    );
  });

  it('reads Fetch Headers too (Better Auth hands those over)', () => {
    expect(
      clientIp(new Headers({ 'x-real-ip': '203.0.113.7' }), undefined),
    ).toBe('203.0.113.7');
  });

  it('falls back to the socket without a usable header', () => {
    expect(clientIp({ 'x-real-ip': 'not-an-ip' }, '127.0.0.1')).toBe(
      '127.0.0.1',
    );
    expect(clientIp({}, undefined)).toBe('unknown');
  });

  it('groups an IPv6 visitor by their /64', () => {
    expect(clientIp({ 'x-real-ip': '2001:db8:1:2:aaaa::1' }, undefined)).toBe(
      clientIp({ 'x-real-ip': '2001:db8:1:2:bbbb::9' }, undefined),
    );
  });
});
