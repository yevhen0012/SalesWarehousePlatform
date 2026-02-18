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

  async listByUser(userId: string, limit = 50) {
    return this.prisma.call.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      take: limit,
      include: { transcripts: { orderBy: { timestamp: 'asc' } } },
    });
  }

  async listByOrg(organizationId: string, limit = 50) {
    return this.prisma.call.findMany({
      where: { organizationId },
      orderBy: { startedAt: 'desc' },
      take: limit,
      include: { transcripts: { orderBy: { timestamp: 'asc' } } },
    });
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
}
