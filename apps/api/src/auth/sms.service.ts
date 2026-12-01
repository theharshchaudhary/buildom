import { Injectable, Logger } from '@nestjs/common';
import { config } from '../config';

/**
 * Sends SMS. "console" prints to the log (dev only; config.ts refuses it in
 * production). "sparrow" uses Sparrow SMS, a Nepal gateway. Aakash SMS or
 * another provider can be added the same way.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger('SMS');

  async send(to: string, text: string): Promise<void> {
    if (config.smsProvider === 'console') {
      this.logger.log(`[dev SMS to ${to}] ${text}`);
      return;
    }
    // Sparrow expects the local 10-digit number.
    const local = to.replace(/^\+977/, '');
    const res = await fetch('https://api.sparrowsms.com/v2/sms/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: config.sparrowToken, from: config.sparrowFrom, to: local, text }),
    });
    if (!res.ok) {
      this.logger.error(`Sparrow SMS failed: ${res.status} ${await res.text()}`);
      throw new Error('SMS send failed');
    }
  }
}
