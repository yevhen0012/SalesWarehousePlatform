import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { env, AUTH_COOKIE_NAME } from '../../config/env';
import { JWTPayload } from '../types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;
    const headerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    const cookieToken = (request.cookies as Record<string, string>)?.[AUTH_COOKIE_NAME];
    const token = headerToken ?? cookieToken ?? null;

    if (!token) {
      throw new UnauthorizedException('Missing or invalid authorization');
    }

    try {
      const decoded = this.jwtService.verify<
        { sub: string; email?: string; platformRole?: JWTPayload['platformRole']; orgId?: string | null }
      >(token, { secret: env.sessionSecret });
      (request as Request & { user: JWTPayload }).user = {
        sub: decoded.sub,
        email: decoded.email,
        platformRole: decoded.platformRole,
        orgId: decoded.orgId ?? undefined,
      };
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
