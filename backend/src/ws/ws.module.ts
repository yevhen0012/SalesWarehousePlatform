import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { CallsModule } from '../calls/calls.module';
import { TranscriptionModule } from '../transcription/transcription.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { AssemblyAIModule } from '../assemblyai/assemblyai.module';
import { AiModule } from '../ai/ai.module';
import { WSGateway } from './ws.gateway';

@Module({
  imports: [AuthModule, PrismaModule, CallsModule, TranscriptionModule, ComplianceModule, AssemblyAIModule, AiModule],
  providers: [WSGateway],
  exports: [WSGateway],
})
export class WsModule {}
