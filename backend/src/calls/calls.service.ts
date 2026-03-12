import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type CallCreateInput = {
  userId: string;
  organizationId?: string | null;
  ringcentralCallId?: string | null;
};

export type CallUpdateInput = {
  status?: string;
  endedAt?: Date;
  duration?: number;
  complianceScore?: number;
  callOutcome?: string | null;
  callNotes?: string | null;
  recordingUrl?: string | null;
};

@Injectable()
export class CallsService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveEffectiveOrgId(userId: string, preferredOrgId?: string | null): Promise<string | null> {
    if (preferredOrgId) return preferredOrgId;
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { organizationId: true },
    });
    if (profile?.organizationId) return profile.organizationId;
    const membership = await this.prisma.organizationMember.findFirst({
      where: { userId },
      select: { orgId: true },
      orderBy: { createdAt: 'asc' },
    });
    return membership?.orgId ?? null;
  }

  async create(data: CallCreateInput) {
    const resolvedOrganizationId = await this.resolveEffectiveOrgId(
      data.userId,
      data.organizationId ?? null,
    );
    return this.prisma.call.create({
      data: {
        userId: data.userId,
        organizationId: resolvedOrganizationId,
        ringcentralCallId: data.ringcentralCallId ?? null,
        status: 'active',
      },
    });
  }

  async findByRingCentralId(ringcentralCallId: string) {
    return this.prisma.call.findFirst({
      where: { ringcentralCallId },
      include: { transcripts: true },
    });
  }

  async findById(id: string) {
    return this.prisma.call.findUnique({
      where: { id },
      include: {
        transcripts: { orderBy: { timestamp: 'asc' } },
        violations: { include: { rule: true } },
        assistantLogs: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  async update(id: string, data: CallUpdateInput) {
    return this.prisma.call.update({
      where: { id },
      data,
    });
  }

  async updateByRingCentralId(ringcentralCallId: string, data: CallUpdateInput) {
    const call = await this.findByRingCentralId(ringcentralCallId);
    if (!call) return null;
    return this.update(call.id, data);
  }

  async listByUser(userId: string, limit = 50, skip = 0) {
    return this.prisma.call.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      skip,
      take: limit,
      include: { transcripts: { orderBy: { timestamp: 'asc' } } },
    });
  }

  async countByUser(userId: string) {
    return this.prisma.call.count({ where: { userId } });
  }

  private async buildOrgCallWhere(organizationId: string) {
    const members = await this.prisma.organizationMember.findMany({
      where: { orgId: organizationId },
      select: { userId: true },
    });
    const userIds = [...new Set(members.map((member) => member.userId))];
    return {
      OR: [
        { organizationId },
        ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
      ],
    };
  }

  async listByOrg(organizationId: string, limit = 50, skip = 0) {
    const where = await this.buildOrgCallWhere(organizationId);
    return this.prisma.call.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      skip,
      take: limit,
      include: { transcripts: { orderBy: { timestamp: 'asc' } } },
    });
  }

  async countByOrg(organizationId: string) {
    const where = await this.buildOrgCallWhere(organizationId);
    return this.prisma.call.count({ where });
  }

  /** All calls (super_admin). */
  async listAll(limit = 50, skip = 0) {
    return this.prisma.call.findMany({
      orderBy: { startedAt: 'desc' },
      skip,
      take: limit,
      include: { transcripts: { orderBy: { timestamp: 'asc' } } },
    });
  }

  async countAll() {
    return this.prisma.call.count();
  }

  /** Attach user profile (fullName, email) to each call for admin/super_admin list views. */
  async attachUserProfiles<
    T extends { userId: string; user?: { id: string; fullName: string | null; email: string | null } },
  >(calls: T[]): Promise<T[]> {
    const userIds = [...new Set(calls.map((c) => c.userId))];
    if (userIds.length === 0) return calls;
    const profiles = await this.prisma.profile.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true, email: true },
    });
    const byId = new Map(profiles.map((p) => [p.id, { id: p.id, fullName: p.fullName, email: p.email }]));
    return calls.map((c) => ({
      ...c,
      user: byId.get(c.userId) ?? { id: c.userId, fullName: null, email: null },
    })) as T[];
  }

  async saveTranscripts(callId: string, transcripts: Array<{ speaker: string; text: string; timestamp: number }>) {
    if (transcripts.length === 0) return;
    await this.prisma.transcript.createMany({
      data: transcripts.map((t) => ({
        callId,
        speaker: t.speaker,
        text: t.text,
        timestamp: new Date(t.timestamp * 1000),
      })),
    });
  }

  /** Replace all transcripts for a call (e.g. when client sends final list on end to avoid duplicates with server-side buffer). */
  async replaceTranscripts(callId: string, transcripts: Array<{ speaker: string; text: string; timestamp: number }>) {
    await this.prisma.transcript.deleteMany({ where: { callId } });
    if (transcripts.length > 0) {
      await this.prisma.transcript.createMany({
        data: transcripts.map((t) => ({
          callId,
          speaker: t.speaker,
          text: t.text,
          timestamp: new Date(t.timestamp * 1000),
        })),
      });
    }
  }

  /**
   * Today's goals stats for a user: completed calls today, connects (duration > 0), qualified (outcome), booked (outcome).
   * Goals are user-specific counts, while targets/toggles still come from the user's effective organization settings.
   */
  async getTodayStats(
    userId: string,
    options: { orgId?: string | null; platformRole?: string } = {},
  ): Promise<{
    calls: number;
    connects: number;
    qualified: number;
    booked: number;
    targets: { calls: number; connects: number; qualified: number; booked: number };
    bookingsEnabled: boolean;
  }> {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const effectiveOrgId = await this.resolveEffectiveOrgId(userId, options.orgId ?? null);
    const where = {
      userId,
      status: 'completed',
      endedAt: { gte: todayStart },
    };

    const prisma = this.prisma as any;
    const userPerformanceSettings = prisma.userPerformanceSettings;
    const [calls, performance] = await Promise.all([
      this.prisma.call.findMany({
        where,
        select: {
          id: true,
          duration: true,
          callOutcome: true,
        },
      }),
      effectiveOrgId
        ? Promise.all([
            userPerformanceSettings?.findUnique
              ? userPerformanceSettings.findUnique({
              where: { orgId_userId: { orgId: effectiveOrgId, userId } },
              select: {
                callsGoal: true,
                connectsGoal: true,
                qualifiedGoal: true,
                bookedGoal: true,
                bookingsEnabled: true,
              },
            })
              : Promise.resolve(null),
            prisma.orgPerformanceSettings.findUnique({
              where: { orgId: effectiveOrgId },
              select: {
                callsGoal: true,
                connectsGoal: true,
                qualifiedGoal: true,
                bookedGoal: true,
                bookingsEnabled: true,
              },
            }),
          ]).then(([userPerformance, orgPerformance]) => userPerformance ?? orgPerformance)
        : Promise.resolve(null),
    ]);

    const connects = calls.filter((c) => (c.duration ?? 0) > 0).length;
    const qualified = calls.filter(
      (c) => c.callOutcome && c.callOutcome.toLowerCase().includes('qualified'),
    ).length;
    const booked = calls.filter(
      (c) =>
        c.callOutcome &&
        (c.callOutcome.toLowerCase().includes('booked') || c.callOutcome.toLowerCase().includes('conversion')),
    ).length;

    return {
      calls: calls.length,
      connects,
      qualified,
      booked,
      targets: {
        calls: performance?.callsGoal ?? 50,
        connects: performance?.connectsGoal ?? 20,
        qualified: performance?.qualifiedGoal ?? 5,
        booked: performance?.bookedGoal ?? 2,
      },
      bookingsEnabled: performance?.bookingsEnabled ?? true,
    };
  }

  async hasReachedDailyCallLimit(
    userId: string,
    options: { orgId?: string | null; platformRole?: string } = {},
  ): Promise<boolean> {
    const stats = await this.getTodayStats(userId, options);
    return stats.targets.calls > 0 && stats.calls >= stats.targets.calls;
  }
}
