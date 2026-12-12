"use client";

import React, { useRef, useState } from "react";
import {
  Users,
  CalendarDays,
  RefreshCw,
  MapPin,
  Wallet,
  ArrowRight,
  ChevronLeft,
  CheckCircle2,
  Car,
  MessageCircle,
  TrendingUp,
  Clock,
  StickyNote,
} from "lucide-react";

interface OnboardingSlidesProps {
  onFinish: () => void;
}

interface SlideItem {
  id: string;
  tag: string;
  title: string;
  description: string;
  heroIcon: React.ReactNode;
  highlights: { icon: React.ReactNode; text: string }[];
}

const SLIDES: SlideItem[] = [
  {
    id: "alunos",
    tag: "Alunos & Aulas Online",
    title: "Seus alunos, planos e aulas online em um só lugar",
    description:
      "Cadastre planos, academias ou atendimento online, créditos de reposição e observações rápidas de treino ou restrições.",
    heroIcon: <Users className="h-7 w-7 text-white" />,
    highlights: [
      {
        icon: <StickyNote className="h-4 w-4 text-white/80" />,
        text: "Veja foco, objetivos e observações do aluno antes de iniciar a aula",
      },
      {
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-400" />,
        text: "Suporte a aulas presenciais e online com link de chamada e portal do aluno",
      },
    ],
  },
  {
    id: "agenda",
    tag: "Agenda & Rotina",
    title: "Agende em segundos e proteja seus horários",
    description:
      "Alterne entre Dia, Mapa e Mês, faça check-in em 1 toque e compartilhe seus horários livres direto no WhatsApp.",
    heroIcon: <CalendarDays className="h-7 w-7 text-white" />,
    highlights: [
      {
        icon: <Clock className="h-4 w-4 text-white/80" />,
        text: "Configure sua jornada por dia da semana, almoço e horários protegidos",
      },
      {
        icon: <MessageCircle className="h-4 w-4 text-emerald-400" />,
        text: "Confirme aulas com mensagens prontas e envie janelas livres no WhatsApp",
      },
    ],
  },
  {
    id: "reposicao",
    tag: "Reposição & Encaixe",
    title: "Reposição inteligente sem perder aula",
    description:
      "Aluno desmarcou? O app identifica horários livres e sugere encaixes compatíveis na mesma academia ou região.",
    heroIcon: <RefreshCw className="h-7 w-7 text-white" />,
    highlights: [
      {
        icon: <RefreshCw className="h-4 w-4 text-amber-400" />,
        text: "Controle automático de créditos de reposição sem planilhas",
      },
      {
        icon: <MessageCircle className="h-4 w-4 text-emerald-400" />,
        text: "Envie opções de horário no WhatsApp ou confirme o encaixe na hora",
      },
    ],
  },
  {
    id: "rotas",
    tag: "Rotas & Trânsito",
    title: "Menos tempo perdido no deslocamento",
    description:
      "Acompanhe o tempo estimado entre locais, cheque trânsito antes da aula e avise o aluno se houver imprevisto.",
    heroIcon: <MapPin className="h-7 w-7 text-white" />,
    highlights: [
      {
        icon: <Car className="h-4 w-4 text-amber-400" />,
        text: "Aviso rápido de atraso para o próximo aluno direto no WhatsApp",
      },
      {
        icon: <MapPin className="h-4 w-4 text-white/80" />,
        text: "Visualização da rota do dia e atalho para abrir no mapa",
      },
    ],
  },
  {
    id: "financeiro",
    tag: "Controle Financeiro",
    title: "Clareza real do seu faturamento e lucro",
    description:
      "Acompanhe mensalidades pagas e pendentes, envie lembretes com Pix e veja o rendimento descontando taxas e deslocamento.",
    heroIcon: <Wallet className="h-7 w-7 text-white" />,
    highlights: [
      {
        icon: <TrendingUp className="h-4 w-4 text-emerald-400" />,
        text: "Visão de recebimentos, taxas de espaço e custo por deslocamento",
      },
      {
        icon: <MessageCircle className="h-4 w-4 text-white/80" />,
        text: "Cobrança cordial via WhatsApp e comprovante/resumo organizado",
      },
    ],
  },
];

