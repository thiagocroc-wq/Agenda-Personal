"use client";

import React from "react";
import { Coffee, Heart, Dumbbell, CalendarClock, ShieldCheck } from "lucide-react";
import { BlocoRotina, CategoriaRotina } from "@/types";
import { Badge } from "@/components/ui";

interface RoutineBlockCardProps {
  bloco: BlocoRotina;
  onEditRotina?: () => void;
}

function getCategoriaIcon(categoria: CategoriaRotina) {
  switch (categoria) {
    case "almoco":
      return <Coffee className="h-4 w-4" />;
    case "familia":
      return <Heart className="h-4 w-4" />;
    case "descanso":
      return <Dumbbell className="h-4 w-4" />;
    default:
      return <CalendarClock className="h-4 w-4" />;
  }
}

export function RoutineBlockCard({
  bloco,
  onEditRotina,
}: RoutineBlockCardProps) {
  return (
    <button
      type="button"
      onClick={onEditRotina}
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-sand-border/80 bg-sand-warm/75 px-4 py-3.5 text-left transition-colors hover:bg-sand-warm"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface/90 text-amber-brand shadow-sm">
          {getCategoriaIcon(bloco.categoria)}
        </span>

        <div className="min-w-0">
          <span className="text-[11px] font-semibold tabular-nums text-amber-dark">
            {bloco.horaInicio} – {bloco.horaFim}
          </span>
          <p className="truncate text-sm font-semibold text-ink-primary">
            {bloco.titulo}
          </p>
        </div>
      </div>

      <Badge
        variant="warning"
        icon={<ShieldCheck className="h-3 w-3" />}
        className="shrink-0 bg-surface/85"
      >
        Horário protegido
      </Badge>
    </button>
  );
}
