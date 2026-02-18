import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ViolationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: {
    callId: string;
    ruleId: string;
    userId: string;
    violationType: string;
    source?: 'simulation' | 'voice';
  }) {
    return this.prisma.violation.create({
      data: {
        callId: data.callId,
        ruleId: data.ruleId,
        userId: data.userId,
        violationType: data.violationType,
        source: data.source ?? 'voice',
      },
      include: { rule: true, call: true },
    });
  }

  /** Create violation for a call if one does not already exist for this rule (e.g. when saving call from dialer). */
  async createForCallIfNotExists(data: {
    callId: string;
    ruleId: string;
    userId: string;
    violationType: string;
    source?: 'simulation' | 'voice';
  }) {
    const existing = await this.prisma.violation.findFirst({
      where: { callId: data.callId, ruleId: data.ruleId },
    });
    if (existing) return existing;
    return this.create({ ...data, source: data.source ?? 'voice' });
  }

  async verify(id: string, verified: boolean) {
    return this.prisma.violation.update({
      where: { id },
      data: { verified },
    });
  }

  async verifyBulk(ids: string[], verified: boolean) {
    return this.prisma.violation.updateMany({
      where: { id: { in: ids } },
      data: { verified },
    });
  }

  async listRecent(filters: {
    orgId?: string | null;
    userId?: string;
    limit?: number;
  }) {
    const where: Record<string, unknown> = {};
    if (filters.orgId) {
      where.call = { organizationId: filters.orgId };
    }
    if (filters.userId) where.userId = filters.userId;

    const violations = await this.prisma.violation.findMany({
      where,
      take: filters.limit ?? 50,
      orderBy: { createdAt: 'desc' },
      include: {
        rule: true,
        call: { include: { transcripts: { orderBy: { timestamp: 'asc' }, take: 20 } } },
      },
    });

    const byRep = await this.prisma.violation.groupBy({
      by: ['userId'],
      where: filters.orgId ? { call: { organizationId: filters.orgId } } : undefined,
      _count: { id: true },
    });

    // Fetch rep names (Profile fullName, User email) for display
    const userIds = [...new Set(violations.map((v) => v.userId))];
    const profiles = await this.prisma.profile.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true, email: true },
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true },
    });
    const profileByUser = new Map(profiles.map((p) => [p.id, p]));
    const userByUser = new Map(users.map((u) => [u.id, u]));

    const violationsWithRep = violations.map((v) => {
      const profile = profileByUser.get(v.userId);
      const user = userByUser.get(v.userId);
      const repName = profile?.fullName ?? profile?.email ?? user?.email ?? v.userId;
      const repEmail = profile?.email ?? user?.email ?? null;
      return {
        ...v,
        repName,
        repEmail,
      };
    });

    const countsByRepWithName = byRep.map((r) => {
      const profile = profileByUser.get(r.userId);
      const user = userByUser.get(r.userId);
      const repName = profile?.fullName ?? profile?.email ?? user?.email ?? r.userId;
      return { ...r, repName };
    });

    return { violations: violationsWithRep, countsByRep: countsByRepWithName };
  }
}
