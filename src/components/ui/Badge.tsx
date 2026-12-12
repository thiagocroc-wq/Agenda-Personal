import React from "react";

export type BadgeVariant = "positive" | "warning" | "neutral" | "forest";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
}

const variantClasses: Record<BadgeVariant, string> = {
  positive: "bg-mint-soft text-emerald-brand border border-mint-border/80",
  warning: "bg-sand-warm text-amber-brand border border-sand-border/80",
  neutral: "bg-canvas text-ink-secondary border border-transparent",
  forest: "bg-forest text-white border border-forest",
};

export function Badge({
  variant = "neutral",
  icon,
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tracking-tight leading-none whitespace-nowrap transition-colors",
        variantClasses[variant],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      {children}
    </span>
  );
}