export function OnboardingSlides({ onFinish }: OnboardingSlidesProps) {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const total = SLIDES.length;
  const slide = SLIDES[index];
  const isLast = index === total - 1;

  function handleNext() {
    if (isLast) {
      onFinish();
    } else {
      setIndex((prev) => Math.min(total - 1, prev + 1));
    }
  }

  function handlePrev() {
    setIndex((prev) => Math.max(0, prev - 1));
  }

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = touchStartX.current - endX;
    touchStartX.current = null;
    if (delta > 45 && index < total - 1) {
      setIndex((prev) => prev + 1);
    } else if (delta < -45 && index > 0) {
      setIndex((prev) => prev - 1);
    }
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#0B0D10] px-6 py-7 text-white select-none"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-white/[0.05] blur-3xl"
      />

      <header className="relative z-10 space-y-4">
        <div
          className="grid grid-cols-5 gap-1.5"
          role="tablist"
          aria-label="Progresso da apresentação"
        >
          {SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === index}
              aria-label={`Slide ${idx + 1}: ${s.tag}`}
              onClick={() => setIndex(idx)}
              className="py-1"
            >
              <span
                className={[
                  "block h-[3px] w-full rounded-full transition-all duration-300",
                  idx <= index ? "bg-white" : "bg-white/15",
                ].join(" ")}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192x192.png?v=4"
              alt="Eu! Personal!"
              className="h-9 w-9 rounded-xl object-cover ring-1 ring-white/15"
            />
            <span className="font-display text-sm font-bold tracking-tight text-white">
              Eu! Personal!
            </span>
          </div>

          <button
            type="button"
            onClick={onFinish}
            className="rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white/75 transition-colors hover:bg-white/12 hover:text-white"
          >
            Pular
          </button>
        </div>
      </header>

      <div key={slide.id} className="relative z-10 my-6 space-y-5 animate-slide-up">
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-6 backdrop-blur-md">
          <div className="flex flex-col items-start gap-5">
            <div className="flex w-full items-center justify-between">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
                {slide.heroIcon}
              </div>

              <span className="rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold tracking-wide text-white/75 tabular-nums">
                {index + 1} / {total}
              </span>
            </div>

            <div className="space-y-2.5">
              <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
                {slide.tag}
              </span>
              <h1 className="font-display text-2xl font-extrabold tracking-tight leading-[1.18] text-white">
                {slide.title}
              </h1>
              <p className="text-sm text-white/68 leading-relaxed">
                {slide.description}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {slide.highlights.map((h, i) => (
            <div
              key={i}
              className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-xs font-medium text-white/85 leading-relaxed"
            >
              <span className="mt-0.5 shrink-0">{h.icon}</span>
              <span>{h.text}</span>
            </div>
          ))}
        </div>
      </div>

      <footer className="relative z-10 space-y-3">
        <div className="flex items-center gap-2.5">
          {index > 0 ? (
            <button
              type="button"
              onClick={handlePrev}
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-5 text-sm font-semibold text-white transition-all hover:bg-white/10 active:scale-[0.98]"
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar
            </button>
          ) : (
            <button
              type="button"
              onClick={onFinish}
              className="inline-flex h-12 items-center justify-center rounded-full border border-white/12 px-5 text-xs font-semibold text-white/65 transition-all hover:border-white/25 hover:text-white active:scale-[0.98]"
            >
              Ir ao login
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-[#0B0D10] shadow-[0_8px_24px_rgba(255,255,255,0.14)] transition-all duration-200 hover:bg-white/90 active:scale-[0.98]"
          >
            <span>{isLast ? "Começar agora" : "Próximo"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
