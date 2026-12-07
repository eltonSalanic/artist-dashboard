import { isIP } from 'node:net';
import type { IncomingHttpHeaders } from 'node:http';
import { Logger } from '@nestjs/common';
import { normalizeIp } from '@nestjs/throttler';

/**
 * The header Railway's public edge sets to the caller's address. Railway
 * documents it for exactly this, and the edge overwrites any copy the caller
 * sent, so it can't be spoofed from outside.
 *
 * X-Forwarded-For is not used: behind Railway (and Fastly in front of it) it
 * can hold a chain of proxy hops, and neither its leftmost entry (anyone can
 * write it) nor its rightmost (a proxy, shared by everyone) is the visitor.
 * Express's `trust proxy` is left off for the same reason; nothing reads
 * `req.ip`, rate limits go through `clientIp()`.
 *
 * Only true while the API is reachable through Railway's public edge alone.
 * A request over Railway's private network or a TCP proxy skips the edge and
 * could carry its own X-Real-IP; the API has neither today.
 */
export const CLIENT_IP_HEADER = 'x-real-ip';

const logger = new Logger('ClientIp');
let warnedMissing = false;

/**
 * The visitor's address, for per-IP rate limits. IPv6 addresses are cut to
 * their /64, since one phone or home router holds a whole /64.
 *
 * Without the header (local dev, or the edge stopped sending it) this falls
 * back to the socket's address. Behind a proxy that is the proxy's, which
 * puts every visitor in one bucket, so that case is logged once in production.
 */
export function clientIp(
  headers: IncomingHttpHeaders | Headers,
  socketAddress: string | undefined,
): string {
  const raw =
    headers instanceof Headers
      ? headers.get(CLIENT_IP_HEADER)
      : headers[CLIENT_IP_HEADER];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (value && isIP(value)) return normalizeIp(value);

  if (!warnedMissing && process.env.NODE_ENV === 'production') {
    warnedMissing = true;
    logger.warn(
      `No ${CLIENT_IP_HEADER} header on a request; per-IP rate limits fall back to the socket address, which behind a proxy is shared by every visitor.`,
    );
  }
  return socketAddress ? normalizeIp(socketAddress) : 'unknown';
}
