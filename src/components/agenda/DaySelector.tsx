"use client";

import React, { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dateKeyToDate, formatWeekdayShort, getWeekDays, toDateKey } from "@/lib/format";

interface DaySelectorProps {
  days: Date[];
  selectedDateKey: string;
  lessonCountByDay: Record<string, number>;
  sundayActive?: boolean;
  onSelect: (dateKey: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onGoToday: () => void;
}

function formatIntervaloSemana(days: Date[]): string {
  if (days.length === 0) return "";
  const first = days[0];
  const last = days[days.length - 1];
  const monthFirst = first.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  const monthLast = last.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  const dayFirst = first.getDate();
  const dayLast = last.getDate();
  return monthFirst === monthLast
    ? `${dayFirst}–${dayLast} ${monthLast}`
    : `${dayFirst} ${monthFirst}–${dayLast} ${monthLast}`;
}

export function DaySelector({
  days,
  selectedDateKey,
  lessonCountByDay,
  sundayActive = false,
  onSelect,
  onPrevWeek,
  onNextWeek,
  onGoToday,
}: DaySelectorProps) {
  const todayKey = toDateKey(new Date());
  const isTodaySelected = selectedDateKey === todayKey;
  const selectedDayRef = useRef<HTMLButtonElement | null>(null);
  const dayStripRef = useRef<HTMLDivElement | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedWeek = getWeekDays(dateKeyToDate(selectedDateKey));
  const isCurrentWeek = selectedWeek.some((day) => toDateKey(day) === todayKey);
  const weekRange = formatIntervaloSemana(selectedWeek);

  useEffect(() => {
    selectedDayRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selectedDateKey, days]);

  useEffect(() => () => {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
  }, []);

  function handleDayStripScroll() {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      const strip = dayStripRef.current;
      if (!strip) return;
      const stripBounds = strip.getBoundingClientRect();
      const centerX = stripBounds.left + stripBounds.width / 2;
      const nearest = Array.from(strip.querySelectorAll<HTMLButtonElement>("[data-day-key]"))
        .map((button) => ({
          button,
          distance: Math.abs(button.getBoundingClientRect().left + button.offsetWidth / 2 - centerX),
        }))
        .sort((a, b) => a.distance - b.distance)[0]?.button;
      const key = nearest?.dataset.dayKey;
      if (key && key !== selectedDateKey) onSelect(key);
    }, 140);
  }

  return (
    <div className="space-y-2.5">
      <div className="relative flex min-h-[2rem] items-center justify-between gap-2">
        <div className="z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevWeek}
            aria-label="Semana anterior"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-ink-secondary shadow-card hover:text-forest transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onNextWeek}
            aria-label="Próxima semana"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-ink-secondary shadow-card hover:text-forest transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <span className="pointer-events-none absolute inset-x-20 truncate text-center text-xs font-semibold text-ink-primary capitalize">
          {isCurrentWeek ? "Esta semana" : "Semana"} · {weekRange}
        </span>

        <div className="z-10 flex min-w-[2rem] justify-end">
          {!isTodaySelected && (
            <button
              type="button"
              onClick={onGoToday}
              className="shrink-0 rounded-full bg-mint-soft px-3 py-1 text-xs font-semibold text-emerald-brand hover:bg-mint-soft/80 transition-colors"
            >
              Hoje
            </button>
          )}
        </div>
      </div>

      <div
        ref={dayStripRef}
        onScroll={handleDayStripScroll}
        className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto no-scrollbar px-1 pt-1.5 pb-1"
        role="group"
        aria-label="Dias da semana"
      >
        {days.map((day) => {
          const key = toDateKey(day);
          const isSelected = key === selectedDateKey;
          const isToday = key === todayKey;
          const isSunday = day.getDay() === 0;
          const isSundayMuted = isSunday && !sundayActive;
          const count = lessonCountByDay[key] ?? 0;

          return (
            <button
              key={key}
              data-day-key={key}
              ref={isSelected ? selectedDayRef : undefined}
              type="button"
              onClick={() => onSelect(key)}
              aria-current={isSelected ? "date" : undefined}
              aria-label={`${formatWeekdayShort(day)}, dia ${day.getDate()}${count ? `, ${count} aulas` : ""}`}
              className={[
                "flex min-w-[46px] shrink-0 snap-center flex-col items-center justify-center rounded-2xl py-2.5 transition-all duration-200 active:scale-95",
                isSelected
                  ? "bg-forest text-white shadow-card scale-[1.03]"
                  : isToday
                    ? "bg-mint-soft text-emerald-brand border border-mint-border"
                    : "bg-surface text-ink-secondary shadow-card hover:bg-mint-soft/50",
                isSundayMuted ? "opacity-40" : "",
              ].join(" ")}
            >
              <span
                className={[
                  "text-[10px] uppercase tracking-wider font-medium",
                  isSelected ? "text-white/80" : "text-ink-muted",
                ].join(" ")}
              >
                {formatWeekdayShort(day)}
              </span>
              <span className="mt-1 text-sm font-semibold tabular-nums leading-none">
                {day.getDate()}
              </span>
              <span className="mt-1.5 flex h-1.5 items-center justify-center gap-0.5">
                {count > 0 && (
                  <span
                    className={[
                      "h-1.5 w-1.5 rounded-full",
                      isSelected ? "bg-white" : "bg-emerald-brand",
                    ].join(" ")}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
