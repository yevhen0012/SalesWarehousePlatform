import { Module } from '@nestjs/common';
import { AssemblyAIStreamingService } from './assemblyai-streaming.service';

@Module({
  providers: [AssemblyAIStreamingService],
  exports: [AssemblyAIStreamingService],
})
export class AssemblyAIModule {}
