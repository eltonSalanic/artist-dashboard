import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { clientIp } from './client-ip.js';

/**
 * Nest's ThrottlerGuard keyed on the visitor's real address. The stock guard
 * uses `req.ip`, which behind Railway's edge is the proxy's address (we don't
 * set Express's `trust proxy`, see client-ip.ts), so every visitor would
 * share one bucket.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, any>): Promise<string> {
    const request = req as Request;
    return Promise.resolve(
      clientIp(request.headers, request.socket?.remoteAddress),
    );
  }
}
