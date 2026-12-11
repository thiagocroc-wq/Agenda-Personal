"use client";

import React, { useMemo, useState } from "react";
import { EvolucaoMesItem } from "@/services/finance";
import { FormaPagamento, Pagamento } from "@/types";
import { formatCurrency } from "@/lib/format";
import { Card } from "@/components/ui";

interface BarChart6MonthsProps {
  data: EvolucaoMesItem[];
  pagamentosMes: Pagamento[];
  onSelectMonth?: (competenciaMes: string) => void;
}

const FORMA_META: Record<
  FormaPagamento,
  { label: string; colorClass: string; dotClass: string }
> = {
  pix: {
    label: "Pix",
    colorClass: "bg-emerald-brand",
    dotClass: "bg-emerald-brand",
  },
  cartao: {
    label: "Cartão",
    colorClass: "bg-forest",
    dotClass: "bg-forest",
  },
  dinheiro: {
    label: "Dinheiro",
    colorClass: "bg-amber-brand",
    dotClass: "bg-amber-brand",
  },
  transferencia: {
    label: "Transf.",
    colorClass: "bg-[#7BBFA7]",
    dotClass: "bg-[#7BBFA7]",
  },
};

export function BarChart6Months({
  data,
  pagamentosMes,
  onSelectMonth,
}: BarChart6MonthsProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxValor = Math.max(...data.map((d) => d.valorBruto), 1);
  const selectedItem =
    hoveredIdx !== null
      ? data[hoveredIdx]
      : data.find((d) => d.isSelecionado) ?? data[data.length - 1] ?? null;

  const breakdownFormas = useMemo(() => {
    const pagos = pagamentosMes.filter((p) => p.status === "pago");
    const total = pagos.reduce((acc, p) => acc + p.valor, 0);
    if (total <= 0) return [];

    const somaPorForma = new Map<FormaPagamento, number>();
    for (const p of pagos) {
      const forma: FormaPagamento = p.formaPagamento ?? "pix";
      somaPorForma.set(forma, (somaPorForma.get(forma) ?? 0) + p.valor);
    }

    return (
      ["pix", "cartao", "dinheiro", "transferencia"] as FormaPagamento[]
    )
      .map((forma) => {
        const valor = somaPorForma.get(forma) ?? 0;
        const pct = Math.round((valor / total) * 100);
        return {
          forma,
          valor,
          pct,
          ...FORMA_META[forma],
        };
      })
      .filter((item) => item.valor > 0)
      .sort((a, b) => b.valor - a.valor);
  }, [pagamentosMes]);

  return (
    <Card variant="default" padding="md" className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">
            Evolução de Faturamento (6 meses)
          </h2>
          <p className="text-[11px] text-ink-muted">
            Toque em uma barra para selecionar o mês
          </p>
        </div>

        {selectedItem && (
          <div className="text-right shrink-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              {selectedItem.labelCurto}
            </p>
            <p className="text-sm font-bold tabular-nums text-emerald-brand">
              {formatCurrency(selectedItem.valorRecebido)}
            </p>
            {selectedItem.valorBruto > selectedItem.valorRecebido && (
              <p className="text-[10px] font-medium tabular-nums text-amber-dark">
                +{formatCurrency(selectedItem.valorBruto - selectedItem.valorRecebido)}{" "}
                a receber
              </p>
            )}
          </div>
        )}
      </div>

      {/* Colunas verticais: base sólida paga + topo tracejado a receber */}
      <div className="grid grid-cols-6 items-end gap-2.5 h-36 pt-3">
        {data.map((item, idx) => {
          const totalPct = Math.max(
            item.valorBruto > 0 ? 14 : 4,
            Math.round((item.valorBruto / maxValor) * 100)
          );
          const pagoRatio =
            item.valorBruto > 0 ? item.valorRecebido / item.valorBruto : 0;
          const pagoPct = Math.round(totalPct * pagoRatio);
          const aReceberPct = Math.max(0, totalPct - pagoPct);

          const isHighlighted =
            hoveredIdx === idx || (hoveredIdx === null && item.isSelecionado);

          return (
            <button
              key={item.competenciaMes}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => {
                setHoveredIdx(idx);
                onSelectMonth?.(item.competenciaMes);
              }}
              className="group flex h-full flex-col items-center justify-end gap-1.5 focus:outline-none"
            >
              <div className="relative flex w-full flex-1 flex-col items-center justify-end">
                {/* Topo tracejado (valor ainda a receber) */}
                {aReceberPct > 0 && (
                  <div
                    style={{ height: `${aReceberPct}%`, minHeight: 6 }}
                    className={[
                      "w-full max-w-[34px] rounded-t-xl border border-dashed transition-all duration-300",
                      pagoPct === 0 ? "rounded-b-md" : "border-b-0",
                      item.isSelecionado
                        ? "bg-mint-soft border-emerald-brand/70"
                        : "bg-canvas border-emerald-brand/40",
                    ].join(" ")}
                  />
                )}

                {/* Base sólida (valor pago) */}
                {pagoPct > 0 && (
                  <div
                    style={{ height: `${pagoPct}%`, minHeight: 6 }}
                    className={[
                      "w-full max-w-[34px] rounded-b-md transition-all duration-300",
                      aReceberPct === 0 ? "rounded-t-xl" : "",
                      item.isSelecionado
                        ? "bg-emerald-brand"
                        : isHighlighted
                          ? "bg-emerald-brand/80"
                          : "bg-[#A7D7C5]",
                    ].join(" ")}
                  />
                )}

                {item.valorBruto === 0 && (
                  <div className="h-1.5 w-full max-w-[34px] rounded-full bg-canvas" />
                )}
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

      {/* Legenda rápida do gráfico */}
      <div className="flex items-center gap-4 text-[10px] font-medium text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-emerald-brand" />
          Pago
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-mint-soft border border-dashed border-emerald-brand/70" />
          A receber
        </span>
      </div>

      {/* Barra horizontal fina: divisão por Forma de Pagamento no mês */}
      {breakdownFormas.length > 0 && (
        <div className="pt-3 border-t border-canvas space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-ink-secondary">
              Formas de pagamento recebidas
            </span>
            <span className="text-ink-muted tabular-nums">100%</span>
          </div>

          <div className="flex h-2 w-full overflow-hidden rounded-full bg-canvas gap-0.5">
            {breakdownFormas.map((item) => (
              <div
                key={item.forma}
                style={{ width: `${item.pct}%` }}
                className={`h-full ${item.colorClass} transition-all duration-300`}
                title={`${item.label}: ${formatCurrency(item.valor)} (${item.pct}%)`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {breakdownFormas.map((item) => (
              <span
                key={item.forma}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary tabular-nums"
              >
                <span className={`h-2 w-2 rounded-full ${item.dotClass}`} />
                {item.label}{" "}
                <strong className="text-ink-primary">{item.pct}%</strong>
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
