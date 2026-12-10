"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatShortDate, formatWeekdayShort, toDateKey } from "@/lib/format";

interface DaySelectorProps {
  days: Date[];
  selectedDateKey: string;
  lessonCountByDay: Record<string, number>;
  onSelect: (dateKey: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onGoToday: () => void;
}

export function DaySelector({
  days,
  selectedDateKey,
  lessonCountByDay,
  onSelect,
  onPrevWeek,
  onNextWeek,
  onGoToday,
}: DaySelectorProps) {
  const todayKey = toDateKey(new Date());
  const isTodaySelected = selectedDateKey === todayKey;

  const firstDay = days[0];
  const lastDay = days[days.length - 1];
  const rangeLabel =
    firstDay && lastDay
      ? `${formatShortDate(firstDay.toISOString())} – ${formatShortDate(lastDay.toISOString())}`
      : "";

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevWeek}
            aria-label="Semana anterior"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-ink-secondary shadow-card hover:text-forest transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-1.5 text-xs font-semibold text-ink-primary capitalize">
            {rangeLabel}
          </span>
          <button
            type="button"
            onClick={onNextWeek}
            aria-label="Próxima semana"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-ink-secondary shadow-card hover:text-forest transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {!isTodaySelected && (
          <button
            type="button"
            onClick={onGoToday}
            className="rounded-full bg-mint-soft px-3 py-1 text-xs font-semibold text-emerald-brand hover:bg-mint-soft/80 transition-colors"
          >
            Hoje
          </button>
        )}
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {days.map((day) => {
          const key = toDateKey(day);
          const isSelected = key === selectedDateKey;
          const isToday = key === todayKey;
          const count = lessonCountByDay[key] ?? 0;

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className={[
                "flex flex-col items-center justify-center rounded-2xl py-2.5 transition-all duration-150",
                isSelected
                  ? "bg-forest text-white shadow-sm"
                  : isToday
                    ? "bg-mint-soft text-emerald-brand border border-mint-border"
                    : "bg-surface text-ink-secondary shadow-card hover:bg-mint-soft/50",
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
                      isSelected ? "bg-mint-soft" : "bg-emerald-brand",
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
