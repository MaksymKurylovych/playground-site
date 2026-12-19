import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-border bg-surface p-5 shadow-sm", className)} {...props} />;
}

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "accent" | "success" | "warning" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-muted text-fg-muted",
        tone === "accent" && "bg-accent/15 text-accent",
        tone === "success" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
        tone === "warning" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
        className,
      )}
      {...props}
    />
  );
}
