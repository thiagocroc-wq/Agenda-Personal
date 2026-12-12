"use client";
import { ONLINE_LOCAL_ID, ONLINE_LOCAL_LABEL, buildOnlineLocal, isAulaOnline } from "@/lib/online-mode";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  MapPin,
  CheckCircle2,
  CalendarOff,
  RefreshCw,
  AlertCircle,
  XCircle,
  Plus,
  Clock,
  Trash2,
  Navigation,
  List,
  Map as MapIcon,
  CalendarDays,
  AlertTriangle,
  X,
  MessageCircle,
  Bell,
} from "lucide-react";
import {
  Aluno,
  Aula,
  AulaDetalhada,
  BlocoRotina,
  BloqueioHorario,
  ConfiguracoesPersonal,
  Local,
  StatusAula,
} from "@/types";
import {
  alternarAlunoConfirmou,
  DB_UPDATED_EVENT,
  deleteAula,
  deleteBloqueio,
  getAlunos,
  getAulas,
  getBloqueios,
  getConfiguracoes,
  getLocais,
  registrarCheckin,
} from "@/services/database";
import {
  addDays,
  dateKeyToDate,
  formatEndTime,
  formatHeroDatePtBR,
  formatShortDate,
  formatTime,
  getDiaSemanaKey,
  getInitials,
  getJornadaDoDia,
  getWeekDays,
  hhmmToMinutes,
  isoToDateKey,
  toDateKey,
} from "@/lib/format";
import { Card, Button, Modal } from "@/components/ui";
import { MeuPersonalDrawer } from "@/components/layout/MeuPersonalDrawer";
import { useInAppNotifications } from "@/components/InAppNotificationBanner";
import { DaySelector } from "./DaySelector";
import { LessonCard } from "./LessonCard";
import { BlockCard } from "./BlockCard";
import { RoutineBlockCard } from "./RoutineBlockCard";
import { AgendarModal } from "./AgendarModal";
import { TransitIndicator } from "./TransitIndicator";
import { ConfirmacaoAulaModal } from "./ConfirmacaoAulaModal";
import { AvisoAtrasoModal, AlertaAtrasoInfo } from "./AvisoAtrasoModal";
import { HorariosDisponiveisModal } from "./HorariosDisponiveisModal";
import { MonthCalendarView } from "./MonthCalendarView";
import { SugestoesReposicaoModal } from "./SugestoesReposicaoModal";
import { AlunoFormModal } from "@/components/alunos/AlunoFormModal";
import type { TrechoRotaDia } from "./RouteMap";
import {
  buildGoogleMapsRouteUrl,
  calcularDeslocamento,
  calcularDeslocamentoHibrido,
  calcularRotaDeCoordenadas,
  FonteDeslocamento,
  isHorarioDePico,
} from "@/services/routing";

const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false,
  loading: () => (
    <div className="h-72 w-full rounded-2xl bg-surface/70 animate-pulse shadow-card" />
  ),
});

const CHECKIN_OPTIONS: {
  status: StatusAula;
  label: string;
  description: string;
  icon: React.ReactNode;
  iconBg: string;
}[] = [
  {
    status: "realizada",
    label: "Realizada",
    description: "Confirma presença e registra a aula como concluída",
    icon: <CheckCircle2 className="h-4 w-4" />,
    iconBg: "bg-emerald-50 text-emerald-600",
  },
  {
    status: "falta_repor",
    label: "Cancelar com direito a reposição",
    description: "Soma +1 crédito e abre sugestões de reposição",
    icon: <RefreshCw className="h-4 w-4" />,
    iconBg: "bg-amber-50 text-amber-600",
  },
  {
    status: "falta_cobrada",
    label: "Falta do aluno (conta como dada)",
    description: "Falta cobrada normalmente — não gera crédito",
    icon: <AlertCircle className="h-4 w-4" />,
    iconBg: "bg-rose-50 text-rose-600",
  },
  {
    status: "cancelada_personal",
    label: "Cancelada pelo personal",
    description: "Soma +1 crédito e abre sugestões de reposição",
    icon: <XCircle className="h-4 w-4" />,
    iconBg: "bg-slate-100 text-slate-600",
  },
];

type TimelineItem =
  | { kind: "aula"; startMs: number; aula: AulaDetalhada }
  | { kind: "bloqueio"; startMs: number; bloqueio: BloqueioHorario }
  | { kind: "rotina"; startMs: number; bloco: BlocoRotina };

