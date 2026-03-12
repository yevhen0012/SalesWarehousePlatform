import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/guards/platform-role.guard';
import { CurrentUser } from '../common/decorators/user.decorator';
import { PlatformRoles } from '../common/decorators/platform-roles.decorator';
import { JWTPayload } from '../common/types';
import {
  ComplianceRulesService,
  type ComplianceRuleUpdateInput,
} from './compliance-rules.service';
import { ViolationsService } from './violations.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('compliance')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class ComplianceController {
  constructor(
    private readonly rules: ComplianceRulesService,
    private readonly violations: ViolationsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('rules')
  @PlatformRoles('admin', 'super_admin')
  async listRules(
    @CurrentUser() user: JWTPayload,
    @Query('category') category?: string,
    @Query('severity') severity?: string,
    @Query('jurisdiction') jurisdiction?: string,
    @Query('search') search?: string,
    @Query('active') active?: string,
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const orgId = user.platformRole === 'super_admin' ? null : user.orgId ?? null;
    return this.rules.list({
      orgId,
      category,
      severity,
      jurisdiction,
      search,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
    });
  }

  @Post('rules')
  @PlatformRoles('admin', 'super_admin')
  async createRule(
    @CurrentUser() user: JWTPayload,
    @Body()
    body: {
      name: string;
      description?: string;
      category: string;
      ruleType?: string;
      jurisdiction?: string;
      severity: string;
      detectionPattern: string;
      remediationSteps?: string;
      active?: boolean;
    },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const orgId = user.platformRole === 'super_admin' ? null : user.orgId ?? null;
    return this.rules.create({
      ...body,
      orgId,
    });
  }

  @Patch('rules/:id')
  @PlatformRoles('admin', 'super_admin')
  async updateRule(
    @CurrentUser() user: JWTPayload,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.rules.update(id, body as ComplianceRuleUpdateInput);
  }

  @Delete('rules/:id')
  @PlatformRoles('admin', 'super_admin')
  async deleteRule(@CurrentUser() user: JWTPayload, @Param('id') id: string) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.rules.delete(id);
  }

  @Get('violations')
  @PlatformRoles('admin', 'super_admin')
  async listViolations(
    @CurrentUser() user: JWTPayload,
    @Query('userId') userId?: string,
    @Query('limit') limit?: string,
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const orgId = user.platformRole === 'super_admin' ? null : user.orgId ?? null;
    return this.violations.listRecent({
      orgId: orgId ?? undefined,
      userId,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Patch('violations/:id/verify')
  @PlatformRoles('admin', 'super_admin')
  async verifyViolation(
    @CurrentUser() user: JWTPayload,
    @Param('id') id: string,
    @Body() body: { verified: boolean },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.violations.verify(id, body.verified ?? true);
  }

  @Patch('violations/bulk-verify')
  @PlatformRoles('admin', 'super_admin')
  async bulkVerifyViolations(
    @CurrentUser() user: JWTPayload,
    @Body() body: { ids: string[]; verified: boolean },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    return this.violations.verifyBulk(body.ids ?? [], body.verified ?? true);
  }

  @Post('simulate')
  @PlatformRoles('admin', 'super_admin', 'rep')
  async simulateTranscript(
    @CurrentUser() user: JWTPayload,
    @Body() body: { repTranscript?: string; customerTranscript?: string; aiTranscript?: string },
  ) {
    if (!user?.sub) throw new UnauthorizedException('Authentication required');
    const orgId = user.platformRole === 'super_admin' ? null : user.orgId ?? null;
    const result = await this.rules.evaluateTranscript(
      orgId,
      body.repTranscript ?? '',
      body.customerTranscript ?? '',
      body.aiTranscript ?? '',
    );
    // Do not save violations here; only return the evaluation result for display (e.g. dialer alert).
    // Violations are saved only when the user clicks Save Call (PATCH /calls/:id with violations).
    return result;
  }
}
