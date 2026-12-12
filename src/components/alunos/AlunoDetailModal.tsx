"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  Pencil,
  MessageCircle,
  Minus,
  Plus,
  Calendar,
  Clock,
  RefreshCw,
  FileText,
  StickyNote,
  Check,
  Wallet,
  Link2,
  Copy,
  ExternalLink,
  Sparkles,
  Camera,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  Bell,
} from "lucide-react";
import {
  Aluno,
  Aula,
  ConfiguracoesPersonal,
  FormaPagamento,
  Local,
  Pagamento,
  StatusAula,
} from "@/types";
import {
  ajustarCreditosReposicao,
  atualizarFotoAluno,
  atualizarObservacoesGeraisAluno,
  getAlunos,
  getAulas,
  getConfiguracoes,
  marcarCreditoDevolvido,
  registrarCheckin,
  saveAula,
} from "@/services/database";
import { verificarConflitoHorario } from "@/services/routing";
import { comprimirImagemAvatar } from "@/lib/imageUtils";
import {
  buildWhatsappUrl,
  dateKeyToDate,
  formatCurrency,
  formatPlanoLabel,
  formatPlanoResumo,
  formatShortDate,
  formatTime,
  formatWhatsappMask,
  getCompetenciaAtual,
  isoToDateKey,
  toDateKey,
} from "@/lib/format";
import {
  calcularDiasAtraso,
  calcularDiasRestantes,
  formatFormaPagamentoLabel,
} from "@/services/finance";
import { Badge, BadgeVariant, Button, Card, Modal } from "@/components/ui";
import { ExtratoAlunoModal } from "@/components/financeiro/ExtratoAlunoModal";
import { ReceberModal } from "@/components/financeiro/ReceberModal";
import {
  MensagemCobrancaModal,
  ModoMensagemFinanceiro,
} from "@/components/financeiro/MensagemCobrancaModal";
import { AlunoAvatar } from "./AlunoAvatar";

interface AlunoDetailModalProps {
  open: boolean;
  onClose: () => void;
  aluno: Aluno | null;
  local?: Local;
  locaisMap: Map<string, Local>;
  aulasAluno: Aula[];
  todasAulas?: Aula[];
  todosAlunos?: Aluno[];
  config?: ConfiguracoesPersonal | null;
  pagamentoAtual?: Pagamento | null;
  onEdit: (aluno: Aluno) => void;
  onOpenCobranca?: (pagamento: Pagamento, aluno: Aluno) => void;
  onOpenReposicao?: (aluno: Aluno) => void;
}

const STATUS_BADGE: Record<StatusAula, { label: string; variant: BadgeVariant }> =
  {
    agendada: { label: "Agendada", variant: "neutral" },
    realizada: { label: "Realizada", variant: "positive" },
    falta_cobrada: { label: "Falta cobrada", variant: "warning" },
    falta_repor: { label: "Falta a repor", variant: "warning" },
    cancelada_personal: { label: "Cancelada", variant: "warning" },
  };

const FORMA_PAGAMENTO_LABEL: Record<FormaPagamento, string> = {
  pix: "Pix",
  cartao: "Cartão",
  cartao_credito: "Cartão de Crédito",
  cartao_debito: "Cartão de Débito",
  dinheiro: "Dinheiro",
  transferencia: "Transferência",
};

