import { Injectable } from '@nestjs/common';

type TranscriptEntry = { speaker: string; text: string; timestamp?: number };
type RecentCall = {
  status?: string | null;
  duration?: number | null;
  complianceScore?: number | null;
  callOutcome?: string | null;
  callNotes?: string | null;
  transcripts?: Array<{ speaker: string; text: string }>;
};
type TodayStats = {
  calls: number;
  connects: number;
  qualified: number;
  booked: number;
  targets: { calls: number; connects: number; qualified: number; booked: number };
};

@Injectable()
export class AiAssistantService {
  generateRealtimeAssistantMessage(input: {
    repTranscript?: string;
    customerTranscript?: string;
    aiTranscript?: string;
    violatedRules?: Array<{ name: string; matchedIn?: string }>;
  }): string {
    const rep = (input.repTranscript ?? '').trim();
    const customer = (input.customerTranscript ?? '').trim();
    const ai = (input.aiTranscript ?? '').trim();
    const combined = `${rep} ${customer} ${ai}`.trim().toLowerCase();
    const latestCustomer = customer.split(/[.!?]/).map((part) => part.trim()).filter(Boolean).slice(-1)[0] ?? '';
    const violated = input.violatedRules ?? [];

    if (violated.length > 0) {
      const first = violated[0];
      return `Compliance issue flagged: ${first.name}${first.matchedIn ? ` (${first.matchedIn})` : ''}. Correct it on the next response before continuing the pitch.`;
    }
    if (!combined) {
      return 'AI response: start with a short introduction, state the purpose clearly, and ask one open discovery question.';
    }
    if (combined.includes('price') || combined.includes('cost') || combined.includes('pricing')) {
      return 'AI response: the customer is focused on price. Tie cost to ROI or time saved before giving more detail.';
    }
    if (combined.includes('busy') || combined.includes('not interested')) {
      return 'AI response: acknowledge the objection, shorten the pitch, and offer a better follow-up time.';
    }
    if (combined.includes('who is this') || combined.includes('how did you get my number')) {
      return 'AI response: re-establish trust with a clearer introduction, why you are calling, and a quick permission check.';
    }
    if (combined.includes('recording') || combined.includes('recorded')) {
      return 'AI response: compliance disclosure is covered. Move into discovery and uncover the customer’s current process.';
    }
    if (latestCustomer) {
      return `AI response: address the customer’s latest point, "${latestCustomer}", then ask a follow-up question to move the conversation forward.`;
    }
    return 'AI response: summarize the customer’s last point and guide the call toward a concrete next step.';
  }

  generateAssistantReply(input: { query: string; transcripts?: TranscriptEntry[] }): string {
    const query = input.query.trim();
    if (!query) return '';

    const transcriptText = (input.transcripts ?? [])
      .map((entry) => `${entry.speaker}: ${entry.text}`)
      .join(' ')
      .toLowerCase();
    const lower = query.toLowerCase();

    if (lower.includes('price') || lower.includes('cost')) {
      return 'Pricing depends on seats, onboarding scope, and reporting needs. I can walk you through the best fit once I understand your setup.';
    }
    if (lower.includes('implementation') || lower.includes('onboard')) {
      return 'Implementation usually starts with discovery, then setup, integrations, and rep onboarding. Most teams can move quickly once requirements are clear.';
    }
    if (lower.includes('integrat')) {
      return 'We can connect call activity into your current workflow so your team gets visibility without extra admin work.';
    }
    if (lower.includes('security') || lower.includes('compliance')) {
      return 'We support role-based access, auditable call records, and structured transcript handling so teams can operate with stronger control and visibility.';
    }
    if (transcriptText.includes('busy') || transcriptText.includes('not interested')) {
      return 'I understand the timing may not be ideal. If it helps, I can keep this brief and focus only on whether this is worth revisiting later.';
    }
    if (transcriptText.includes('who is this') || transcriptText.includes('how did you get my number')) {
      return 'Absolutely. I am calling because we help teams improve call quality and compliance, and I wanted to see if a short introduction would be useful.';
    }

    return `Here is a concise response you can use: ${query}. I can tailor it further around pricing, implementation, integrations, or compliance if needed.`;
  }

