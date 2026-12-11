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
  Plus,
  Car,
  Receipt,
  Sparkles,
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
  registrarEnvioCobranca,
  registrarPagamento,
} from "@/services/database";
import {
  calcularDiasAtraso,
  calcularEvolucao6Meses,
  calcularRentabilidadePorLocal,
  calcularResumoFinanceiroMes,
  formatCompetenciaLabel,
  shiftCompetencia,
} from "@/services/finance";
import {
  buildWhatsappUrl,
  formatCurrency,
  getCompetenciaAtual,
} from "@/lib/format";
import { Badge, Button, Card } from "@/components/ui";
import { AlunoAvatar } from "@/components/alunos/AlunoAvatar";
import { useAlunoProfile } from "@/components/alunos/AlunoProfileProvider";
import { BarChart6Months } from "./BarChart6Months";
import { ExtratoAlunoModal } from "./ExtratoAlunoModal";
import { RentabilidadeLocaisTab } from "./RentabilidadeLocaisTab";
import { LancamentoAvulsoModal } from "./LancamentoAvulsoModal";

type FiltroFinanceiro = "todos" | "atraso" | "pendentes" | "pagos";

function formatVencimentoCurto(yyyyMmDd: string): string {
  const [, m, d] = yyyyMmDd.split("-");
  return `${d}/${m}`;
}

function formatDataCompletaBr(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split("-");
  return `${d}/${m}/${y}`;
}

