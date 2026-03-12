import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import safeRegex = require('safe-regex');
import { PrismaService } from '../prisma/prisma.service';

export type ComplianceRuleCreateInput = {
  orgId?: string | null;
  name: string;
  description?: string | null;
  category: string;
  ruleType?: string | null;
  jurisdiction?: string | null;
  severity: string;
  detectionPattern: string;
  remediationSteps?: string | null;
  active?: boolean;
};

export type ComplianceRuleUpdateInput = Partial<ComplianceRuleCreateInput>;

export const COMPLIANCE_CATEGORIES = [
  'Disclosure',
  'Prohibited Language',
  'Timing',
  'Consent',
  'Data Handling',
  'Licensing',
] as const;

export const COMPLIANCE_SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;

export const COMPLIANCE_JURISDICTIONS = ['UK', 'US', 'California', 'EU', 'Global'] as const;

@Injectable()
export class ComplianceRulesService {
  private readonly logger = new Logger(ComplianceRulesService.name);

  constructor(private readonly prisma: PrismaService) {}

  private validateDetectionPattern(pattern: string): void {
    try {
      if (!pattern || typeof pattern !== 'string') return;
      if (!safeRegex(pattern)) {
        throw new BadRequestException(
          'Detection pattern may be unsafe (ReDoS risk). Use a simpler regex without nested quantifiers or alternations.',
        );
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException('Invalid detection pattern.');
    }
  }

  async create(data: ComplianceRuleCreateInput) {
    this.validateDetectionPattern(data.detectionPattern);
    return this.prisma.complianceRule.create({
      data: {
        orgId: data.orgId ?? null,
        name: data.name,
        description: data.description ?? null,
        category: data.category,
        ruleType: data.ruleType ?? null,
        jurisdiction: data.jurisdiction ?? null,
        severity: data.severity,
        detectionPattern: data.detectionPattern,
        remediationSteps: data.remediationSteps ?? null,
        active: data.active ?? true,
      },
    });
  }

  async update(id: string, data: ComplianceRuleUpdateInput) {
    if (data.detectionPattern !== undefined) this.validateDetectionPattern(data.detectionPattern);
    return this.prisma.complianceRule.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.ruleType !== undefined && { ruleType: data.ruleType }),
        ...(data.jurisdiction !== undefined && { jurisdiction: data.jurisdiction }),
        ...(data.severity !== undefined && { severity: data.severity }),
        ...(data.detectionPattern !== undefined && { detectionPattern: data.detectionPattern }),
        ...(data.remediationSteps !== undefined && { remediationSteps: data.remediationSteps }),
        ...(data.active !== undefined && { active: data.active }),
      },
    });
  }

  async delete(id: string) {
    return this.prisma.complianceRule.delete({ where: { id } });
  }

  async findById(id: string) {
    return this.prisma.complianceRule.findUnique({
      where: { id },
      include: { _count: { select: { violations: true } } },
    });
  }

  async list(filters: {
    orgId?: string | null;
    category?: string;
    severity?: string;
    jurisdiction?: string;
    search?: string;
    active?: boolean;
  }) {
    const where: Record<string, unknown> = {};
    if (filters.orgId !== undefined) {
      where.orgId = filters.orgId;
    }
    if (filters.category) where.category = filters.category;
    if (filters.severity) where.severity = filters.severity;
    if (filters.jurisdiction) where.jurisdiction = filters.jurisdiction;
    if (filters.active !== undefined) where.active = filters.active;
    if (filters.search?.trim()) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [rules, counts] = await Promise.all([
      this.prisma.complianceRule.findMany({
        where,
        orderBy: [{ category: 'asc' }, { severity: 'desc' }, { name: 'asc' }],
        include: { _count: { select: { violations: true } } },
      }),
      this.prisma.complianceRule.groupBy({
        by: ['category'],
        where: filters.orgId !== undefined ? { orgId: filters.orgId } : undefined,
        _count: { id: true },
      }),
    ]);

    return { rules, countsByCategory: counts };
  }

  /**
   * Evaluate transcript against org's active rules.
   * - Prohibited Language: match = violation
   * - Other categories (Disclosure, Consent, etc.): match = satisfied
   */
  async evaluateTranscript(
    orgId: string | null,
    repTranscript: string,
    customerTranscript: string,
    aiTranscript = '',
  ): Promise<{
    satisfied: Array<{ id: string; name: string; category: string; severity: string }>;
    violated: Array<{ id: string; name: string; category: string; severity: string; matchedIn: string }>;
    score: number; // 0-100, based on satisfied required rules (excl. Prohibited Language)
  }> {
    // Fetch platform rules (orgId=null) + org rules separately and merge for reliable multi-tenant
    const platformRules = await this.prisma.complianceRule.findMany({
      where: { active: true, orgId: null },
      orderBy: [{ category: 'asc' }, { severity: 'desc' }, { name: 'asc' }],
    });
    const orgRules = orgId
      ? await this.prisma.complianceRule.findMany({
          where: { active: true, orgId },
          orderBy: [{ category: 'asc' }, { severity: 'desc' }, { name: 'asc' }],
        })
      : [];
    const rules = [
      ...platformRules,
      ...orgRules.filter((r) => !platformRules.some((p) => p.id === r.id)),
    ];

    const repText = (repTranscript ?? '').trim();
    const customerText = (customerTranscript ?? '').trim();
    const aiText = (aiTranscript ?? '').trim();

    const satisfied: Array<{ id: string; name: string; category: string; severity: string }> = [];
    const violated: Array<{ id: string; name: string; category: string; severity: string; matchedIn: string }> = [];

    const PROHIBITED_LANGUAGE = 'Prohibited Language';
    const requiredRules = rules.filter((r) => r.category !== PROHIBITED_LANGUAGE);

    for (const rule of rules) {
      try {
        // Use fresh RegExp per test to avoid global-flag lastIndex quirks
        const testRep = repText
          ? new RegExp(rule.detectionPattern, 'i').test(repText)
          : false;
        const testCustomer = customerText
          ? new RegExp(rule.detectionPattern, 'i').test(customerText)
          : false;
        const testAi = aiText
          ? new RegExp(rule.detectionPattern, 'i').test(aiText)
          : false;
        const match = testRep || testCustomer || testAi;

        if (!match) continue;

        const matchedSpeakers = [
          testRep ? 'rep' : null,
          testCustomer ? 'customer' : null,
          testAi ? 'ai' : null,
        ].filter(Boolean) as string[];
        const matchedIn = matchedSpeakers.length === 1 ? matchedSpeakers[0] : 'multiple';

        if (rule.category === PROHIBITED_LANGUAGE) {
          violated.push({
            id: rule.id,
            name: rule.name,
            category: rule.category,
            severity: rule.severity,
            matchedIn,
          });
        } else {
          satisfied.push({
            id: rule.id,
            name: rule.name,
            category: rule.category,
            severity: rule.severity,
          });
        }
      } catch (e) {
        this.logger.warn(`Invalid regex in rule "${rule.name}": ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    const satisfiedRequired = satisfied.filter((s) =>
      requiredRules.some((r) => r.id === s.id),
    ).length;
    const score =
      requiredRules.length === 0
        ? 100
        : Math.round((satisfiedRequired / requiredRules.length) * 100);

    return { satisfied, violated, score };
  }
}
