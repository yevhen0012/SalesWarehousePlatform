export function LogoBadge({ title = "MVP" }: { title?: string }) {
  return (
    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-elevated border border-border-default">
      <span className="text-center text-xs font-bold leading-tight text-text-primary">
        {title}
      </span>
    </div>
  );
}
