import {
  Body,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Put,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { createReadStream } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import type { Request, Response } from 'express';
import { answerPollSchema, type AnswerPollDto } from '@artist/shared';
import { Public } from '../auth/public.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { renderFillInPage, renderMissingPage } from './fill-in-page.js';
import { FILL_IN_ROUTE, fillInPath } from './fill-in-path.js';
import { FONT_DIR, FONT_FILES, previewPng } from './fill-in-preview.js';
import { PollsService } from './polls.service.js';

/** Tighter than the global limit: one person answering needs a handful. */
const LIMIT = { default: { ttl: 60_000, limit: 60 } };

/**
 * Where fill-ins answer: the page their link opens, its preview picture and
 * the answer itself. Public, because a fill-in has no account; the token in
 * the link is what says who they are. It shows the poll and their own answer,
 * never the band's.
 */
@Controller(FILL_IN_ROUTE)
@Public()
@Throttle(LIMIT)
export class FillInsController {
  constructor(
    private readonly polls: PollsService,
    private readonly config: ConfigService,
  ) {}

  @Get('assets/:file')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  font(@Param('file') file: string): StreamableFile {
    const known = FONT_FILES.find((name) => name === file);
    if (!known) throw new NotFoundException();
    return new StreamableFile(createReadStream(resolve(FONT_DIR, known)), {
      type: 'font/ttf',
    });
  }

  @Get(':token')
  async page(
    @Param('token') token: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const nonce = randomBytes(16).toString('base64');
    let status = 200;
    let html: string;
    try {
      html = renderFillInPage(await this.polls.fillInPlace(token), {
        nonce,
        url: `${this.origin(request)}${fillInPath(token)}`,
      });
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      status = 404;
      html = renderMissingPage(nonce);
    }
    response
      .status(status)
      .set({
        'Content-Security-Policy': [
          "default-src 'none'",
          `script-src 'nonce-${nonce}'`,
          `style-src 'nonce-${nonce}'`,
          "font-src 'self'",
          "connect-src 'self'",
          "base-uri 'none'",
          "form-action 'none'",
          "frame-ancestors 'none'",
        ].join('; '),
        // The address is the secret: keep it out of caches and referrers.
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      })
      .type('html')
      .send(html);
  }

  @Get(':token/preview.png')
  @Header('Cache-Control', 'private, max-age=300')
  @Header('X-Robots-Tag', 'noindex')
  async preview(@Param('token') token: string): Promise<StreamableFile> {
    const png = await previewPng(await this.polls.fillInPlace(token));
    return new StreamableFile(png, { type: 'image/png' });
  }

  @Put(':token/answer')
  async answer(
    @Param('token') token: string,
    @Body(new ZodValidationPipe(answerPollSchema)) dto: AnswerPollDto,
  ): Promise<{ saved: true }> {
    await this.polls.answerAsFillIn(token, dto);
    return { saved: true };
  }

  /**
   * The API's own address. Hosted, that's API_URL; in development the phone
   * reaches it by LAN address or tunnel, so it's whatever was asked for.
   */
  private origin(request: Request): string {
    const { APP_ENV } = process.env;
    const configured = this.config.get<string>('API_URL');
    if (configured && APP_ENV && APP_ENV !== 'development') {
      return configured.replace(/\/+$/, '');
    }
    const forwarded = request.headers['x-forwarded-proto'];
    const protocol = forwarded === 'https' ? 'https' : request.protocol;
    return `${protocol}://${request.headers.host ?? 'localhost'}`;
  }
}
