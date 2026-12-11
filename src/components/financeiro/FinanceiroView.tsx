"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  MessageCircle,
  Wallet,
  Building2,
  Plus,
  Sparkles,
  KeyRound,
  Check,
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
  formatCompetenciaShortWithYear,
  shiftCompetencia,
} from "@/services/finance";
import {
  buildWhatsappUrl,
  formatCurrency,
  formatCurrencyCompact,
  formatPlanoLabel,
  getCompetenciaAtual,
  toDateKey,
} from "@/lib/format";
import { Button, Card } from "@/components/ui";
import { AlunoAvatar } from "@/components/alunos/AlunoAvatar";
import { useAlunoProfile } from "@/components/alunos/AlunoProfileProvider";
import { BarChart6Months } from "./BarChart6Months";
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

function getMesNomeCapitalizado(competenciaMes: string): string {
  const [ano, mes] = competenciaMes.split("-").map(Number);
  const d = new Date(ano, mes - 1, 1);
  const raw = d.toLocaleDateString("pt-BR", { month: "long" });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * Gráfico circular SVG (Donut Ring) fino dividido em 3 arcos proporcionais:
 * Esmeralda (Recebido), Âmbar (A receber) e Vermelho (Em atraso).
 */
function DonutRing3Status({
  recebido,
  aReceber,
  emAtraso,
}: {
  recebido: number;
  aReceber: number;
  emAtraso: number;
}) {
  const total = recebido + aReceber + emAtraso;
  const pctPago = total > 0 ? Math.round((recebido / total) * 100) : 0;

  const size = 104;
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const fracRecebido = total > 0 ? recebido / total : 0;
  const fracAReceber = total > 0 ? aReceber / total : 0;
  const fracEmAtraso = total > 0 ? emAtraso / total : 0;

  const lenRecebido = fracRecebido * circumference;
  const lenAReceber = fracAReceber * circumference;
  const lenEmAtraso = fracEmAtraso * circumference;

  const offsetRecebido = 0;
  const offsetAReceber = -lenRecebido;
  const offsetEmAtraso = -(lenRecebido + lenAReceber);

  return (
    <div className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        {/* Trilho base neutro */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E8F3EE"
          strokeWidth={strokeWidth}
        />

        {/* Arco Recebido (Esmeralda) */}
        {lenRecebido > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#1C6B51"
            strokeWidth={strokeWidth}
            strokeDasharray={`${lenRecebido} ${circumference}`}
            strokeDashoffset={offsetRecebido}
            strokeLinecap="butt"
          />
        )}

        {/* Arco A receber (Âmbar) */}
        {lenAReceber > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#D98A2B"
            strokeWidth={strokeWidth}
            strokeDasharray={`${lenAReceber} ${circumference}`}
            strokeDashoffset={offsetAReceber}
            strokeLinecap="butt"
          />
        )}

        {/* Arco Em atraso (Vermelho) */}
        {lenEmAtraso > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#DC2626"
            strokeWidth={strokeWidth}
            strokeDasharray={`${lenEmAtraso} ${circumference}`}
            strokeDashoffset={offsetEmAtraso}
            strokeLinecap="butt"
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-extrabold leading-none tabular-nums text-forest">
          {pctPago}%
        </span>
        <span className="mt-0.5 text-[10px] font-semibold text-ink-muted">
          pago
        </span>
      </div>
    </div>
  );
}

export function FinanceiroView() {
  const { openAlunoProfile } = useAlunoProfile();
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);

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

  const hojeKey = toDateKey(new Date());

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
      if (p.dataVencimento < hojeKey) return 0; // Em atraso primeiro
      return 1; // A receber / pendente
    };
    return list.sort((a, b) => {
      const diff = orderWeight(a) - orderWeight(b);
      if (diff !== 0) return diff;
      return a.dataVencimento.localeCompare(b.dataVencimento);
    });
  }, [pagamentos, competenciaMes, hojeKey]);

  const contadoresFiltro = useMemo(() => {
    let atraso = 0;
    let pendentes = 0;
    let pagos = 0;
    for (const p of cobrancasDoMes) {
      if (p.status === "pago") {
        pagos += 1;
      } else if (p.dataVencimento < hojeKey) {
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
  }, [cobrancasDoMes, hojeKey]);

  const cobrancasFiltradas = useMemo(() => {
    if (filtro === "todos") return cobrancasDoMes;
    return cobrancasDoMes.filter((p) => {
      const isPago = p.status === "pago";
      const isAtrasado = !isPago && p.dataVencimento < hojeKey;
      if (filtro === "pagos") return isPago;
      if (filtro === "atraso") return isAtrasado;
      return !isPago && !isAtrasado;
    });
  }, [cobrancasDoMes, filtro, hojeKey]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  function handleCarouselScroll() {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    setActiveSlide(idx >= 1 ? 1 : 0);
  }

  function scrollToSlide(idx: 0 | 1) {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollTo({
      left: idx * el.clientWidth,
      behavior: "smooth",
    });
    setActiveSlide(idx);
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
      `${aluno?.nome.split(" ")[0] ?? pag.descricao ?? "Lançamento"} marcado como pago!`
    );
  }

  async function handleCopiarPix() {
    const chave = config?.chavePix?.trim();
    if (!chave) {
      showToast("Cadastre sua chave Pix em Meu Personal primeiro.");
      return;
    }
    try {
      await navigator.clipboard.writeText(chave);
      showToast("Chave Pix copiada!");
    } catch {
      showToast(`Chave Pix: ${chave}`);
    }
  }

  async function handleWhatsappAction(pag: Pagamento, aluno?: Aluno) {
    if (!aluno?.whatsapp) {
      showToast("Este lançamento não possui WhatsApp vinculado.");
      return;
    }
    const primeiroNome = aluno.nome.split(" ")[0];
    if (pag.status === "pago") {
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
      return;
    }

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

  return (
    <div className="px-5 pt-6 space-y-4">
      {/* 1. Cabeçalho limpo: Título | < Mês Ano > | + Avulso */}
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-extrabold tracking-tight text-forest">
            Financeiro
          </h1>

          {/* Seletor compacto de mês (< Dez 2026 >) */}
          <div className="flex items-center gap-0.5 rounded-full bg-surface px-1 py-0.5 shadow-card border border-slate-200/60">
            <button
              type="button"
              onClick={() =>
                setCompetenciaMes((prev) => shiftCompetencia(prev, -1))
              }
              aria-label="Mês anterior"
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-secondary hover:bg-canvas hover:text-forest transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-xs font-bold tabular-nums text-forest whitespace-nowrap">
              {formatCompetenciaShortWithYear(competenciaMes)}
            </span>
            <button
              type="button"
              onClick={() =>
                setCompetenciaMes((prev) => shiftCompetencia(prev, 1))
              }
              aria-label="Próximo mês"
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-secondary hover:bg-canvas hover:text-forest transition-colors"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAvulsoOpen(true)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-emerald-brand px-3 text-xs font-semibold text-white shadow-sm hover:bg-emerald-hover transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Avulso
          </button>
        </div>

        {/* Sub-abas em pílula: Visão Geral | Por Academia */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface p-1 shadow-card">
          <button
            type="button"
            onClick={() => setSubTab("geral")}
            className={[
              "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors",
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
              "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors",
              subTab === "rentabilidade"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            <Building2 className="h-3.5 w-3.5" />
            Por Academia
          </button>
        </div>
      </header>

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl bg-forest px-4 py-2.5 text-xs font-semibold text-white shadow-card animate-slide-up">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-mint-soft" />
          <span>{toast}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-3xl bg-surface/70 animate-pulse shadow-card"
            />
          ))}
        </div>
      ) : subTab === "geral" ? (
        <div className="space-y-4">
          {/* 2. CARROSSEL HORIZONTAL (2 SLIDES DE CARD HERO) */}
          <div className="space-y-2.5">
            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              className="flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {/* SLIDE 1 — Card Hero Escuro (#123B2D) */}
              <div className="min-w-full snap-center rounded-3xl bg-[#123B2D] p-5 text-white shadow-hero flex flex-col justify-between gap-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-mint-soft/90">
                    Recebido em {getMesNomeCapitalizado(competenciaMes)}
                  </span>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-white">
                    {formatCurrency(resumoMes.recebido)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-white/75 tabular-nums">
                    Previsto total: {formatCurrency(resumoMes.faturamentoBruto)}
                  </p>
                </div>

                {/* 3 pílulas distintas: A receber | Em atraso | Líquido */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full bg-[#FDF3E3] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#D98A2B]">
                    A receber: {formatCurrencyCompact(resumoMes.aReceber)}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#DC2626]">
                    Em atraso: {formatCurrencyCompact(resumoMes.emAtraso)}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[#E8F3EE] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#123B2D]">
                    Líquido:{" "}
                    {formatCurrencyCompact(
                      Math.max(0, resumoMes.saldoLiquidoEstimado)
                    )}
                  </span>
                </div>
              </div>

              {/* SLIDE 2 — Card Minimalista Claro com Donut Ring */}
              <div className="min-w-full snap-center rounded-3xl bg-white p-5 border border-slate-200/70 shadow-card flex flex-col justify-between gap-3.5">
                <div className="flex items-center gap-4">
                  <DonutRing3Status
                    recebido={resumoMes.recebido}
                    aReceber={resumoMes.aReceber}
                    emAtraso={resumoMes.emAtraso}
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1C6B51]" />
                        Recebido
                      </span>
                      <span className="font-bold tabular-nums text-forest">
                        {formatCurrency(resumoMes.recebido)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#D98A2B]" />
                        A receber
                      </span>
                      <span className="font-bold tabular-nums text-[#D98A2B]">
                        {formatCurrency(resumoMes.aReceber)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
                        Em atraso
                      </span>
                      <span className="font-bold tabular-nums text-[#DC2626]">
                        {formatCurrency(resumoMes.emAtraso)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Rodapé interno discreto */}
                <div className="rounded-xl bg-canvas px-3 py-2 text-[11px] font-medium text-ink-secondary tabular-nums flex items-center justify-between gap-2">
                  <span>
                    Líquido pós-rota:{" "}
                    <strong className="text-forest">
                      {formatCurrency(
                        Math.max(0, resumoMes.saldoLiquidoEstimado)
                      )}
                    </strong>
                  </span>
                  <span className="text-ink-muted">
                    (-{formatCurrency(resumoMes.totalCustoDeslocamento)}{" "}
                    deslocamento)
                  </span>
                </div>
              </div>
            </div>

            {/* Bolinhas indicadoras clicáveis (• •) */}
            <div className="flex items-center justify-center gap-2">
              {([0, 1] as const).map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => scrollToSlide(idx)}
                  aria-label={
                    idx === 0
                      ? "Ver cartão escuro de resumo"
                      : "Ver cartão claro com gráfico circular"
                  }
                  className={[
                    "h-2 rounded-full transition-all duration-300",
                    activeSlide === idx
                      ? "w-5 bg-forest"
                      : "w-2 bg-slate-300 hover:bg-slate-400",
                  ].join(" ")}
                />
              ))}
            </div>
          </div>

          {/* 3. GRÁFICO DE BARRAS FINAS EM CÁPSULA (6 MESES) */}
          <BarChart6Months
            data={evolucao6Meses}
            onSelectMonth={setCompetenciaMes}
          />

          {/* 4. FILTROS RÁPIDOS E CARDS DE LANÇAMENTOS COM 3 ÍCONES DE 1 TOQUE */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-forest">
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

            {/* Pílulas de filtro: Todos | Atrasados | Pendentes | Pagos */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  {
                    key: "todos",
                    label: "Todos",
                    count: contadoresFiltro.todos,
                    badgeClass: "bg-canvas text-ink-muted",
                  },
                  {
                    key: "atraso",
                    label: "Atrasados",
                    count: contadoresFiltro.atraso,
                    badgeClass: "bg-[#FEF2F2] text-[#DC2626]",
                  },
                  {
                    key: "pendentes",
                    label: "Pendentes",
                    count: contadoresFiltro.pendentes,
                    badgeClass: "bg-[#FDF3E3] text-[#D98A2B]",
                  },
                  {
                    key: "pagos",
                    label: "Pagos",
                    count: contadoresFiltro.pagos,
                    badgeClass: "bg-[#E8F3EE] text-[#1C6B51]",
                  },
                ] as {
                  key: FiltroFinanceiro;
                  label: string;
                  count: number;
                  badgeClass: string;
                }[]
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
                        active ? "bg-white/20 text-white" : pill.badgeClass,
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

                  const isPago = pag.status === "pago";
                  const diasAtraso = isPago
                    ? 0
                    : calcularDiasAtraso(pag.dataVencimento);
                  const isAtrasado = !isPago && pag.dataVencimento < hojeKey;
                  const venceHoje = !isPago && pag.dataVencimento === hojeKey;

                  const planoTexto = aluno
                    ? formatPlanoLabel(aluno.tipoPlano)
                    : "Avulso";
                  const detalheVenc = isPago
                    ? `Pago ${formatVencimentoCurto(
                        pag.dataPagamento ?? pag.dataVencimento
                      )}`
                    : isAtrasado
                      ? `Em atraso ${diasAtraso}d`
                      : venceHoje
                        ? "Vence hoje"
                        : `Venc. ${formatVencimentoCurto(pag.dataVencimento)}`;

                  return (
                    <div
                      key={pag.id}
                      className="rounded-2xl bg-white p-3.5 shadow-card border border-slate-100 flex items-center justify-between gap-2.5"
                    >
                      {/* Esquerda: Avatar + Nome + Subtítulo + Valor + Pílula Status */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {aluno ? (
                          <button
                            type="button"
                            onClick={() => openAlunoProfile(aluno.id)}
                            className="shrink-0 rounded-full focus:outline-none"
                            aria-label={`Ver perfil de ${aluno.nome}`}
                          >
                            <AlunoAvatar
                              nome={aluno.nome}
                              fotoUrl={aluno.fotoUrl}
                              size="sm"
                            />
                          </button>
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mint-soft text-emerald-brand">
                            <Sparkles className="h-4 w-4" />
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          {aluno ? (
                            <button
                              type="button"
                              onClick={() => openAlunoProfile(aluno.id)}
                              className="block max-w-full truncate text-left text-sm font-bold text-ink-primary hover:text-emerald-brand transition-colors"
                            >
                              {titulo}
                            </button>
                          ) : (
                            <p className="truncate text-sm font-bold text-ink-primary">
                              {titulo}
                            </p>
                          )}

                          <p className="mt-0.5 truncate text-[11px] font-medium text-ink-secondary tabular-nums">
                            {planoTexto} •{" "}
                            <span
                              className={
                                isAtrasado
                                  ? "font-semibold text-[#DC2626]"
                                  : venceHoje
                                    ? "font-semibold text-[#D98A2B]"
                                    : ""
                              }
                            >
                              {detalheVenc}
                            </span>
                          </p>

                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="text-sm font-extrabold tabular-nums text-forest">
                              {formatCurrency(pag.valor)}
                            </span>

                            {isPago ? (
                              <span className="rounded-full bg-[#E8F3EE] px-2 py-0.5 text-[10px] font-bold text-[#1C6B51]">
                                Pago
                              </span>
                            ) : isAtrasado ? (
                              <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                                Em atraso
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#FDF3E3] px-2 py-0.5 text-[10px] font-bold text-[#D98A2B]">
                                Pendente
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Direita: 3 botões circulares limpos (36x36px) */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* 1. WhatsApp (Cobrar se aberto / Recibo se pago) */}
                        <button
                          type="button"
                          onClick={() => void handleWhatsappAction(pag, aluno)}
                          title={
                            isPago
                              ? "Enviar recibo no WhatsApp"
                              : "Cobrar no WhatsApp"
                          }
                          aria-label={
                            isPago
                              ? "Enviar recibo no WhatsApp"
                              : "Cobrar no WhatsApp"
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E8F3EE] text-[#1C6B51] hover:bg-[#1C6B51] hover:text-white transition-colors"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </button>

                        {/* 2. Copiar Chave Pix */}
                        <button
                          type="button"
                          onClick={() => void handleCopiarPix()}
                          title="Copiar chave Pix"
                          aria-label="Copiar chave Pix"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FDF3E3] text-[#D98A2B] hover:bg-[#D98A2B] hover:text-white transition-colors"
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>

                        {/* 3. Dar baixa imediata (visível enquanto não estiver pago) */}
                        {!isPago && (
                          <button
                            type="button"
                            onClick={() => void handleDarBaixa(pag, aluno)}
                            title="Dar baixa (marcar como pago)"
                            aria-label="Dar baixa (marcar como pago)"
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-brand text-white hover:bg-emerald-hover shadow-sm transition-colors"
                          >
                            <Check className="h-4 w-4" strokeWidth={2.5} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <RentabilidadeLocaisTab items={rentabilidadeLocais} />
      )}

      {/* Modal + Avulso */}
      <LancamentoAvulsoModal
        open={avulsoOpen}
        onClose={() => setAvulsoOpen(false)}
        competenciaMes={competenciaMes}
        alunos={alunos}
        onSaved={showToast}
      />
    </div>
  );
}
