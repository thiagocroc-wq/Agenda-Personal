"use client";

import React from "react";
import { EvolucaoMesItem } from "@/services/finance";

interface BarChart6MonthsProps {
  data: EvolucaoMesItem[];
  onSelectMonth?: (competenciaMes: string) => void;
}

function formatCompactTopValue(valor: number): string {
  if (valor <= 0) return "R$ 0";
  if (valor >= 1000) {
    const k = valor / 1000;
    const formatted =
      k >= 10 ? Math.round(k).toString() : k.toFixed(1).replace(".", ",");
    return `R$ ${formatted}k`;
  }
  return `R$ ${Math.round(valor)}`;
}

export function BarChart6Months({
  data,
  onSelectMonth,
}: BarChart6MonthsProps) {
  const maxValor = Math.max(...data.map((d) => d.valorBruto), 1);

  return (
    <div className="rounded-3xl bg-surface p-5 shadow-card border border-slate-200/60 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-forest">
            Faturamento (6 meses)
          </h2>
          <p className="text-[11px] text-ink-muted">
            Toque em qualquer mês para visualizar
          </p>
        </div>

        <div className="flex items-center gap-2.5 text-[10px] font-semibold text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-brand" />
            Pago
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-brand" />
            A receber
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
            Atraso
          </span>
        </div>
      </div>

      {/* Barras finas em cápsula (w-3 rounded-full) com respiro */}
      <div className="grid grid-cols-6 items-end gap-2 h-40 pt-2">
        {data.map((item) => {
          const totalPct =
            item.valorBruto > 0
              ? Math.max(14, Math.round((item.valorBruto / maxValor) * 100))
              : 0;

          const pagoRatio =
            item.valorBruto > 0 ? item.valorRecebido / item.valorBruto : 0;
          const aReceberRatio =
            item.valorBruto > 0 ? item.valorAReceber / item.valorBruto : 0;
          const atrasoRatio =
            item.valorBruto > 0 ? item.valorEmAtraso / item.valorBruto : 0;

          const pagoPct = Math.round(totalPct * pagoRatio);
          const aReceberPct = Math.round(totalPct * aReceberRatio);
          const atrasoPct = Math.round(totalPct * atrasoRatio);

          return (
            <button
              key={item.competenciaMes}
              type="button"
              onClick={() => onSelectMonth?.(item.competenciaMes)}
              className="group flex h-full flex-col items-center justify-end gap-1.5 focus:outline-none"
            >
              {/* Valor resumido acima da barra */}
              <span
                className={[
                  "text-[10px] tabular-nums leading-none whitespace-nowrap transition-colors",
                  item.isSelecionado
                    ? "font-bold text-forest"
                    : "font-medium text-ink-muted group-hover:text-ink-primary",
                ].join(" ")}
              >
                {formatCompactTopValue(item.valorBruto)}
              </span>

              {/* Trilho da cápsula */}
              <div className="relative flex w-full flex-1 items-end justify-center py-0.5">
                {item.valorBruto > 0 ? (
                  <div
                    style={{ height: `${totalPct}%` }}
                    className="flex w-3 flex-col justify-end gap-0.5 rounded-full overflow-hidden"
                  >
                    {/* Segmento Em Atraso (Vermelho) */}
                    {atrasoPct > 0 && (
                      <div
                        style={{
                          flexGrow: Math.max(1, atrasoPct),
                          minHeight: 5,
                        }}
                        className="w-full rounded-full bg-[#DC2626]/85 border border-dashed border-[#DC2626]"
                      />
                    )}

                    {/* Segmento A Receber (Âmbar) */}
                    {aReceberPct > 0 && (
                      <div
                        style={{
                          flexGrow: Math.max(1, aReceberPct),
                          minHeight: 5,
                        }}
                        className="w-full rounded-full bg-[#FDF3E3] border border-dashed border-[#D98A2B]"
                      />
                    )}

                    {/* Segmento Pago (Esmeralda sólido) */}
                    {pagoPct > 0 && (
                      <div
                        style={{
                          flexGrow: Math.max(1, pagoPct),
                          minHeight: 6,
                        }}
                        className={[
                          "w-full rounded-full transition-colors",
                          item.isSelecionado
                            ? "bg-emerald-brand"
                            : "bg-[#A7D7C5] group-hover:bg-emerald-brand/80",
                        ].join(" ")}
                      />
                    )}
                  </div>
                ) : (
                  <div className="h-1.5 w-3 rounded-full bg-canvas" />
                )}
              </div>

              {/* Nome curto do mês */}
              <span
                className={[
                  "text-[11px] leading-none transition-colors",
                  item.isSelecionado
                    ? "font-bold text-forest"
                    : "font-medium text-ink-muted group-hover:text-ink-primary",
                ].join(" ")}
              >
                {item.labelCurto}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
