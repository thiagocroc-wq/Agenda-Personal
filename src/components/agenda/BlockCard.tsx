"use client";

import React from "react";
import { Coffee, Trash2 } from "lucide-react";
import { BloqueioHorario } from "@/types";
import { formatEndTime, formatTime } from "@/lib/format";

interface BlockCardProps {
  bloqueio: BloqueioHorario;
  onDelete: (id: string) => void;
}

export function BlockCard({ bloqueio, onDelete }: BlockCardProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-sand-border/80 bg-sand-warm/75 px-4 py-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface/90 text-amber-brand">
          <Coffee className="h-4 w-4" />
        </span>

        <div className="min-w-0">
          <span className="text-[11px] font-semibold tabular-nums text-amber-dark">
            {formatTime(bloqueio.dataHoraInicio)} –{" "}
            {formatEndTime(bloqueio.dataHoraInicio, bloqueio.duracaoMinutos)} ·
            Horário bloqueado
          </span>
          <p className="truncate text-sm font-semibold text-ink-primary">
            {bloqueio.titulo}
          </p>
          {bloqueio.observacoes && (
            <p className="truncate text-xs text-ink-secondary">
              {bloqueio.observacoes}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onDelete(bloqueio.id)}
        aria-label={`Remover bloqueio ${bloqueio.titulo}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface/80 text-ink-muted hover:text-amber-dark transition-colors"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
