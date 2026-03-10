import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/guards/platform-role.guard';
import { PlatformRoles } from '../common/decorators/platform-roles.decorator';
import { PlatformRole } from '../common/types';
import * as bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;

@Controller('super-admin')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('super_admin')
export class SuperAdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('organizations')
  async listOrganizations(
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, parseInt(pageStr ?? '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(limitStr ?? '50', 10) || 50));
    const skip = (page - 1) * limit;
    const [orgs, total] = await Promise.all([
      this.prisma.organization.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
        id: true,
        name: true,
        slug: true,
        industry: true,
        companySize: true,
        createdAt: true,
        _count: { select: { profiles: true, members: true } },
      },
    }),
      this.prisma.organization.count(),
    ]);
    type OrgWithCount = { id: string; name: string; slug: string; industry: string | null; companySize: string | null; createdAt: Date; _count: { profiles: number; members: number } };
    return {
      organizations: (orgs as OrgWithCount[]).map((o: OrgWithCount) => ({
        id: o.id,
        name: o.name,
        slug: o.slug,
        industry: o.industry ?? undefined,
        company_size: o.companySize ?? undefined,
        created_at: o.createdAt,
        user_count: o._count.profiles,
        member_count: o._count.members,
      })),
      total,
      page,
      limit,
    };
  }

  @Get('users')
  async listUsers(
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, parseInt(pageStr ?? '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(limitStr ?? '50', 10) || 50));
    const skip = (page - 1) * limit;
    const [profiles, total] = await Promise.all([
      this.prisma.profile.findMany({
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
        select: {
        id: true,
        email: true,
        fullName: true,
        platformRole: true,
        organizationId: true,
        organization: { select: { id: true, name: true, slug: true } },
      },
    }),
      this.prisma.profile.count(),
    ]);
    type ProfileWithOrg = { id: string; email: string | null; fullName: string | null; platformRole: string; organizationId: string | null; organization: { id: string; name: string; slug: string } | null };
    return {
      users: (profiles as ProfileWithOrg[]).map((p: ProfileWithOrg) => ({
        id: p.id,
        email: p.email ?? undefined,
        full_name: p.fullName ?? undefined,
        platform_role: p.platformRole,
        organization_id: p.organizationId ?? undefined,
        organization: p.organization
          ? { id: p.organization.id, name: p.organization.name, slug: p.organization.slug }
          : undefined,
      })),
      total,
      page,
      limit,
    };
  }

  @Post('create-user')
  async createUser(
    @Body('email') email: string,
    @Body('password') password: string,
    @Body('platformRole') platformRole: PlatformRole,
    @Body('organizationId') organizationId?: string | null,
  ) {
    const normalizedEmail = (email ?? '').trim().toLowerCase();
    if (!normalizedEmail) {
      throw new BadRequestException('Email is required');
    }
    const valid: PlatformRole[] = ['rep', 'admin', 'super_admin'];
    if (!platformRole || !valid.includes(platformRole)) {
      throw new BadRequestException('platformRole must be rep, admin, or super_admin');
    }
    if (platformRole !== 'super_admin' && !organizationId) {
      throw new BadRequestException('organizationId is required for rep and admin');
    }
    if (platformRole === 'super_admin' && organizationId) {
      throw new BadRequestException('Super Admin must not have an organization');
    }
    if (!password || password.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters');
    }
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException('A user with this email already exists');
    }
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await this.prisma.$transaction(async (tx: any) => {
      const u = await tx.user.create({
        data: { email: normalizedEmail, passwordHash },
        select: { id: true, email: true },
      });
      await tx.profile.create({
        data: {
          id: u.id,
          email: u.email ?? normalizedEmail,
          platformRole,
          organizationId: platformRole === 'super_admin' ? null : organizationId!,
        },
      });
      if (platformRole !== 'super_admin' && organizationId) {
        await tx.organizationMember.create({
          data: {
            orgId: organizationId,
            userId: u.id,
            role: platformRole === 'admin' ? 'admin' : 'member',
          },
        });
      }
      return u;
    });
    return {
      id: user.id,
      email: user.email ?? normalizedEmail,
      platformRole,
      organizationId: platformRole === 'super_admin' ? null : organizationId ?? null,
    };
  }
}
