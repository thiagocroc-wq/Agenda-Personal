"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarOff,
  Plus,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  XCircle,
  MapPin,
} from "lucide-react";
import { AulaDetalhada, ConfiguracoesPersonal, StatusAula } from "@/types";
import {
  dateKeyToDate,
  formatFullDatePtBR,
  formatTime,
  getDiaSemanaKey,
  getInitials,
  getJornadaDoDia,
  isoToDateKey,
  toDateKey,
} from "@/lib/format";
import { Badge, BadgeVariant, Button, Card } from "@/components/ui";
import { AlunoAvatar } from "@/components/alunos/AlunoAvatar";
import { useAlunoProfile } from "@/components/alunos/AlunoProfileProvider";

interface MonthCalendarViewProps {
  aulas: AulaDetalhada[];
  selectedDateKey: string;
  config: ConfiguracoesPersonal | null;
  onSelectDate: (dateKey: string) => void;
  onOpenDayTimeline: (dateKey: string) => void;
  onAgendarNoDia: (dateKey: string) => void;
  onOpenCheckin: (aula: AulaDetalhada) => void;
}

const WEEKDAY_INITIALS = ["D", "S", "T", "Q", "Q", "S", "S"];

const MINI_AVATAR_TONES = [
  "bg-mint-soft text-emerald-brand",
  "bg-sand-warm text-amber-dark",
  "bg-[#E8EFF5] text-[#2F5D7C]",
  "bg-[#EFEBF5] text-[#5B4982]",
];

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
    label: "Reposição",
    variant: "warning",
    icon: <RefreshCw className="h-3 w-3" />,
  },
  cancelada_personal: {
    label: "Cancelada",
    variant: "warning",
    icon: <XCircle className="h-3 w-3" />,
  },
};

function getMiniTone(nome: string): string {
  let hash = 0;
  for (let i = 0; i < nome.length; i++) {
    hash = (hash * 31 + nome.charCodeAt(i)) % MINI_AVATAR_TONES.length;
  }
  return MINI_AVATAR_TONES[Math.abs(hash) % MINI_AVATAR_TONES.length];
}

