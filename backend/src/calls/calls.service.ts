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

  async create(data: CallCreateInput) {
    return this.prisma.call.create({
      data: {
        userId: data.userId,
        organizationId: data.organizationId ?? null,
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

  async listByOrg(organizationId: string, limit = 50, skip = 0) {
    return this.prisma.call.findMany({
      where: { organizationId },
      orderBy: { startedAt: 'desc' },
      skip,
      take: limit,
      include: { transcripts: { orderBy: { timestamp: 'asc' } } },
    });
  }

  async countByOrg(organizationId: string) {
    return this.prisma.call.count({ where: { organizationId } });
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
   * Today's goals stats for a rep: completed calls today, connects (duration > 0), qualified (outcome), booked (outcome).
   * Uses start of today in UTC for date boundary; org admins get aggregated stats for their org.
   */
  async getTodayStats(
    userId: string,
    options: { orgId?: string | null; platformRole?: string } = {},
  ): Promise<{ calls: number; connects: number; qualified: number; booked: number }> {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const isOrgScope = options.platformRole === 'admin' && options.orgId;
    const where = isOrgScope
      ? {
          organizationId: options.orgId,
          status: 'completed',
          endedAt: { gte: todayStart },
        }
      : {
          userId,
          status: 'completed',
          endedAt: { gte: todayStart },
        };

    const calls = await this.prisma.call.findMany({
      where,
      select: {
        id: true,
        duration: true,
        callOutcome: true,
      },
    });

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
    };
  }
}
