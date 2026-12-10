"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  MessageCircle,
  FileText,
  Wallet,
  Building2,
  AlertCircle,
} from "lucide-react";
import {
  Aluno,
  Aula,
  ConfiguracoesPersonal,
  Local,
  Pagamento,
} from "@/types";
import {
  DB_UPDATED_EVENT,
  gerarCobrancasDoMes,
  getAlunos,
  getAulas,
  getConfiguracoes,
  getLocais,
  getPagamentos,
} from "@/services/database";
import {
  calcularDiasAtraso,
  calcularEvolucao6Meses,
  calcularRentabilidadePorLocal,
  calcularResumoFinanceiroMes,
  formatCompetenciaLabel,
  shiftCompetencia,
} from "@/services/finance";
import { formatCurrency, getCompetenciaAtual } from "@/lib/format";
import { Badge, Button, Card } from "@/components/ui";
import { AlunoAvatar } from "@/components/alunos/AlunoAvatar";
import { useAlunoProfile } from "@/components/alunos/AlunoProfileProvider";
import { BarChart6Months } from "./BarChart6Months";
import { ReceberModal } from "./ReceberModal";
import { CobrancaModal } from "./CobrancaModal";
import { ExtratoAlunoModal } from "./ExtratoAlunoModal";
import { RentabilidadeLocaisTab } from "./RentabilidadeLocaisTab";

function formatVencimentoCurto(yyyyMmDd: string): string {
  const [, m, d] = yyyyMmDd.split("-");
  return `${d}/${m}`;
}

