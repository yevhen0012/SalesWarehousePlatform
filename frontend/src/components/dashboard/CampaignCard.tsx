import { DollarSign, Phone, Eye, Pause, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/Button";

type CampaignCardProps = {
  title: string;
  subtitle: string;
  calls: string;
  callsToday: string;
  conversions: string;
  conversionRate: string;
  revenue: string;
  budgetPercent: number;
  budgetSpent: string;
  budgetTotal: string;
};

export function CampaignCard({
  title,
  subtitle,
  calls,
  callsToday,
  conversions,
  conversionRate,
  revenue,
  budgetPercent,
  budgetSpent,
  budgetTotal,
}: CampaignCardProps) {
  return (
    <div className="rounded-lg border border-border-default bg-surface p-5">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
            <span className="h-1.5 w-1.5 rounded-full bg-accent-green animate-pulse-dot" />
            <span className="inline-flex h-5 items-center rounded bg-accent-green/10 px-2 text-[11px] font-medium text-accent-green">
              active
            </span>
          </div>
          <p className="mt-0.5 text-xs text-text-muted">{subtitle}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-5">
        <div className="flex items-center gap-1.5">
          <Phone className="h-3.5 w-3.5 text-text-muted" />
          <span className="font-mono text-[13px] font-medium text-text-primary">{calls}</span>
          <span className="text-[11px] text-text-disabled">0 today</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-text-muted" />
          <span className="font-mono text-[13px] font-medium text-text-primary">{conversions}</span>
          <span className="text-[11px] text-text-disabled">{conversionRate} rate</span>
        </div>
        <div className="flex items-center gap-1.5">
          <DollarSign className="h-3.5 w-3.5 text-text-muted" />
          <span className="font-mono text-[13px] font-medium text-text-primary">{revenue}</span>
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-text-secondary">Budget Utilization</span>
          <span className="font-mono font-medium text-text-primary">{budgetPercent}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
          <div className="h-full rounded-full bg-accent-green transition-all" style={{ width: `${budgetPercent}%` }} />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-text-disabled">
          <span>{budgetSpent} spent</span>
          <span>{budgetTotal} total</span>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <Button variant="outline" size="sm" leftIcon={<Pause className="h-3.5 w-3.5" />}>Pause</Button>
        <Button variant="outline" size="sm" leftIcon={<BarChart3 className="h-3.5 w-3.5" />}>Details</Button>
      </div>
    </div>
  );
}
