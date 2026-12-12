"use client";

import React, { useEffect, useState } from "react";
import {
  User,
  CalendarDays,
  Sparkles,
  Wallet,
  Users,
  ArrowRight,
  ChevronLeft,
  X,
} from "lucide-react";

export const TOUR_STORAGE_PREFIX = "eu_personal_tour_seen_";
export const OPEN_TOUR_EVENT = "eu-personal-open-tour";

interface FirstTimeTourOverlayProps {
  userKey: string;
}

interface TourStep {
  title: string;
  description: string;
  tip: string;
  icon: React.ReactNode;
  position: "top" | "center" | "bottom";
  highlightLabel: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "1. Configure seu perfil, temas e rotina",
    description:
      "Toque no seu nome ou foto no topo esquerdo para ajustar aparência, dias e horários de trabalho, meta diária, almoço e horários protegidos.",
    tip: "Seus horários protegidos nunca entram nas sugestões de encaixe.",
    icon: <User className="h-4 w-4 text-white" />,
    position: "top",
    highlightLabel: "Topo esquerdo · Perfil",
  },
  {
    title: "2. Cadastre locais, alunos e aulas online",
    description:
      "Na aba Alunos, cadastre academias ou atendimentos online e registre cada aluno com plano, valor e observações importantes.",
    tip: "Ao criar uma aula ou aluno online, o link de chamada fica disponível direto no card.",
    icon: <Users className="h-4 w-4 text-white" />,
    position: "bottom",
    highlightLabel: "Aba Alunos",
  },
  {
    title: "3. Agenda, Check-in e Horários livres",
    description:
      "Na Agenda, alterne entre Dia, Mapa e Mês, faça check-in rápido e use 'Horários livres' para compartilhar vagas no WhatsApp.",
    tip: "Ao cancelar com direito a reposição, o app sugere horários nos próximos dias.",
    icon: <CalendarDays className="h-4 w-4 text-white" />,
    position: "top",
    highlightLabel: "Aba Agenda",
  },
  {
    title: "4. Reposição e Encaixe de vagas",
    description:
      "Veja aulas canceladas e encontre alunos com crédito de reposição que treinam no mesmo local ou com facilidade de deslocamento.",
    tip: "Envie a sugestão por WhatsApp ou agende o encaixe com poucos toques.",
    icon: <Sparkles className="h-4 w-4 text-amber-400" />,
    position: "bottom",
    highlightLabel: "Encaixe & Reposição",
  },
  {
    title: "5. Financeiro e lucro líquido",
    description:
      "Acompanhe recebimentos do mês, envie cobranças cordiais via Pix/WhatsApp e veja o resultado descontando taxas e deslocamento.",
    tip: "Você pode rever este tour sempre que quiser em Meu perfil e rotina.",
    icon: <Wallet className="h-4 w-4 text-emerald-400" />,
    position: "bottom",
    highlightLabel: "Aba Financeiro",
  },
];

export function FirstTimeTourOverlay({ userKey }: FirstTimeTourOverlayProps) {
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  const storageKey = `${TOUR_STORAGE_PREFIX}${userKey}`;

  useEffect(() => {
    if (!userKey) return;
    try {
      const seen = window.localStorage.getItem(storageKey) === "1";
      if (!seen) {
        setStepIdx(0);
        setOpen(true);
      }
    } catch {
      // silencioso
    }

    const handleManualOpen = () => {
      setStepIdx(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_TOUR_EVENT, handleManualOpen);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, handleManualOpen);
  }, [storageKey, userKey]);

  function closeTour() {
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // silencioso
    }
    setOpen(false);
  }

  if (!open) return null;

  const step = TOUR_STEPS[stepIdx];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  const alignmentClass =
    step.position === "top"
      ? "items-start pt-20"
      : step.position === "bottom"
        ? "items-end pb-28"
        : "items-center";

  return (
    <div
      className={[
        "fixed inset-0 z-50 flex justify-center bg-[#0B0D10]/75 backdrop-blur-sm px-5 transition-all animate-backdrop-fade",
        alignmentClass,
      ].join(" ")}
      role="dialog"
      aria-modal="true"
      aria-label="Tour guiado do Eu! Personal"
    >
      <div
        key={stepIdx}
        className="w-full max-w-sm rounded-3xl border border-white/12 bg-[#14171C] p-5 text-white shadow-2xl space-y-4 animate-modal-sheet"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.07] px-3 py-1 text-[11px] font-semibold text-white/90">
            {step.icon}
            {step.highlightLabel}
          </span>

          <button
            type="button"
            onClick={closeTour}
            aria-label="Pular passo a passo"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/65 hover:bg-white/15 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <h2 className="font-display text-base font-bold tracking-tight text-white">
            {step.title}
          </h2>
          <p className="text-xs text-white/70 leading-relaxed">
            {step.description}
          </p>
          <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-[11px] font-medium text-white/85">
            {step.tip}
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  className={[
                    "h-1.5 rounded-full transition-all duration-300",
                    idx === stepIdx ? "w-6 bg-white" : "w-1.5 bg-white/20",
                  ].join(" ")}
                />
              ))}
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-white/55">
              {stepIdx + 1} de {TOUR_STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => i - 1)}
                className="inline-flex h-10 items-center justify-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-4 text-xs font-semibold text-white hover:bg-white/12 transition-colors"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
            ) : (
              <button
                type="button"
                onClick={closeTour}
                className="inline-flex h-10 items-center justify-center rounded-full px-3 text-xs font-semibold text-white/60 hover:text-white transition-colors"
              >
                Pular tour
              </button>
            )}

            <button
              type="button"
              onClick={() => (isLast ? closeTour() : setStepIdx((i) => i + 1))}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-[#0B0D10] hover:bg-white/90 active:scale-[0.98] transition-all"
            >
              <span>{isLast ? "Começar a usar" : "Próximo"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
