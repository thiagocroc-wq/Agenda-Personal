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
import { Button } from "@/components/ui";

export const TOUR_STORAGE_PREFIX = "eu_personal_tour_seen_";
export const OPEN_TOUR_EVENT = "eu-personal-open-tour";

interface FirstTimeTourOverlayProps {
  userKey: string; // userId no Supabase ou "local"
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
    title: "1. Configure seu perfil e sua rotina",
    description:
      "Toque na sua foto no canto superior esquerdo para definir os dias e horários que você trabalha, sua meta diária, almoço e compromissos protegidos.",
    tip: "O app nunca sugere aulas nos seus horários protegidos.",
    icon: <User className="h-5 w-5 text-emerald-brand" />,
    position: "top",
    highlightLabel: "Canto superior esquerdo",
  },
  {
    title: "2. Cadastre seus locais e alunos",
    description:
      "Na aba Alunos (embaixo à direita), cadastre suas academias ou condomínios usando a busca automática de endereços e adicione seus alunos com plano e foto.",
    tip: "Ao cadastrar um aluno, o app já sugere os melhores horários na sua rota.",
    icon: <Users className="h-5 w-5 text-emerald-brand" />,
    position: "bottom",
    highlightLabel: "Aba Alunos (barra inferior)",
  },
  {
    title: "3. Agenda, Check-in e Horários livres",
    description:
      "Na aba Agenda, alterne entre Dia, Mapa e Mês, faça check-in em 1 toque e use o botão 'Horários livres' no topo para enviar janelas abertas no WhatsApp.",
    tip: "Ao cancelar uma aula com reposição, o app já abre sugestões nos próximos 14 dias.",
    icon: <CalendarDays className="h-5 w-5 text-emerald-brand" />,
    position: "top",
    highlightLabel: "Aba Agenda & Horários livres",
  },
  {
    title: "4. Encaixe Inteligente de vagas",
    description:
      "Na aba Encaixe, veja aulas desmarcadas da semana e descubra quais alunos com crédito de reposição treinam na mesma academia ou bem perto.",
    tip: "Envie a sugestão no WhatsApp e confirme o encaixe na agenda em 1 toque.",
    icon: <Sparkles className="h-5 w-5 text-amber-brand" />,
    position: "bottom",
    highlightLabel: "Aba Encaixe (barra inferior)",
  },
  {
    title: "5. Financeiro e lucro real por academia",
    description:
      "Na aba Financeiro, acompanhe pagamentos do mês, envie cobranças sutis com Pix e veja sua hora líquida descontando taxas e deslocamento.",
    tip: "Tudo sincronizado automaticamente na sua conta.",
    icon: <Wallet className="h-5 w-5 text-emerald-brand" />,
    position: "bottom",
    highlightLabel: "Aba Financeiro (barra inferior)",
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
        ? "items-end pb-24"
        : "items-center";

  return (
    <div
      className={[
        "fixed inset-0 z-50 flex justify-center bg-forest/65 backdrop-blur-[2px] px-5 transition-all",
        alignmentClass,
      ].join(" ")}
      role="dialog"
      aria-modal="true"
      aria-label="Tour guiado do Eu! Personal"
    >
      <div className="w-full max-w-sm rounded-3xl bg-surface p-5 shadow-2xl space-y-4 animate-slide-up">
        {/* Topo: indicador de área + botão fechar/pular */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mint-soft px-3 py-1 text-[11px] font-semibold text-emerald-brand">
            {step.icon}
            {step.highlightLabel}
          </span>

          <button
            type="button"
            onClick={closeTour}
            aria-label="Pular passo a passo"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-canvas text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Conteúdo do passo */}
        <div className="space-y-2">
          <h2 className="text-base font-bold tracking-tight text-ink-primary">
            {step.title}
          </h2>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {step.description}
          </p>
          <div className="rounded-xl bg-sand-warm/80 border border-sand-border/70 px-3 py-2 text-[11px] font-medium text-amber-dark">
            💡 {step.tip}
          </div>
        </div>

        {/* Barra de progresso + botões */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  className={[
                    "h-1.5 rounded-full transition-all",
                    idx === stepIdx
                      ? "w-6 bg-forest"
                      : "w-1.5 bg-mint-border",
                  ].join(" ")}
                />
              ))}
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-ink-muted">
              {stepIdx + 1} de {TOUR_STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setStepIdx((i) => i - 1)}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
              >
                Anterior
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={closeTour}
                className="text-ink-secondary"
              >
                Pular tour
              </Button>
            )}

            <Button
              variant="primary"
              size="sm"
              fullWidth
              onClick={() => (isLast ? closeTour() : setStepIdx((i) => i + 1))}
              leftIcon={<ArrowRight className="h-3.5 w-3.5" />}
              className="bg-emerald-brand hover:bg-emerald-hover"
            >
              {isLast ? "Começar a usar" : "Próximo"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
