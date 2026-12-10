"use client";

import React from "react";
import {
  MapPin,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  Clock,
} from "lucide-react";
import {
  DiagnosticoRentabilidade,
  RentabilidadeLocal,
} from "@/services/finance";
import { formatCurrency, formatTaxaLocal } from "@/lib/format";
import { Badge, BadgeVariant, Card } from "@/components/ui";

interface RentabilidadeLocaisTabProps {
  items: RentabilidadeLocal[];
}

const DIAGNOSTICO_META: Record<
  DiagnosticoRentabilidade,
  { label: string; variant: BadgeVariant; icon?: React.ReactNode }
> = {
  compensa_muito: {
    label: "Compensa muito",
    variant: "positive",
    icon: <TrendingUp className="h-3 w-3" />,
  },
  na_media: {
    label: "Na média",
    variant: "neutral",
  },
  alerta: {
    label: "Alerta de rentabilidade",
    variant: "warning",
    icon: <AlertTriangle className="h-3 w-3" />,
  },
};

function formatTempoInvestido(horasAula: number, minutosTransito: number): string {
  const hStr = Number.isInteger(horasAula)
    ? `${horasAula}h`
    : `${horasAula.toFixed(1).replace(".", ",")}h`;
  return `${hStr} aula + ${minutosTransito} min trânsito`;
}

export function RentabilidadeLocaisTab({ items }: RentabilidadeLocaisTabProps) {
  if (items.length === 0) {
    return (
      <Card variant="default" padding="lg" className="text-center">
        <p className="text-sm font-semibold text-ink-primary">
          Nenhum local cadastrado
        </p>
        <p className="mt-1 text-xs text-ink-secondary">
          Cadastre academias ou condomínios na aba Alunos para analisar sua hora
          líquida real.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const diag = DIAGNOSTICO_META[item.diagnostico];

        return (
          <Card
            key={item.local.id}
            variant="default"
            padding="md"
            className="space-y-4"
          >
            {/* Cabeçalho do local */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-brand" />
                  <h3 className="truncate text-base font-bold text-ink-primary">
                    {item.local.nome}
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                  {item.alunosAtivosNoLocal}{" "}
                  {item.alunosAtivosNoLocal === 1 ? "aluno ativo" : "alunos ativos"}{" "}
                  • {item.aulasNoMes} {item.aulasNoMes === 1 ? "aula" : "aulas"}{" "}
                  • {formatTaxaLocal(item.local.tipoTaxa, item.local.valorTaxa)}
                </p>
              </div>

              <Badge variant={diag.variant} icon={diag.icon}>
                {diag.label}
              </Badge>
            </div>

            {/* Hora Líquida Real em destaque */}
            <div className="flex items-baseline justify-between rounded-2xl bg-canvas px-4 py-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Hora líquida real
                </p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-forest">
                  {formatCurrency(item.horaLiquidaReal)}
                  <span className="text-xs font-medium text-ink-secondary">
                    /h
                  </span>
                </p>
              </div>

              <div className="text-right">
                <p className="text-[11px] text-ink-muted">Líquido no mês</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-brand">
                  {formatCurrency(item.lucroLiquido)}
                </p>
              </div>
            </div>

            {/* Detalhamento */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Receita bruta</span>
                <span className="font-semibold tabular-nums text-ink-primary">
                  {formatCurrency(item.receitaBruta)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">(-) Taxa da academia</span>
                <span className="font-semibold tabular-nums text-amber-dark">
                  {item.taxaAcademia > 0
                    ? `- ${formatCurrency(item.taxaAcademia)}`
                    : formatCurrency(0)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">
                  (-) Custo de deslocamento ({item.kmDeslocamento.toFixed(1).replace(".", ",")} km)
                </span>
                <span className="font-semibold tabular-nums text-amber-dark">
                  {item.custoDeslocamento > 0
                    ? `- ${formatCurrency(item.custoDeslocamento)}`
                    : formatCurrency(0)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-canvas">
                <span className="inline-flex items-center gap-1 text-ink-secondary">
                  <Clock className="h-3.5 w-3.5 text-emerald-brand" />
                  Tempo total investido
                </span>
                <span className="font-semibold tabular-nums text-ink-primary">
                  {formatTempoInvestido(item.horasAula, item.minutosTransito)}
                </span>
              </div>
            </div>

            {/* Rodapé: Simulação Inteligente */}
            <div className="flex items-start gap-2 rounded-2xl bg-mint-soft/80 border border-mint-border/70 px-3.5 py-3 text-xs text-forest">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
              <p className="leading-relaxed">
                Com <strong>+1 aluno</strong> neste local no mesmo horário (4
                aulas/mês, 0 min extra), sua hora líquida sobe para{" "}
                <strong className="tabular-nums text-emerald-brand">
                  {formatCurrency(item.horaLiquidaSimulada)}/h
                </strong>
                .
              </p>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