export function AlunoDetailModal({
  open,
  onClose,
  aluno,
  local,
  locaisMap,
  aulasAluno,
  todasAulas,
  todosAlunos,
  config,
  pagamentoAtual,
  onEdit,
  onOpenCobranca,
  onOpenReposicao,
}: AlunoDetailModalProps) {
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [extratoOpen, setExtratoOpen] = useState(false);
  const [receberOpen, setReceberOpen] = useState(false);
  const [mensagemModo, setMensagemModo] =
    useState<ModoMensagemFinanceiro | null>(null);
  const [financeFeedback, setFinanceFeedback] = useState<string | null>(null);
  const [marcandoDevolucao, setMarcandoDevolucao] = useState(false);
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [whatsappMenuOpen, setWhatsappMenuOpen] = useState(false);
  const whatsappMenuRef = useRef<HTMLDivElement | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [notaDraft, setNotaDraft] = useState("");
  const [notaSaved, setNotaSaved] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Menu rápido ao clicar em "Agendada" na lista de aulas do aluno
  const [activeAulaId, setActiveAulaId] = useState<string | null>(null);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [aulaActionFeedback, setAulaActionFeedback] = useState<string | null>(
    null
  );
  const [fallbackAulas, setFallbackAulas] = useState<Aula[]>([]);
  const [fallbackAlunos, setFallbackAlunos] = useState<Aluno[]>([]);
  const [fallbackConfig, setFallbackConfig] =
    useState<ConfiguracoesPersonal | null>(null);

  useEffect(() => {
    if (!open || !whatsappMenuOpen) return;
    const frame = window.requestAnimationFrame(() => {
      const menu = whatsappMenuRef.current;
      const scrollContainer = menu?.closest<HTMLElement>(
        "[data-modal-scroll-container]"
      );
      if (!menu || !scrollContainer) return;

      const menuRect = menu.getBoundingClientRect();
      const containerRect = scrollContainer.getBoundingClientRect();
      const bottomOverflow = menuRect.bottom - (containerRect.bottom - 20);
      const topOverflow = menuRect.top - (containerRect.top + 20);
      const scrollAmount =
        bottomOverflow > 0 ? bottomOverflow : topOverflow < 0 ? topOverflow : 0;

      if (scrollAmount !== 0) {
        scrollContainer.scrollBy({ top: scrollAmount, behavior: "smooth" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, whatsappMenuOpen]);

  useEffect(() => {
    if (!open || !rescheduleMode) return;
    if (todasAulas && todosAlunos && config !== undefined) return;
    Promise.all([getAulas(), getAlunos(), getConfiguracoes()]).then(
      ([a, al, c]) => {
        setFallbackAulas(a);
        setFallbackAlunos(al);
        setFallbackConfig(c);
      }
    );
  }, [open, rescheduleMode, todasAulas, todosAlunos, config]);

  const aulasParaConflito = todasAulas ?? fallbackAulas;
  const alunosParaConflito = todosAlunos ?? fallbackAlunos;
  const configParaConflito = config ?? fallbackConfig;
  const locaisLista = useMemo(
    () => Array.from(locaisMap.values()),
    [locaisMap]
  );

  const activeAulaObj = useMemo(
    () => aulasAluno.find((a) => a.id === activeAulaId) ?? null,
    [aulasAluno, activeAulaId]
  );

  const rescheduleConflito = useMemo(() => {
    if (!rescheduleMode || !activeAulaObj || !rescheduleDate || !rescheduleTime) {
      return { temConflito: false, minutosSobrepostos: 0, detalhes: [] };
    }
    const inicio = dateKeyToDate(rescheduleDate);
    const [h, m] = rescheduleTime.split(":").map(Number);
    inicio.setHours(h || 0, m || 0, 0, 0);
    const fim = new Date(
      inicio.getTime() + (activeAulaObj.duracaoMinutos || 60) * 60_000
    );

    return verificarConflitoHorario({
      inicioNovo: inicio,
      fimNovo: fim,
      aulasExistentes: aulasParaConflito,
      blocosRotina: configParaConflito?.blocosRotina,
      ignorarAulaId: activeAulaObj.id,
      alunos: alunosParaConflito,
      locais: locaisLista,
    });
  }, [
    rescheduleMode,
    activeAulaObj,
    rescheduleDate,
    rescheduleTime,
    aulasParaConflito,
    configParaConflito,
    alunosParaConflito,
    locaisLista,
  ]);

  useEffect(() => {
    if (!open || !aluno) return;
    setNotaDraft(aluno.observacoesGerais ?? "");
    setNotaSaved(false);
    setLinkMenuOpen(false);
    setWhatsappMenuOpen(false);
    setLinkCopied(false);
    setPhotoFeedback(null);
    setActionError(null);
    setActiveAulaId(null);
    setRescheduleMode(false);
    setAulaActionFeedback(null);
    setReceberOpen(false);
    setMensagemModo(null);
    setFinanceFeedback(null);
  }, [open, aluno]);

  if (!aluno) return null;

  const agoraMs = Date.now();
  const proximasAulas = [...aulasAluno]
    .filter((aula) => aula.status === "agendada" && new Date(aula.dataHoraInicio).getTime() >= agoraMs)
    .sort((a, b) => new Date(a.dataHoraInicio).getTime() - new Date(b.dataHoraInicio).getTime())
    .slice(0, 5);

  const ultimasAulas = [...aulasAluno]
    .filter((aula) => aula.status !== "agendada" || new Date(aula.dataHoraInicio).getTime() < agoraMs)
    .sort(
      (a, b) =>
        new Date(b.dataHoraInicio).getTime() -
        new Date(a.dataHoraInicio).getTime()
    )
    .slice(0, 6);

  const hojeKey = toDateKey(new Date());
  const isPagoAtual = !pagamentoAtual || pagamentoAtual.status === "pago";
  const isEmAtrasoAtual =
    Boolean(pagamentoAtual) &&
    pagamentoAtual!.status !== "pago" &&
    pagamentoAtual!.dataVencimento < hojeKey;
  const isAVencerAtual =
    Boolean(pagamentoAtual) &&
    pagamentoAtual!.status !== "pago" &&
    pagamentoAtual!.dataVencimento >= hojeKey;

  const diasAtrasoAtual = isEmAtrasoAtual
    ? calcularDiasAtraso(pagamentoAtual!.dataVencimento)
    : 0;
  const diasRestantesAtual = isAVencerAtual
    ? calcularDiasRestantes(pagamentoAtual!.dataVencimento)
    : -1;
  const podeLembrarAtual =
    isAVencerAtual && diasRestantesAtual >= 0 && diasRestantesAtual <= 3;
  const dataPagamentoLabel = pagamentoAtual
    ? (pagamentoAtual.dataPagamento ?? pagamentoAtual.dataVencimento)
        .split("-")
        .reverse()
        .join("/")
    : "";

  const detalheVencimentoAtual = isEmAtrasoAtual
    ? `Atrasado há ${diasAtrasoAtual} ${diasAtrasoAtual === 1 ? "dia" : "dias"}`
    : isAVencerAtual
      ? diasRestantesAtual <= 0
        ? "Vence hoje"
        : diasRestantesAtual === 1
          ? "Vence amanhã"
          : diasRestantesAtual <= 3
            ? `Vence em ${diasRestantesAtual} dias`
            : `Vence dia ${pagamentoAtual!.dataVencimento.split("-").slice(1).reverse().join("/")}`
      : pagamentoAtual?.status === "pago"
        ? `Pago em ${dataPagamentoLabel} · ${formatFormaPagamentoLabel(pagamentoAtual.formaPagamento ?? aluno.formaPagamentoPadrao ?? "pix")}`
        : pagamentoAtual?.formaPagamento
          ? `Pago via ${formatFormaPagamentoLabel(pagamentoAtual.formaPagamento)}`
          : "Em dia";

  const notaChanged =
    notaDraft.trim() !== (aluno.observacoesGerais ?? "").trim();

  async function handleAjusteCredito(delta: number) {
    if (!aluno) return;
    setActionError(null);
    try {
      await ajustarCreditosReposicao(aluno.id, delta);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erro ao atualizar créditos."
      );
    }
  }

  async function handleSaveNota() {
    if (!aluno) return;
    setActionError(null);
    try {
      await atualizarObservacoesGeraisAluno(aluno.id, notaDraft);
      setNotaSaved(true);
      setTimeout(() => setNotaSaved(false), 1800);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erro ao salvar observação."
      );
    }
  }

  async function handleMarcarCreditoDevolvido() {
    if (!aluno || marcandoDevolucao) return;
    setActionError(null);
    setMarcandoDevolucao(true);
    try {
      await marcarCreditoDevolvido(aluno.id);
      setFinanceFeedback("Devolução registrada.");
      setTimeout(() => setFinanceFeedback(null), 2600);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erro ao registrar a devolução."
      );
    } finally {
      setMarcandoDevolucao(false);
    }
  }

  async function handleQuickPhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !aluno) return;
    setActionError(null);
    setPhotoFeedback("Salvando foto...");
    try {
      const base64 = await comprimirImagemAvatar(file);
      await atualizarFotoAluno(aluno.id, base64);
      setPhotoFeedback("Foto salva!");
      setTimeout(() => setPhotoFeedback(null), 2200);
    } catch (err) {
      setPhotoFeedback(null);
      setActionError(
        err instanceof Error ? err.message : "Erro ao salvar foto do aluno."
      );
    }
  }

  function openAulaActions(aula: Aula) {
    if (activeAulaId === aula.id) {
      setActiveAulaId(null);
      setRescheduleMode(false);
      return;
    }
    setActiveAulaId(aula.id);
    setRescheduleMode(false);
    setRescheduleDate(isoToDateKey(aula.dataHoraInicio));
    setRescheduleTime(formatTime(aula.dataHoraInicio));
  }

  async function handleAulaStatusAction(
    aula: Aula,
    novoStatus: StatusAula,
    abrirReposicao = false
  ) {
    setActionError(null);
    try {
      await registrarCheckin(aula.id, novoStatus);
      setActiveAulaId(null);
      setRescheduleMode(false);
      if (abrirReposicao && aluno && onOpenReposicao) {
        onOpenReposicao(aluno);
      } else {
        setAulaActionFeedback(
          novoStatus === "realizada"
            ? "Aula marcada como realizada!"
            : "Status da aula atualizado!"
        );
        setTimeout(() => setAulaActionFeedback(null), 2200);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erro ao atualizar status da aula."
      );
    }
  }

  async function handleSaveReschedule(aula: Aula, ignorarConflito = false) {
    if (!rescheduleDate || !rescheduleTime) return;
    if (!ignorarConflito && rescheduleConflito.temConflito) return;
    setActionError(null);
    try {
      const base = dateKeyToDate(rescheduleDate);
      const [h, m] = rescheduleTime.split(":").map(Number);
      base.setHours(h || 0, m || 0, 0, 0);
      const novaDataHora = base.toISOString();
      const mudouHorario = novaDataHora !== aula.dataHoraInicio;
      await saveAula({
        ...aula,
        dataHoraInicio: novaDataHora,
        reagendada: Boolean(aula.reagendada || mudouHorario),
        dataHoraOriginal:
          aula.dataHoraOriginal ?? (mudouHorario ? aula.dataHoraInicio : undefined),
      });
      setActiveAulaId(null);
      setRescheduleMode(false);
      setAulaActionFeedback("Aula reagendada com sucesso!");
      setTimeout(() => setAulaActionFeedback(null), 2200);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erro ao reagendar aula."
      );
    }
  }

  function getPublicLinkUrl(): string {
    if (!aluno) return "";
    const token = aluno.tokenPublico || aluno.id;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/aluno/${token}`;
  }

  async function handleCopyPublicLink() {
    try {
      await navigator.clipboard.writeText(getPublicLinkUrl());
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setLinkCopied(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Perfil do aluno"
        subtitle={formatWhatsappMask(aluno.whatsapp)}
      >
      <div className="space-y-4">
        {actionError && (
          <div className="rounded-xl bg-sand-warm border border-sand-border px-3.5 py-2.5 text-xs font-medium text-amber-dark">
            {actionError}
          </div>
        )}

        {/* Cabeçalho do aluno com troca rápida de foto */}
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handleQuickPhotoChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              aria-label="Alterar foto do aluno"
              className="group relative rounded-full focus:outline-none"
            >
              <AlunoAvatar nome={aluno.nome} fotoUrl={aluno.fotoUrl} size="lg" />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-brand text-white shadow ring-2 ring-surface group-hover:bg-emerald-hover transition-colors">
                <Camera className="h-3 w-3" />
              </span>
            </button>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-lg font-bold tracking-tight text-ink-primary">
                {aluno.nome}
              </h3>
              <Badge variant={aluno.status === "ativo" ? "positive" : "neutral"}>
                {aluno.status === "ativo" ? "Ativo" : "Inativo"}
              </Badge>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
              <span className="truncate">{local?.nome ?? "Sem local padrão"}</span>
            </p>
            {photoFeedback && (
              <p className="mt-1 text-[11px] font-semibold text-emerald-brand">
                {photoFeedback}
              </p>
            )}
          </div>
        </div>

        {/* Status financeiro do mês atual (unificado com Financeiro) */}
        <div
          className={[
            "rounded-2xl px-4 py-3 border space-y-2.5",
            isEmAtrasoAtual
              ? "bg-[#FEF2F2] border-[#FECACA]"
              : isAVencerAtual
                ? "bg-[#FDF3E3] border-sand-border"
                : "bg-[#E8F3EE]/80 border-mint-border/70",
          ].join(" ")}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Wallet
                className={[
                  "h-4 w-4 shrink-0",
                  isEmAtrasoAtual
                    ? "text-[#DC2626]"
                    : isAVencerAtual
                      ? "text-[#D98A2B]"
                      : "text-[#1C6B51]",
                ].join(" ")}
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-ink-secondary">
                  Financeiro do mês •{" "}
                  <span
                    className={
                      isEmAtrasoAtual
                        ? "font-semibold text-[#DC2626]"
                        : isAVencerAtual
                          ? "font-semibold text-[#D98A2B]"
                          : "font-semibold text-[#1C6B51]"
                    }
                  >
                    {detalheVencimentoAtual}
                  </span>
                </p>
                <div className="mt-1 flex items-center gap-2">
                  {isEmAtrasoAtual ? (
                    <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                      Em atraso
                    </span>
                  ) : isAVencerAtual ? (
                    <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#D98A2B]">
                      A vencer
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#1C6B51]">
                      {pagamentoAtual && isPagoAtual ? "Pago" : "Em dia"}
                    </span>
                  )}
                  {pagamentoAtual && (
                    <span className="text-xs font-bold tabular-nums text-ink-primary">
                      {formatCurrency(pagamentoAtual.valor)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {financeFeedback && (
            <p className="text-[11px] font-semibold text-emerald-brand">
              {financeFeedback}
            </p>
          )}

          {/* Botões inteligentes na parcela em aberto */}
          {pagamentoAtual && !isPagoAtual && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-black/5">
              {podeLembrarAtual && (
                <button
                  type="button"
                  onClick={() => setMensagemModo("lembrar")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-[#1C6B51] shadow-sm hover:bg-mint-soft transition-colors"
                >
                  <Bell className="h-3.5 w-3.5" />
                  Lembrar
                </button>
              )}

              {isEmAtrasoAtual && (
                <button
                  type="button"
                  onClick={() => setMensagemModo("cobrar")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-[#DC2626] shadow-sm hover:bg-[#FEE2E2] transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Cobrar
                </button>
              )}

              <button
                type="button"
                onClick={() => setReceberOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#1C6B51] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-hover transition-colors"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Marcar pago
              </button>
            </div>
          )}
        </div>

        {/* Foco / Observação rápida (editável inline) */}
        <div className="rounded-2xl bg-canvas p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
              <StickyNote className="h-3.5 w-3.5 text-emerald-brand" />
              Foco / Observação rápida
            </label>
            {notaSaved && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-brand">
                <Check className="h-3 w-3" />
                Salvo
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={notaDraft}
              onChange={(e) => setNotaDraft(e.target.value)}
              placeholder="Ex: Hipertrofia • Atenção joelho esquerdo"
              className="flex-1 rounded-xl bg-surface px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
            {notaChanged && (
              <Button variant="secondary" size="sm" onClick={handleSaveNota}>
                Salvar
              </Button>
            )}
          </div>
        </div>

        {/* Dados do plano */}
        <Card variant="soft" padding="md" className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary">Plano</span>
            <span className="font-semibold text-forest">
              {formatPlanoLabel(aluno.tipoPlano)} •{" "}
              <span className="tabular-nums">
                {formatPlanoResumo(
                  aluno.tipoPlano,
                  aluno.valorPlano,
                  aluno.aulasNoPacote
                )}
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary">Forma de pagamento</span>
            <span className="font-semibold text-forest">
              {FORMA_PAGAMENTO_LABEL[
                aluno.formaPagamentoPadrao ??
                  pagamentoAtual?.formaPagamento ??
                  "pix"
              ]}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary">Vencimento / Cancelamento</span>
            <span className="font-medium tabular-nums text-forest">
              Dia {aluno.diaVencimento} • {aluno.regraCancelamentoHoras}h antes
            </span>
          </div>
        </Card>

        {/* Créditos de reposição */}
        <div className="rounded-2xl bg-sand-warm px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-amber-brand shadow-sm">
                <RefreshCw className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-medium text-amber-dark">
                  Créditos de reposição
                </p>
                <p className="text-base font-bold tabular-nums leading-tight text-ink-primary">
                  {aluno.creditosReposicao}{" "}
                  <span className="text-xs font-medium text-ink-secondary">
                    {aluno.creditosReposicao === 1 ? "aula" : "aulas"}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAjusteCredito(-1)}
                disabled={aluno.creditosReposicao <= 0}
                aria-label="Diminuir crédito de reposição"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-ink-primary shadow-sm transition-colors hover:bg-canvas disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleAjusteCredito(1)}
                aria-label="Adicionar crédito de reposição"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-brand text-white shadow-sm transition-colors hover:bg-emerald-hover"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {aluno.creditosReposicao > 0 && onOpenReposicao && (
            <Button
              variant="primary"
              size="sm"
              fullWidth
              onClick={() => onOpenReposicao(aluno)}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              className="bg-emerald-brand hover:bg-emerald-hover"
            >
              Agendar reposição
            </Button>
          )}
        </div>

        {aluno.status === "inativo" && (aluno.creditoDevolucaoValor ?? 0) > 0 && (
          <div className="rounded-2xl border border-sand-border bg-[#FDF3E3] px-4 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-dark">
                  {aluno.creditoDevolucaoDevolvidoEm ? "Crédito devolvido" : "Crédito a devolver"}
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-ink-primary">
                  {formatCurrency(aluno.creditoDevolucaoValor ?? 0)}
                </p>
                {aluno.creditoDevolucaoDevolvidoEm && (
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Devolvido em {new Date(aluno.creditoDevolucaoDevolvidoEm).toLocaleDateString("pt-BR")}
                  </p>
                )}
              </div>
              {!aluno.creditoDevolucaoDevolvidoEm && (
                <Button
                  variant="warm"
                  size="sm"
                  onClick={() => void handleMarcarCreditoDevolvido()}
                  disabled={marcandoDevolucao}
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  className="w-full shrink-0 sm:w-auto"
                >
                  {marcandoDevolucao ? "Salvando..." : "Marcar como devolvido"}
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Próximas aulas</h4>
            <span className="text-xs text-ink-muted tabular-nums">{proximasAulas.length} agendadas</span>
          </div>
          {proximasAulas.length === 0 ? (
            <div className="rounded-2xl bg-canvas p-3.5 text-center text-xs text-ink-secondary">Nenhuma próxima aula agendada.</div>
          ) : (
            <div className="space-y-1.5">
              {proximasAulas.map((aula) => {
                const isMenuOpen = activeAulaId === aula.id;
                return (
                  <div key={aula.id} className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => openAulaActions(aula)}
                      aria-expanded={isMenuOpen}
                      className="flex w-full flex-col items-center rounded-xl border border-mint-border bg-mint-soft/60 px-3 py-2.5 text-center transition-colors hover:bg-mint-soft"
                    >
                      <span className="text-xs font-semibold text-forest tabular-nums">
                        {formatShortDate(aula.dataHoraInicio)} · {formatTime(aula.dataHoraInicio)}
                      </span>
                      <span className="mt-0.5 max-w-full truncate text-[11px] text-ink-secondary">
                        {locaisMap.get(aula.localId)?.nome ?? "Local não definido"}
                      </span>
                      {aula.reagendada && aula.dataHoraOriginal && (
                        <span className="mt-0.5 text-[10px] font-semibold text-amber-dark">
                          Reagendada · Original: {formatShortDate(aula.dataHoraOriginal)} · {formatTime(aula.dataHoraOriginal)}
                        </span>
                      )}
                      <span className="mt-1 text-[10px] font-medium text-emerald-brand">
                        {isMenuOpen ? "Fechar opções" : "Toque para alterar o status"}
                      </span>
                    </button>

                    {isMenuOpen && (
                      <div className="space-y-2 rounded-xl border border-mint-border/70 bg-surface p-2.5">
                        {!rescheduleMode ? (
                          <div className="grid grid-cols-1 gap-1.5">
                            <button type="button" onClick={() => void handleAulaStatusAction(aula, "realizada")} className="flex items-center gap-2 rounded-lg bg-mint-soft px-2.5 py-2 text-left text-xs font-semibold text-emerald-brand hover:bg-mint-soft/80">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> Marcar como realizada
                            </button>
                            <button type="button" onClick={() => setRescheduleMode(true)} className="flex items-center gap-2 rounded-lg bg-canvas px-2.5 py-2 text-left text-xs font-semibold text-ink-primary hover:bg-mint-soft/50">
                              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-emerald-brand" /> Reagendar data e horário
                            </button>
                            <button type="button" onClick={() => void handleAulaStatusAction(aula, "falta_repor", true)} className="flex items-center gap-2 rounded-lg bg-sand-warm px-2.5 py-2 text-left text-xs font-semibold text-amber-dark hover:bg-sand-warm/80">
                              <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-brand" /> Cancelar com direito à reposição
                            </button>
                            <button type="button" onClick={() => void handleAulaStatusAction(aula, "falta_cobrada")} className="flex items-center gap-2 rounded-lg bg-canvas px-2.5 py-2 text-left text-xs font-semibold text-ink-secondary hover:text-amber-dark">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-brand" /> Cancelar sem reposição / falta cobrada
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-[11px] font-semibold text-forest">Escolha a nova data e horário:</p>
                            <div className="grid grid-cols-2 gap-2">
                              <input type="date" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold tabular-nums text-ink-primary" />
                              <input type="time" value={rescheduleTime} onChange={(e) => setRescheduleTime(e.target.value)} className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold tabular-nums text-ink-primary" />
                            </div>
                            {rescheduleConflito.temConflito && (
                              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                                Há conflito de horário com outro compromisso.
                              </div>
                            )}
                            <div className="flex gap-2">
                              <Button variant="ghost" size="sm" fullWidth onClick={() => setRescheduleMode(false)}>Voltar</Button>
                              <Button variant="primary" size="sm" fullWidth disabled={rescheduleConflito.temConflito} onClick={() => void handleSaveReschedule(aula)} className={rescheduleConflito.temConflito ? "cursor-not-allowed bg-emerald-brand/50" : "bg-emerald-brand hover:bg-emerald-hover"}>Salvar horário</Button>
                            </div>
                            {rescheduleConflito.temConflito && (
                              <button type="button" onClick={() => void handleSaveReschedule(aula, true)} className="w-full py-1 text-center text-[11px] font-semibold text-red-700 hover:underline">
                                Reagendar mesmo assim (treino em dupla/grupo)
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Histórico das últimas aulas */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Últimas aulas
            </h4>
            <span className="text-xs text-ink-muted tabular-nums">
              {ultimasAulas.length} registradas
            </span>
          </div>

          {aulaActionFeedback && (
            <div className="rounded-xl bg-mint-soft px-3 py-2 text-xs font-semibold text-emerald-brand">
              {aulaActionFeedback}
            </div>
          )}

          {ultimasAulas.length === 0 ? (
            <div className="rounded-2xl bg-canvas p-3.5 text-center text-xs text-ink-secondary">
              Nenhuma aula registrada para este aluno ainda.
            </div>
          ) : (
            <div className="space-y-1.5">
              {ultimasAulas.map((aula) => {
                const badge = STATUS_BADGE[aula.status];
                const isAgendada = aula.status === "agendada";
                const isMenuOpen = activeAulaId === aula.id;
                const aulaLocal =
                  locaisMap.get(aula.localId) ??
                  (aluno.localPadraoId
                    ? locaisMap.get(aluno.localPadraoId)
                    : undefined) ??
                  local;
                return (
                  <div
                    key={aula.id}
                    className="rounded-xl bg-canvas px-3 py-2 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-emerald-brand" />
                            {formatShortDate(aula.dataHoraInicio)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-ink-secondary">
                            <Clock className="h-3 w-3" />
                            {formatTime(aula.dataHoraInicio)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                          {aulaLocal?.nome ?? "Local não definido"}
                        </p>
                        {aula.reagendada && aula.dataHoraOriginal && (
                          <p className="mt-1 text-[10px] font-semibold text-amber-dark">
                            Reagendada · Original: {formatShortDate(aula.dataHoraOriginal)} · {formatTime(aula.dataHoraOriginal)}
                          </p>
                        )}
                      </div>

                      {isAgendada ? (
                        <button
                          type="button"
                          onClick={() => openAulaActions(aula)}
                          className="shrink-0 transition-transform active:scale-95"
                          title="Toque para alterar esta aula"
                        >
                          <Badge
                            variant={isMenuOpen ? "forest" : "positive"}
                            className="cursor-pointer"
                          >
                            {badge.label} ▾
                          </Badge>
                        </button>
                      ) : (
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      )}
                    </div>

                    {/* Painel rápido de ações para aula 'Agendada' */}
                    {isAgendada && isMenuOpen && (
                      <div className="rounded-xl bg-surface p-2.5 space-y-2 border border-mint-border/70">
                        {!rescheduleMode ? (
                          <div className="grid grid-cols-1 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleAulaStatusAction(aula, "realizada")
                              }
                              className="flex items-center gap-2 rounded-lg bg-mint-soft px-2.5 py-2 text-left text-xs font-semibold text-emerald-brand hover:bg-mint-soft/80"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              Marcar como Realizada
                            </button>

                            <button
                              type="button"
                              onClick={() => setRescheduleMode(true)}
                              className="flex items-center gap-2 rounded-lg bg-canvas px-2.5 py-2 text-left text-xs font-semibold text-ink-primary hover:bg-mint-soft/50"
                            >
                              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                              Reagendar data e horário
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void handleAulaStatusAction(
                                  aula,
                                  "falta_repor",
                                  true
                                )
                              }
                              className="flex items-center gap-2 rounded-lg bg-sand-warm px-2.5 py-2 text-left text-xs font-semibold text-amber-dark hover:bg-sand-warm/80"
                            >
                              <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-brand" />
                              Cancelar com direito a reposição (+1 crédito)
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void handleAulaStatusAction(
                                  aula,
                                  "falta_cobrada"
                                )
                              }
                              className="flex items-center gap-2 rounded-lg bg-canvas px-2.5 py-2 text-left text-xs font-semibold text-ink-secondary hover:text-amber-dark"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-brand" />
                              Cancelar sem reposição / Falta cobrada
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-[11px] font-semibold text-forest">
                              Escolha a nova data e horário:
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="date"
                                value={rescheduleDate}
                                onChange={(e) =>
                                  setRescheduleDate(e.target.value)
                                }
                                className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold tabular-nums text-ink-primary"
                              />
                              <input
                                type="time"
                                value={rescheduleTime}
                                onChange={(e) =>
                                  setRescheduleTime(e.target.value)
                                }
                                className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold tabular-nums text-ink-primary"
                              />
                            </div>
                            {rescheduleConflito.temConflito && (
                              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-red-800 space-y-1">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-red-800">
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                                  <span>Conflito de horário detectado</span>
                                </div>
                                {rescheduleConflito.detalhes.map((det, idx) => (
                                  <p
                                    key={idx}
                                    className="pl-5 text-[11px] font-medium leading-snug tabular-nums"
                                  >
                                    • Sobrepõe {det.minutosSobrepostos} min com{" "}
                                    {det.tipo === "rotina"
                                      ? `bloco ${det.titulo}`
                                      : det.titulo}{" "}
                                    ({det.inicio}–{det.fim})
                                  </p>
                                ))}
                              </div>
                            )}

                            <div className="flex gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                fullWidth
                                onClick={() => setRescheduleMode(false)}
                              >
                                Voltar
                              </Button>
                              <Button
                                variant="primary"
                                size="sm"
                                fullWidth
                                disabled={rescheduleConflito.temConflito}
                                onClick={() => void handleSaveReschedule(aula, false)}
                                className={
                                  rescheduleConflito.temConflito
                                    ? "bg-emerald-brand/50 cursor-not-allowed"
                                    : "bg-emerald-brand hover:bg-emerald-hover"
                                }
                              >
                                Salvar horário
                              </Button>
                            </div>

                            {rescheduleConflito.temConflito && (
                              <button
                                type="button"
                                onClick={() => void handleSaveReschedule(aula, true)}
                                className="w-full py-1 text-center text-[11px] font-semibold text-red-700 hover:text-red-800 hover:underline"
                              >
                                Reagendar mesmo assim (treino em dupla/grupo)
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Ações */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              onClick={() => setExtratoOpen(true)}
              leftIcon={<FileText className="h-3.5 w-3.5 text-emerald-brand" />}
              className="bg-canvas hover:bg-mint-soft/70 text-forest"
            >
              Resumo do mês
            </Button>

            <Button
              variant="ghost"
              size="sm"
              fullWidth
              onClick={() => setLinkMenuOpen((v) => !v)}
              leftIcon={<Link2 className="h-3.5 w-3.5 text-emerald-brand" />}
              className="bg-canvas hover:bg-mint-soft/70 text-forest"
            >
              Link do aluno
            </Button>
          </div>

          {linkMenuOpen && (
            <div className="rounded-2xl bg-mint-soft/75 border border-mint-border p-3 space-y-2">
              <p className="text-[11px] font-semibold text-forest">
                Link público de acompanhamento (sem login)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onClick={handleCopyPublicLink}
                  leftIcon={
                    linkCopied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )
                  }
                >
                  {linkCopied ? "Copiado!" : "Copiar link"}
                </Button>
                <a
                  href={buildWhatsappUrl(
                    aluno.whatsapp,
                    `Oi, ${aluno.nome.split(" ")[0]}! Aqui está o seu link para acompanhar próximas aulas, créditos de reposição e mensalidade: ${getPublicLinkUrl()}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-brand px-3 text-xs font-semibold text-white hover:bg-emerald-hover transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Enviar no WhatsApp
                </a>
              </div>
              <a
                href={`/aluno/${aluno.tokenPublico || aluno.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1 pt-0.5 text-[11px] font-semibold text-emerald-brand hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
                Visualizar página do aluno
              </a>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              variant="secondary"
              size="md"
              fullWidth
              onClick={() => onEdit(aluno)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Editar aluno
            </Button>
            <button
              type="button"
              onClick={() => setWhatsappMenuOpen((aberto) => !aberto)}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-brand px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-hover"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </button>
          </div>

          {whatsappMenuOpen && (
            <div ref={whatsappMenuRef} className="scroll-mb-4 space-y-1.5 rounded-2xl border border-mint-border bg-mint-soft/65 p-2.5">
              {proximasAulas[0] && (
                <a
                  href={buildWhatsappUrl(aluno.whatsapp, `Oi, ${aluno.nome.split(" ")[0]}! Confirmando nossa próxima aula em ${formatShortDate(proximasAulas[0].dataHoraInicio)}, às ${formatTime(proximasAulas[0].dataHoraInicio)}${locaisMap.get(proximasAulas[0].localId)?.nome ? ` na ${locaisMap.get(proximasAulas[0].localId)?.nome}` : ""}. Até lá!`)}
                  target="_blank" rel="noopener noreferrer"
                  className="block rounded-xl bg-white px-3 py-2 text-xs font-semibold text-forest"
                >Confirmar próxima aula</a>
              )}
              {podeLembrarAtual && (
                <button type="button" onClick={() => { setWhatsappMenuOpen(false); setMensagemModo("lembrar"); }} className="block w-full rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold text-emerald-brand">
                  Lembrar vencimento · {diasRestantesAtual === 0 ? "vence hoje" : `em ${diasRestantesAtual} dia(s)`}
                </button>
              )}
              {isEmAtrasoAtual && (
                <button type="button" onClick={() => { setWhatsappMenuOpen(false); setMensagemModo("cobrar"); }} className="block w-full rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold text-red-700">
                  Cobrar parcela em atraso
                </button>
              )}
              <a href={buildWhatsappUrl(aluno.whatsapp)} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-white px-3 py-2 text-xs font-semibold text-ink-secondary">
                Escrever mensagem livre
              </a>
            </div>
          )}
        </div>
      </div>

      </Modal>

      <ExtratoAlunoModal
        open={extratoOpen}
        onClose={() => setExtratoOpen(false)}
        aluno={aluno}
        competenciaMes={getCompetenciaAtual()}
        aulas={aulasAluno}
        pagamento={pagamentoAtual ?? null}
      />

      <ReceberModal
        open={receberOpen}
        onClose={() => setReceberOpen(false)}
        pagamento={pagamentoAtual ?? null}
        aluno={aluno}
        onConfirmed={(msg) => {
          setFinanceFeedback(msg);
          setTimeout(() => setFinanceFeedback(null), 2600);
        }}
      />

      <MensagemCobrancaModal
        open={Boolean(mensagemModo)}
        onClose={() => setMensagemModo(null)}
        modo={mensagemModo ?? "lembrar"}
        pagamento={pagamentoAtual ?? null}
        aluno={aluno}
        config={configParaConflito}
      />
    </>
  );
}