export function MonthCalendarView({
  aulas,
  selectedDateKey,
  config,
  onSelectDate,
  onOpenDayTimeline,
  onAgendarNoDia,
  onOpenCheckin,
}: MonthCalendarViewProps) {
  const { openAlunoProfile } = useAlunoProfile();
  const todayKey = toDateKey(new Date());

  const initialDate = dateKeyToDate(selectedDateKey);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth()); // 0..11

  useEffect(() => {
    const d = dateKeyToDate(selectedDateKey);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [selectedDateKey]);

  const monthLabel = useMemo(() => {
    const d = new Date(viewYear, viewMonth, 1);
    const label = d.toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [viewYear, viewMonth]);

  // Agrupa aulas válidas por dia ("YYYY-MM-DD") para exibir mini avatares e carga horária
  const aulasValidasPorDia = useMemo(() => {
    const map = new Map<string, AulaDetalhada[]>();
    for (const aula of aulas) {
      if (
        aula.status !== "agendada" &&
        aula.status !== "realizada" &&
        aula.status !== "falta_cobrada"
      ) {
        continue;
      }
      const key = isoToDateKey(aula.dataHoraInicio);
      const list = map.get(key) ?? [];
      list.push(aula);
      map.set(key, list);
    }
    return map;
  }, [aulas]);

  // Todas as aulas do dia selecionado (para o resumo abaixo do calendário)
  const aulasDoDiaSelecionado = useMemo(() => {
    return aulas
      .filter((a) => isoToDateKey(a.dataHoraInicio) === selectedDateKey)
      .sort(
        (a, b) =>
          new Date(a.dataHoraInicio).getTime() -
          new Date(b.dataHoraInicio).getTime()
      );
  }, [aulas, selectedDateKey]);

  // Células do calendário mensal
  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay(); // 0=Dom..6=Sáb
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= totalDays; day++) {
      cells.push(new Date(viewYear, viewMonth, day));
    }
    return cells;
  }, [viewYear, viewMonth]);

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleGoToday() {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onSelectDate(toDateKey(now));
  }

  const selectedDateObj = useMemo(
    () => dateKeyToDate(selectedDateKey),
    [selectedDateKey]
  );

  return (
    <div className="space-y-4">
      {/* Card do Calendário Mensal */}
      <Card variant="default" padding="md" className="space-y-3.5">
        {/* Cabeçalho do mês */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mês anterior"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-canvas text-ink-secondary hover:text-forest transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="px-2 text-sm font-bold tracking-tight text-ink-primary">
              {monthLabel}
            </h2>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Próximo mês"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-canvas text-ink-secondary hover:text-forest transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleGoToday}
            className="rounded-full bg-mint-soft px-3 py-1 text-xs font-semibold text-emerald-brand hover:bg-mint-soft/80 transition-colors"
          >
            Hoje
          </button>
        </div>

        {/* Cabeçalho D S T Q Q S S */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_INITIALS.map((letter, idx) => (
            <span
              key={idx}
              className="py-1 text-[11px] font-semibold text-ink-muted"
            >
              {letter}
            </span>
          ))}
        </div>

        {/* Grade de dias */}
        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((dateObj, idx) => {
            if (!dateObj) {
              return <div key={`empty-${idx}`} className="h-14" />;
            }

            const key = toDateKey(dateObj);
            const isToday = key === todayKey;
            const isSelected = key === selectedDateKey;
            const aulasDia = aulasValidasPorDia.get(key) ?? [];
            const visibleAulas = aulasDia.slice(0, 3);
            const extraCount = Math.max(0, aulasDia.length - 3);

            const horasDia =
              aulasDia.reduce((acc, a) => acc + a.duracaoMinutos, 0) / 60;
            const metaDia = getJornadaDoDia(
              config,
              getDiaSemanaKey(dateObj)
            ).metaHoras;
            const altaCarga = horasDia > 0 && horasDia >= metaDia * 0.85;

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDate(key)}
                className={[
                  "relative flex h-14 flex-col items-center justify-start rounded-xl pt-1.5 pb-1 transition-colors",
                  isSelected
                    ? "bg-mint-soft/80"
                    : "hover:bg-canvas/80 active:bg-canvas",
                ].join(" ")}
              >
                {/* Número do dia */}
                <span
                  className={[
                    "flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums transition-colors",
                    isSelected
                      ? "bg-forest font-bold text-white shadow-sm"
                      : isToday
                        ? "ring-1 ring-emerald-brand font-bold text-emerald-brand"
                        : "font-medium text-ink-primary",
                  ].join(" ")}
                >
                  {dateObj.getDate()}
                </span>

                {/* Mini avatares sobrepostos (até 3) + contador +X */}
                {aulasDia.length > 0 && (
                  <div className="mt-1 flex items-center justify-center">
                    <div className="flex -space-x-1">
                      {visibleAulas.map((aula) => {
                        const nome = aula.aluno?.nome ?? "AL";
                        const foto = aula.aluno?.fotoUrl;
                        return foto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={aula.id}
                            src={foto}
                            alt={nome}
                            className="h-4 w-4 rounded-full object-cover ring-1 ring-white"
                          />
                        ) : (
                          <span
                            key={aula.id}
                            className={[
                              "flex h-4 w-4 items-center justify-center rounded-full text-[7px] font-bold leading-none ring-1 ring-white",
                              getMiniTone(nome),
                            ].join(" ")}
                          >
                            {getInitials(nome)}
                          </span>
                        );
                      })}
                    </div>
                    {extraCount > 0 && (
                      <span className="ml-0.5 text-[9px] font-bold tabular-nums text-emerald-brand leading-none">
                        +{extraCount}
                      </span>
                    )}
                  </div>
                )}

                {/* Indicador sutil em Âmbar para alta carga horária */}
                {altaCarga && (
                  <span className="absolute bottom-0.5 left-2 right-2 h-[2.5px] rounded-full bg-amber-brand" />
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Painel de Resumo do Dia Selecionado */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-ink-primary">
              {formatFullDatePtBR(selectedDateObj)} •{" "}
              <span className="tabular-nums text-emerald-brand">
                {aulasDoDiaSelecionado.length}{" "}
                {aulasDoDiaSelecionado.length === 1 ? "aula" : "aulas"}
              </span>
            </h3>
          </div>

          <button
            type="button"
            onClick={() => onOpenDayTimeline(selectedDateKey)}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
          >
            Ver na linha do tempo
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {aulasDoDiaSelecionado.length === 0 ? (
          <Card variant="default" padding="lg" className="text-center space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-sand-warm text-amber-brand">
              <CalendarOff className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-ink-primary">
                Nenhuma aula neste dia
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Dia livre no calendário. Deseja agendar uma sessão?
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onAgendarNoDia(selectedDateKey)}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Agendar aula neste dia
            </Button>
          </Card>
        ) : (
          <div className="space-y-2">
            {aulasDoDiaSelecionado.map((aula) => {
              const status = STATUS_META[aula.status];
              return (
                <Card key={aula.id} variant="default" padding="sm">
                  <div className="flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => openAlunoProfile(aula.alunoId)}
                      className="group flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl -m-1 p-1 hover:bg-canvas/70 transition-colors cursor-pointer"
                    >
                      <span className="w-11 shrink-0 text-xs font-bold tabular-nums text-emerald-brand">
                        {formatTime(aula.dataHoraInicio)}
                      </span>

                      <AlunoAvatar
                        nome={aula.aluno?.nome ?? "Aluno"}
                        fotoUrl={aula.aluno?.fotoUrl}
                        size="sm"
                      />

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-primary group-hover:text-emerald-brand transition-colors">
                          {aula.aluno?.nome ?? "Aluno"}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-ink-secondary">
                          <MapPin className="h-3 w-3 shrink-0 text-ink-muted" />
                          {aula.local?.nome ?? "Local não definido"}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenCheckin(aula);
                      }}
                      className="shrink-0"
                    >
                      <Badge variant={status.variant} icon={status.icon}>
                        {status.label}
                      </Badge>
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
