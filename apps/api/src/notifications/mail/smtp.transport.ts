import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { MailTransport, OutgoingMail } from './mail-transport.js';

/**
 * Development transport, pointed at Mailpit from docker-compose.yml (SMTP on
 * 1025, inbox at http://localhost:8025). Mailpit accepts mail for any address
 * and forwards none of it, which is what makes it safe to run the destructive
 * demo seed against: nothing can reach a real inbox.
 */
@Injectable()
export class SmtpTransport implements MailTransport {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    this.transporter = createTransport({
      host: config.get<string>('SMTP_HOST') ?? '127.0.0.1',
      port: Number(config.get<string>('SMTP_PORT') ?? 1025),
      // Mailpit speaks plaintext and wants no credentials.
      secure: false,
      ignoreTLS: true,
    });
    this.from = config.get<string>('MAIL_FROM') ?? 'Band Wall <dev@localhost>';
  }

  async send(mail: OutgoingMail): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: mail.unsubscribePostUrl
        ? { 'List-Unsubscribe': `<${mail.unsubscribePostUrl}>` }
        : undefined,
    });
  }
}