export function FinanceiroView() {
  const { openAlunoProfile } = useAlunoProfile();
  const [competenciaMes, setCompetenciaMes] = useState<string>(() =>
    getCompetenciaAtual()
  );
  const [subTab, setSubTab] = useState<"geral" | "rentabilidade">("geral");
  const [filtro, setFiltro] = useState<FiltroFinanceiro>("todos");

  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [aulas, setAulas] = useState<Aula[]>([]);
  const [config, setConfig] = useState<ConfiguracoesPersonal | null>(null);
  const [loading, setLoading] = useState(true);

  const [avulsoOpen, setAvulsoOpen] = useState(false);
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

  const contadoresFiltro = useMemo(() => {
    let atraso = 0;
    let pendentes = 0;
    let pagos = 0;
    for (const p of cobrancasDoMes) {
      if (p.status === "pago") {
        pagos += 1;
      } else if (
        calcularDiasAtraso(p.dataVencimento) > 0 ||
        p.status === "atrasado"
      ) {
        atraso += 1;
      } else {
        pendentes += 1;
      }
    }
    return {
      todos: cobrancasDoMes.length,
      atraso,
      pendentes,
      pagos,
    };
  }, [cobrancasDoMes]);

  const cobrancasFiltradas = useMemo(() => {
    if (filtro === "todos") return cobrancasDoMes;
    return cobrancasDoMes.filter((p) => {
      const isPago = p.status === "pago";
      const isAtrasado =
        !isPago &&
        (calcularDiasAtraso(p.dataVencimento) > 0 || p.status === "atrasado");
      if (filtro === "pagos") return isPago;
      if (filtro === "atraso") return isAtrasado;
      return !isPago && !isAtrasado;
    });
  }, [cobrancasDoMes, filtro]);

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

  async function handleDarBaixa(pag: Pagamento, aluno?: Aluno) {
    const forma =
      pag.formaPagamento ?? aluno?.formaPagamentoPadrao ?? "pix";
    await registrarPagamento(pag.id, forma);
    showToast(
      `Pagamento de ${aluno?.nome ?? pag.descricao ?? "lançamento"} marcado como pago!`
    );
  }

  async function handleCobrarWhatsapp(pag: Pagamento, aluno: Aluno) {
    const primeiroNome = aluno.nome.split(" ")[0];
    const pixInfo = config?.chavePix?.trim()
      ? `\n\nChave Pix: ${config.chavePix.trim()}`
      : "";
    const msg = `Oi ${primeiroNome}, tudo bem? Passando para lembrar do pagamento de ${formatCurrency(
      pag.valor
    )} com vencimento em ${formatDataCompletaBr(pag.dataVencimento)}.${pixInfo}\n\nQualquer dúvida estou por aqui!`;
    await registrarEnvioCobranca(pag.id);
    window.open(
      buildWhatsappUrl(aluno.whatsapp, msg),
      "_blank",
      "noopener,noreferrer"
    );
  }

  function handleEnviarReciboWhatsapp(pag: Pagamento, aluno: Aluno) {
    const primeiroNome = aluno.nome.split(" ")[0];
    const dataPg = pag.dataPagamento
      ? formatDataCompletaBr(pag.dataPagamento)
      : formatDataCompletaBr(pag.dataVencimento);
    const msg = `Oi ${primeiroNome}! Confirmando o recebimento de ${formatCurrency(
      pag.valor
    )} em ${dataPg}${pag.descricao ? ` (${pag.descricao})` : ""}. Muito obrigado e bons treinos! 💪`;
    window.open(
      buildWhatsappUrl(aluno.whatsapp, msg),
      "_blank",
      "noopener,noreferrer"
    );
  }

  const saldoAposDeslocamento =
    resumoMes.recebido - resumoMes.totalCustoDeslocamento;

  return (
    <div className="px-5 pt-6 space-y-5">
      {/* Header + Botão + Avulso + Seletor de Mês */}
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-brand">
              Gestão financeira
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-ink-primary">
              Financeiro
            </h1>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setAvulsoOpen(true)}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            className="bg-emerald-brand hover:bg-emerald-hover rounded-2xl h-9 px-3 shrink-0"
          >
            Avulso
          </Button>
        </div>

        {/* Seletor compacto de mês/ano */}
        <div className="flex items-center justify-between rounded-2xl bg-surface p-1 shadow-card">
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
          <span className="px-2 text-xs font-bold text-ink-primary whitespace-nowrap">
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
          {/* Card Hero Verde Floresta + Saldo Líquido Estimado */}
          <Card variant="hero" padding="lg" className="rounded-3xl space-y-3.5">
            <div>
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/75">
                Faturamento previsto no mês
              </span>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-white">
                {formatCurrency(resumoMes.faturamentoBruto)}
              </p>
            </div>

            {/* Cards compactos: Recebido (Menta) e A Receber / Em Atraso (Areia Quente) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-mint-soft px-3.5 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-brand">
                  Recebido
                </span>
                <p className="mt-0.5 text-base font-bold tabular-nums text-forest">
                  {formatCurrency(resumoMes.recebido)}
                </p>
              </div>

              <div className="rounded-2xl bg-sand-warm px-3.5 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-brand">
                  A receber / atraso
                </span>
                <p className="mt-0.5 text-base font-bold tabular-nums text-amber-dark">
                  {formatCurrency(resumoMes.aReceber)}
                </p>
              </div>
            </div>

            {/* Saldo Líquido Estimado (descontando deslocamento) */}
            <div className="rounded-2xl bg-white/10 px-3.5 py-2.5 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/85 font-medium">
                  Saldo líquido estimado
                </span>
                <span className="font-bold tabular-nums text-mint-soft">
                  {formatCurrency(Math.max(0, saldoAposDeslocamento))}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-white/70 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Car className="h-3 w-3" />
                  Deslocamento est. ({formatCurrency(config?.custoKmDeslocamento ?? 1.2)}/km)
                </span>
                <span>-{formatCurrency(resumoMes.totalCustoDeslocamento)}</span>
              </div>
            </div>
          </Card>

          {/* Gráfico de Evolução 6 meses + Barra de Formas de Pagamento */}
          <BarChart6Months
            data={evolucao6Meses}
            pagamentosMes={cobrancasDoMes}
            onSelectMonth={setCompetenciaMes}
          />

          {/* Gestão de Recebíveis + Filtros Rápidos */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink-primary">
                Lançamentos do mês
              </h2>
              <button
                type="button"
                onClick={handleGerarCobrancas}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar cobranças
              </button>
            </div>

            {/* Pílulas de filtro: Todos, Em atraso, Pendentes, Pagos */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { key: "todos", label: "Todos", count: contadoresFiltro.todos },
                  {
                    key: "atraso",
                    label: "Em atraso",
                    count: contadoresFiltro.atraso,
                  },
                  {
                    key: "pendentes",
                    label: "Pendentes",
                    count: contadoresFiltro.pendentes,
                  },
                  { key: "pagos", label: "Pagos", count: contadoresFiltro.pagos },
                ] as { key: FiltroFinanceiro; label: string; count: number }[]
              ).map((pill) => {
                const active = filtro === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setFiltro(pill.key)}
                    className={[
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "bg-forest text-white shadow-sm"
                        : "bg-surface text-ink-secondary shadow-card hover:text-forest",
                    ].join(" ")}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={[
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                        active
                          ? "bg-white/20 text-white"
                          : pill.key === "atraso" && pill.count > 0
                            ? "bg-sand-warm text-amber-dark"
                            : "bg-canvas text-ink-muted",
                      ].join(" ")}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {cobrancasFiltradas.length === 0 ? (
              <Card
                variant="default"
                padding="lg"
                className="text-center space-y-3"
              >
                <p className="text-sm font-semibold text-ink-primary">
                  {cobrancasDoMes.length === 0
                    ? "Nenhum lançamento neste mês"
                    : "Nenhum lançamento neste filtro"}
                </p>
                <p className="text-xs text-ink-secondary">
                  {cobrancasDoMes.length === 0
                    ? "Gere automaticamente as cobranças dos alunos ativos ou registre um lançamento avulso."
                    : "Toque em 'Todos' para visualizar todos os lançamentos do mês."}
                </p>
                {cobrancasDoMes.length === 0 && (
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleGerarCobrancas}
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                      Gerar cobranças
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setAvulsoOpen(true)}
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      className="bg-emerald-brand hover:bg-emerald-hover"
                    >
                      Avulso
                    </Button>
                  </div>
                )}
              </Card>
            ) : (
              <div className="space-y-2.5">
                {cobrancasFiltradas.map((pag) => {
                  const aluno = pag.alunoId
                    ? alunosMap.get(pag.alunoId)
                    : undefined;
                  const titulo =
                    aluno?.nome ?? pag.descricao ?? "Receita avulsa";
                  const subtituloExtra =
                    aluno && pag.descricao ? ` · ${pag.descricao}` : "";

                  const isPago = pag.status === "pago";
                  const diasAtraso = isPago
                    ? 0
                    : calcularDiasAtraso(pag.dataVencimento);
                  const isAtrasado =
                    !isPago && (diasAtraso > 0 || pag.status === "atrasado");

                  return (
                    <Card
                      key={pag.id}
                      variant={isAtrasado ? "warm" : "default"}
                      padding="sm"
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        {aluno ? (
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
                                {titulo}
                                {subtituloExtra && (
                                  <span className="font-normal text-ink-secondary">
                                    {subtituloExtra}
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-ink-secondary tabular-nums">
                                Venc. {formatVencimentoCurto(pag.dataVencimento)}{" "}
                                •{" "}
                                <strong className="text-ink-primary">
                                  {formatCurrency(pag.valor)}
                                </strong>
                              </p>
                            </div>
                          </button>
                        ) : (
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mint-soft text-emerald-brand">
                              <Sparkles className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-ink-primary">
                                {titulo}
                              </p>
                              <p className="text-xs text-ink-secondary tabular-nums">
                                Avulso · {formatVencimentoCurto(pag.dataVencimento)}{" "}
                                •{" "}
                                <strong className="text-ink-primary">
                                  {formatCurrency(pag.valor)}
                                </strong>
                              </p>
                            </div>
                          </div>
                        )}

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
                            {diasAtraso > 0
                              ? `Venceu há ${diasAtraso} ${diasAtraso === 1 ? "dia" : "dias"}`
                              : "Em atraso"}
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Pendente</Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-black/5">
                        {aluno ? (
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
                        ) : (
                          <span className="text-[11px] font-medium text-ink-muted">
                            Lançamento avulso
                          </span>
                        )}

                        {!isPago ? (
                          <div className="flex items-center gap-2">
                            {aluno && (
                              <Button
                                variant="warm"
                                size="sm"
                                onClick={() =>
                                  void handleCobrarWhatsapp(pag, aluno)
                                }
                                leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
                              >
                                Cobrar no WhatsApp
                              </Button>
                            )}
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => void handleDarBaixa(pag, aluno)}
                              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                              className="bg-emerald-brand hover:bg-emerald-hover"
                            >
                              Dar baixa
                            </Button>
                          </div>
                        ) : (
                          aluno && (
                            <button
                              type="button"
                              onClick={() =>
                                handleEnviarReciboWhatsapp(pag, aluno)
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-mint-soft px-3 py-1.5 text-xs font-semibold text-emerald-brand hover:bg-mint-soft/80 transition-colors"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              Enviar recibo
                            </button>
                          )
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
      <LancamentoAvulsoModal
        open={avulsoOpen}
        onClose={() => setAvulsoOpen(false)}
        competenciaMes={competenciaMes}
        alunos={alunos}
        onSaved={showToast}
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
