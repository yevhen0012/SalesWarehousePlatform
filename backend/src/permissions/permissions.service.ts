import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformRole } from '../common/types';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns permission keys for a platform role (from Role.key = platformRole).
   * Used for /me and for permission-based UI. Expandable: new permissions/roles in DB are picked up.
   */
  async getPermissionKeysForRole(platformRole: PlatformRole | null | undefined): Promise<string[]> {
    if (!platformRole) return [];
    const role = await this.prisma.role.findUnique({
      where: { key: platformRole },
      select: {
        permissions: {
          select: { permission: { select: { key: true } } },
        },
      },
    });
    if (!role) return [];
    return role.permissions.map((rp) => rp.permission.key);
  }

  /** List all permissions (for admin UI). */
  async listPermissions(category?: string) {
    return this.prisma.permission.findMany({
      where: category ? { category } : undefined,
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
      select: { id: true, key: true, name: true, description: true, category: true },
    });
  }

  /** List all roles with their permission keys (for admin UI). */
  async listRolesWithPermissions() {
    const roles = await this.prisma.role.findMany({
      orderBy: { key: 'asc' },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        permissions: {
          select: { permission: { select: { id: true, key: true, name: true, category: true } } },
        },
      },
    });
    return roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      permissionKeys: r.permissions.map((p) => p.permission.key),
      permissions: r.permissions.map((p) => p.permission),
    }));
  }

  /** Create a new permission. Key must be unique (e.g. "area:action"). */
  async createPermission(data: {
    key: string;
    name: string;
    description?: string | null;
    category?: string | null;
  }) {
    const key = (data.key ?? '').trim().toLowerCase().replace(/\s+/g, '_');
    if (!key) throw new BadRequestException('Permission key is required');
    const existing = await this.prisma.permission.findUnique({ where: { key } });
    if (existing) throw new BadRequestException(`Permission with key "${key}" already exists`);
    return this.prisma.permission.create({
      data: {
        key,
        name: (data.name ?? key).trim(),
        description: data.description?.trim() || null,
        category: data.category?.trim() || null,
      },
      select: { id: true, key: true, name: true, description: true, category: true },
    });
  }

  /** Create a new role. Key must be unique. */
  async createRole(data: { key: string; name: string; description?: string | null }) {
    const key = (data.key ?? '').trim().toLowerCase().replace(/\s+/g, '_');
    if (!key) throw new BadRequestException('Role key is required');
    const existing = await this.prisma.role.findUnique({ where: { key } });
    if (existing) throw new BadRequestException(`Role with key "${key}" already exists`);
    return this.prisma.role.create({
      data: {
        key,
        name: (data.name ?? key).trim(),
        description: data.description?.trim() || null,
      },
      select: { id: true, key: true, name: true, description: true },
    });
  }

  /** Update a permission (name, description, category). Key is immutable. */
  async updatePermission(
    id: string,
    data: { name?: string; description?: string | null; category?: string | null },
  ) {
    const perm = await this.prisma.permission.findUnique({ where: { id } });
    if (!perm) throw new NotFoundException('Permission not found');
    return this.prisma.permission.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(data.description !== undefined && { description: data.description?.trim() || null }),
        ...(data.category !== undefined && { category: data.category?.trim() || null }),
      },
      select: { id: true, key: true, name: true, description: true, category: true },
    });
  }

  /** Delete a permission. Removes from all role assignments (cascade). */
  async deletePermission(id: string) {
    const perm = await this.prisma.permission.findUnique({ where: { id } });
    if (!perm) throw new NotFoundException('Permission not found');
    await this.prisma.permission.delete({ where: { id } });
    return { ok: true };
  }

  /** Update a role (name, description). Key is immutable. */
  async updateRole(id: string, data: { name?: string; description?: string | null }) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('Role not found');
    return this.prisma.role.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(data.description !== undefined && { description: data.description?.trim() || null }),
      },
      select: { id: true, key: true, name: true, description: true },
    });
  }

  /** Delete a role. Cannot delete built-in roles (rep, admin, super_admin). */
  async deleteRole(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException('Role not found');
    const builtIn = ['rep', 'admin', 'super_admin'];
    if (builtIn.includes(role.key)) {
      throw new BadRequestException(`Cannot delete built-in role "${role.key}"`);
    }
    await this.prisma.role.delete({ where: { id } });
    return { ok: true };
  }

  /** Replace all permissions assigned to a role. permissionIds = array of permission ids. */
  async setRolePermissions(roleId: string, permissionIds: string[]) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException('Role not found');
    const uniqueIds = [...new Set(permissionIds)];
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      ...(uniqueIds.length > 0
        ? [
            this.prisma.rolePermission.createMany({
              data: uniqueIds.map((permissionId) => ({ roleId, permissionId })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ] as const);
    const roles = await this.listRolesWithPermissions();
    return roles.find((r) => r.id === roleId) ?? { id: role.id, key: role.key, name: role.name, description: role.description, permissionKeys: [], permissions: [] };
  }
}
