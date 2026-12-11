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
  Receipt,
  Bell,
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
  calcularDiasRestantes,
  calcularEvolucao6Meses,
  calcularRentabilidadePorLocal,
  calcularResumoFinanceiroMes,
  formatCompetenciaLabel,
  formatCompetenciaShortWithYear,
  formatFormaPagamentoLabel,
  shiftCompetencia,
} from "@/services/finance";
import {
  buildWhatsappUrl,
  formatCurrency,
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
import { ReceberModal } from "./ReceberModal";
import {
  MensagemCobrancaModal,
  ModoMensagemFinanceiro,
} from "./MensagemCobrancaModal";

type FiltroFinanceiro = "todos" | "atraso" | "a_vencer" | "pagos";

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

function getTextoAVencer(dataVencimento: string, diasRestantes: number): string {
  if (diasRestantes <= 0) return "Vence hoje";
  if (diasRestantes === 1) return "Vence amanhã";
  if (diasRestantes === 2) return "Vence em 2 dias";
  if (diasRestantes === 3) return "Vence em 3 dias";
  return `Vence dia ${formatVencimentoCurto(dataVencimento)}`;
}

function DonutRing3Status({
  recebido,
  aVencer,
  emAtraso,
}: {
  recebido: number;
  aVencer: number;
  emAtraso: number;
}) {
  const total = recebido + aVencer + emAtraso;
  const pctPago = total > 0 ? Math.round((recebido / total) * 100) : 0;

  const size = 104;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const lenPago = total > 0 ? (recebido / total) * circumference : 0;
  const lenAVencer = total > 0 ? (aVencer / total) * circumference : 0;
  const lenAtraso = total > 0 ? (emAtraso / total) * circumference : 0;

  return (
    <div className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E8F3EE"
          strokeWidth={strokeWidth}
        />
        {lenPago > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#1C6B51"
            strokeWidth={strokeWidth}
            strokeDasharray={`${lenPago} ${circumference}`}
            strokeDashoffset={0}
          />
        )}
        {lenAVencer > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#D98A2B"
            strokeWidth={strokeWidth}
            strokeDasharray={`${lenAVencer} ${circumference}`}
            strokeDashoffset={-lenPago}
          />
        )}
        {lenAtraso > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#DC2626"
            strokeWidth={strokeWidth}
            strokeDasharray={`${lenAtraso} ${circumference}`}
            strokeDashoffset={-(lenPago + lenAVencer)}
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
  const heroCarouselRef = useRef<HTMLDivElement | null>(null);
  const [heroSlide, setHeroSlide] = useState<0 | 1>(0);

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
  const [receberTarget, setReceberTarget] = useState<Pagamento | null>(null);
  const [mensagemTarget, setMensagemTarget] = useState<{
    pagamento: Pagamento;
    modo: ModoMensagemFinanceiro;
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
      return 1; // A vencer
    };
    return list.sort((a, b) => {
      const diff = orderWeight(a) - orderWeight(b);
      if (diff !== 0) return diff;
      return a.dataVencimento.localeCompare(b.dataVencimento);
    });
  }, [pagamentos, competenciaMes, hojeKey]);

  const contadoresFiltro = useMemo(() => {
    let atraso = 0;
    let aVencer = 0;
    let pagos = 0;
    for (const p of cobrancasDoMes) {
      if (p.status === "pago") {
        pagos += 1;
      } else if (p.dataVencimento < hojeKey) {
        atraso += 1;
      } else {
        aVencer += 1;
      }
    }
    return {
      todos: cobrancasDoMes.length,
      atraso,
      aVencer,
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

  function handleHeroScroll() {
    const el = heroCarouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    setHeroSlide(idx >= 1 ? 1 : 0);
  }

  function scrollHeroTo(idx: 0 | 1) {
    const el = heroCarouselRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: "smooth" });
    setHeroSlide(idx);
  }

  const pctRecebidoMes =
    resumoMes.faturamentoBruto > 0
      ? Math.min(
          100,
          Math.round((resumoMes.recebido / resumoMes.faturamentoBruto) * 100)
        )
      : 0;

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

  function handleEnviarReciboWhatsapp(pag: Pagamento, aluno: Aluno) {
    const primeiroNome = aluno.nome.split(" ")[0];
    const dataPg = pag.dataPagamento
      ? formatDataCompletaBr(pag.dataPagamento)
      : formatDataCompletaBr(pag.dataVencimento);
    const formaStr = formatFormaPagamentoLabel(pag.formaPagamento);
    const msg = `Oi ${primeiroNome}! Confirmando o recebimento de ${formatCurrency(
      pag.valor
    )} via ${formaStr} em ${dataPg}${pag.descricao ? ` (${pag.descricao})` : ""}. Muito obrigado e bons treinos! 💪`;
    window.open(
      buildWhatsappUrl(aluno.whatsapp, msg),
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <div className="px-5 pt-6 space-y-4">
      {/* Cabeçalho limpo: Título | < Mês Ano > | + Avulso */}
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-extrabold tracking-tight text-forest">
            Financeiro
          </h1>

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
          {/* 1. CARROSSEL SUPERIOR (2 SLIDES: CARD VERDE 2x2 ALINHADO + CARD CLARO REDONDO) */}
          <div className="space-y-2.5">
            <div
              ref={heroCarouselRef}
              onScroll={handleHeroScroll}
              className="flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {/* SLIDE 1 — Card Verde Floresta Completo e Alinhado 2x2 */}
              <div className="min-w-full snap-center rounded-3xl bg-[#123B2D] p-5 text-white shadow-hero">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-mint-soft/90">
                    Previsto em {getMesNomeCapitalizado(competenciaMes)}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-mint-soft">
                    {pctRecebidoMes}% recebido
                  </span>
                </div>

                <p className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums text-white">
                  {formatCurrency(resumoMes.faturamentoBruto)}
                </p>

                {/* Barra horizontal ultrafina */}
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-[#34D399] transition-all duration-500"
                    style={{ width: `${pctRecebidoMes}%` }}
                  />
                </div>

                {/* Grade simétrica 2x2 */}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {/* 1. Pago */}
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/80">
                      <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                      Pago
                    </div>
                    <p className="mt-1 text-sm font-bold tabular-nums text-white">
                      {formatCurrency(resumoMes.recebido)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/60 tabular-nums">
                      {contadoresFiltro.pagos}{" "}
                      {contadoresFiltro.pagos === 1
                        ? "aluno pago"
                        : "alunos pagos"}
                    </p>
                  </div>

                  {/* 2. A vencer */}
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/80">
                      <span className="h-2 w-2 rounded-full bg-[#FBBF24]" />
                      A vencer
                    </div>
                    <p className="mt-1 text-sm font-bold tabular-nums text-[#FDE68A]">
                      {formatCurrency(resumoMes.aReceber)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/60 tabular-nums">
                      {contadoresFiltro.aVencer} a vencer
                    </p>
                  </div>

                  {/* 3. Em atraso */}
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/80">
                      <span className="h-2 w-2 rounded-full bg-[#F87171]" />
                      Em atraso
                    </div>
                    <p className="mt-1 text-sm font-bold tabular-nums text-[#FCA5A5]">
                      {formatCurrency(resumoMes.emAtraso)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/60 tabular-nums">
                      {contadoresFiltro.atraso} em atraso
                    </p>
                  </div>

                  {/* 4. Líquido */}
                  <div className="rounded-2xl bg-white/[0.07] border border-white/10 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/80">
                      <span className="h-2 w-2 rounded-full bg-[#A7F3D0]" />
                      Líquido
                    </div>
                    <p className="mt-1 text-sm font-bold tabular-nums text-mint-soft">
                      {formatCurrency(
                        Math.max(0, resumoMes.saldoLiquidoEstimado)
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-white/60 tabular-nums">
                      -{formatCurrency(resumoMes.totalCustoDeslocamento)} desloc.
                    </p>
                  </div>
                </div>
              </div>

              {/* SLIDE 2 — Card Minimalista Claro com Gráfico Redondo */}
              <div className="min-w-full snap-center rounded-3xl bg-white p-5 border border-slate-200/70 shadow-card flex flex-col justify-center">
                <div className="flex items-center gap-4">
                  <DonutRing3Status
                    recebido={resumoMes.recebido}
                    aVencer={resumoMes.aReceber}
                    emAtraso={resumoMes.emAtraso}
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#1C6B51]" />
                        Pago
                      </span>
                      <span className="font-bold tabular-nums text-forest">
                        {formatCurrency(resumoMes.recebido)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#D98A2B]" />
                        A vencer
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

                    <div className="pt-2 border-t border-slate-100 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-forest">
                          Líquido pós-rota
                        </span>
                        <span className="font-extrabold tabular-nums text-emerald-brand">
                          {formatCurrency(
                            Math.max(0, resumoMes.saldoLiquidoEstimado)
                          )}
                        </span>
                      </div>
                      <p className="text-[10px] text-ink-muted tabular-nums">
                        -{formatCurrency(resumoMes.totalCustoDeslocamento)}{" "}
                        deslocamento estimado
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bolinhas indicadoras clicáveis (• •) */}
            <div className="flex items-center justify-center gap-2">
              {([0, 1] as const).map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => scrollHeroTo(idx)}
                  aria-label={
                    idx === 0
                      ? "Ver cartão verde alinhado"
                      : "Ver cartão claro com gráfico circular"
                  }
                  className={[
                    "h-2 rounded-full transition-all duration-300",
                    heroSlide === idx
                      ? "w-5 bg-forest"
                      : "w-2 bg-slate-300 hover:bg-slate-400",
                  ].join(" ")}
                />
              ))}
            </div>
          </div>

          {/* Carrossel de Gráficos (6 meses): Barras Grossas | Linha SVG */}
          <BarChart6Months
            data={evolucao6Meses}
            onSelectMonth={setCompetenciaMes}
          />

          {/* Filtros Rápidos e Cards de Lançamentos */}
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

            {/* Pílulas de filtro: Todos | Em atraso | A vencer | Pagos */}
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
                    label: "Em atraso",
                    count: contadoresFiltro.atraso,
                    badgeClass: "bg-[#FEF2F2] text-[#DC2626]",
                  },
                  {
                    key: "a_vencer",
                    label: "A vencer",
                    count: contadoresFiltro.aVencer,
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
                  const isAtrasado = !isPago && pag.dataVencimento < hojeKey;
                  const diasAtraso = isAtrasado
                    ? calcularDiasAtraso(pag.dataVencimento)
                    : 0;
                  const diasRestantes =
                    !isPago && !isAtrasado
                      ? calcularDiasRestantes(pag.dataVencimento)
                      : -1;
                  const podeLembrar =
                    !isPago &&
                    !isAtrasado &&
                    diasRestantes >= 0 &&
                    diasRestantes <= 3;

                  const planoTexto = aluno
                    ? formatPlanoLabel(aluno.tipoPlano)
                    : "Avulso";

                  const detalheData = isPago
                    ? `Pago dia ${formatVencimentoCurto(
                        pag.dataPagamento ?? pag.dataVencimento
                      )}`
                    : isAtrasado
                      ? `Em atraso há ${diasAtraso} ${diasAtraso === 1 ? "dia" : "dias"}`
                      : getTextoAVencer(pag.dataVencimento, diasRestantes);

                  return (
                    <div
                      key={pag.id}
                      className="rounded-2xl bg-white p-3.5 shadow-card border border-slate-100 space-y-3"
                    >
                      {/* Linha superior: Avatar + Nome + Subtítulo + Valor/Status */}
                      <div className="flex items-start justify-between gap-2.5">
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
                                    : podeLembrar
                                      ? "font-semibold text-[#D98A2B]"
                                      : ""
                                }
                              >
                                {detalheData}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-sm font-extrabold tabular-nums text-forest">
                            {formatCurrency(pag.valor)}
                          </p>
                          <div className="mt-1 flex justify-end">
                            {isPago ? (
                              <span className="rounded-full bg-[#E8F3EE] px-2 py-0.5 text-[10px] font-bold text-[#1C6B51]">
                                Pago •{" "}
                                {formatFormaPagamentoLabel(pag.formaPagamento)}
                              </span>
                            ) : isAtrasado ? (
                              <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                                Em atraso
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#FDF3E3] px-2 py-0.5 text-[10px] font-bold text-[#D98A2B]">
                                A vencer
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Linha de ações em pílula: Lembrar / Cobrar / Marcar pago / Recibo */}
                      <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-canvas">
                        {!isPago ? (
                          <>
                            {podeLembrar && aluno && (
                              <button
                                type="button"
                                onClick={() =>
                                  setMensagemTarget({
                                    pagamento: pag,
                                    modo: "lembrar",
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#E8F3EE] px-3.5 text-xs font-bold text-[#1C6B51] hover:bg-[#D7ECE2] transition-colors"
                              >
                                <Bell className="h-3.5 w-3.5" />
                                Lembrar
                              </button>
                            )}

                            {isAtrasado && aluno && (
                              <button
                                type="button"
                                onClick={() =>
                                  setMensagemTarget({
                                    pagamento: pag,
                                    modo: "cobrar",
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#FEF2F2] px-3.5 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2] transition-colors"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                Cobrar
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setReceberTarget(pag)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#1C6B51] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-hover transition-colors"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Marcar pago
                            </button>
                          </>
                        ) : (
                          aluno && (
                            <button
                              type="button"
                              onClick={() =>
                                handleEnviarReciboWhatsapp(pag, aluno)
                              }
                              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-canvas px-3.5 text-xs font-semibold text-forest hover:bg-mint-soft hover:text-emerald-brand transition-colors"
                            >
                              <Receipt className="h-3.5 w-3.5 text-emerald-brand" />
                              Recibo
                            </button>
                          )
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

      {/* Modal Confirmar Recebimento (5 formas de pagamento) */}
      <ReceberModal
        open={Boolean(receberTarget)}
        onClose={() => setReceberTarget(null)}
        pagamento={receberTarget}
        aluno={
          receberTarget ? alunosMap.get(receberTarget.alunoId) : undefined
        }
        onConfirmed={showToast}
      />

      {/* Modal Escolher Modelo de Lembrete / Cobrança */}
      <MensagemCobrancaModal
        open={Boolean(mensagemTarget)}
        onClose={() => setMensagemTarget(null)}
        modo={mensagemTarget?.modo ?? "lembrar"}
        pagamento={mensagemTarget?.pagamento ?? null}
        aluno={
          mensagemTarget
            ? alunosMap.get(mensagemTarget.pagamento.alunoId)
            : undefined
        }
        config={config}
      />
    </div>
  );
}
