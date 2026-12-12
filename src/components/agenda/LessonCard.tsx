"use client";

import React, { useEffect, useState } from "react";
import {
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  XCircle,
  MessageCircle,
  Check,
  StickyNote,
} from "lucide-react";
import { AulaDetalhada, StatusAula } from "@/types";
import { Card, Badge, BadgeVariant } from "@/components/ui";
import { AlunoAvatar } from "@/components/alunos/AlunoAvatar";
import { useAlunoProfile } from "@/components/alunos/AlunoProfileProvider";
import { formatEndTime, formatTime } from "@/lib/format";

interface LessonCardProps {
  aula: AulaDetalhada;
  onQuickCheckin: (aula: AulaDetalhada) => void;
  onOpenCheckin: (aula: AulaDetalhada) => void;
  onOpenConfirmacao: (aula: AulaDetalhada) => void;
  onToggleConfirmou: (aula: AulaDetalhada) => void;
}

const STATUS_META: Record<
  StatusAula,
  { label: string; variant: BadgeVariant; icon: React.ReactNode }
> = {
  agendada: {
    label: "Agendada",
    variant: "neutral",
    icon: <Clock className="h-3 w-3" />,
  },
  realizada: {
    label: "Realizada",
    variant: "positive",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  falta_cobrada: {
    label: "Falta cobrada",
    variant: "warning",
    icon: <AlertCircle className="h-3 w-3" />,
  },
  falta_repor: {
    label: "Falta c/ reposição",
    variant: "warning",
    icon: <RefreshCw className="h-3 w-3" />,
  },
  cancelada_personal: {
    label: "Cancelada",
    variant: "warning",
    icon: <XCircle className="h-3 w-3" />,
  },
};

export function LessonCard({
  aula,
  onQuickCheckin,
  onOpenCheckin,
  onOpenConfirmacao,
  onToggleConfirmou,
}: LessonCardProps) {
  const { openAlunoProfile } = useAlunoProfile();
  const [agora, setAgora] = useState<number | null>(null);
  const statusInfo = STATUS_META[aula.status];
  const nomeAluno = aula.aluno?.nome ?? "Aluno";
  const nomeLocal = aula.local?.nome ?? "Local não definido";
  const isAgendada = aula.status === "agendada";
  const isCancelada = aula.status === "cancelada_personal";
  const inicioMs = new Date(aula.dataHoraInicio).getTime();
  const fimMs = inicioMs + aula.duracaoMinutos * 60_000;
  const emAula = isAgendada && agora !== null && agora >= inicioMs && agora < fimMs;

  useEffect(() => {
    setAgora(Date.now());
    const timer = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  function handleOpenProfile() {
    if (aula.alunoId) {
      openAlunoProfile(aula.alunoId);
    }
  }

  return (
    <Card
      variant="default"
      padding="md"
      className={[
        isCancelada ? "opacity-60 border-dashed bg-slate-50" : "",
        emAula ? "border-l-4 border-l-emerald-brand bg-mint-soft" : "",
      ].filter(Boolean).join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={handleOpenProfile}
          className="group flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded-xl -m-1 p-1 transition-colors hover:bg-canvas/70 active:bg-canvas"
        >
          <AlunoAvatar
            nome={nomeAluno}
            fotoUrl={aula.aluno?.fotoUrl}
            size="sm"
          />

          <div className="min-w-0">
            <span className={["text-xs font-semibold tabular-nums text-emerald-brand", isCancelada ? "line-through" : ""].join(" ")}>
              {formatTime(aula.dataHoraInicio)} –{" "}
              {formatEndTime(aula.dataHoraInicio, aula.duracaoMinutos)}
            </span>
            <h3 className={["mt-0.5 truncate text-[15px] font-semibold text-ink-primary group-hover:text-emerald-brand transition-colors", isCancelada ? "line-through" : ""].join(" ")}>
              {nomeAluno}
            </h3>
          </div>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenCheckin(aula);
          }}
          aria-label={`Alterar status da aula de ${nomeAluno}`}
          className="shrink-0 transition-transform active:scale-95"
        >
          <Badge variant={statusInfo.variant} icon={statusInfo.icon}>
            {statusInfo.label}
          </Badge>
        </button>
      </div>

      {emAula && (
        <div className="mt-2 flex justify-end">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-brand">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-brand opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-brand" />
            </span>
            Em aula
          </span>
        </div>
      )}

      {isCancelada && (
        <p className="mt-2 text-[11px] font-medium text-ink-muted">
          Desmarcada • Reposição gerada
        </p>
      )}

      {aula.reagendada && aula.dataHoraOriginal && (
        <p className="mt-2 inline-flex rounded-full bg-sand-warm px-2.5 py-1 text-[11px] font-semibold text-amber-dark">
          Reagendada · Original: {new Date(aula.dataHoraOriginal).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })} · {formatTime(aula.dataHoraOriginal)}
        </p>
      )}

      {/* Status de confirmação (quando aula agendada e já teve aviso enviado) */}
      {isAgendada && aula.confirmacaoEnviadaEm && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-mint-soft/65 px-3 py-2">
          <Badge variant="positive" icon={<Check className="h-3 w-3" />}>
            {aula.alunoConfirmou ? "Aluno confirmou" : "Aviso enviado"}
          </Badge>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleConfirmou(aula);
            }}
            className={[
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
              aula.alunoConfirmou
                ? "bg-emerald-brand text-white"
                : "bg-surface text-emerald-brand border border-mint-border hover:bg-mint-soft",
            ].join(" ")}
          >
            <CheckCircle2 className="h-3 w-3" />
            {aula.alunoConfirmou ? "Confirmado ✓" : "Marcar que confirmou"}
          </button>
        </div>
      )}

      <div className="mt-3.5 flex items-center justify-between gap-2 pt-3 border-t border-canvas">
        <button
          type="button"
          onClick={handleOpenProfile}
          className="flex items-center gap-1.5 min-w-0 text-xs text-ink-secondary hover:text-emerald-brand transition-colors cursor-pointer"
        >
          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
          <span className="truncate font-medium">{nomeLocal}</span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {isAgendada && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenConfirmacao(aula);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-mint-soft hover:text-emerald-brand transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-brand" />
              Confirmar aula
            </button>
          )}

          <button
            type="button"
            disabled={aula.status === "realizada"}
            onClick={(e) => {
              e.stopPropagation();
              if (aula.status !== "realizada") {
                onQuickCheckin(aula);
              }
            }}
            className={[
              "inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors",
              aula.status === "realizada"
                ? "bg-mint-soft/70 text-emerald-brand/80 cursor-default"
                : "bg-mint-soft text-emerald-brand hover:bg-mint-soft/80 active:scale-95",
            ].join(" ")}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {aula.status === "realizada" ? "Feito" : "Check-in"}
          </button>
        </div>
      </div>

      {/* Foco / Observação rápida do aluno antes do treino */}
      {aula.aluno?.observacoesGerais && (
        <button
          type="button"
          onClick={handleOpenProfile}
          className="mt-2.5 flex w-full items-center gap-1.5 rounded-xl bg-canvas/75 px-2.5 py-1.5 text-left text-[11px] text-ink-secondary hover:bg-mint-soft/50 transition-colors cursor-pointer"
        >
          <StickyNote className="h-3 w-3 shrink-0 text-emerald-brand" />
          <span className="truncate">
            <strong className="font-semibold text-forest">Foco:</strong>{" "}
            {aula.aluno.observacoesGerais}
          </span>
        </button>
      )}

      {aula.observacoes && (
        <p className="mt-2 line-clamp-1 text-xs text-ink-muted">
          {aula.observacoes}
        </p>
      )}
    </Card>
  );
}
