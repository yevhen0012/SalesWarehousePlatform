import { Module } from '@nestjs/common';
import { SuperAdminController } from './super-admin.controller';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { WsModule } from '../ws/ws.module';

@Module({
  imports: [AuthModule, PrismaModule, WsModule],
  controllers: [SuperAdminController],
})
export class SuperAdminModule {}