  generateRealtimeSuggestion(input: {
    repTranscript?: string;
    customerTranscript?: string;
    aiTranscript?: string;
  }): string {
    const rep = (input.repTranscript ?? '').trim();
    const customer = (input.customerTranscript ?? '').trim();
    const ai = (input.aiTranscript ?? '').trim();
    const combined = `${rep} ${customer} ${ai}`.trim().toLowerCase();

    if (!combined) {
      return 'Start with a warm introduction, then ask one open discovery question.';
    }
    if (combined.includes('price') || combined.includes('cost') || combined.includes('pricing')) {
      return 'Sales prompt: connect pricing to ROI or time saved before moving into package detail.';
    }
    if (combined.includes('busy') || combined.includes('not interested')) {
      return 'Sales prompt: acknowledge the objection, shorten the pitch, and offer a better follow-up time.';
    }
    if (combined.includes('recording') || combined.includes('recorded')) {
      return 'Compliance prompt: recording disclosure is covered, so move into value and discovery next.';
    }
    if (combined.includes('how') || combined.includes('what') || combined.includes('tell me')) {
      return 'Sales prompt: answer directly, then ask a follow-up question to uncover urgency or buying criteria.';
    }
    if (customer && !rep.includes('?')) {
      return 'Sales prompt: ask a short follow-up question so the customer does more of the talking.';
    }
    return 'Sales prompt: summarize the customer’s last point and guide the call toward a clear next step.';
  }

  buildDashboardInsights(calls: RecentCall[], goals: TodayStats) {
    const analyzedCalls = calls.length;
    const completedCalls = calls.filter((call) => ['completed', 'disconnected'].includes((call.status ?? '').toLowerCase()));
    if (analyzedCalls === 0 || completedCalls.length === 0) {
      return {
        leadIntelligence: {
          headline: 'No AI insights yet',
          summary: 'Complete a few calls and the dashboard will start surfacing conversation intelligence, skill scoring, and next-step prompts.',
          action: 'Use the dialer to generate your first live AI signals.',
        },
        recommendations: [
          'Start a live call to generate transcript-driven coaching.',
          'Use the AI assistant during calls so responses also enter the shared transcript.',
          'Return here after a few calls to see skill scores and high-intent signals.',
        ],
        skills: [
          { id: 'opening', label: 'Opening', score: 0 },
          { id: 'discovery', label: 'Discovery', score: 0 },
          { id: 'objection', label: 'Objection Handling', score: 0 },
          { id: 'closing', label: 'Closing', score: 0 },
          { id: 'compliance', label: 'Compliance', score: 0 },
          { id: 'product', label: 'Product Knowledge', score: 0 },
          { id: 'communication', label: 'Communication', score: 0 },
          { id: 'listening', label: 'Active Listening', score: 0 },
        ],
        metrics: {
          followUpsDue: 0,
          highIntentLeads: 0,
          averageCompliance: 0,
        },
        analyzedCalls: 0,
      };
    }
    const callsWithScore = completedCalls.filter((call) => typeof call.complianceScore === 'number');
    const averageCompliance = callsWithScore.length
      ? Math.round(
          callsWithScore.reduce((sum, call) => sum + Math.max(0, Math.min(100, Number(call.complianceScore ?? 0))), 0) /
            callsWithScore.length,
        )
      : 0;
    const followUpsDue = completedCalls.filter((call) => this.matches(call, ['follow up', 'follow-up', 'callback', 'call back'])).length;
    const highIntentLeads = completedCalls.filter((call) =>
      this.matches(call, ['qualified', 'booked', 'conversion', 'interested', 'demo', 'pricing', 'next step']),
    ).length;

    const skills = [
      {
        id: 'opening',
        label: 'Opening',
        score: this.scoreRatio(
          completedCalls.filter((call) => this.matchesTranscript(call, 'rep', ['hi ', 'hello', 'this is', 'calling from'])).length,
          analyzedCalls || 1,
          95,
          20,
        ),
      },
      {
        id: 'discovery',
        label: 'Discovery',
        score: this.scoreRatio(
          completedCalls.filter((call) =>
            this.matchesTranscript(call, 'rep', ['what', 'how', 'tell me', 'walk me through', 'help me understand']),
          ).length,
          analyzedCalls || 1,
          92,
          18,
        ),
      },
      {
        id: 'objection',
        label: 'Objection Handling',
        score: this.scoreRatio(
          completedCalls.filter((call) =>
            this.matchesTranscript(call, 'customer', ['busy', 'not interested', 'too expensive', 'already using']),
          ).length,
          analyzedCalls || 1,
          85,
          25,
        ),
      },
      {
        id: 'closing',
        label: 'Closing',
        score: this.scoreRatio(highIntentLeads, Math.max(1, completedCalls.length), 94, 15),
      },
      {
        id: 'compliance',
        label: 'Compliance',
        score: Math.max(averageCompliance, analyzedCalls > 0 ? 35 : 0),
      },
      {
        id: 'product',
        label: 'Product Knowledge',
        score: this.scoreRatio(
          completedCalls.filter((call) =>
            this.matches(call, ['pricing', 'integration', 'implementation', 'security', 'feature', 'workflow']),
          ).length,
          analyzedCalls || 1,
          90,
          20,
        ),
      },
      {
        id: 'communication',
        label: 'Communication',
        score: this.scoreRatio(
          completedCalls.filter((call) => (call.duration ?? 0) >= 45).length,
          Math.max(1, completedCalls.length),
          88,
          18,
        ),
      },
      {
        id: 'listening',
        label: 'Active Listening',
        score: this.computeListeningScore(completedCalls),
      },
    ];

    const weakest = [...skills].sort((a, b) => a.score - b.score)[0];
    const leadIntelligence =
      analyzedCalls === 0
        ? {
            headline: 'No AI insights yet',
            summary: 'Complete a few calls and the dashboard will start surfacing conversation intelligence, skill scoring, and next-step prompts.',
            action: 'Use the dialer to generate your first live AI signals.',
          }
        : highIntentLeads > 0
          ? {
              headline: 'High-intent opportunities detected',
              summary: `AI reviewed ${analyzedCalls} recent calls and found ${highIntentLeads} conversations with strong follow-up potential.`,
              action: 'Prioritize the most engaged leads while intent is still fresh.',
            }
          : {
              headline: 'Conversation coaching is active',
              summary: `AI reviewed ${analyzedCalls} recent calls. The biggest improvement opportunity right now is ${weakest.label.toLowerCase()}.`,
              action: 'Use the live call assistant prompts to tighten your next conversation.',
            };

    const recommendations =
      analyzedCalls === 0
        ? [
            'Start a live call to generate transcript-driven coaching.',
            'Use the AI assistant during calls so responses also enter the shared transcript.',
            'Return here after a few calls to see skill scores and high-intent signals.',
          ]
        : [
            followUpsDue > 0
              ? `Follow up on ${followUpsDue} recent calls that were marked for callback or follow-up.`
              : 'Create one explicit follow-up step before ending promising conversations.',
            averageCompliance < 80
              ? `Average compliance is ${averageCompliance}%. Tighten your required disclosures earlier in the call.`
              : `Average compliance is ${averageCompliance}%. Keep using the current opening structure.`,
            goals.calls < goals.targets.calls
              ? `You are at ${goals.calls}/${goals.targets.calls} calls today. More volume will improve AI signal quality.`
              : 'You have already reached your call goal, so focus on strongest opportunities and follow-ups.',
          ];

    return {
      leadIntelligence,
      recommendations,
      skills,
      metrics: {
        followUpsDue,
        highIntentLeads,
        averageCompliance,
      },
      analyzedCalls,
    };
  }

