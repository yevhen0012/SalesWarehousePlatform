import { Module } from '@nestjs/common';
import { IntegrationsController } from './integrations.controller';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [IntegrationsController],
})
export class IntegrationsModule {}
