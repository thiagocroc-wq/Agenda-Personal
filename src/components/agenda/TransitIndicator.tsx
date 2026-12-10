import React from "react";
import { Car, CheckCircle2, AlertTriangle } from "lucide-react";
import { ResultadoDeslocamento } from "@/services/routing";

interface TransitIndicatorProps {
  estimativa: ResultadoDeslocamento;
  intervaloLivreMin: number;
}

export function TransitIndicator({
  estimativa,
  intervaloLivreMin,
}: TransitIndicatorProps) {
  const conflitoTransito =
    !estimativa.mesmaAcademia && intervaloLivreMin < estimativa.tempoMinutos;

  if (estimativa.mesmaAcademia) {
    return (
      <div className="flex items-center gap-3 px-2 py-0.5">
        <div className="flex flex-col items-center justify-center w-6 shrink-0">
          <span className="h-2.5 w-px bg-mint-border" />
          <span className="my-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-mint-soft text-emerald-brand">
            <CheckCircle2 className="h-3 w-3" />
          </span>
          <span className="h-2.5 w-px bg-mint-border" />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-mint-soft px-3 py-1 text-[11px] font-semibold text-emerald-brand border border-mint-border/80">
          Mesma academia • 0 min
        </span>
      </div>
    );
  }

  if (conflitoTransito) {
    return (
      <div className="flex items-center gap-3 px-2 py-0.5">
        <div className="flex flex-col items-center justify-center w-6 shrink-0">
          <span className="h-3 w-px bg-[#F5C2B8]" />
          <span className="my-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#FDECE8] text-[#B42318]">
            <AlertTriangle className="h-3.5 w-3.5" />
          </span>
          <span className="h-3 w-px bg-[#F5C2B8]" />
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-between gap-1.5 rounded-xl bg-[#FDECE8] border border-[#F5C2B8] px-3 py-2 text-xs text-[#B42318]">
          <span className="font-semibold">
            Tempo apertado para deslocamento
          </span>
          <span className="font-semibold tabular-nums">
            ~{estimativa.tempoMinutos} min de carro •{" "}
            {estimativa.distanciaKm.toFixed(1).replace(".", ",")} km
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-2 py-0.5">
      <div className="flex flex-col items-center justify-center w-6 shrink-0">
        <span className="h-2.5 w-px bg-sand-border" />
        <span className="my-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-sand-warm text-amber-brand">
          <Car className="h-3 w-3" />
        </span>
        <span className="h-2.5 w-px bg-sand-border" />
      </div>

      <span className="inline-flex items-center gap-1.5 rounded-full bg-sand-warm px-3 py-1 text-[11px] font-semibold text-amber-brand border border-sand-border/80 tabular-nums">
        ~{estimativa.tempoMinutos} min de carro •{" "}
        {estimativa.distanciaKm.toFixed(1).replace(".", ",")} km
      </span>
    </div>
  );
}
