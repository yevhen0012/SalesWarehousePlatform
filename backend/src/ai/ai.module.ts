import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CallsModule } from '../calls/calls.module';
import { AiController } from './ai.controller';
import { AiAssistantService } from './ai-assistant.service';

@Module({
  imports: [AuthModule, CallsModule],
  controllers: [AiController],
  providers: [AiAssistantService],
  exports: [AiAssistantService],
})
export class AiModule {}
