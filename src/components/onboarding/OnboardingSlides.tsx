"use client";

import React, { useRef, useState } from "react";
import {
  CalendarDays,
  MapPin,
  Sparkles,
  Wallet,
  ShieldCheck,
  ArrowRight,
  ChevronLeft,
  CheckCircle2,
  Car,
  MessageCircle,
  TrendingUp,
  Link2,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

interface OnboardingSlidesProps {
  onFinish: () => void;
}

interface SlideItem {
  id: string;
  tag: string;
  tagVariant: "positive" | "warning";
  title: string;
  description: string;
  heroIcon: React.ReactNode;
  highlights: { icon: React.ReactNode; text: string }[];
  accentCard: string;
}

const SLIDES: SlideItem[] = [
  {
    id: "agenda",
    tag: "Agenda & Check-in",
    tagVariant: "positive",
    title: "Sua semana organizada em um só lugar",
    description:
      "Visualize aulas por dia, semana ou calendário mensal com mini avatares e faça check-in em 1 toque.",
    heroIcon: <CalendarDays className="h-9 w-9 text-mint-soft" />,
    accentCard: "from-forest to-emerald-brand",
    highlights: [
      {
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-brand" />,
        text: "Check-in rápido com controle automático de reposições",
      },
      {
        icon: <MessageCircle className="h-4 w-4 text-emerald-brand" />,
        text: "4 modelos prontos para confirmar aulas no WhatsApp",
      },
    ],
  },
  {
    id: "rotas",
    tag: "Mapa & Trânsito",
    tagVariant: "warning",
    title: "Chegue no horário sem estresse no trânsito",
    description:
      "Veja o trajeto do dia numerado no mapa, calcule tempo entre academias e receba alertas de atraso via GPS.",
    heroIcon: <MapPin className="h-9 w-9 text-mint-soft" />,
    accentCard: "from-forest to-emerald-brand",
    highlights: [
      {
        icon: <Car className="h-4 w-4 text-amber-brand" />,
        text: "Radar de atraso com aviso de 1 toque para o próximo aluno",
      },
      {
        icon: <MapPin className="h-4 w-4 text-emerald-brand" />,
        text: "Abre a rota completa do dia direto no Google Maps",
      },
    ],
  },
  {
    id: "encaixe",
    tag: "Encaixe Inteligente",
    tagVariant: "positive",
    title: "Preencha vagas sem aumentar seu deslocamento",
    description:
      "Quando um aluno desmarca ou você cadastra um novo, o app sugere os horários com 0 min de deslocamento extra.",
    heroIcon: <Sparkles className="h-9 w-9 text-mint-soft" />,
    accentCard: "from-forest to-emerald-brand",
    highlights: [
      {
        icon: <Sparkles className="h-4 w-4 text-emerald-brand" />,
        text: "Sugestões cruzadas nos próximos 14 dias ao cancelar aula",
      },
      {
        icon: <MessageCircle className="h-4 w-4 text-emerald-brand" />,
        text: "Envie seus horários livres prontos no WhatsApp",
      },
    ],
  },
  {
    id: "financeiro",
    tag: "Financeiro & Lucro Real",
    tagVariant: "positive",
    title: "Descubra quanto você realmente ganha por hora",
    description:
      "Controle mensalidades, envie cobranças sutis com Pix e veja sua hora líquida descontando taxas e combustível.",
    heroIcon: <Wallet className="h-9 w-9 text-mint-soft" />,
    accentCard: "from-forest to-emerald-brand",
    highlights: [
      {
        icon: <TrendingUp className="h-4 w-4 text-emerald-brand" />,
        text: "Rentabilidade real por academia + evolução dos últimos 6 meses",
      },
      {
        icon: <MessageCircle className="h-4 w-4 text-amber-brand" />,
        text: "Cobrança sutil anti-spam e extrato mensal para o aluno",
      },
    ],
  },
  {
    id: "rotina",
    tag: "Rotina & Portal do Aluno",
    tagVariant: "warning",
    title: "Proteja seu tempo e encante seus alunos",
    description:
      "Defina sua jornada dia a dia, bloqueie almoço e família, e compartilhe um link exclusivo para cada aluno.",
    heroIcon: <ShieldCheck className="h-9 w-9 text-mint-soft" />,
    accentCard: "from-forest to-emerald-brand",
    highlights: [
      {
        icon: <ShieldCheck className="h-4 w-4 text-amber-brand" />,
        text: "Horários protegidos nunca são sugeridos para novas aulas",
      },
      {
        icon: <Link2 className="h-4 w-4 text-emerald-brand" />,
        text: "Link público do aluno com próximas aulas e créditos",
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
      className="flex min-h-screen flex-col justify-between px-6 py-7 select-none"
    >
      {/* Topo: Marca + botão Pular */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-forest text-xs font-bold text-mint-soft shadow-sm">
            Eu!
          </span>
          <span className="text-sm font-bold tracking-tight text-ink-primary">
            Eu! Personal
          </span>
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="rounded-full bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-secondary shadow-card hover:text-forest transition-colors"
        >
          Pular
        </button>
      </header>

      {/* Conteúdo central do slide */}
      <div className="my-6 space-y-5">
        {/* Card visual Hero */}
        <div
          className={[
            "relative overflow-hidden rounded-3xl bg-gradient-to-br p-7 text-white shadow-hero",
            slide.accentCard,
          ].join(" ")}
        >
          <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/5" />
          <div className="absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-white/5" />

          <div className="relative flex flex-col items-start gap-5">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
              {slide.heroIcon}
            </div>

            <div className="space-y-2">
              <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold tracking-wide text-mint-soft">
                {index + 1} de {total} · {slide.tag}
              </span>
              <h1 className="text-2xl font-bold tracking-tight leading-tight text-white">
                {slide.title}
              </h1>
              <p className="text-sm text-white/80 leading-relaxed">
                {slide.description}
              </p>
            </div>
          </div>
        </div>

        {/* Highlights em card branco limpo */}
        <Card variant="default" padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <Badge variant={slide.tagVariant}>{slide.tag}</Badge>
            <span className="text-[11px] font-medium text-ink-muted">
              Deslize para explorar
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            {slide.highlights.map((h, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-xl bg-canvas px-3 py-2.5 text-xs font-medium text-ink-primary leading-relaxed"
              >
                <span className="mt-0.5 shrink-0">{h.icon}</span>
                <span>{h.text}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Barra inferior de slide */}
      <footer className="space-y-4">
        {/* Indicadores de progresso (dots / pílula ativa) */}
        <div
          className="flex items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Slides de apresentação"
        >
          {SLIDES.map((s, idx) => {
            const active = idx === index;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Slide ${idx + 1}: ${s.tag}`}
                onClick={() => setIndex(idx)}
                className={[
                  "h-2 rounded-full transition-all duration-200",
                  active
                    ? "w-7 bg-forest"
                    : "w-2 bg-mint-border hover:bg-emerald-brand/50",
                ].join(" ")}
              />
            );
          })}
        </div>

        {/* Botões de ação na barra inferior */}
        <div className="flex items-center gap-2.5">
          {index > 0 ? (
            <Button
              variant="secondary"
              size="lg"
              onClick={handlePrev}
              leftIcon={<ChevronLeft className="h-4 w-4" />}
              className="px-4"
            >
              Voltar
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="lg"
              onClick={onFinish}
              className="px-4 text-ink-secondary"
            >
              Ir ao login
            </Button>
          )}

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleNext}
            leftIcon={<ArrowRight className="h-4 w-4" />}
            className="bg-emerald-brand hover:bg-emerald-hover"
          >
            {isLast ? "Começar agora" : "Próximo"}
          </Button>
        </div>
      </footer>
    </div>
  );
}
