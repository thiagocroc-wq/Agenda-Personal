"use client";

import React, { useMemo, useRef, useState } from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import { EvolucaoMesItem } from "@/services/finance";
import { formatCurrency } from "@/lib/format";

interface BarChart6MonthsProps {
  data: EvolucaoMesItem[];
  onSelectMonth?: (competenciaMes: string) => void;
}

function formatCompactTopValue(valor: number): string {
  if (valor <= 0) return "R$ 0";
  if (valor >= 1000) {
    const k = valor / 1000;
    const formatted =
      k >= 10 ? Math.round(k).toString() : k.toFixed(1).replace(".", ",");
    return `R$ ${formatted}k`;
  }
  return `R$ ${Math.round(valor)}`;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cpX = (p0.x + p1.x) / 2;
    d += ` C ${cpX.toFixed(1)} ${p0.y.toFixed(1)}, ${cpX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function BarChart6Months({
  data,
  onSelectMonth,
}: BarChart6MonthsProps) {
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);

  const maxValor = Math.max(...data.map((d) => d.valorBruto), 1);

  const selectedIndex = useMemo(() => {
    const idx = data.findIndex((d) => d.isSelecionado);
    return idx >= 0 ? idx : Math.max(0, data.length - 1);
  }, [data]);

  function handleScroll() {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    setActiveSlide(idx >= 1 ? 1 : 0);
  }

  function scrollToSlide(idx: 0 | 1) {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollTo({
      left: idx * el.clientWidth,
      behavior: "smooth",
    });
    setActiveSlide(idx);
  }

  // Coordenadas SVG para o Slide 2 (Linha Fina e Elegante)
  const svgW = 320;
  const svgH = 124;
  const padX = 24;
  const padTop = 34;
  const padBottom = 12;
  const plotH = svgH - padTop - padBottom;

  const linePoints = useMemo(() => {
    const count = Math.max(1, data.length);
    const stepX = count > 1 ? (svgW - padX * 2) / (count - 1) : 0;
    return data.map((item, idx) => {
      const x = padX + idx * stepX;
      const ratio = item.valorBruto / maxValor;
      const y = padTop + plotH * (1 - ratio);
      return { x, y, item };
    });
  }, [data, maxValor, plotH]);

  const smoothLineD = useMemo(() => buildSmoothPath(linePoints), [linePoints]);

  const areaFillD = useMemo(() => {
    if (linePoints.length === 0) return "";
    const first = linePoints[0];
    const last = linePoints[linePoints.length - 1];
    const bottomY = svgH - padBottom;
    return `${smoothLineD} L ${last.x.toFixed(1)} ${bottomY} L ${first.x.toFixed(1)} ${bottomY} Z`;
  }, [linePoints, smoothLineD]);

  const selectedPoint = linePoints[selectedIndex] ?? null;

  return (
    <div className="rounded-3xl bg-white p-5 shadow-card border border-slate-200/60 space-y-3.5">
      {/* Cabeçalho com alternador compacto Barras | Linha */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-forest">
            Evolução (6 meses)
          </h2>
          <p className="text-[11px] text-ink-muted">
            Toque em um mês para filtrar
          </p>
        </div>

        <div className="inline-flex items-center rounded-full bg-canvas p-0.5">
          <button
            type="button"
            onClick={() => scrollToSlide(0)}
            className={[
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
              activeSlide === 0
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-forest",
            ].join(" ")}
          >
            <BarChart3 className="h-3 w-3" />
            Barras
          </button>
          <button
            type="button"
            onClick={() => scrollToSlide(1)}
            className={[
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
              activeSlide === 1
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-forest",
            ].join(" ")}
          >
            <TrendingUp className="h-3 w-3" />
            Linha
          </button>
        </div>
      </div>

      {/* Carrossel horizontal deslizante: Barras Finas | Linha Fina SVG */}
      <div
        ref={carouselRef}
        onScroll={handleScroll}
        className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* SLIDE 1 — Barras Finas e Elegantes (w-2.5 / 10px, max 110px, sem borda tracejada) */}
        <div className="min-w-full snap-center space-y-3">
          <div className="grid grid-cols-6 items-end gap-2 pt-2">
            {data.map((item) => {
              const totalPx =
                item.valorBruto > 0
                  ? Math.max(14, Math.round((item.valorBruto / maxValor) * 110))
                  : 0;

              const pagoRatio =
                item.valorBruto > 0 ? item.valorRecebido / item.valorBruto : 0;
              const aVencerRatio =
                item.valorBruto > 0 ? item.valorAReceber / item.valorBruto : 0;
              const atrasoRatio =
                item.valorBruto > 0 ? item.valorEmAtraso / item.valorBruto : 0;

              const pagoPx = Math.round(totalPx * pagoRatio);
              const aVencerPx = Math.round(totalPx * aVencerRatio);
              const atrasoPx = Math.round(totalPx * atrasoRatio);

              return (
                <button
                  key={item.competenciaMes}
                  type="button"
                  onClick={() => onSelectMonth?.(item.competenciaMes)}
                  className="group flex flex-col items-center justify-end gap-1.5 focus:outline-none"
                >
                  {/* Valor discreto acima da barra */}
                  <span
                    className={[
                      "text-[10px] tabular-nums leading-none whitespace-nowrap transition-colors",
                      item.isSelecionado
                        ? "font-bold text-forest"
                        : "font-medium text-slate-500 group-hover:text-forest",
                    ].join(" ")}
                  >
                    {formatCompactTopValue(item.valorBruto)}
                  </span>

                  {/* Área fixa de 110px para alinhamento limpo */}
                  <div className="flex h-[110px] w-full items-end justify-center">
                    {item.valorBruto > 0 ? (
                      <div
                        style={{ height: `${totalPx}px` }}
                        className="flex w-2.5 flex-col justify-end gap-[2px] rounded-full overflow-hidden"
                      >
                        {atrasoPx > 0 && (
                          <div
                            style={{ flexGrow: Math.max(1, atrasoPx), minHeight: 4 }}
                            className="w-full rounded-full bg-[#FECACA]"
                          />
                        )}
                        {aVencerPx > 0 && (
                          <div
                            style={{ flexGrow: Math.max(1, aVencerPx), minHeight: 4 }}
                            className="w-full rounded-full bg-[#FDE68A]"
                          />
                        )}
                        {pagoPx > 0 && (
                          <div
                            style={{ flexGrow: Math.max(1, pagoPx), minHeight: 6 }}
                            className={[
                              "w-full rounded-full transition-colors",
                              item.isSelecionado
                                ? "bg-[#1C6B51]"
                                : "bg-[#1C6B51]/65 group-hover:bg-[#1C6B51]",
                            ].join(" ")}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="h-1 w-2.5 rounded-full bg-slate-200" />
                    )}
                  </div>

                  {/* Nome curto do mês */}
                  <span
                    className={[
                      "text-[11px] leading-none transition-colors",
                      item.isSelecionado
                        ? "font-bold text-forest"
                        : "font-medium text-ink-muted group-hover:text-ink-primary",
                    ].join(" ")}
                  >
                    {item.labelCurto}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-4 text-[10px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#1C6B51]" />
              Pago
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#FDE68A]" />
              A vencer
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#FECACA]" />
              Em atraso
            </span>
          </div>
        </div>

        {/* SLIDE 2 — Linha Fina e Elegante (strokeWidth 1.75, degradê 0.14->0, 1 ponto r=3/mês) */}
        <div className="min-w-full snap-center space-y-2">
          <div className="w-full">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-[134px] overflow-visible"
              role="img"
              aria-label="Gráfico de linha de evolução de faturamento nos últimos 6 meses"
            >
              <defs>
                <linearGradient id="mintLineAreaSoft" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1C6B51" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#1C6B51" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Linhas guia sutis */}
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padTop + plotH * frac;
                return (
                  <line
                    key={frac}
                    x1={padX - 6}
                    x2={svgW - padX + 6}
                    y1={y}
                    y2={y}
                    stroke="#F1F5F3"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Degradê suave abaixo da curva */}
              {areaFillD && <path d={areaFillD} fill="url(#mintLineAreaSoft)" />}

              {/* Linha curva fina (1.75px) em Esmeralda */}
              {smoothLineD && (
                <path
                  d={smoothLineD}
                  fill="none"
                  stroke="#1C6B51"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Exatamente 1 ponto circular pequeno (r=3) por mês */}
              {linePoints.map((pt, idx) => {
                const isSel = idx === selectedIndex;
                return (
                  <g
                    key={pt.item.competenciaMes}
                    className="cursor-pointer"
                    onClick={() => onSelectMonth?.(pt.item.competenciaMes)}
                  >
                    <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSel ? 4 : 3}
                      fill={isSel ? "#FFFFFF" : "#1C6B51"}
                      stroke="#1C6B51"
                      strokeWidth={isSel ? 2 : 0}
                    />
                  </g>
                );
              })}

              {/* Balão escuro compacto (#123B2D) apenas no mês selecionado */}
              {selectedPoint && (() => {
                const label = formatCurrency(selectedPoint.item.valorBruto);
                const pillW = Math.max(78, label.length * 6.5 + 18);
                const pillH = 22;
                const clampedX = Math.max(
                  pillW / 2 + 4,
                  Math.min(svgW - pillW / 2 - 4, selectedPoint.x)
                );
                const pillY = Math.max(2, selectedPoint.y - pillH - 10);

                return (
                  <g>
                    <rect
                      x={clampedX - pillW / 2}
                      y={pillY}
                      width={pillW}
                      height={pillH}
                      rx={11}
                      fill="#123B2D"
                    />
                    <text
                      x={clampedX}
                      y={pillY + 14.5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="10.5"
                      fontWeight="600"
                    >
                      {label}
                    </text>
                  </g>
                );
              })()}
            </svg>

            {/* Rótulos dos 6 meses */}
            <div className="grid grid-cols-6 gap-1.5 mt-1">
              {data.map((item) => (
                <button
                  key={item.competenciaMes}
                  type="button"
                  onClick={() => onSelectMonth?.(item.competenciaMes)}
                  className={[
                    "text-center text-[11px] leading-none py-0.5 transition-colors",
                    item.isSelecionado
                      ? "font-bold text-forest"
                      : "font-medium text-ink-muted hover:text-ink-primary",
                  ].join(" ")}
                >
                  {item.labelCurto}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bolinhas indicadoras clicáveis (• •) */}
      <div className="flex items-center justify-center gap-2 pt-0.5">
        {([0, 1] as const).map((idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => scrollToSlide(idx)}
            aria-label={
              idx === 0 ? "Ver gráfico de barras finas" : "Ver gráfico de linha fina"
            }
            className={[
              "h-2 rounded-full transition-all duration-300",
              activeSlide === idx
                ? "w-5 bg-forest"
                : "w-2 bg-slate-300 hover:bg-slate-400",
            ].join(" ")}
          />
        ))}
      </div>
    </div>
  );
}
