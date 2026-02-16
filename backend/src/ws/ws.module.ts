import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { CallsModule } from '../calls/calls.module';
import { TranscriptionModule } from '../transcription/transcription.module';
import { WsGateway } from './ws.gateway';

@Module({
  imports: [AuthModule, PrismaModule, CallsModule, TranscriptionModule],
  providers: [WsGateway],
  exports: [WsGateway],
})
export class WsModule {}
