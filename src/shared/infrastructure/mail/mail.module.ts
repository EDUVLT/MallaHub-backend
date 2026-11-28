import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { ConsoleMailSender } from './console-mail-sender.js';
import { MailSender } from '../../application/ports/mail-sender.js';
import { SmtpMailSender } from './smtp-mail-sender.js';

@Global()
@Module({
  providers: [
    {
      provide: MailSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): MailSender => {
        const host = config.get('SMTP_HOST', { infer: true });
        if (!host) return new ConsoleMailSender();
        return new SmtpMailSender({
          host,
          port: config.get('SMTP_PORT', { infer: true }),
          user: config.get('SMTP_USER', { infer: true }),
          pass: config.get('SMTP_PASS', { infer: true }),
          from: config.get('MAIL_FROM', { infer: true }),
        });
      },
    },
  ],
  exports: [MailSender],
})
export class MailModule {}
