import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { env } from '../../config/env';

/**
 * Verifies RingCentral webhook requests via X-RingCentral-Signature (HMAC-SHA256).
 * When RINGCENTRAL_WEBHOOK_SECRET is set, the header must be present and match
 * HMAC-SHA256(JSON.stringify(body), secret). When secret is not set, all requests are allowed.
 */
@Injectable()
export class RingCentralWebhookGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const secret = env.ringcentralWebhookSecret?.trim();
    if (!secret) return true;

    const request = context.switchToHttp().getRequest();
    const signature = request.headers?.['x-ringcentral-signature'] as string | undefined;
    if (!signature?.trim()) {
      throw new UnauthorizedException('Missing X-RingCentral-Signature header');
    }

    const body = request.body;
    const payload =
      typeof body === 'string' ? body : JSON.stringify(body ?? {});
    const expected = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
    const provided = signature.replace(/^sha256=/, '').trim();
    if (provided.length !== 64 || !/^[a-f0-9]+$/i.test(provided)) {
      throw new UnauthorizedException('Invalid RingCentral webhook signature');
    }
    if (!crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided, 'hex'))) {
      throw new UnauthorizedException('Invalid RingCentral webhook signature');
    }
    return true;
  }
}