export function FinanceiroView() {
  const { openAlunoProfile } = useAlunoProfile();
  const [competenciaMes, setCompetenciaMes] = useState<string>(() =>
    getCompetenciaAtual()
  );
  const [subTab, setSubTab] = useState<"geral" | "rentabilidade">("geral");

  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [aulas, setAulas] = useState<Aula[]>([]);
  const [config, setConfig] = useState<ConfiguracoesPersonal | null>(null);
  const [loading, setLoading] = useState(true);

  const [receberTarget, setReceberTarget] = useState<Pagamento | null>(null);
  const [cobrarTarget, setCobrarTarget] = useState<Pagamento | null>(null);
  const [extratoTarget, setExtratoTarget] = useState<{
    aluno: Aluno;
    pagamento: Pagamento;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [pagsData, alunosData, locaisData, aulasData, configData] =
      await Promise.all([
        getPagamentos(),
        getAlunos(),
        getLocais(),
        getAulas(),
        getConfiguracoes(),
      ]);
    setPagamentos(pagsData);
    setAlunos(alunosData);
    setLocais(locaisData);
    setAulas(aulasData);
    setConfig(configData);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener(DB_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(DB_UPDATED_EVENT, handleUpdate);
  }, [loadData]);

  const alunosMap = useMemo(
    () => new Map(alunos.map((a) => [a.id, a])),
    [alunos]
  );

  const rentabilidadeLocais = useMemo(
    () =>
      calcularRentabilidadePorLocal({
        competenciaMes,
        locais,
        aulas,
        alunos,
        pagamentos,
        config,
      }),
    [competenciaMes, locais, aulas, alunos, pagamentos, config]
  );

  const resumoMes = useMemo(
    () =>
      calcularResumoFinanceiroMes({
        competenciaMes,
        pagamentos,
        rentabilidadeLocais,
      }),
    [competenciaMes, pagamentos, rentabilidadeLocais]
  );

  const evolucao6Meses = useMemo(
    () => calcularEvolucao6Meses(competenciaMes, pagamentos),
    [competenciaMes, pagamentos]
  );

  const cobrancasDoMes = useMemo(() => {
    const list = pagamentos.filter((p) => p.competenciaMes === competenciaMes);
    const orderWeight = (p: Pagamento) => {
      if (p.status === "pago") return 3;
      const atraso = calcularDiasAtraso(p.dataVencimento);
      if (atraso > 0 || p.status === "atrasado") return 0;
      return 1;
    };
    return list.sort((a, b) => {
      const diff = orderWeight(a) - orderWeight(b);
      if (diff !== 0) return diff;
      return a.dataVencimento.localeCompare(b.dataVencimento);
    });
  }, [pagamentos, competenciaMes]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }

  async function handleGerarCobrancas() {
    const criadas = await gerarCobrancasDoMes(competenciaMes);
    if (criadas.length === 0) {
      showToast("Todos os alunos ativos já têm cobrança neste mês.");
    } else {
      showToast(
        `${criadas.length} ${criadas.length === 1 ? "cobrança gerada" : "cobranças geradas"} para ${formatCompetenciaLabel(competenciaMes)}.`
      );
    }
  }

  return (
    <div className="px-5 pt-6 space-y-5">
      {/* Header + Seletor de Mês */}
      <header className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-brand">
              Gestão financeira
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-ink-primary">
              Financeiro
            </h1>
          </div>

          <div className="flex items-center gap-1 rounded-2xl bg-surface p-1 shadow-card">
            <button
              type="button"
              onClick={() =>
                setCompetenciaMes((prev) => shiftCompetencia(prev, -1))
              }
              aria-label="Mês anterior"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-ink-secondary hover:bg-canvas hover:text-forest transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-semibold text-ink-primary whitespace-nowrap">
              {formatCompetenciaLabel(competenciaMes)}
            </span>
            <button
              type="button"
              onClick={() =>
                setCompetenciaMes((prev) => shiftCompetencia(prev, 1))
              }
              aria-label="Próximo mês"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-ink-secondary hover:bg-canvas hover:text-forest transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-abas em pílula */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface p-1 shadow-card">
          <button
            type="button"
            onClick={() => setSubTab("geral")}
            className={[
              "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors",
              subTab === "geral"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            <Wallet className="h-3.5 w-3.5" />
            Visão Geral
          </button>

          <button
            type="button"
            onClick={() => setSubTab("rentabilidade")}
            className={[
              "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors",
              subTab === "rentabilidade"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            <Building2 className="h-3.5 w-3.5" />
            Rentabilidade por Local
          </button>
        </div>
      </header>

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl bg-forest px-4 py-3 text-xs font-semibold text-white shadow-card animate-slide-up">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-mint-soft" />
          <span>{toast}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-surface/70 animate-pulse shadow-card"
            />
          ))}
        </div>
      ) : subTab === "geral" ? (
        <div className="space-y-5">
          {/* Card Hero Verde Floresta */}
          <Card variant="hero" padding="lg" className="rounded-3xl">
            <span className="text-[11px] font-medium uppercase tracking-wider text-white/75">
              Faturamento bruto previsto
            </span>
            <p className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-white">
              {formatCurrency(resumoMes.faturamentoBruto)}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-white/85 tabular-nums">
              <span>Recebido: {formatCurrency(resumoMes.recebido)}</span>
              <span className="text-white/40">•</span>
              <span>A receber: {formatCurrency(resumoMes.aReceber)}</span>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/10 px-3.5 py-2.5 text-xs">
              <span className="text-white/80">Lucro líquido estimado</span>
              <span className="font-bold tabular-nums text-mint-soft">
                {formatCurrency(resumoMes.lucroLiquidoEstimado)}
              </span>
            </div>
          </Card>

          {/* Gráfico de Evolução 6 meses */}
          <BarChart6Months data={evolucao6Meses} />

          {/* Gestão de Recebíveis */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink-primary">
                Cobranças do mês
              </h2>
              <button
                type="button"
                onClick={handleGerarCobrancas}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar cobranças do mês
              </button>
            </div>

            {cobrancasDoMes.length === 0 ? (
              <Card variant="default" padding="lg" className="text-center space-y-3">
                <p className="text-sm font-semibold text-ink-primary">
                  Nenhuma cobrança registrada neste mês
                </p>
                <p className="text-xs text-ink-secondary">
                  Gere automaticamente as cobranças pendentes para seus alunos
                  ativos.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleGerarCobrancas}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Atualizar cobranças do mês
                </Button>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {cobrancasDoMes.map((pag) => {
                  const aluno = alunosMap.get(pag.alunoId);
                  if (!aluno) return null;

                  const isPago = pag.status === "pago";
                  const diasAtraso = isPago
                    ? 0
                    : calcularDiasAtraso(pag.dataVencimento);
                  const isAtrasado = !isPago && diasAtraso > 0;

                  return (
                    <Card
                      key={pag.id}
                      variant={isAtrasado ? "warm" : "default"}
                      padding="sm"
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => openAlunoProfile(aluno.id)}
                          className="group flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl -m-1 p-1 hover:bg-black/5 transition-colors cursor-pointer"
                        >
                          <AlunoAvatar
                            nome={aluno.nome}
                            fotoUrl={aluno.fotoUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink-primary group-hover:text-emerald-brand transition-colors">
                              {aluno.nome}
                            </p>
                            <p className="text-xs text-ink-secondary tabular-nums">
                              Venc. {formatVencimentoCurto(pag.dataVencimento)} •{" "}
                              <strong className="text-ink-primary">
                                {formatCurrency(pag.valor)}
                              </strong>
                            </p>
                          </div>
                        </button>

                        {isPago ? (
                          <Badge
                            variant="positive"
                            icon={<CheckCircle2 className="h-3 w-3" />}
                          >
                            Pago
                          </Badge>
                        ) : isAtrasado ? (
                          <Badge
                            variant="warning"
                            icon={<AlertCircle className="h-3 w-3" />}
                          >
                            Venceu há {diasAtraso}{" "}
                            {diasAtraso === 1 ? "dia" : "dias"}
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Pendente</Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-black/5">
                        <button
                          type="button"
                          onClick={() =>
                            setExtratoTarget({ aluno, pagamento: pag })
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary hover:text-forest transition-colors"
                        >
                          <FileText className="h-3.5 w-3.5 text-emerald-brand" />
                          Resumo do mês
                        </button>

                        {!isPago && (
                          <div className="flex items-center gap-2">
                            <Button
                              variant="warm"
                              size="sm"
                              onClick={() => setCobrarTarget(pag)}
                              leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                            >
                              Cobrar
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setReceberTarget(pag)}
                              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                              className="bg-emerald-brand hover:bg-emerald-hover"
                            >
                              Receber
                            </Button>
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <RentabilidadeLocaisTab items={rentabilidadeLocais} />
      )}

      {/* Modais */}
      <ReceberModal
        open={Boolean(receberTarget)}
        onClose={() => setReceberTarget(null)}
        pagamento={receberTarget}
        aluno={
          receberTarget ? alunosMap.get(receberTarget.alunoId) : undefined
        }
      />

      <CobrancaModal
        open={Boolean(cobrarTarget)}
        onClose={() => setCobrarTarget(null)}
        pagamento={cobrarTarget}
        aluno={cobrarTarget ? alunosMap.get(cobrarTarget.alunoId) : undefined}
        config={config}
      />

      <ExtratoAlunoModal
        open={Boolean(extratoTarget)}
        onClose={() => setExtratoTarget(null)}
        aluno={extratoTarget?.aluno ?? null}
        competenciaMes={competenciaMes}
        aulas={aulas}
        pagamento={extratoTarget?.pagamento ?? null}
      />
    </div>
  );
}
