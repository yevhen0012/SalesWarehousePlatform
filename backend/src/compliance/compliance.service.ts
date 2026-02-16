/**
 * Basic keyword-based compliance detection. No LLM.
 * Rules from Milestone 2 spec.
 */
export type ComplianceRule = {
  id: string;
  label: string;
  regex: RegExp;
};

export const DEFAULT_COMPLIANCE_RULES: ComplianceRule[] = [
  { id: 'introduced_company', label: 'Introduced company', regex: /from\s+[\w\s]+(?:company|inc|llc|corp)?/i },
  { id: 'stated_purpose', label: 'Stated purpose', regex: /calling\s+about|call(?:ing)?\s+(?:regarding|to\s+discuss)/i },
  { id: 'asked_consent', label: 'Asked consent', regex: /(?:is\s+)?now\s+a\s+good\s+time|convenient\s+time|good\s+time\s+to\s+talk/i },
  { id: 'recording_disclosure', label: 'Recording disclosure', regex: /(?:this\s+call\s+)?(?:is\s+)?(?:being\s+)?recorded|record(?:ing)?\s+(?:this\s+)?call/i },
];

export type ComplianceState = {
  callId: string;
  satisfiedRules: string[];
  score: number; // 0-100
};

export function evaluateCompliance(
  transcriptText: string,
  currentSatisfied: string[],
  rules: ComplianceRule[] = DEFAULT_COMPLIANCE_RULES,
): { satisfiedRules: string[]; score: number } {
  const next = [...currentSatisfied];
  const text = transcriptText.trim().toLowerCase();
  if (!text) return { satisfiedRules: next, score: (next.length / rules.length) * 100 };

  for (const rule of rules) {
    if (next.includes(rule.id)) continue;
    if (rule.regex.test(transcriptText)) {
      next.push(rule.id);
    }
  }

  const score = Math.round((next.length / rules.length) * 100);
  return { satisfiedRules: next, score };
}