  private scoreRatio(matches: number, total: number, ceiling: number, floor: number): number {
    if (total <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round(floor + (matches / total) * (ceiling - floor))));
  }

  private computeListeningScore(calls: RecentCall[]): number {
    if (calls.length === 0) return 0;
    const average = calls.reduce((sum, call) => {
      const repWords = this.countWords(this.collectTranscript(call, 'rep'));
      const customerWords = this.countWords(this.collectTranscript(call, 'customer'));
      const total = repWords + customerWords;
      if (total === 0) return sum + 45;
      const customerShare = customerWords / total;
      const score = 100 - Math.min(50, Math.round(Math.abs(customerShare - 0.45) * 120));
      return sum + score;
    }, 0);
    return Math.max(0, Math.min(100, Math.round(average / calls.length)));
  }

  private collectTranscript(call: RecentCall, speaker?: string): string {
    return (call.transcripts ?? [])
      .filter((entry) => !speaker || entry.speaker === speaker)
      .map((entry) => entry.text)
      .join(' ');
  }

  private matchesTranscript(call: RecentCall, speaker: string | undefined, keywords: string[]): boolean {
    const text = this.collectTranscript(call, speaker).toLowerCase();
    return keywords.some((keyword) => text.includes(keyword));
  }

  private matches(call: RecentCall, keywords: string[]): boolean {
    const haystack = `${call.callOutcome ?? ''} ${call.callNotes ?? ''} ${this.collectTranscript(call)}`.toLowerCase();
    return keywords.some((keyword) => haystack.includes(keyword));
  }

  private countWords(text: string): number {
    const trimmed = text.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }
}
