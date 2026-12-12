import React from "react";

export type ButtonVariant = "primary" | "secondary" | "warm" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-forest text-white hover:bg-emerald-brand active:bg-forest-deep active:scale-[0.98] shadow-sm",
  secondary:
    "bg-mint-soft text-emerald-brand border border-emerald-brand/20 hover:bg-mint-soft/80 active:scale-[0.98]",
  warm: "bg-sand-warm text-amber-brand border border-sand-border hover:bg-sand-warm/80 active:scale-[0.98]",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-canvas active:bg-canvas/80 active:scale-[0.98]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-xs rounded-xl gap-1.5",
  md: "h-11 px-4 text-sm rounded-xl gap-2",
  lg: "h-12 px-5 text-sm rounded-2xl gap-2",
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  leftIcon,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[
        "inline-flex items-center justify-center font-semibold tracking-tight transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-brand/35",
        variantClasses[variant],
        sizeClasses[size],
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {leftIcon && <span className="shrink-0">{leftIcon}</span>}
      {children}
    </button>
  );
}
