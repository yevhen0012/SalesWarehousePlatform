import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ComplianceController } from './compliance.controller';
import { ComplianceRulesService } from './compliance-rules.service';
import { ViolationsService } from './violations.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ComplianceController],
  providers: [ComplianceRulesService, ViolationsService],
  exports: [ComplianceRulesService, ViolationsService],
})
export class ComplianceModule {}
