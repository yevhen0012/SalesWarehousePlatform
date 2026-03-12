import { type ReactNode } from "react";

type MetricCardProps = {
  icon: ReactNode;
  label: string;
  value: string;
  change?: string;
  changePositive?: boolean;
  subtext?: string;
  accentColor?: string;
};

export function MetricCard({
  icon,
  label,
  value,
  change,
  changePositive = true,
  subtext,
  accentColor = "text-accent-blue-light",
}: MetricCardProps) {
  return (
    <div className="animate-card-enter rounded-lg border border-border-default bg-surface p-5">
      <div className="flex items-start justify-between">
        <span className={`flex h-8 w-8 items-center justify-center rounded-md bg-elevated ${accentColor}`}>
          {icon}
        </span>
        {change && (
          <span
            className={`flex items-center gap-0.5 font-mono text-[11px] font-medium ${
              changePositive ? "text-accent-green" : "text-accent-red"
            }`}
          >
            {changePositive ? (
              <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M5.22 14.78a.75.75 0 001.06 0l7.22-7.22v5.69a.75.75 0 001.5 0v-7.5a.75.75 0 00-.75-.75h-7.5a.75.75 0 000 1.5h5.69l-7.22 7.22a.75.75 0 000 1.06z"
                  clipRule="evenodd"
                />
              </svg>
            ) : (
              <svg className="h-3 w-3 rotate-90" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M5.22 14.78a.75.75 0 001.06 0l7.22-7.22v5.69a.75.75 0 001.5 0v-7.5a.75.75 0 00-.75-.75h-7.5a.75.75 0 000 1.5h5.69l-7.22 7.22a.75.75 0 000 1.06z"
                  clipRule="evenodd"
                />
              </svg>
            )}
            {change}
          </span>
        )}
      </div>
      <p className="mt-3 text-xs font-medium text-text-muted">{label}</p>
      <p className="mt-1 font-mono text-[28px] font-medium leading-none text-text-primary">{value}</p>
      {subtext && (
        <p className="mt-1 text-[11px] text-text-muted">{subtext}</p>
      )}
    </div>
  );
}
