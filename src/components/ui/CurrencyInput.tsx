"use client";

import React from "react";
import { maskCurrencyInput } from "@/lib/format";

interface CurrencyInputProps {
  value: string;
  onChange: (maskedValue: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}

export function CurrencyInput({
  value,
  onChange,
  placeholder = "0,00",
  className = "",
  disabled = false,
  "aria-label": ariaLabel,
}: CurrencyInputProps) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-muted">
        R$
      </span>
      <input
        type="text"
        inputMode="numeric"
        disabled={disabled}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(maskCurrencyInput(e.target.value))}
        placeholder={placeholder}
        className={[
          "w-full rounded-xl bg-canvas py-2.5 pl-9 pr-3.5 text-sm font-medium tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35 disabled:opacity-50",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      />
    </div>
  );
}
