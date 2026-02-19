import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { MeController } from './me.controller';

@Module({
  imports: [AuthModule, PrismaModule, PermissionsModule],
  controllers: [MeController],
})
export class MeModule {}
