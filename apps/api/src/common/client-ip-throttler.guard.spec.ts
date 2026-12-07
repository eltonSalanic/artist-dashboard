import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientIpThrottlerGuard } from './client-ip-throttler.guard.js';

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return 'pong';
  }
}

describe('ClientIpThrottlerGuard', () => {
  let app: INestApplication;
  let call: (ip: string) => Promise<number>;

  beforeEach(async () => {
    @Module({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 3 }])],
      controllers: [PingController],
      providers: [{ provide: APP_GUARD, useClass: ClientIpThrottlerGuard }],
    })
    class TestModule {}
    const moduleRef = await Test.createTestingModule({
      imports: [TestModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0);
    const url = `${await app.getUrl()}/ping`.replace('[::1]', 'localhost');
    call = async (ip) =>
      (await fetch(url, { headers: { 'x-real-ip': ip } })).status;
  });
  afterEach(() => app.close());

  it("counts each visitor by Railway's X-Real-IP, not the proxy's address", async () => {
    for (let i = 0; i < 3; i++) expect(await call('203.0.113.7')).toBe(200);
    expect(await call('203.0.113.7')).toBe(429);
    // Same socket (the "proxy"), different visitor: still let through.
    expect(await call('198.51.100.2')).toBe(200);
  });
});
