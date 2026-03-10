import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { env } from '../../config/env';

/**
 * Protects POST /calls/webhook* endpoints.
 * In production, WEBHOOK_SECRET must be set and X-Webhook-Secret header must match.
 * In development, if WEBHOOK_SECRET is unset, requests are allowed (optional).
 */
@Injectable()
export class WebhookSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (env.nodeEnv === 'production' && !env.webhookSecret?.trim()) {
      throw new UnauthorizedException('WEBHOOK_SECRET must be set in production');
    }
    if (!env.webhookSecret?.trim()) return true;
    const request = context.switchToHttp().getRequest();
    const header = request.headers?.['x-webhook-secret'];
    if (header !== env.webhookSecret) {
      throw new UnauthorizedException('Invalid or missing webhook secret');
    }
    return true;
  }
}
