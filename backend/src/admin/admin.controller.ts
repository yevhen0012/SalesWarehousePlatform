import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { Profile } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { PermissionsService } from '../permissions/permissions.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/guards/platform-role.guard';
import { PlatformRoles } from '../common/decorators/platform-roles.decorator';
import { CurrentUser } from '../common/decorators/user.decorator';
import { PlatformRole } from '../common/types';
import { JWTPayload } from '../common/types';
import { WSGateway } from '../ws/ws.gateway';

@Controller('admin')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly permissions: PermissionsService,
    private readonly wsGateway: WSGateway,
  ) {}

  @Patch('users/:userId/platform-role')
  @PlatformRoles('super_admin')
  async setPlatformRole(
    @Param('userId') userId: string,
    @Body('platformRole') platformRole: PlatformRole,
  ) {
    const valid: PlatformRole[] = ['rep', 'admin', 'super_admin'];
    if (!platformRole || !valid.includes(platformRole)) {
      throw new BadRequestException('platformRole must be rep, admin, or super_admin');
    }
    await this.prisma.profile.upsert({
      where: { id: userId },
      create: { id: userId, platformRole },
      update: { platformRole },
    });
    this.wsGateway.sendToUser(userId, { type: 'user-update' });
    return { ok: true, platformRole };
  }

  @Get('users')
  @PlatformRoles('admin', 'super_admin')
  async listUsers(
    @CurrentUser() user: JWTPayload,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const isSuperAdmin = user.platformRole === 'super_admin';
    const orgId = user.orgId ?? undefined;
    if (!isSuperAdmin && !orgId) {
      throw new ForbiddenException('Organization context required');
    }
    const page = Math.max(1, parseInt(pageStr ?? '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(limitStr ?? '50', 10) || 50));
    const skip = (page - 1) * limit;
    const where = isSuperAdmin ? undefined : { organizationId: orgId };
    const [profiles, total] = await Promise.all([
      this.prisma.profile.findMany({
        where: where as any,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
        select: { id: true, email: true, fullName: true, platformRole: true, provider: true, active: true },
      }),
      this.prisma.profile.count({ where: where as any }),
    ]);
    return {
      users: profiles.map((p: Pick<Profile, 'id' | 'email' | 'fullName' | 'platformRole' | 'provider' | 'active'>) => ({
        id: p.id,
        email: p.email ?? undefined,
        full_name: p.fullName ?? undefined,
        platform_role: p.platformRole,
        provider: p.provider ?? undefined,
        active: p.active,
      })),
      total,
      page,
      limit,
    };
  }

  @Delete('users/:userId')
  @PlatformRoles('super_admin')
  async removeUser(@Param('userId') userId: string, @CurrentUser() currentUser: JWTPayload) {
    if (userId === currentUser.sub) {
      throw new BadRequestException('You cannot remove your own account');
    }
    const prisma = this.prisma as any;
    await this.prisma.$transaction([
      prisma.organizationMember.deleteMany({ where: { userId } }),
      prisma.ringcentralToken.deleteMany({ where: { userId } }),
      prisma.userNotificationSettings.deleteMany({ where: { userId } }),
      prisma.profile.deleteMany({ where: { id: userId } }),
      prisma.user.deleteMany({ where: { id: userId } }),
    ]);
    return { ok: true };
  }

  @Get('permissions')
  @PlatformRoles('admin', 'super_admin')
  async listPermissions(@Query('category') category?: string) {
    return this.permissions.listPermissions(category ?? undefined);
  }

  @Get('roles')
  @PlatformRoles('admin', 'super_admin')
  async listRolesWithPermissions() {
    return this.permissions.listRolesWithPermissions();
  }

  @Post('permissions')
  @PlatformRoles('admin', 'super_admin')
  async createPermission(
    @Body()
    body: { key: string; name: string; description?: string; category?: string },
  ) {
    return this.permissions.createPermission({
      key: body.key,
      name: body.name,
      description: body.description ?? null,
      category: body.category ?? null,
    });
  }

  @Post('roles')
  @PlatformRoles('admin', 'super_admin')
  async createRole(
    @Body()
    body: { key: string; name: string; description?: string },
  ) {
    return this.permissions.createRole({
      key: body.key,
      name: body.name,
      description: body.description ?? null,
    });
  }

  @Patch('roles/:id/permissions')
  @PlatformRoles('admin', 'super_admin')
  async setRolePermissions(
    @Param('id') id: string,
    @Body() body: { permissionIds: string[] },
  ) {
    const permissionIds = Array.isArray(body?.permissionIds) ? body.permissionIds : [];
    return this.permissions.setRolePermissions(id, permissionIds);
  }

  @Patch('permissions/:id')
  @PlatformRoles('admin', 'super_admin')
  async updatePermission(
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; category?: string },
  ) {
    return this.permissions.updatePermission(id, {
      name: body.name,
      description: body.description ?? null,
      category: body.category ?? null,
    });
  }

  @Delete('permissions/:id')
  @PlatformRoles('admin', 'super_admin')
  async deletePermission(@Param('id') id: string) {
    return this.permissions.deletePermission(id);
  }

  @Patch('roles/:id')
  @PlatformRoles('admin', 'super_admin')
  async updateRole(
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string },
  ) {
    return this.permissions.updateRole(id, {
      name: body.name,
      description: body.description ?? null,
    });
  }

  @Delete('roles/:id')
  @PlatformRoles('admin', 'super_admin')
  async deleteRole(@Param('id') id: string) {
    return this.permissions.deleteRole(id);
  }

  @Post('invite-user')
  @PlatformRoles('admin', 'super_admin')
  async inviteUser(
    @CurrentUser() user: JWTPayload,
    @Body('email') email: string,
    @Body('organizationId') bodyOrgId?: string,
  ) {
    const isSuperAdmin = user.platformRole === 'super_admin';
    const orgId = isSuperAdmin ? bodyOrgId : (user.orgId ?? undefined);
    if (!orgId) {
      throw new BadRequestException(
        isSuperAdmin ? 'organizationId is required for invite' : 'Organization context required',
      );
    }
    const result = await this.authService.inviteUser(user.sub, email, orgId);
    if ('error' in result) {
      throw new BadRequestException(result.error);
    }
    return { message: result.message, inviteLink: result.inviteLink };
  }
}
