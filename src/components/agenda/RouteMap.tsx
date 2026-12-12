"use client";

import React, { useEffect, useRef, useState } from "react";
import { THEME_CHANGE_EVENT } from "@/lib/theme";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, MapPin, Car, CheckCircle2 } from "lucide-react";
import { AulaDetalhada } from "@/types";
import { ResultadoDeslocamento } from "@/services/routing";
import { formatEndTime, formatTime, getInitials } from "@/lib/format";
import { Badge, Card } from "@/components/ui";
import { useAlunoProfile } from "@/components/alunos/AlunoProfileProvider";

export interface TrechoRotaDia {
  deAulaId: string;
  paraAulaId: string;
  resultado: ResultadoDeslocamento;
}

interface RouteMapProps {
  aulas: AulaDetalhada[];
  trechos: TrechoRotaDia[];
  mapsUrl: string | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function RouteMap({ aulas, trechos, mapsUrl }: RouteMapProps) {
  const { openAlunoProfile } = useAlunoProfile();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [themeVersion, setThemeVersion] = useState(0);

  useEffect(() => {
    const onThemeChange = () => setThemeVersion((v) => v + 1);
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
  }, []);

  const paradasValidas = aulas.filter((a) => Boolean(a.local));

  useEffect(() => {
    if (!containerRef.current || paradasValidas.length === 0) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const first = paradasValidas[0].local!;
    const map = L.map(containerRef.current, {
      center: [first.latitude, first.longitude],
      zoom: 14,
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const boundsPoints: [number, number][] = [];
    const rootStyle = getComputedStyle(document.documentElement);
    const cssRgb = (varName: string, fallback: string) => {
      const val = rootStyle.getPropertyValue(varName).trim();
      return val ? `rgb(${val})` : fallback;
    };
    const colorForest = cssRgb("--color-forest", "#111315");
    const colorAccent = cssRgb("--color-emerald", "#20252B");
    const colorSoft = cssRgb("--color-mint", "#EEF0F4");
    const colorInkPrimary = cssRgb("--color-ink-primary", "#111315");
    const colorInkSecondary = cssRgb("--color-ink-secondary", "#5C6470");

    // Desenha as linhas de trajeto na cor do tema ativo
    for (const trecho of trechos) {
      if (trecho.resultado.mesmaAcademia) continue;
      const coords = trecho.resultado.geometria;
      if (coords && coords.length > 1) {
        L.polyline(coords, {
          color: colorAccent,
          weight: 4,
          opacity: 0.9,
          lineJoin: "round",
          lineCap: "round",
        }).addTo(map);
        coords.forEach((pt) => boundsPoints.push(pt));
      }
    }

    // Controle de micro-offset caso haja mais de uma aula no mesmo local
    const countByLocal = new Map<string, number>();

    paradasValidas.forEach((aula, idx) => {
      const local = aula.local!;
      const occ = countByLocal.get(local.id) ?? 0;
      countByLocal.set(local.id, occ + 1);

      const offsetLat = occ * 0.00014;
      const offsetLng = occ * 0.00014;
      const pos: [number, number] = [
        local.latitude + offsetLat,
        local.longitude + offsetLng,
      ];
      boundsPoints.push(pos);

      const icon = L.divIcon({
        className: "rotafit-marker-wrapper",
        html: `<div style="
          width: 30px;
          height: 30px;
          border-radius: 9999px;
          background: ${colorForest};
          color: #FFFFFF;
          border: 2.5px solid #FFFFFF;
          box-shadow: 0 4px 12px rgba(17,19,21,0.30);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-size: 13px;
          font-family: Inter, system-ui, sans-serif;
        ">${idx + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -16],
      });

      const nomeAluno = escapeHtml(aula.aluno?.nome ?? "Aluno");
      const nomeLocal = escapeHtml(local.nome);
      const horario = `${formatTime(aula.dataHoraInicio)} – ${formatEndTime(
        aula.dataHoraInicio,
        aula.duracaoMinutos
      )}`;

      const avatarHtml = aula.aluno?.fotoUrl
        ? `<img src="${escapeHtml(aula.aluno.fotoUrl)}" alt="${nomeAluno}" style="width:36px;height:36px;border-radius:9999px;object-fit:cover;flex-shrink:0;" />`
        : `<div style="width:36px;height:36px;border-radius:9999px;background:${colorSoft};color:${colorAccent};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex-shrink:0;">${escapeHtml(
            getInitials(aula.aluno?.nome ?? "AL")
          )}</div>`;

      const popupHtml = `
        <div style="display:flex;align-items:center;gap:10px;min-width:185px;font-family:Inter,system-ui,sans-serif;padding:2px 0;">
          ${avatarHtml}
          <div style="min-width:0;">
            <div style="font-size:11px;font-weight:600;color:${colorAccent};">${horario}</div>
            <div style="font-size:13px;font-weight:700;color:${colorInkPrimary};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${nomeAluno}</div>
            <div style="font-size:11px;color:${colorInkSecondary};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${nomeLocal}</div>
          </div>
        </div>
      `;

      L.marker(pos, { icon }).addTo(map).bindPopup(popupHtml);
    });

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 15);
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [45, 45],
        maxZoom: 15,
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [paradasValidas, trechos, themeVersion]);

  if (paradasValidas.length === 0) {
    return (
      <Card variant="default" padding="lg" className="text-center py-10">
        <MapPin className="mx-auto h-7 w-7 text-ink-muted" />
        <p className="mt-2 text-sm font-semibold text-ink-primary">
          Sem paradas para mapear hoje
        </p>
        <p className="mt-1 text-xs text-ink-secondary">
          Quando houver aulas ativas neste dia, o trajeto aparecerá aqui no
          mapa.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Container do mapa Leaflet */}
      <Card variant="default" padding="none" className="overflow-hidden">
        <div
          ref={containerRef}
          className="rotafit-map h-72 w-full z-0"
          aria-label="Mapa visual da rota do dia"
        />
      </Card>

      {/* Resumo sequencial das paradas */}
      <Card variant="default" padding="md" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Sequência do dia
          </h3>
          <span className="text-xs font-semibold text-ink-secondary tabular-nums">
            {paradasValidas.length}{" "}
            {paradasValidas.length === 1 ? "parada" : "paradas"}
          </span>
        </div>

        <div className="space-y-2">
          {paradasValidas.map((aula, idx) => {
            const trechoAnterior =
              idx > 0
                ? trechos.find((t) => t.paraAulaId === aula.id)
                : undefined;

            return (
              <React.Fragment key={aula.id}>
                {trechoAnterior && (
                  <div className="flex items-center gap-2 pl-3 py-0.5">
                    <span className="h-4 w-px bg-mint-border" />
                    {trechoAnterior.resultado.mesmaAcademia ? (
                      <Badge
                        variant="positive"
                        icon={<CheckCircle2 className="h-3 w-3" />}
                      >
                        Mesma academia • 0 min
                      </Badge>
                    ) : (
                      <Badge
                        variant="warning"
                        icon={<Car className="h-3 w-3" />}
                      >
                        ~{trechoAnterior.resultado.tempoMinutos} min de carro •{" "}
                        {trechoAnterior.resultado.distanciaKm
                          .toFixed(1)
                          .replace(".", ",")}{" "}
                        km
                      </Badge>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openAlunoProfile(aula.alunoId)}
                  className="flex w-full items-center gap-3 rounded-xl bg-canvas px-3 py-2.5 text-left cursor-pointer transition-colors hover:bg-mint-soft/70 active:scale-[0.99]"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-bold text-white tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink-primary">
                      {aula.aluno?.nome ?? "Aluno"}
                    </p>
                    <p className="truncate text-[11px] text-ink-secondary">
                      {aula.local?.nome}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-emerald-brand">
                    {formatTime(aula.dataHoraInicio)}
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-brand px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-hover"
          >
            <Navigation className="h-4 w-4" />
            Iniciar rota no Google Maps
          </a>
        )}
      </Card>
    </div>
  );
}