export function AgendaView() {
  const { unreadCount, openDrawer: openAvisosDrawer } = useInAppNotifications();
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => {
    const today = new Date();
    return toDateKey(today);
  });

  const [aulas, setAulas] = useState<Aula[]>([]);
  const [bloqueios, setBloqueios] = useState<BloqueioHorario[]>([]);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [config, setConfig] = useState<ConfiguracoesPersonal | null>(null);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<"lista" | "mapa" | "mes">("lista");
  const [selectedAula, setSelectedAula] = useState<AulaDetalhada | null>(null);
  const [confirmacaoAula, setConfirmacaoAula] = useState<AulaDetalhada | null>(
    null
  );
  const [agendarOpen, setAgendarOpen] = useState(false);
  const [editingAula, setEditingAula] = useState<Aula | null>(null);
  const [agendarPreset, setAgendarPreset] = useState<{
    dateKey: string;
    time?: string;
    duracaoMinutos?: number;
    localId?: string;
    alunoId?: string;
  } | null>(null);
  const [horariosLivresOpen, setHorariosLivresOpen] = useState(false);
  const [novoAlunoOpen, setNovoAlunoOpen] = useState(false);
  const [novoAlunoPreset, setNovoAlunoPreset] = useState<{
    dateKey: string;
    time: string;
    duracaoMinutos: number;
    localId?: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reposicaoTarget, setReposicaoTarget] = useState<{
    aluno: Aluno;
    localId?: string;
    duracaoMinutos?: number;
    dataHoraOriginal?: string;
  } | null>(null);

  const [trechosHibridos, setTrechosHibridos] = useState<TrechoRotaDia[]>([]);
  const [fonteRota, setFonteRota] = useState<FonteDeslocamento>("haversine");

  // Radar de Atraso Inteligente
  const [checkingRadar, setCheckingRadar] = useState(false);
  const [alertaAtraso, setAlertaAtraso] = useState<AlertaAtrasoInfo | null>(
    null
  );
  const [avisoAtrasoOpen, setAvisoAtrasoOpen] = useState(false);
  const [radarFeedback, setRadarFeedback] = useState<string | null>(null);
  const [ignoredCheckinIds, setIgnoredCheckinIds] = useState<string[]>([]);

  const weekDays = useMemo(
    () => {
      const centerDay = dateKeyToDate(selectedDateKey);
      return Array.from({ length: 21 }, (_, index) =>
        addDays(centerDay, index - 10)
      );
    },
    [selectedDateKey]
  );

  const loadData = useCallback(async () => {
    const [aulasData, bloqueiosData, alunosData, locaisData, configData] =
      await Promise.all([
        getAulas(),
        getBloqueios(),
        getAlunos(),
        getLocais(),
        getConfiguracoes(),
      ]);
    setAulas(aulasData);
    setBloqueios(bloqueiosData);
    setAlunos(alunosData);
    setLocais(locaisData);
    setConfig(configData);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener(DB_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(DB_UPDATED_EVENT, handleUpdate);
  }, [loadData]);

  const alunosMap = useMemo(
    () => new Map(alunos.map((a) => [a.id, a])),
    [alunos]
  );
  const locaisMap = useMemo(
    () => new Map(locais.map((l) => [l.id, l])),
    [locais]
  );

  const lessonCountByDay = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const aula of aulas) {
      const key = isoToDateKey(aula.dataHoraInicio);
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [aulas]);

  const todasAulasDetalhadas: AulaDetalhada[] = useMemo(() => {
    return aulas.map((aula) => {
      const aluno = alunosMap.get(aula.alunoId);
      const local =
        locaisMap.get(aula.localId) ??
        (aluno?.localPadraoId ? locaisMap.get(aluno.localPadraoId) : undefined);
      return {
        ...aula,
        aluno,
        local,
      };
    });
  }, [aulas, alunosMap, locaisMap]);

  const aulasDoDia: AulaDetalhada[] = useMemo(() => {
    return todasAulasDetalhadas.filter(
      (aula) => isoToDateKey(aula.dataHoraInicio) === selectedDateKey
    );
  }, [todasAulasDetalhadas, selectedDateKey]);

  // Aulas dos últimos 2 dias (incluindo hoje) cujo término já passou e ainda estão 'agendada'
  const aulasCheckinPendente: AulaDetalhada[] = useMemo(() => {
    const agoraMs = Date.now();
    const limiteInicio = new Date();
    limiteInicio.setDate(limiteInicio.getDate() - 2);
    limiteInicio.setHours(0, 0, 0, 0);
    const limiteMs = limiteInicio.getTime();

    return todasAulasDetalhadas
      .filter((a) => {
        if (a.status !== "agendada") return false;
        if (ignoredCheckinIds.includes(a.id)) return false;
        const startMs = new Date(a.dataHoraInicio).getTime();
        const endMs = startMs + a.duracaoMinutos * 60_000;
        return startMs >= limiteMs && endMs < agoraMs;
      })
      .sort(
        (a, b) =>
          new Date(a.dataHoraInicio).getTime() -
          new Date(b.dataHoraInicio).getTime()
      );
  }, [todasAulasDetalhadas, ignoredCheckinIds]);

  const bloqueiosDoDia = useMemo(() => {
    return bloqueios.filter(
      (b) => isoToDateKey(b.dataHoraInicio) === selectedDateKey
    );
  }, [bloqueios, selectedDateKey]);

  const selectedDateObj = useMemo(
    () => dateKeyToDate(selectedDateKey),
    [selectedDateKey]
  );

  const rotinasDoDia = useMemo(() => {
    if (!config?.blocosRotina) return [];
    const diaKey = getDiaSemanaKey(selectedDateObj);
    return config.blocosRotina.filter(
      (b) => b.ativo && b.diasSemana.includes(diaKey)
    );
  }, [config, selectedDateObj]);

  const timelineItems: TimelineItem[] = useMemo(() => {
    const baseDayStart = new Date(selectedDateObj);
    baseDayStart.setHours(0, 0, 0, 0);

    const items: TimelineItem[] = [
      ...aulasDoDia.map((aula) => ({
        kind: "aula" as const,
        startMs: new Date(aula.dataHoraInicio).getTime(),
        aula,
      })),
      ...bloqueiosDoDia.map((bloqueio) => ({
        kind: "bloqueio" as const,
        startMs: new Date(bloqueio.dataHoraInicio).getTime(),
        bloqueio,
      })),
      ...rotinasDoDia.map((bloco) => ({
        kind: "rotina" as const,
        startMs: baseDayStart.getTime() + hhmmToMinutes(bloco.horaInicio) * 60_000,
        bloco,
      })),
    ];
    return items.sort((a, b) => a.startMs - b.startMs);
  }, [aulasDoDia, bloqueiosDoDia, rotinasDoDia, selectedDateObj]);

  const aulasAtivasDoDia = useMemo(
    () =>
      aulasDoDia.filter(
        (a) => a.status === "agendada" || a.status === "realizada"
      ),
    [aulasDoDia]
  );

  // Calcula trechos híbridos (Google Live -> OSRM -> Haversine) para o dia selecionado
  useEffect(() => {
    let cancelled = false;

    async function resolveRoutes() {
      if (aulasAtivasDoDia.length < 2) {
        setTrechosHibridos([]);
        setFonteRota(
          config?.googleMapsApiKey?.trim() ? "google_live" : "haversine"
        );
        return;
      }

      const promises: Promise<TrechoRotaDia | null>[] = [];
      for (let i = 1; i < aulasAtivasDoDia.length; i++) {
        const prev = aulasAtivasDoDia[i - 1];
        const curr = aulasAtivasDoDia[i];
        if (prev.local && curr.local) {
          promises.push(
            calcularDeslocamentoHibrido(prev.local, curr.local, config).then(
              (resultado) => ({
                deAulaId: prev.id,
                paraAulaId: curr.id,
                resultado,
              })
            )
          );
        }
      }

      const resolved = (await Promise.all(promises)).filter(
        (t): t is TrechoRotaDia => Boolean(t)
      );

      if (!cancelled) {
        setTrechosHibridos(resolved);
        const hasGoogle = resolved.some(
          (t) => t.resultado.fonte === "google_live"
        );
        const hasOsrm = resolved.some((t) => t.resultado.fonte === "osrm");
        setFonteRota(
          hasGoogle ? "google_live" : hasOsrm ? "osrm" : "haversine"
        );
      }
    }

    resolveRoutes();
    return () => {
      cancelled = true;
    };
  }, [aulasAtivasDoDia, config]);

  const trechoByParaAulaId = useMemo(
    () => new Map(trechosHibridos.map((t) => [t.paraAulaId, t.resultado])),
    [trechosHibridos]
  );

  const resumoDia = useMemo(() => {
    const ativas = aulasAtivasDoDia;
    const realizadas = ativas.filter((a) => a.status === "realizada").length;
    const total = ativas.length;
    const progresso = total > 0 ? Math.round((realizadas / total) * 100) : 0;

    let transitoMin = 0;
    for (let i = 1; i < ativas.length; i++) {
      const anterior = ativas[i - 1].local;
      const atual = ativas[i].local;
      if (anterior && atual) {
        const hibrido = trechoByParaAulaId.get(ativas[i].id);
        const res =
          hibrido ?? calcularDeslocamento(anterior, atual, config ?? undefined);
        transitoMin += res.tempoMinutos;
      }
    }

    const locaisOrdenados = ativas
      .map((a) => a.local)
      .filter((l): l is Local => Boolean(l));
    const mapsUrl = buildGoogleMapsRouteUrl(locaisOrdenados);

    const horasAulaDia =
      Math.round(
        (ativas.reduce((acc, a) => acc + a.duracaoMinutos, 0) / 60) * 10
      ) / 10;
    const jornadaDia = getJornadaDoDia(config, getDiaSemanaKey(selectedDateObj));
    const metaHorasDiarias = jornadaDia.metaHoras;
    const acimaDaMeta = horasAulaDia > metaHorasDiarias;

    return {
      total,
      realizadas,
      progresso,
      transitoMin,
      mapsUrl,
      horasAulaDia,
      metaHorasDiarias,
      acimaDaMeta,
    };
  }, [aulasAtivasDoDia, trechoByParaAulaId, config, selectedDateObj]);

  function handlePrevWeek() {
    setSelectedDateKey(
      toDateKey(addDays(dateKeyToDate(selectedDateKey), -7))
    );
  }

  function handleNextWeek() {
    setSelectedDateKey(
      toDateKey(addDays(dateKeyToDate(selectedDateKey), 7))
    );
  }

  function handleGoToday() {
    setSelectedDateKey(toDateKey(new Date()));
  }

  function showRadarFeedback(msg: string) {
    setRadarFeedback(msg);
    setTimeout(() => setRadarFeedback(null), 4000);
  }

  function getCurrentGpsPosition(): Promise<{ lat: number; lng: number } | null> {
    return new Promise((resolve) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 4500, maximumAge: 60_000 }
      );
    });
  }

  async function executarRadarAtraso(options?: {
    origemFallback?: Local;
    excluirAulaId?: string;
    silenciosoSeNoHorario?: boolean;
  }) {
    setCheckingRadar(true);
    try {
      const candidatas = aulasDoDia.filter(
        (a) =>
          a.status === "agendada" &&
          a.id !== options?.excluirAulaId &&
          Boolean(a.local)
      );

      const agoraMs = Date.now();
      // Prioriza a próxima aula agendada do dia (ainda por vir ou recém-iniciada)
      const proximaAula =
        candidatas.find(
          (a) => new Date(a.dataHoraInicio).getTime() >= agoraMs - 30 * 60_000
        ) ?? candidatas[0];

      if (!proximaAula || !proximaAula.local) {
        if (!options?.silenciosoSeNoHorario) {
          showRadarFeedback("Nenhuma próxima aula agendada para checar hoje.");
        }
        return;
      }

      const gps = await getCurrentGpsPosition();
      const latOrigem = gps?.lat ?? options?.origemFallback?.latitude;
      const lngOrigem = gps?.lng ?? options?.origemFallback?.longitude;

      let tempoDeslocamentoMin = 0;
      if (latOrigem !== undefined && lngOrigem !== undefined) {
        const res = await calcularRotaDeCoordenadas(
          latOrigem,
          lngOrigem,
          proximaAula.local,
          config
        );
        tempoDeslocamentoMin = res.tempoMinutos;
      } else {
        if (!options?.silenciosoSeNoHorario) {
          showRadarFeedback(
            "GPS indisponível no momento. Use 'Simular atraso' para testar o alerta."
          );
        }
        return;
      }

      const chegadaPrevista = new Date(
        Date.now() + tempoDeslocamentoMin * 60_000
      );
      const inicioAula = new Date(proximaAula.dataHoraInicio);
      const atrasoMin = Math.round(
        (chegadaPrevista.getTime() - inicioAula.getTime()) / 60_000
      );

      if (atrasoMin >= 1) {
        setAlertaAtraso({
          aula: proximaAula,
          atrasoMinutos: atrasoMin,
          horaPrevistaStr: formatTime(chegadaPrevista.toISOString()),
          horaAulaStr: formatTime(proximaAula.dataHoraInicio),
          simulado: false,
        });
      } else if (!options?.silenciosoSeNoHorario) {
        setAlertaAtraso(null);
        showRadarFeedback(
          `Trânsito tranquilo! Chegada prevista às ${formatTime(
            chegadaPrevista.toISOString()
          )} na ${proximaAula.local.nome} (aula às ${formatTime(
            proximaAula.dataHoraInicio
          )}).`
        );
      }
    } finally {
      setCheckingRadar(false);
    }
  }

  function handleSimularAtraso() {
    const proxima =
      aulasDoDia.find((a) => a.status === "agendada" && Boolean(a.local)) ??
      aulasAtivasDoDia.find((a) => Boolean(a.local)) ??
      aulasDoDia[0];

    if (!proxima) {
      showRadarFeedback("Nenhuma aula neste dia para simular atraso.");
      return;
    }

    const atrasoSimulado = 12;
    const inicio = new Date(proxima.dataHoraInicio);
    const prevista = new Date(inicio.getTime() + atrasoSimulado * 60_000);

    setAlertaAtraso({
      aula: proxima,
      atrasoMinutos: atrasoSimulado,
      horaPrevistaStr: formatTime(prevista.toISOString()),
      horaAulaStr: formatTime(proxima.dataHoraInicio),
      simulado: true,
    });
  }

  async function handleQuickCheckin(aula: AulaDetalhada) {
    await registrarCheckin(aula.id, "realizada");
    showRadarFeedback("Check-in realizado!");
    void executarRadarAtraso({
      origemFallback: aula.local,
      excluirAulaId: aula.id,
      silenciosoSeNoHorario: true,
    });
  }

  async function handleCheckin(status: StatusAula) {
    if (!selectedAula) return;
    const aulaConcluida = selectedAula;
    await registrarCheckin(aulaConcluida.id, status);
    setSelectedAula(null);

    if (status === "realizada") {
      void executarRadarAtraso({
        origemFallback: aulaConcluida.local,
        excluirAulaId: aulaConcluida.id,
        silenciosoSeNoHorario: true,
      });
    } else if (
      (status === "falta_repor" || status === "cancelada_personal") &&
      aulaConcluida.aluno
    ) {
      setReposicaoTarget({
        aluno: aulaConcluida.aluno,
        localId: aulaConcluida.localId || aulaConcluida.aluno.localPadraoId,
        duracaoMinutos: aulaConcluida.duracaoMinutos,
        dataHoraOriginal: aulaConcluida.dataHoraInicio,
      });
    }
  }

  async function handleDeleteAula() {
    if (!selectedAula) return;
    await deleteAula(selectedAula.id);
    setSelectedAula(null);
  }

  async function handleDeleteBloqueio(id: string) {
    await deleteBloqueio(id);
  }

  async function handleToggleConfirmou(aula: AulaDetalhada) {
    await alternarAlunoConfirmou(aula.id, !aula.alunoConfirmou);
  }

  const isLiveTraffic =
    fonteRota === "google_live" || Boolean(config?.googleMapsApiKey?.trim());
  const emHorarioDePico = !isLiveTraffic && isHorarioDePico();
  const tagTransitoAtual = isLiveTraffic
    ? "Trânsito ao vivo"
    : emHorarioDePico
      ? "Trânsito estimado (horário de pico)"
      : "Trânsito normal (OSRM)";

  return (
    <div className="px-5 pt-6 space-y-5">
      {/* Topo em duas pontas: Perfil + Sino (esquerda) + Horários livres (direita) */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Abrir Eu! Personal e Rotina"
            className="group flex items-center gap-3 min-w-0 text-left rounded-2xl -m-1 p-1 transition-colors hover:bg-surface/60"
          >
            {config?.fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={config.fotoUrl}
                alt={config.nomePersonal}
                className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-emerald-brand/45 shadow-sm"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-bold text-mint-soft ring-2 ring-emerald-brand/40 shadow-sm">
                {getInitials(config?.nomePersonal ?? "TP")}
              </span>
            )}

            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-ink-primary group-hover:text-emerald-brand transition-colors leading-tight">
                Olá, {config?.nomePersonal.split(" ")[0] ?? "Personal"}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-ink-secondary">
                Meu perfil e rotina
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={openAvisosDrawer}
            aria-label="Abrir Avisos de Hoje"
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-ink-secondary shadow-card hover:text-forest transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-brand px-1 text-[10px] font-bold tabular-nums text-white shadow-sm">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setHorariosLivresOpen(true)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-mint-soft border border-mint-border px-3 text-xs font-semibold text-emerald-brand hover:bg-mint-soft/80 transition-colors shadow-sm"
        >
          <Clock className="h-3.5 w-3.5" />
          Horários livres
        </button>
      </header>

      {/* Notificação de Check-in Esquecido (aulas passadas ainda 'agendada') */}
      {aulasCheckinPendente.length > 0 && (() => {
        const aulaPend = aulasCheckinPendente[0];
        const totalPend = aulasCheckinPendente.length;
        const dataAulaKey = isoToDateKey(aulaPend.dataHoraInicio);
        const diaLabel =
          dataAulaKey === toDateKey(new Date())
            ? "hoje"
            : formatShortDate(aulaPend.dataHoraInicio);
        return (
          <div className="rounded-2xl border border-amber-brand/40 bg-sand-warm p-4 shadow-card animate-slide-up space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-amber-brand shadow-sm">
                  <Clock className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-ink-primary">
                      Check-in pendente
                    </h3>
                    {totalPend > 1 && (
                      <span className="rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-bold tabular-nums text-amber-dark">
                        1 de {totalPend} aulas pendentes
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-amber-dark leading-relaxed">
                    A aula de{" "}
                    <strong>{aulaPend.aluno?.nome ?? "Aluno"}</strong> (
                    {diaLabel} às {formatTime(aulaPend.dataHoraInicio)}) já
                    passou. Deseja marcar o check-in?
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleQuickCheckin(aulaPend)}
                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                className="flex-1 bg-emerald-brand hover:bg-emerald-hover"
              >
                Sim, marcar realizada
              </Button>

              <button
                type="button"
                onClick={() => setSelectedAula(aulaPend)}
                className="px-2 py-1.5 text-xs font-semibold text-forest hover:underline"
              >
                Cancelar / Reagendar
              </button>

              <button
                type="button"
                onClick={() =>
                  setIgnoredCheckinIds((prev) => [...prev, aulaPend.id])
                }
                className="px-1.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
              >
                Ignorar
              </button>
            </div>
          </div>
        );
      })()}

      {/* Alerta do Radar de Atraso */}
      {alertaAtraso && (
        <div className="app-delay-alert-card rounded-2xl p-4 animate-slide-up space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-3 min-w-0">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-700 ring-1 ring-amber-500/20">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                    Radar de trânsito
                  </span>
                  {alertaAtraso.simulado && (
                    <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-ink-secondary ring-1 ring-black/5">
                      Simulação
                    </span>
                  )}
                </div>
                <h3 className="mt-0.5 text-sm font-bold text-ink-primary tabular-nums">
                  Atraso estimado de ~{alertaAtraso.atrasoMinutos} min
                </h3>
                <p className="mt-0.5 text-xs text-ink-secondary leading-relaxed tabular-nums">
                  Chegada prevista às{" "}
                  <strong className="font-semibold text-ink-primary">
                    {alertaAtraso.horaPrevistaStr}
                  </strong>{" "}
                  em{" "}
                  <strong className="font-semibold text-ink-primary">
                    {alertaAtraso.aula.local?.nome ?? "local da aula"}
                  </strong>{" "}
                  (início às {alertaAtraso.horaAulaStr}).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAlertaAtraso(null)}
              aria-label="Dispensar alerta de atraso"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/80 text-ink-muted hover:bg-white hover:text-ink-primary ring-1 ring-black/5 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            fullWidth
            onClick={() => setAvisoAtrasoOpen(true)}
            leftIcon={<MessageCircle className="h-3.5 w-3.5" />}
            className="bg-emerald-brand hover:bg-emerald-hover rounded-xl shadow-sm"
          >
            Avisar {alertaAtraso.aula.aluno?.nome.split(" ")[0] ?? "aluno"} sobre o atraso
          </Button>
        </div>
      )}

      {radarFeedback && (
        <div className="rounded-2xl bg-mint-soft border border-mint-border px-4 py-3 text-xs font-medium text-forest animate-slide-up">
          {radarFeedback}
        </div>
      )}

      {/* Hero Card — Resumo do Dia */}
      <Card variant="hero" padding="lg" className="rounded-3xl app-agenda-hero-default">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/75">
                Resumo do dia
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/85">
                <span
                  className={[
                    "h-1.5 w-1.5 rounded-full",
                    isLiveTraffic
                      ? "bg-mint-soft animate-pulse"
                      : emHorarioDePico
                        ? "bg-amber-brand"
                        : "bg-mint-soft",
                  ].join(" ")}
                />
                {tagTransitoAtual}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-white">
              {formatHeroDatePtBR(selectedDateObj)}
            </h2>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white tabular-nums">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {resumoDia.realizadas}/{resumoDia.total} feitas
          </span>
        </div>

        {/* Linha de trânsito + chip compacto Checar trânsito */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-white/85 tabular-nums">
            {resumoDia.total} {resumoDia.total === 1 ? "aula" : "aulas"} •{" "}
            {resumoDia.transitoMin} min trânsito
          </p>

          <button
            type="button"
            disabled={checkingRadar}
            onClick={() => void executarRadarAtraso()}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-2.5 text-xs font-medium text-white transition-colors disabled:opacity-60"
          >
            <Navigation
              className={[
                "h-3 w-3",
                checkingRadar ? "animate-spin" : "",
              ].join(" ")}
            />
            {checkingRadar ? "Checando..." : "Checar trânsito"}
          </button>
        </div>

        <div className="mt-3.5 flex items-center justify-between text-xs text-white/80">
          <span>Progresso das aulas</span>
          <span className="font-semibold tabular-nums">
            {resumoDia.progresso}% concluído
          </span>
        </div>

        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-mint-soft transition-all duration-300"
            style={{ width: `${resumoDia.progresso}%` }}
          />
        </div>

        {/* Rodapé interno: carga horária vs. meta do dia + link discreto Simular atraso */}
        <div
          className={[
            "mt-3.5 flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs font-medium",
            resumoDia.acimaDaMeta
              ? "bg-sand-warm text-amber-dark"
              : "bg-white/10 text-white/85",
          ].join(" ")}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            {resumoDia.acimaDaMeta ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-brand" />
            ) : (
              <Clock className="h-3.5 w-3.5 shrink-0 text-mint-soft" />
            )}
            <span className="truncate tabular-nums">
              {Number.isInteger(resumoDia.horasAulaDia)
                ? `${resumoDia.horasAulaDia}h`
                : `${resumoDia.horasAulaDia.toFixed(1).replace(".", ",")}h`}{" "}
              de {resumoDia.metaHorasDiarias}h meta
            </span>
          </span>

          <button
            type="button"
            onClick={handleSimularAtraso}
            className={[
              "shrink-0 text-[11px] opacity-75 hover:opacity-100 underline-offset-2 hover:underline transition-opacity",
              resumoDia.acimaDaMeta ? "text-amber-dark" : "text-white",
            ].join(" ")}
          >
            Simular atraso
          </button>
        </div>
      </Card>

      {/* Alternador Dia | Mapa | Mês + Botão + Agendar */}
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-2xl bg-surface p-1 shadow-card">
          <button
            type="button"
            onClick={() => setViewMode("lista")}
            className={[
              "flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors",
              viewMode === "lista"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            <List className="h-3.5 w-3.5" />
            Dia
          </button>

          <button
            type="button"
            onClick={() => setViewMode("mapa")}
            className={[
              "flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors",
              viewMode === "mapa"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Mapa
          </button>

          <button
            type="button"
            onClick={() => setViewMode("mes")}
            className={[
              "flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors",
              viewMode === "mes"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Mês
          </button>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => setAgendarOpen(true)}
          leftIcon={<Plus className="h-4 w-4" />}
          className="bg-emerald-brand hover:bg-emerald-hover rounded-2xl h-10 px-3 shrink-0"
        >
          Agendar
        </Button>
      </div>

      {/* Seletor deslizante da semana — exibido nas visões Dia e Mapa */}
      {viewMode !== "mes" && (
        <section aria-label="Seletor semanal">
          <DaySelector
            days={weekDays}
            selectedDateKey={selectedDateKey}
            lessonCountByDay={lessonCountByDay}
            sundayActive={getJornadaDoDia(config, "dom").ativo}
            onSelect={(key) => setSelectedDateKey(key)}
            onPrevWeek={handlePrevWeek}
            onNextWeek={handleNextWeek}
            onGoToday={handleGoToday}
          />
        </section>
      )}

      {/* Resumo do dia com anel de progresso — exclusivo Tema Premium (Opção 3) */}
      {viewMode !== "mes" && (() => {
        const aulasDoDiaOrdenadas = [...aulasDoDia].sort(
          (a, b) =>
            new Date(a.dataHoraInicio).getTime() -
            new Date(b.dataHoraInicio).getTime()
        );
        const totalAulas = aulasDoDiaOrdenadas.length;
        const concluidasAulas = aulasDoDiaOrdenadas.filter(
          (a) => a.status === "realizada"
        ).length;
        const onlineCount = aulasDoDiaOrdenadas.filter((a) =>
          isAulaOnline({ localId: a.localId, local: a.local })
        ).length;
        const pct =
          totalAulas > 0 ? Math.round((concluidasAulas / totalAulas) * 100) : 0;
        const radius = 24;
        const circumference = 2 * Math.PI * radius;
        const dashOffset = circumference - (pct / 100) * circumference;

        const agoraMs = Date.now();
        const proximaAulaDia =
          aulasDoDiaOrdenadas.find(
            (a) =>
              a.status === "agendada" &&
              new Date(a.dataHoraInicio).getTime() + a.duracaoMinutos * 60_000 >=
                agoraMs
          ) ??
          aulasDoDiaOrdenadas.find((a) => a.status === "agendada") ??
          null;

        const proximaOnline = proximaAulaDia
          ? isAulaOnline({
              localId: proximaAulaDia.localId,
              local: proximaAulaDia.local,
            })
          : false;

        return (
          <div className="app-agenda-premium-summary">
            <div className="app-premium-summary-card">
              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A7238]">
                        Resumo do dia
                      </span>
                      <span className="app-premium-pill-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold">
                        <span
                          className={[
                            "h-1.5 w-1.5 rounded-full",
                            isLiveTraffic
                              ? "bg-emerald-600 animate-pulse"
                              : emHorarioDePico
                                ? "bg-amber-500"
                                : "bg-emerald-600",
                          ].join(" ")}
                        />
                        {tagTransitoAtual}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold tracking-tight text-ink-primary capitalize">
                      {formatHeroDatePtBR(selectedDateObj)}
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={checkingRadar}
                    onClick={() => void executarRadarAtraso()}
                    className="app-premium-pill-badge inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors hover:bg-white disabled:opacity-60"
                  >
                    <Navigation
                      className={[
                        "h-3 w-3 text-[#114232]",
                        checkingRadar ? "animate-spin" : "",
                      ].join(" ")}
                    />
                    {checkingRadar ? "Checando..." : "Trânsito"}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-bold text-ink-primary tabular-nums">
                      {concluidasAulas} de {totalAulas}{" "}
                      {totalAulas === 1 ? "aula concluída" : "aulas concluídas"}
                    </p>
                    {proximaAulaDia ? (
                      <p className="truncate text-xs text-ink-secondary">
                        Próxima:{" "}
                        <strong className="font-semibold text-ink-primary tabular-nums">
                          {formatTime(proximaAulaDia.dataHoraInicio)}
                        </strong>{" "}
                        · {proximaAulaDia.aluno?.nome.split(" ")[0] ?? "Aluno"} (
                        {proximaOnline
                          ? "Online"
                          : proximaAulaDia.local?.nome ?? "Presencial"}
                        )
                      </p>
                    ) : (
                      <p className="text-xs text-ink-secondary">
                        {totalAulas === 0
                          ? "Agenda livre para este dia."
                          : "Todas as aulas do dia foram concluídas."}
                      </p>
                    )}
                  </div>

                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                    <svg
                      className="h-16 w-16 -rotate-90"
                      viewBox="0 0 60 60"
                      aria-hidden="true"
                    >
                      <circle
                        cx="30"
                        cy="30"
                        r={radius + 2}
                        fill="none"
                        strokeWidth="1"
                        className="app-premium-ring-accent"
                      />
                      <circle
                        cx="30"
                        cy="30"
                        r={radius}
                        fill="none"
                        strokeWidth="4.5"
                        className="app-premium-ring-track"
                      />
                      <circle
                        cx="30"
                        cy="30"
                        r={radius}
                        fill="none"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                        className="app-premium-ring-fill transition-all duration-300"
                      />
                    </svg>
                    <span className="absolute text-xs font-extrabold tabular-nums text-[#114232]">
                      {pct}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="app-premium-footer-bar flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                  <span
                    className={[
                      "inline-flex items-center gap-1 font-semibold",
                      resumoDia.acimaDaMeta ? "text-amber-700" : "text-ink-primary",
                    ].join(" ")}
                  >
                    <Clock className="h-3.5 w-3.5 text-[#9A7238]" />
                    {Number.isInteger(resumoDia.horasAulaDia)
                      ? `${resumoDia.horasAulaDia}h`
                      : `${resumoDia.horasAulaDia.toFixed(1).replace(".", ",")}h`}{" "}
                    / {resumoDia.metaHorasDiarias}h meta
                  </span>
                  <span className="text-ink-muted">•</span>
                  <span className="text-ink-secondary font-medium">
                    {resumoDia.transitoMin} min desloc.
                  </span>
                  {onlineCount > 0 && (
                    <>
                      <span className="text-ink-muted">•</span>
                      <span className="font-semibold text-sky-700">
                        {onlineCount} online
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleSimularAtraso}
                  className="text-[11px] font-medium text-ink-secondary hover:text-ink-primary underline-offset-2 hover:underline"
                >
                  Simular atraso
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {viewMode === "mes" ? (
        <MonthCalendarView
          aulas={todasAulasDetalhadas}
          selectedDateKey={selectedDateKey}
          config={config}
          onSelectDate={(key) => {
            setSelectedDateKey(key);
          }}
          onOpenDayTimeline={(key) => {
            setSelectedDateKey(key);
            setViewMode("lista");
          }}
          onAgendarNoDia={(key) => {
            setAgendarPreset({ dateKey: key });
            setAgendarOpen(true);
          }}
          onOpenCheckin={setSelectedAula}
        />
      ) : viewMode === "mapa" ? (
        <RouteMap
          aulas={aulasAtivasDoDia}
          trechos={trechosHibridos}
          mapsUrl={resumoDia.mapsUrl}
        />
      ) : (
        /* Linha do tempo vertical */
        <section aria-label="Linha do tempo do dia" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink-primary">
            Linha do tempo
          </h2>
          <span className="text-xs text-ink-muted tabular-nums">
            {timelineItems.length}{" "}
            {timelineItems.length === 1 ? "compromisso" : "compromissos"}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 rounded-2xl bg-surface/70 animate-pulse shadow-card"
              />
            ))}
          </div>
        ) : timelineItems.length === 0 ? (
          <Card variant="default" padding="lg" className="text-center py-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sand-warm text-amber-brand">
              <CalendarOff className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-ink-primary">
              Agenda livre neste dia
            </h3>
            <p className="mt-1 text-xs text-ink-secondary max-w-[230px] mx-auto leading-relaxed">
              Nenhuma aula ou bloqueio cadastrado. Use o botão abaixo para
              agendar.
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAgendarOpen(true)}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Agendar horário
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-2.5 app-timeline-track">
            {timelineItems.map((item, idx) => {
              // Procura a aula ativa imediatamente anterior na linha do tempo
              let prevAula: AulaDetalhada | null = null;
              if (item.kind === "aula") {
                for (let j = idx - 1; j >= 0; j--) {
                  const candidate = timelineItems[j];
                  if (
                    candidate.kind === "aula" &&
                    (candidate.aula.status === "agendada" ||
                      candidate.aula.status === "realizada" ||
                      candidate.aula.status === "falta_cobrada")
                  ) {
                    prevAula = candidate.aula;
                    break;
                  }
                }
              }

              const isCurrentAtiva =
                item.kind === "aula" &&
                (item.aula.status === "agendada" ||
                  item.aula.status === "realizada" ||
                  item.aula.status === "falta_cobrada");

              const intervaloLivreMin =
                isCurrentAtiva && prevAula && item.kind === "aula"
                  ? Math.round(
                      (new Date(item.aula.dataHoraInicio).getTime() -
                        (new Date(prevAula.dataHoraInicio).getTime() +
                          prevAula.duracaoMinutos * 60_000)) /
                        60_000
                    )
                  : 999;

              const sobrepostosMin =
                isCurrentAtiva &&
                prevAula &&
                item.kind === "aula" &&
                intervaloLivreMin < 0
                  ? Math.max(
                      1,
                      Math.round(
                        (Math.min(
                          new Date(prevAula.dataHoraInicio).getTime() +
                            prevAula.duracaoMinutos * 60_000,
                          new Date(item.aula.dataHoraInicio).getTime() +
                            item.aula.duracaoMinutos * 60_000
                        ) -
                          new Date(item.aula.dataHoraInicio).getTime()) /
                          60_000
                      )
                    )
                  : 0;

              const showConnector =
                isCurrentAtiva &&
                sobrepostosMin === 0 &&
                Boolean(prevAula?.local) &&
                item.kind === "aula" &&
                Boolean(item.aula.local);

              const aulaAtualOnline = item.kind === "aula" && isAulaOnline({ localId: item.aula.localId, local: item.aula.local });
              const aulaAnteriorOnline = prevAula ? isAulaOnline({ localId: prevAula.localId, local: prevAula.local }) : false;
              const estimativa =
                showConnector &&
                !aulaAtualOnline &&
                !aulaAnteriorOnline &&
                prevAula?.local &&
                item.kind === "aula" &&
                item.aula.local
                  ? trechoByParaAulaId.get(item.aula.id) ??
                    calcularDeslocamento(
                      prevAula.local,
                      item.aula.local,
                      config ?? undefined
                    )
                  : null;

              return (
                <React.Fragment
                  key={
                    item.kind === "aula"
                      ? item.aula.id
                      : item.kind === "bloqueio"
                        ? item.bloqueio.id
                        : item.bloco.id
                  }
                >
                  <div
                    className="app-timeline-item"
                    data-timeline-state={
                      item.kind === "aula"
                        ? item.aula.status === "realizada"
                          ? "done"
                          : item.aula.status === "falta_repor" || item.aula.status === "cancelada_personal"
                            ? "canceled"
                            : item.aula.status === "falta_cobrada"
                              ? "noshow"
                              : "scheduled"
                        : "block"
                    }
                  >
                  {sobrepostosMin > 0 && item.kind === "aula" ? (
                    <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-800 shadow-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                        <span className="text-xs font-bold tabular-nums leading-snug">
                          Conflito de horário: {sobrepostosMin} min sobrepostos
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAula(item.aula);
                          setAgendarPreset(null);
                          setAgendarOpen(true);
                        }}
                        className="shrink-0 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 transition-colors"
                      >
                        Reagendar
                      </button>
                    </div>
                  ) : estimativa ? (
                    <TransitIndicator
                      estimativa={estimativa}
                      intervaloLivreMin={intervaloLivreMin}
                    />
                  ) : null}
                  {item.kind === "aula" ? (
                    <LessonCard
                      aula={item.aula}
                      onQuickCheckin={handleQuickCheckin}
                      onOpenCheckin={setSelectedAula}
                      onOpenConfirmacao={setConfirmacaoAula}
                      onToggleConfirmou={handleToggleConfirmou}
                    />
                  ) : item.kind === "bloqueio" ? (
                    <BlockCard
                      bloqueio={item.bloqueio}
                      onDelete={handleDeleteBloqueio}
                    />
                  ) : (
                    <RoutineBlockCard
                      bloco={item.bloco}
                      onEditRotina={() => setSettingsOpen(true)}
                    />
                  )}
                </div>
                </React.Fragment>
              );
            })}

            {resumoDia.mapsUrl && (
              <div className="pt-2">
                <a
                  href={resumoDia.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-mint-soft border border-emerald-brand/25 px-4 text-sm font-semibold text-emerald-brand transition-colors hover:bg-mint-soft/80"
                >
                  <Navigation className="h-4 w-4" />
                  Abrir rota no Maps
                </a>
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* Modal de Aviso de Atraso no WhatsApp */}
      <AvisoAtrasoModal
        open={avisoAtrasoOpen}
        onClose={() => setAvisoAtrasoOpen(false)}
        alerta={alertaAtraso}
      />

      {/* Modal de Confirmação de Aula (4 modelos + edição) */}
      <ConfirmacaoAulaModal
        open={Boolean(confirmacaoAula)}
        onClose={() => setConfirmacaoAula(null)}
        aula={confirmacaoAula}
      />

      {/* Bottom Sheet de Check-in com 1 toque */}
      <Modal
        open={Boolean(selectedAula)}
        variant="sheet"
        onClose={() => setSelectedAula(null)}
        title={`Check-in · ${selectedAula?.aluno?.nome ?? "Aula"}`}
        subtitle={
          selectedAula
            ? `${formatTime(selectedAula.dataHoraInicio)} – ${formatEndTime(
                selectedAula.dataHoraInicio,
                selectedAula.duracaoMinutos
              )}${selectedAula.local?.nome ? ` · ${selectedAula.local.nome}` : ""}`
            : undefined
        }
      >
        {selectedAula && (
          <div className="space-y-4">
            {selectedAula.local && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/70 bg-canvas/80 px-3.5 py-2.5 text-xs text-ink-secondary">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
                <div className="min-w-0">
                  <p className="font-semibold text-ink-primary truncate">
                    {selectedAula.local.nome}
                  </p>
                  {selectedAula.local.endereco && (
                    <p className="mt-0.5 leading-snug text-[11px] text-ink-secondary">
                      {selectedAula.local.endereco}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2">
              {CHECKIN_OPTIONS.map((option) => {
                const isCurrent = selectedAula.status === option.status;
                return (
                  <button
                    key={option.status}
                    type="button"
                    onClick={() => handleCheckin(option.status)}
                    className={[
                      "flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all active:scale-[0.99]",
                      isCurrent
                        ? "app-checkin-option-active shadow-sm"
                        : "border-slate-200/80 bg-white hover:bg-canvas/70",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        option.iconBg,
                      ].join(" ")}
                    >
                      {option.icon}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="block text-sm font-semibold leading-snug text-ink-primary">
                          {option.label}
                        </span>
                        {isCurrent && (
                          <span className="app-checkin-badge-active shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold">
                            Atual
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 block text-xs leading-snug text-ink-secondary">
                        {option.description}
                      </span>
                    </div>
                  </button>
                );
              })}

              {selectedAula.status !== "agendada" && (
                <button
                  type="button"
                  onClick={() => handleCheckin("agendada")}
                  className="flex w-full items-start gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 text-left transition-all hover:bg-canvas/70 active:scale-[0.99]"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug text-ink-primary">
                      Voltar para agendada
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-ink-secondary">
                      Desfaz o check-in e retorna a aula para pendente
                    </span>
                  </div>
                </button>
              )}
            </div>

            <div className="border-t border-slate-200/80 pt-3">
              <button
                type="button"
                onClick={handleDeleteAula}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 active:scale-[0.99]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir aula
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Sugestões de Reposição (disparado ao cancelar com direito a reposição) */}
      <SugestoesReposicaoModal
        open={Boolean(reposicaoTarget)}
        onClose={() => setReposicaoTarget(null)}
        aluno={reposicaoTarget?.aluno ?? null}
        localId={reposicaoTarget?.localId}
        duracaoMinutos={reposicaoTarget?.duracaoMinutos}
        dataHoraOriginal={reposicaoTarget?.dataHoraOriginal}
        onReposicaoConfirmada={(msg) => showRadarFeedback(msg)}
      />

      {/* Modal Meus Horários Disponíveis */}
      <HorariosDisponiveisModal
        open={horariosLivresOpen}
        onClose={() => setHorariosLivresOpen(false)}
        aulas={aulas}
        bloqueios={bloqueios}
        locais={locais}
        config={config}
        onAgendarHorario={(preset) => {
          setHorariosLivresOpen(false);
          setAgendarPreset(preset);
          setAgendarOpen(true);
        }}
        onCadastrarNovoAluno={(preset) => {
          setHorariosLivresOpen(false);
          setNovoAlunoPreset(preset);
          setNovoAlunoOpen(true);
        }}
      />

      <AlunoFormModal
        open={novoAlunoOpen}
        onClose={() => {
          setNovoAlunoOpen(false);
          setNovoAlunoPreset(null);
        }}
        locais={locais}
        onSaved={(novoAluno) => {
          setNovoAlunoOpen(false);
          if (!novoAlunoPreset) return;
          setAgendarPreset({ ...novoAlunoPreset, alunoId: novoAluno.id });
          setAgendarOpen(true);
          setNovoAlunoPreset(null);
        }}
      />

      {/* Modal Agendar Aula / Bloquear Horário / Reagendar */}
      <AgendarModal
        open={agendarOpen}
        onClose={() => {
          setAgendarOpen(false);
          setAgendarPreset(null);
          setEditingAula(null);
        }}
        defaultDateKey={agendarPreset?.dateKey ?? selectedDateKey}
        initialTime={agendarPreset?.time}
        initialDuration={agendarPreset?.duracaoMinutos}
        initialLocalId={agendarPreset?.localId}
        initialAlunoId={agendarPreset?.alunoId}
        editingAula={editingAula}
        aulas={aulas}
        config={config}
        alunos={alunos}
        locais={locais}
      />

      <MeuPersonalDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
