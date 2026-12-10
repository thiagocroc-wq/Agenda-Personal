"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Calendar,
  Clock,
  MapPin,
  RefreshCw,
  Wallet,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { ResumoPublicoAluno } from "@/types";
import { getResumoPublicoAluno } from "@/services/database";
import { formatCompetenciaLabel } from "@/services/finance";
import {
  formatCurrency,
  formatEndTime,
  formatShortDate,
  formatTime,
  formatWeekdayShort,
} from "@/lib/format";
import { Badge, Card } from "@/components/ui";

export default function AlunoPublicPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";

  const [resumo, setResumo] = useState<ResumoPublicoAluno | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    getResumoPublicoAluno(token)
      .then(setResumo)
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="px-5 pt-10 space-y-4">
        <div className="h-36 rounded-3xl bg-surface/70 animate-pulse shadow-card" />
        <div className="h-24 rounded-2xl bg-surface/70 animate-pulse shadow-card" />
        <div className="h-44 rounded-2xl bg-surface/70 animate-pulse shadow-card" />
      </div>
    );
  }

  if (!resumo) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <Card variant="default" padding="lg" className="text-center space-y-2">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-brand" />
          <h1 className="text-base font-bold text-ink-primary">
            Link não encontrado
          </h1>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Peça ao seu personal trainer um novo link de acompanhamento do Eu!
            Personal!.
          </p>
        </Card>
      </div>
    );
  }

  const financeiroEmDia =
    resumo.statusFinanceiro === "pago" || resumo.statusFinanceiro === "em_dia";

  return (
    <div className="px-5 py-7 space-y-5">
      {/* Cabeçalho Hero Verde Floresta */}
      <Card variant="hero" padding="lg" className="rounded-3xl space-y-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-white/75">
          Eu! Personal! · Portal do Aluno
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Olá, {resumo.alunoNome.split(" ")[0]}
        </h1>
        <p className="text-xs text-white/80">
          Personal Trainer:{" "}
          <strong className="font-semibold text-white">
            {resumo.personalNome}
          </strong>
        </p>
        {resumo.personalCref && (
          <p className="text-[11px] font-medium text-mint-soft/90">
            {resumo.personalCref}
          </p>
        )}
      </Card>

      {/* Créditos de reposição + Status financeiro */}
      <div className="grid grid-cols-2 gap-3">
        <Card variant="warm" padding="md" className="space-y-1.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-amber-brand shadow-sm">
            <RefreshCw className="h-4 w-4" />
          </span>
          <p className="text-[11px] font-medium text-amber-dark">
            Créditos de reposição
          </p>
          <p className="text-2xl font-bold tabular-nums text-ink-primary leading-none">
            {resumo.creditosReposicao}
          </p>
          <p className="text-[11px] text-ink-secondary">
            {resumo.creditosReposicao === 1
              ? "aula disponível"
              : "aulas disponíveis"}
          </p>
        </Card>

        <Card
          variant={financeiroEmDia ? "soft" : "warm"}
          padding="md"
          className="space-y-1.5"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-emerald-brand shadow-sm">
            <Wallet
              className={[
                "h-4 w-4",
                financeiroEmDia ? "text-emerald-brand" : "text-amber-brand",
              ].join(" ")}
            />
          </span>
          <p className="text-[11px] font-medium text-ink-secondary">
            {formatCompetenciaLabel(resumo.competenciaMes)}
          </p>
          <div className="pt-0.5">
            <Badge
              variant={financeiroEmDia ? "positive" : "warning"}
              icon={
                financeiroEmDia ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertCircle className="h-3 w-3" />
                )
              }
            >
              {financeiroEmDia ? "Em dia" : "Pendente"}
            </Badge>
          </div>
          {typeof resumo.valorMes === "number" && (
            <p className="text-xs font-semibold tabular-nums text-ink-primary">
              {formatCurrency(resumo.valorMes)}
            </p>
          )}
        </Card>
      </div>

      {/* Próximas aulas agendadas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink-primary">
            Próximas aulas agendadas
          </h2>
          <span className="text-xs text-ink-muted tabular-nums">
            {resumo.proximasAulas.length}{" "}
            {resumo.proximasAulas.length === 1 ? "aula" : "aulas"}
          </span>
        </div>

        {resumo.proximasAulas.length === 0 ? (
          <Card variant="default" padding="lg" className="text-center">
            <Calendar className="mx-auto h-6 w-6 text-ink-muted" />
            <p className="mt-2 text-xs font-semibold text-ink-primary">
              Nenhuma aula futura agendada no momento
            </p>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              Fale com seu personal para combinar os próximos horários.
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {resumo.proximasAulas.map((aula) => {
              const d = new Date(aula.dataHoraInicio);
              return (
                <Card key={aula.id} variant="default" padding="sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-brand">
                        {formatWeekdayShort(d)} ·{" "}
                        {formatShortDate(aula.dataHoraInicio)}
                      </p>
                      <p className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-ink-primary">
                        <Clock className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                        {formatTime(aula.dataHoraInicio)} –{" "}
                        {formatEndTime(
                          aula.dataHoraInicio,
                          aula.duracaoMinutos
                        )}
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-ink-secondary truncate">
                        <MapPin className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                        {aula.localNome}
                      </p>
                    </div>

                    <Badge variant="positive">Agendada</Badge>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <footer className="pt-4 text-center text-[11px] text-ink-muted">
        Acompanhamento atualizado via Eu! Personal!
      </footer>
    </div>
  );
}
