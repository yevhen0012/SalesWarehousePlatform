import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ConfigModule } from './config/config.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { HealthModule } from './health/health.module';
import { MeModule } from './me/me.module';
import { OrgsModule } from './orgs/orgs.module';
import { AdminModule } from './admin/admin.module';
import { SuperAdminModule } from './super-admin/super-admin.module';
import { WsModule } from './ws/ws.module';
import { SettingsModule } from './settings/settings.module';
import { EmailModule } from './email/email.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { CallsModule } from './calls/calls.module';
import { ComplianceModule } from './compliance/compliance.module';
import { PermissionsModule } from './permissions/permissions.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 60000, limit: 120 },
      { name: 'medium', ttl: 60000, limit: 300 },
    ]),
    ConfigModule,
    PrismaModule,
    EmailModule,
    AuthModule,
    HealthModule,
    PermissionsModule,
    MeModule,
    OrgsModule,
    AdminModule,
    SuperAdminModule,
    WsModule,
    SettingsModule,
    IntegrationsModule,
    CallsModule,
    ComplianceModule,
    AiModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
