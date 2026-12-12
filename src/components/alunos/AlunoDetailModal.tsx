"use client";
import { ONLINE_LOCAL_ID, ONLINE_LOCAL_LABEL } from "@/lib/online-mode";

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
  Phone,
  X,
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
        hideHeader
      >
      <div className="space-y-5">
        {/* Topo full-bleed em degradê clarinho (adaptado ao tema) */}
        {(() => {
          const listaAulas = Array.isArray(aulasAluno) ? aulasAluno : [];
          const feitasCount = listaAulas.filter((a) => a.status === "realizada").length;
          const agendadasCount = listaAulas.filter((a) => a.status === "agendada").length;
          const faltasCount = listaAulas.filter(
            (a) => a.status === "falta_cobrada" || a.status === "falta_repor"
          ).length;
          const reposicaoCount = aluno.creditosReposicao ?? 0;
          const formaPadraoLabel =
            FORMA_PAGAMENTO_LABEL[
              aluno.formaPagamentoPadrao ?? pagamentoAtual?.formaPagamento ?? "pix"
            ] ?? "Pix";

          return (
            <>
              <div className="app-aluno-profile-hero -mx-5 sm:-mx-6 -mt-5 sm:-mt-6 px-5 sm:px-6 pt-4 sm:pt-5 pb-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="modal-title"
                    className="text-xs font-semibold uppercase tracking-wider text-ink-secondary"
                  >
                    Perfil do aluno
                  </h2>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Fechar"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/75 text-ink-secondary shadow-sm ring-1 ring-black/5 hover:bg-white hover:text-ink-primary transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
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
                      className="app-aluno-profile-avatar-ring group relative rounded-full focus:outline-none"
                    >
                      <AlunoAvatar nome={aluno.nome} fotoUrl={aluno.fotoUrl} size="lg" />
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-brand text-white shadow ring-2 ring-white group-hover:bg-emerald-hover transition-colors">
                        <Camera className="h-3 w-3" />
                      </span>
                    </button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-lg font-bold tracking-tight text-ink-primary">
                        {aluno.nome}
                      </h3>
                      <span
                        className={[
                          "shrink-0 text-xs font-bold",
                          aluno.status === "ativo"
                            ? "text-emerald-brand"
                            : "text-ink-muted",
                        ].join(" ")}
                      >
                        {aluno.status === "ativo" ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                      <span className="truncate">{local?.nome ?? "Sem local padrão"}</span>
                    </p>
                    {aluno.whatsapp && (
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
                        <span className="truncate tabular-nums">
                          {formatWhatsappMask(aluno.whatsapp)}
                        </span>
                        <a
                          href={`tel:${(aluno.whatsapp || "").replace(/\D/g, "")}`}
                          aria-label="Ligar para o aluno"
                          title="Ligar"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/80 text-ink-primary shadow-sm ring-1 ring-black/5 hover:bg-white transition-colors"
                        >
                          <Phone className="h-3 w-3" />
                        </a>
                        <a
                          href={buildWhatsappUrl(aluno.whatsapp)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Abrir conversa no WhatsApp"
                          title="Abrir no WhatsApp"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/80 text-emerald-brand shadow-sm ring-1 ring-black/5 hover:bg-white transition-colors"
                        >
                          <MessageCircle className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                    {photoFeedback && (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-brand">
                        {photoFeedback}
                      </p>
                    )}
                  </div>
                </div>

                {/* Plano compacto direto sobre o degradê */}
                <div className="border-t border-black/10 pt-2.5 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-ink-primary">
                      {formatPlanoLabel(aluno.tipoPlano)} ·{" "}
                      <span className="tabular-nums">
                        {formatPlanoResumo(
                          aluno.tipoPlano,
                          aluno.valorPlano,
                          aluno.aulasNoPacote
                        )}
                      </span>
                    </span>
                    <span className="font-medium text-ink-secondary">
                      {formaPadraoLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-ink-secondary tabular-nums">
                    <span>
                      Vence dia {aluno.diaVencimento} · Cancel. {aluno.regraCancelamentoHoras}h antes
                    </span>
                    <span
                      className={
                        isEmAtrasoAtual
                          ? "font-bold text-[#DC2626]"
                          : isAVencerAtual
                            ? "font-bold text-[#D98A2B]"
                            : "font-semibold text-[#15803D]"
                      }
                    >
                      {isEmAtrasoAtual
                        ? "Em atraso"
                        : isAVencerAtual
                          ? "A vencer"
                          : pagamentoAtual && isPagoAtual
                            ? "Pago"
                            : "Em dia"}
                    </span>
                  </div>
                </div>

                {/* Ações financeiras rápidas quando houver parcela em aberto ou feedback */}
                {(financeFeedback || (pagamentoAtual && !isPagoAtual)) && (
                  <div className="border-t border-black/10 pt-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                        <Wallet className="h-3.5 w-3.5 text-emerald-brand" />
                        <span>{detalheVencimentoAtual}</span>
                      </span>
                      {pagamentoAtual && (
                        <span className="font-bold tabular-nums text-ink-primary">
                          {formatCurrency(pagamentoAtual.valor)}
                        </span>
                      )}
                    </div>

                    {financeFeedback && (
                      <p className="text-[11px] font-semibold text-emerald-brand">
                        {financeFeedback}
                      </p>
                    )}

                    {pagamentoAtual && !isPagoAtual && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {podeLembrarAtual && (
                          <button
                            type="button"
                            onClick={() => setMensagemModo("lembrar")}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-forest border border-mint-border/70 shadow-sm hover:bg-mint-soft active:scale-95 transition-colors"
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
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-forest px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-brand active:scale-95 transition-colors"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Marcar recebido
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Faixa limpa de resumo de aulas (sem cards aninhados) */}
              <div className="grid grid-cols-4 divide-x divide-slate-200/80 border-y border-slate-200/80 py-2.5 text-center">
                <div className="px-1">
                  <p className="text-base font-extrabold tabular-nums text-ink-primary">
                    {feitasCount}
                  </p>
                  <p className="text-[10px] font-medium text-ink-secondary">Feitas</p>
                </div>
                <div className="px-1">
                  <p className="text-base font-extrabold tabular-nums text-ink-primary">
                    {agendadasCount}
                  </p>
                  <p className="text-[10px] font-medium text-ink-secondary">Agendadas</p>
                </div>
                <div className="px-1">
                  <p className="text-base font-extrabold tabular-nums text-ink-primary">
                    {faltasCount}
                  </p>
                  <p className="text-[10px] font-medium text-ink-secondary">Faltas</p>
                </div>
                <div className="px-1">
                  <p className="text-base font-extrabold tabular-nums text-emerald-brand">
                    {reposicaoCount}
                  </p>
                  <p className="text-[10px] font-medium text-ink-secondary">Reposição</p>
                </div>
              </div>
            </>
          );
        })()}

        {actionError && (
          <div className="rounded-xl bg-sand-warm border border-sand-border px-3.5 py-2.5 text-xs font-medium text-amber-dark">
            {actionError}
          </div>
        )}

        {/* Créditos de reposição (controle rápido, visual leve) */}
        <div className="space-y-2.5 border-b border-slate-200/80 pb-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <RefreshCw className="h-4 w-4 text-amber-brand shrink-0" />
              <div>
                <p className="text-xs font-semibold text-ink-primary">
                  Créditos de reposição
                </p>
                <p className="text-[11px] text-ink-secondary tabular-nums">
                  {aluno.creditosReposicao}{" "}
                  {aluno.creditosReposicao === 1 ? "aula disponível" : "aulas disponíveis"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAjusteCredito(-1)}
                disabled={aluno.creditosReposicao <= 0}
                aria-label="Diminuir crédito de reposição"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-ink-primary transition-colors hover:bg-canvas disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleAjusteCredito(1)}
                aria-label="Adicionar crédito de reposição"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-brand text-white transition-colors hover:bg-emerald-hover"
              >
                <Plus className="h-3.5 w-3.5" />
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

        {/* Foco / Observação rápida (editável inline, visual leve) */}
        <div className="space-y-2 border-b border-slate-200/80 pb-4">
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
              className="flex-1 rounded-xl border border-slate-200 bg-canvas/60 px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-brand/30"
            />
            {notaChanged && (
              <Button variant="secondary" size="sm" onClick={handleSaveNota}>
                Salvar
              </Button>
            )}
          </div>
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

        {/* Próximas aulas (lista flat com divisórias finas) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Próximas aulas
            </h4>
            <span className="text-xs text-ink-muted tabular-nums">
              {proximasAulas.length} agendadas
            </span>
          </div>
          {proximasAulas.length === 0 ? (
            <p className="py-2 text-xs text-ink-secondary">
              Nenhuma próxima aula agendada.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/75 border-t border-slate-200/75">
              {proximasAulas.map((aula) => {
                const isMenuOpen = activeAulaId === aula.id;
                return (
                  <div key={aula.id} className="py-2.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => openAulaActions(aula)}
                      aria-expanded={isMenuOpen}
                      className="flex w-full items-center justify-between gap-2 text-left transition-opacity hover:opacity-80"
                    >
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
                          {aula.localId === ONLINE_LOCAL_ID
                            ? ONLINE_LOCAL_LABEL
                            : locaisMap.get(aula.localId)?.nome ?? "Local não definido"}
                        </p>
                        {aula.reagendada && aula.dataHoraOriginal && (
                          <p className="mt-0.5 text-[10px] font-semibold text-amber-dark">
                            Reagendada · Original: {formatShortDate(aula.dataHoraOriginal)} · {formatTime(aula.dataHoraOriginal)}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-emerald-brand">
                        Alterar
                      </span>
                    </button>

                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Histórico das últimas aulas (lista flat com divisórias finas) */}
        <div className="space-y-1.5">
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
            <p className="py-2 text-xs text-ink-secondary">
              Nenhuma aula registrada para este aluno ainda.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/75 border-t border-slate-200/75">
              {ultimasAulas.map((aula) => {
                const badge = STATUS_BADGE[aula.status];
                const isMenuOpen = activeAulaId === aula.id;
                const aulaLocal =
                  locaisMap.get(aula.localId) ??
                  (aluno.localPadraoId
                    ? locaisMap.get(aluno.localPadraoId)
                    : undefined) ??
                  local;
                return (
                  <div key={aula.id} className="py-2.5 space-y-2">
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
                          {aula.localId === ONLINE_LOCAL_ID
                            ? ONLINE_LOCAL_LABEL
                            : aulaLocal?.nome ?? "Local não definido"}
                        </p>
                        {aula.reagendada && aula.dataHoraOriginal && (
                          <p className="mt-0.5 text-[10px] font-semibold text-amber-dark">
                            Reagendada · Original: {formatShortDate(aula.dataHoraOriginal)} · {formatTime(aula.dataHoraOriginal)}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openAulaActions(aula)}
                        aria-expanded={isMenuOpen}
                        className="shrink-0 transition-transform active:scale-95"
                        title="Toque para alterar o status"
                      >
                        <Badge
                          variant={isMenuOpen ? "forest" : badge.variant}
                          className="cursor-pointer w-[116px] shrink-0 justify-center text-center"
                        >
                          {badge.label} ▾
                        </Badge>
                      </button>
                    </div>

                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Ações (100% preservadas: Resumo com imagem, Link com visualizar, Editar e WhatsApp) */}
        <div className="space-y-2 border-t border-slate-200/80 pt-3">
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
                  href={buildWhatsappUrl(
                    aluno.whatsapp,
                    `Oi, ${aluno.nome.split(" ")[0]}! Confirmando nossa próxima aula em ${formatShortDate(proximasAulas[0].dataHoraInicio)}, às ${formatTime(proximasAulas[0].dataHoraInicio)}${locaisMap.get(proximasAulas[0].localId)?.nome ? ` na ${locaisMap.get(proximasAulas[0].localId)?.nome}` : ""}. Até lá!`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl bg-white px-3 py-2 text-xs font-semibold text-forest"
                >
                  Confirmar próxima aula
                </a>
              )}
              {podeLembrarAtual && (
                <button
                  type="button"
                  onClick={() => {
                    setWhatsappMenuOpen(false);
                    setMensagemModo("lembrar");
                  }}
                  className="block w-full rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold text-emerald-brand"
                >
                  Lembrar vencimento · {diasRestantesAtual === 0 ? "vence hoje" : `em ${diasRestantesAtual} dia(s)`}
                </button>
              )}
              {isEmAtrasoAtual && (
                <button
                  type="button"
                  onClick={() => {
                    setWhatsappMenuOpen(false);
                    setMensagemModo("cobrar");
                  }}
                  className="block w-full rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold text-red-700"
                >
                  Cobrar parcela em atraso
                </button>
              )}
              <a
                href={buildWhatsappUrl(aluno.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl bg-white px-3 py-2 text-xs font-semibold text-ink-secondary"
              >
                Escrever mensagem livre
              </a>
            </div>
          )}
        </div>
      </div>

      </Modal>

      {/* Bottom Sheet de ações da aula no Perfil do Aluno */}
      <Modal
        open={Boolean(activeAulaObj)}
        variant="sheet"
        onClose={() => {
          setActiveAulaId(null);
          setRescheduleMode(false);
        }}
        title={rescheduleMode ? "Reagendar aula" : `Aula · ${aluno.nome.split(" ")[0]}`}
        subtitle={
          activeAulaObj
            ? `${formatShortDate(activeAulaObj.dataHoraInicio)} às ${formatTime(activeAulaObj.dataHoraInicio)}${
                activeAulaObj.localId === ONLINE_LOCAL_ID
                  ? ` · ${ONLINE_LOCAL_LABEL}`
                  : locaisMap.get(activeAulaObj.localId)?.nome
                    ? ` · ${locaisMap.get(activeAulaObj.localId)?.nome}`
                    : ""
              }`
            : undefined
        }
      >
        {activeAulaObj && (
          <div className="space-y-3">
            {!rescheduleMode ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleAulaStatusAction(activeAulaObj, "realizada")}
                  className={[
                    "flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all active:scale-[0.99]",
                    activeAulaObj.status === "realizada"
                      ? "app-checkin-option-active shadow-sm"
                      : "border-slate-200/80 bg-white hover:bg-canvas/70",
                  ].join(" ")}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="block text-sm font-semibold leading-snug text-ink-primary">
                        Realizada
                      </span>
                      {activeAulaObj.status === "realizada" && (
                        <span className="app-checkin-badge-active shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold">
                          Atual
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-secondary">
                      Confirma presença e registra a aula como concluída
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRescheduleMode(true)}
                  className="flex w-full items-start gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 text-left transition-all hover:bg-canvas/70 active:scale-[0.99]"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <CalendarClock className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug text-ink-primary">
                      Reagendar data e horário
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-secondary">
                      Move esta aula para outro dia ou horário
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void handleAulaStatusAction(activeAulaObj, "falta_repor", true)}
                  className={[
                    "flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all active:scale-[0.99]",
                    activeAulaObj.status === "falta_repor"
                      ? "app-checkin-option-active shadow-sm"
                      : "border-slate-200/80 bg-white hover:bg-canvas/70",
                  ].join(" ")}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <RefreshCw className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="block text-sm font-semibold leading-snug text-ink-primary">
                        Cancelar com direito à reposição
                      </span>
                      {activeAulaObj.status === "falta_repor" && (
                        <span className="app-checkin-badge-active shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold">
                          Atual
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-secondary">
                      Soma +1 crédito de reposição para o aluno
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void handleAulaStatusAction(activeAulaObj, "falta_cobrada")}
                  className={[
                    "flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all active:scale-[0.99]",
                    activeAulaObj.status === "falta_cobrada"
                      ? "app-checkin-option-active shadow-sm"
                      : "border-slate-200/80 bg-white hover:bg-canvas/70",
                  ].join(" ")}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <AlertCircle className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="block text-sm font-semibold leading-snug text-ink-primary">
                        Falta do aluno (conta como dada)
                      </span>
                      {activeAulaObj.status === "falta_cobrada" && (
                        <span className="app-checkin-badge-active shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold">
                          Atual
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-secondary">
                      Falta cobrada normalmente — não gera crédito
                    </span>
                  </div>
                </button>

                {activeAulaObj.status !== "agendada" && (
                  <button
                    type="button"
                    onClick={() => void handleAulaStatusAction(activeAulaObj, "agendada")}
                    className="flex w-full items-start gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 text-left transition-all hover:bg-canvas/70 active:scale-[0.99]"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <Clock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug text-ink-primary">
                        Voltar para agendada
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-ink-secondary">
                        Desfaz o status atual e retorna a aula para pendente
                      </span>
                    </div>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-medium text-ink-secondary">
                  Escolha a nova data e horário para esta aula:
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="date"
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-canvas/70 px-3 py-2.5 text-xs font-semibold tabular-nums text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-brand/30"
                  />
                  <input
                    type="time"
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-canvas/70 px-3 py-2.5 text-xs font-semibold tabular-nums text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-brand/30"
                  />
                </div>

                {rescheduleConflito.temConflito && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-red-800 space-y-1">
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
                        {det.tipo === "rotina" ? `bloco ${det.titulo}` : det.titulo} (
                        {det.inicio}–{det.fim})
                      </p>
                    ))}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <Button
                    variant="ghost"
                    size="md"
                    fullWidth
                    onClick={() => setRescheduleMode(false)}
                  >
                    Voltar
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    disabled={rescheduleConflito.temConflito}
                    onClick={() => void handleSaveReschedule(activeAulaObj, false)}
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
                    onClick={() => void handleSaveReschedule(activeAulaObj, true)}
                    className="w-full py-1 text-center text-xs font-semibold text-red-700 hover:underline"
                  >
                    Reagendar mesmo assim (treino em dupla/grupo)
                  </button>
                )}
              </div>
            )}
          </div>
        )}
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
