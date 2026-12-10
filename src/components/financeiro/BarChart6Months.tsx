"use client";

import React, { useState } from "react";
import { EvolucaoMesItem } from "@/services/finance";
import { formatCurrencyCompact } from "@/lib/format";
import { Card } from "@/components/ui";

interface BarChart6MonthsProps {
  data: EvolucaoMesItem[];
}

export function BarChart6Months({ data }: BarChart6MonthsProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const maxValor = Math.max(...data.map((d) => d.valorBruto), 1);
  const selectedItem =
    activeIndex !== null
      ? data[activeIndex]
      : data[data.length - 1] ?? null;

  return (
    <Card variant="default" padding="md" className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">
            Evolução mensal
          </h2>
          <p className="text-[11px] text-ink-muted">
            Últimos 6 meses · toque na barra para ver o valor
          </p>
        </div>

        {selectedItem && (
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              {selectedItem.labelCurto}
            </p>
            <p className="text-sm font-bold tabular-nums text-emerald-brand">
              {formatCurrencyCompact(selectedItem.valorBruto)}
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 items-end gap-2.5 h-32 pt-4">
        {data.map((item, idx) => {
          const pct = Math.max(
            item.valorBruto > 0 ? 12 : 4,
            Math.round((item.valorBruto / maxValor) * 100)
          );
          const isHighlighted =
            activeIndex === idx || (activeIndex === null && item.isSelecionado);

          return (
            <button
              key={item.competenciaMes}
              type="button"
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex(idx)}
              onClick={() =>
                setActiveIndex((prev) => (prev === idx ? null : idx))
              }
              className="group flex h-full flex-col items-center justify-end gap-1.5 focus:outline-none"
            >
              <div className="relative flex w-full flex-1 items-end justify-center">
                <div
                  style={{ height: `${pct}%` }}
                  className={[
                    "w-full max-w-[34px] rounded-t-xl rounded-b-md transition-all duration-300",
                    item.isSelecionado
                      ? "bg-emerald-brand"
                      : isHighlighted
                        ? "bg-emerald-brand/80"
                        : "bg-[#A7D7C5]",
                  ].join(" ")}
                />
              </div>

              <span
                className={[
                  "text-[11px] leading-none transition-colors",
                  item.isSelecionado || isHighlighted
                    ? "font-bold text-forest"
                    : "font-medium text-ink-muted",
                ].join(" ")}
              >
                {item.labelCurto}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
