import React from "react";

export type CardVariant = "default" | "hero" | "soft" | "warm";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: "none" | "sm" | "md" | "lg";
  interactive?: boolean;
}

const variantClasses: Record<CardVariant, string> = {
  default: "app-card-surface bg-surface text-ink-primary shadow-card",
  hero: "app-hero-card bg-gradient-to-br from-forest to-emerald-brand text-white shadow-hero",
  soft: "bg-mint-soft text-forest border border-mint-border/75",
  warm: "bg-sand-warm text-amber-dark border border-sand-border/80",
};

const paddingClasses = {
  none: "",
  sm: "p-3.5",
  md: "p-5",
  lg: "p-6",
};

export function Card({
  variant = "default",
  padding = "md",
  interactive = false,
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={[
        "rounded-2xl transition-all duration-200",
        variantClasses[variant],
        paddingClasses[padding],
        interactive
          ? "cursor-pointer hover:shadow-card-hover active:scale-[0.985]"
          : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}
