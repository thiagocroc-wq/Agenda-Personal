import { isAulaOnline } from "@/lib/online-mode";
import {
  Aluno,
  Aula,
  BlocoRotina,
  BloqueioHorario,
  ConfiguracoesPersonal,
  Local,
} from "@/types";
import {
  formatShortDate,
  formatWeekdayShort,
  getDiaSemanaKey,
  getJornadaDoDia,
  getWeekDays,
  hhmmToMinutes,
  isoToDateKey,
  toDateKey,
} from "@/lib/format";

const FATOR_URBANO = 1.3;
const TEMPO_MINIMO_DIFERENTE_MIN = 3;

export type FonteDeslocamento = "google_live" | "osrm" | "haversine";

export interface ResultadoDeslocamento {
  distanciaKm: number;
  tempoMinutos: number;
  custoEstimado: number;
  mesmaAcademia: boolean;
  fonte?: FonteDeslocamento;
  horarioPico?: boolean;
  tagTransito?: string;
  geometria?: [number, number][]; // [lat, lng][]
}

const FATOR_HORARIO_PICO = 1.35;

/**
 * Retorna true em dias úteis (Seg-Sex) entre 07:00–09:30 ou 17:00–19:30.
 */
export function isHorarioDePico(date: Date = new Date()): boolean {
  const day = date.getDay();
  if (day === 0 || day === 6) return false;
  const mins = date.getHours() * 60 + date.getMinutes();
  const picoManha = mins >= 7 * 60 && mins <= 9 * 60 + 30;
  const picoTarde = mins >= 17 * 60 && mins <= 19 * 60 + 30;
  return picoManha || picoTarde;
}

const hybridRouteCache = new Map<string, ResultadoDeslocamento>();

function makeRouteCacheKey(
  localA: Local,
  localB: Local,
  hasGoogleKey: boolean,
  pico: boolean
): string {
  return `${localA.latitude.toFixed(5)},${localA.longitude.toFixed(5)}->${localB.latitude.toFixed(5)},${localB.longitude.toFixed(5)}:${hasGoogleKey ? "g" : pico ? "op" : "on"}`;
}

/**
 * Motor Híbrido de Trânsito em 3 níveis com cache em memória:
 * 1) Google Maps (trânsito ao vivo) se googleMapsApiKey configurada
 * 2) OSRM público gratuito (geometria real das ruas + fator +35% em horário de pico)
 * 3) Fallback offline (Haversine * 1.3) para o app nunca travar
 */
export async function calcularDeslocamentoHibrido(
  localA: Local,
  localB: Local,
  config?: ConfiguracoesPersonal | null,
  dataReferencia: Date = new Date()
): Promise<ResultadoDeslocamento> {
  if (localA.id === localB.id) {
    return {
      distanciaKm: 0,
      tempoMinutos: 0,
      custoEstimado: 0,
      mesmaAcademia: true,
      fonte: "haversine",
      horarioPico: false,
      geometria: [[localA.latitude, localA.longitude]],
    };
  }

  const apiKey = config?.googleMapsApiKey?.trim() || "";
  const custoPorKm =
    config && config.custoKmDeslocamento >= 0
      ? config.custoKmDeslocamento
      : 1.2;
  const pico = isHorarioDePico(dataReferencia);

  const cacheKey = makeRouteCacheKey(localA, localB, Boolean(apiKey), pico);
  const cached = hybridRouteCache.get(cacheKey);
  if (cached) {
    return {
      ...cached,
      custoEstimado: Math.round(cached.distanciaKm * custoPorKm * 100) / 100,
    };
  }

  // Nível 1: Google Maps Trânsito ao Vivo
  if (apiKey) {
    try {
      const res = await fetch("/api/routing/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: { lat: localA.latitude, lng: localA.longitude },
          destination: { lat: localB.latitude, lng: localB.longitude },
          apiKey,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          distanciaKm: number;
          tempoMinutos: number;
          geometria?: [number, number][];
        };
        if (
          typeof data.distanciaKm === "number" &&
          typeof data.tempoMinutos === "number"
        ) {
          const resultado: ResultadoDeslocamento = {
            distanciaKm: data.distanciaKm,
            tempoMinutos: data.tempoMinutos,
            custoEstimado: Math.round(data.distanciaKm * custoPorKm * 100) / 100,
            mesmaAcademia: false,
            fonte: "google_live",
            horarioPico: false,
            tagTransito: "Trânsito ao vivo",
            geometria:
              data.geometria && data.geometria.length > 1
                ? data.geometria
                : [
                    [localA.latitude, localA.longitude],
                    [localB.latitude, localB.longitude],
                  ],
          };
          hybridRouteCache.set(cacheKey, resultado);
          return resultado;
        }
      }
    } catch {
      // Segue para Nível 2 (OSRM)
    }
  }

  // Nível 2: OSRM público gratuito (rota real por ruas + fator horário de pico)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${localA.longitude},${localA.latitude};${localB.longitude},${localB.latitude}?overview=full&geometries=geojson`;
    const res = await fetch(osrmUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (
        route &&
        typeof route.distance === "number" &&
        typeof route.duration === "number"
      ) {
        const distanciaKm = Math.round((route.distance / 1000) * 10) / 10;
        const tempoBase = Math.max(
          TEMPO_MINIMO_DIFERENTE_MIN,
          Math.round(route.duration / 60)
        );
        const tempoMinutos = pico
          ? Math.max(
              TEMPO_MINIMO_DIFERENTE_MIN,
              Math.round(tempoBase * FATOR_HORARIO_PICO)
            )
          : tempoBase;

        const coords: [number, number][] = Array.isArray(
          route.geometry?.coordinates
        )
          ? route.geometry.coordinates.map(
              ([lng, lat]: [number, number]) => [lat, lng] as [number, number]
            )
          : [
              [localA.latitude, localA.longitude],
              [localB.latitude, localB.longitude],
            ];

        const resultado: ResultadoDeslocamento = {
          distanciaKm,
          tempoMinutos,
          custoEstimado: Math.round(distanciaKm * custoPorKm * 100) / 100,
          mesmaAcademia: false,
          fonte: "osrm",
          horarioPico: pico,
          tagTransito: pico
            ? "Trânsito estimado (horário de pico)"
            : "Trânsito normal (OSRM)",
          geometria: coords,
        };
        hybridRouteCache.set(cacheKey, resultado);
        return resultado;
      }
    }
  } catch {
    // Segue para Nível 3 (Haversine offline)
  }

  // Nível 3: Fallback offline (Haversine)
  const fallback = calcularDeslocamento(localA, localB, config ?? undefined);
  const tempoMinutos = pico
    ? Math.max(
        TEMPO_MINIMO_DIFERENTE_MIN,
        Math.round(fallback.tempoMinutos * FATOR_HORARIO_PICO)
      )
    : fallback.tempoMinutos;

  const resultadoFallback: ResultadoDeslocamento = {
    ...fallback,
    tempoMinutos,
    fonte: "haversine",
    horarioPico: pico,
    tagTransito: pico
      ? "Trânsito estimado (horário de pico)"
      : "Estimativa offline",
    geometria: [
      [localA.latitude, localA.longitude],
      [localB.latitude, localB.longitude],
    ],
  };
  return resultadoFallback;
}

/**
 * Calcula tempo e distância a partir de coordenadas GPS atuais até a academia destino.
 */
export async function calcularRotaDeCoordenadas(
  latOrigem: number,
  lngOrigem: number,
  localDestino: Local,
  config?: ConfiguracoesPersonal | null
): Promise<ResultadoDeslocamento> {
  if (isAulaOnline({ local: localDestino })) { return { distanciaKm: 0, tempoMinutos: 0, duracaoMin: 0, custoEstimado: 0, mesmaAcademia: false } as any; }
  const origemVirtual: Local = {
    id: `gps-${latOrigem.toFixed(4)}-${lngOrigem.toFixed(4)}`,
    nome: "Localização atual",
    endereco: "",
    latitude: latOrigem,
    longitude: lngOrigem,
    tipoTaxa: "nenhuma",
    valorTaxa: 0,
  };

  // Se já estiver a menos de ~150m do destino, considera 0 min
  const checkProx = calcularDeslocamento(
    origemVirtual,
    localDestino,
    config ?? undefined
  );
  if (checkProx.distanciaKm <= 0.15) {
    return {
      distanciaKm: 0,
      tempoMinutos: 0,
      custoEstimado: 0,
      mesmaAcademia: true,
      fonte: "haversine",
      horarioPico: false,
      tagTransito: "No local",
    };
  }

  return calcularDeslocamentoHibrido(origemVirtual, localDestino, config);
}

/**
 * Calcula distância em km (Haversine * fator urbano 1.3) e tempo estimado em minutos
 * entre dois locais. Desacoplado para plugar Google Maps Distance Matrix no futuro.
 */
export function calcularDeslocamento(
  localA: Local,
  localB: Local,
  config?: Pick<
    ConfiguracoesPersonal,
    "custoKmDeslocamento" | "velocidadeMediaUrbana"
  >
): ResultadoDeslocamento {
  if (isAulaOnline({ local: localA }) || isAulaOnline({ local: localB })) { return { distanciaKm: 0, tempoMinutos: 0, duracaoMin: 0, custoEstimado: 0, mesmaAcademia: false } as any; }
  if (localA.id === localB.id) {
    return {
      distanciaKm: 0,
      tempoMinutos: 0,
      custoEstimado: 0,
      mesmaAcademia: true,
    };
  }

  const R = 6371;
  const dLat = ((localB.latitude - localA.latitude) * Math.PI) / 180;
  const dLon = ((localB.longitude - localA.longitude) * Math.PI) / 180;

  const lat1 = (localA.latitude * Math.PI) / 180;
  const lat2 = (localB.latitude * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanciaRetaKm = R * c;
  const distanciaKm = Math.round(distanciaRetaKm * FATOR_URBANO * 10) / 10;

  const velocidade =
    config && config.velocidadeMediaUrbana > 0
      ? config.velocidadeMediaUrbana
      : 25;
  const custoPorKm =
    config && config.custoKmDeslocamento >= 0
      ? config.custoKmDeslocamento
      : 1.2;

  const tempoBruto = Math.round((distanciaKm / velocidade) * 60);
  const tempoMinutos = Math.max(TEMPO_MINIMO_DIFERENTE_MIN, tempoBruto);
  const custoEstimado = Math.round(distanciaKm * custoPorKm * 100) / 100;

  return {
    distanciaKm,
    tempoMinutos,
    custoEstimado,
    mesmaAcademia: false,
  };
}

/**
 * Monta URL oficial de rotas do Google Maps com os locais do dia em ordem cronológica,
 * removendo duplicatas consecutivas do mesmo local.
 */
export function buildGoogleMapsRouteUrl(locaisOrdenados: Local[]): string | null {
  const unicosConsecutivos: Local[] = [];
  for (const local of locaisOrdenados) {
    const ultimo = unicosConsecutivos[unicosConsecutivos.length - 1];
    if (!ultimo || ultimo.id !== local.id) {
      unicosConsecutivos.push(local);
    }
  }

  if (unicosConsecutivos.length === 0) return null;

  if (unicosConsecutivos.length === 1) {
    const query = encodeURIComponent(unicosConsecutivos[0].endereco);
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }

  const segmentos = unicosConsecutivos.map((l) =>
    encodeURIComponent(l.endereco)
  );
  return `https://www.google.com/maps/dir/${segmentos.join("/")}`;
}

// ============================================================================
// MOTOR DE SUGESTÃO DE ENCAIXE PARA NOVO ALUNO
// ============================================================================

export interface SugestaoHorarioEncaixe {
  id: string;
  dateKey: string;
  diaSemanaLabel: string;
  dataCurta: string;
  horario: string; // "HH:MM"
  dataHoraInicio: string; // ISO
  duracaoMinutos: number;
  tempoDeslocamentoMin: number;
  distanciaKm: number;
  mesmaAcademia: boolean;
  prioridade: 1 | 2 | 3;
  selo: string;
  motivo: string;
}

interface IntervaloOcupado {
  startMin: number;
  endMin: number;
  local?: Local;
  isAula: boolean;
}

function getMinutesOfDay(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

function minutesToHHMM(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function aulaOcupaHorario(aula: Aula): boolean {
  return (
    aula.status === "agendada" ||
    aula.status === "realizada" ||
    aula.status === "falta_cobrada"
  );
}

// ============================================================================
// DETECÇÃO EXATA DE SOBREPOSIÇÃO DE HORÁRIOS (TOTAL E PARCIAL)
// ============================================================================

export interface ConflitoHorarioDetalhe {
  tipo: "aula" | "rotina";
  titulo: string;
  inicio: string; // "HH:MM"
  fim: string; // "HH:MM"
  minutosSobrepostos: number;
  localNome?: string;
}

export interface ResultadoConflitoHorario {
  temConflito: boolean;
  minutosSobrepostos: number;
  detalhes: ConflitoHorarioDetalhe[];
}

export function verificarConflitoHorario(params: {
  inicioNovo: Date | string;
  fimNovo: Date | string;
  aulasExistentes: Aula[];
  blocosRotina?: BlocoRotina[];
  ignorarAulaId?: string;
  alunos?: Aluno[];
  locais?: Local[];
  checarRecorrenciaPorDiaSemana?: boolean;
}): ResultadoConflitoHorario {
  const {
    inicioNovo,
    fimNovo,
    aulasExistentes,
    blocosRotina = [],
    ignorarAulaId,
    alunos = [],
    locais = [],
    checarRecorrenciaPorDiaSemana = false,
  } = params;

  const startDate =
    inicioNovo instanceof Date ? inicioNovo : new Date(inicioNovo);
  const endDate = fimNovo instanceof Date ? fimNovo : new Date(fimNovo);

  const startMs = startDate.getTime();
  const endMs = endDate.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { temConflito: false, minutosSobrepostos: 0, detalhes: [] };
  }

  const startMin = startDate.getHours() * 60 + startDate.getMinutes();
  const durMin = Math.round((endMs - startMs) / 60_000);
  const endMin = startMin + durMin;
  const diaKey = getDiaSemanaKey(startDate);
  const targetDateKey = toDateKey(startDate);

  const alunosMap = new Map(alunos.map((a) => [a.id, a]));
  const locaisMap = new Map(locais.map((l) => [l.id, l]));

  const detalhes: ConflitoHorarioDetalhe[] = [];
  const seenKeys = new Set<string>();
  let maxSobrepostos = 0;

  // 1. Verifica sobreposição com aulas ativas ('agendada' | 'realizada' | 'falta_cobrada')
  for (const aula of aulasExistentes) {
    if (ignorarAulaId && aula.id === ignorarAulaId) continue;
    if (!aulaOcupaHorario(aula)) continue;

    const aStartDate = new Date(aula.dataHoraInicio);
    const aStartMs = aStartDate.getTime();
    const aEndMs = aStartMs + aula.duracaoMinutos * 60_000;

    let overlapMin = 0;
    if (checarRecorrenciaPorDiaSemana) {
      const mesmoDiaData = isoToDateKey(aula.dataHoraInicio) === targetDateKey;
      const mesmoDiaSemana = getDiaSemanaKey(aStartDate) === diaKey;
      if (!mesmoDiaData && !mesmoDiaSemana) continue;

      const aStartMin = aStartDate.getHours() * 60 + aStartDate.getMinutes();
      const aEndMin = aStartMin + aula.duracaoMinutos;
      if (startMin < aEndMin && endMin > aStartMin) {
        overlapMin = Math.min(endMin, aEndMin) - Math.max(startMin, aStartMin);
      }
    } else {
      if (startMs < aEndMs && endMs > aStartMs) {
        overlapMin = Math.round(
          (Math.min(endMs, aEndMs) - Math.max(startMs, aStartMs)) / 60_000
        );
      }
    }

    if (overlapMin > 0) {
      const aStartMin = aStartDate.getHours() * 60 + aStartDate.getMinutes();
      const aEndMin = aStartMin + aula.duracaoMinutos;
      const aluno = alunosMap.get(aula.alunoId);
      const local =
        locaisMap.get(aula.localId) ??
        (aluno?.localPadraoId ? locaisMap.get(aluno.localPadraoId) : undefined);

      const titulo = aluno?.nome ?? "Outro aluno";
      const inicioStr = minutesToHHMM(aStartMin);
      const fimStr = minutesToHHMM(aEndMin);
      const dedupeKey = `aula:${titulo}:${inicioStr}-${fimStr}`;

      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        detalhes.push({
          tipo: "aula",
          titulo,
          inicio: inicioStr,
          fim: fimStr,
          minutosSobrepostos: overlapMin,
          localNome: local?.nome,
        });
      }
      if (overlapMin > maxSobrepostos) {
        maxSobrepostos = overlapMin;
      }
    }
  }

  // 2. Verifica sobreposição com blocos de rotina protegidos
  for (const bloco of blocosRotina) {
    if (!bloco.ativo || !bloco.diasSemana.includes(diaKey)) continue;
    const bStartMin = hhmmToMinutes(bloco.horaInicio);
    const bEndMin = hhmmToMinutes(bloco.horaFim);

    if (startMin < bEndMin && endMin > bStartMin) {
      const overlapMin =
        Math.min(endMin, bEndMin) - Math.max(startMin, bStartMin);
      if (overlapMin > 0) {
        const dedupeKey = `rotina:${bloco.titulo}:${bloco.horaInicio}-${bloco.horaFim}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          detalhes.push({
            tipo: "rotina",
            titulo: bloco.titulo,
            inicio: bloco.horaInicio,
            fim: bloco.horaFim,
            minutosSobrepostos: overlapMin,
          });
        }
        if (overlapMin > maxSobrepostos) {
          maxSobrepostos = overlapMin;
        }
      }
    }
  }

  return {
    temConflito: detalhes.length > 0,
    minutosSobrepostos: maxSobrepostos,
    detalhes,
  };
}

export function verificarConflitoRotina(
  dataHoraInicioIso: string,
  duracaoMinutos: number,
  config?: ConfiguracoesPersonal | null
): { valido: boolean; motivo?: string } {
  if (!config) return { valido: true };

  const date = new Date(dataHoraInicioIso);
  const diaKey = getDiaSemanaKey(date);
  const jornada = getJornadaDoDia(config, diaKey);

  if (!jornada.ativo) {
    return {
      valido: false,
      motivo: "Fora dos seus dias de atendimento configurados.",
    };
  }

  const startMin = date.getHours() * 60 + date.getMinutes();
  const endMin = startMin + duracaoMinutos;

  const expInicio = hhmmToMinutes(jornada.inicio);
  const expFim = hhmmToMinutes(jornada.fim);

  if (startMin < expInicio || endMin > expFim) {
    return {
      valido: false,
      motivo: `Fora do seu expediente neste dia (${jornada.inicio} – ${jornada.fim}).`,
    };
  }

  const blocosAtivos = (config.blocosRotina ?? []).filter(
    (b) => b.ativo && b.diasSemana.includes(diaKey)
  );

  for (const bloco of blocosAtivos) {
    const bStart = hhmmToMinutes(bloco.horaInicio);
    const bEnd = hhmmToMinutes(bloco.horaFim);
    if (startMin < bEnd && endMin > bStart) {
      return {
        valido: false,
        motivo: `Conflita com horário protegido: ${bloco.titulo} (${bloco.horaInicio} – ${bloco.horaFim}).`,
      };
    }
  }

  return { valido: true };
}

export function sugerirHorariosParaNovoAluno(params: {
  localId: string;
  frequenciaSemanal: number;
  duracaoMinutos?: number;
  aulas: Aula[];
  bloqueios: BloqueioHorario[];
  locais: Local[];
  config?: ConfiguracoesPersonal | null;
  referenceDate?: Date;
}): SugestaoHorarioEncaixe[] {
  const {
    localId,
    frequenciaSemanal,
    duracaoMinutos = 60,
    aulas,
    bloqueios,
    locais,
    config,
    referenceDate = new Date(),
  } = params;

  const locaisMap = new Map(locais.map((l) => [l.id, l]));
  const localAlvo = locaisMap.get(localId);
  if (!localAlvo) return [];
  // Evita sugerir horários que já passaram no início da semana atual.
  // Mantém uma margem de 30 minutos para deslocamento/preparação no dia de hoje.
  const menorInicioPermitido = referenceDate.getTime() + 30 * 60_000;

  const diasSemana = getWeekDays(referenceDate).filter(
    (dia) => getJornadaDoDia(config, getDiaSemanaKey(dia)).ativo
  );
  const candidatos: (SugestaoHorarioEncaixe & { score: number })[] = [];

  for (const dia of diasSemana) {
    const dateKey = toDateKey(dia);
    const diaKey = getDiaSemanaKey(dia);
    const jornadaDia = getJornadaDoDia(config, diaKey);
    const expInicioMin = hhmmToMinutes(jornadaDia.inicio);
    const expFimMin = hhmmToMinutes(jornadaDia.fim);

    const aulasDoDia = aulas.filter(
      (a) => isoToDateKey(a.dataHoraInicio) === dateKey && aulaOcupaHorario(a)
    );
    const bloqueiosDoDia = bloqueios.filter(
      (b) => isoToDateKey(b.dataHoraInicio) === dateKey
    );
    const rotinasDoDia = (config?.blocosRotina ?? []).filter(
      (r) => r.ativo && r.diasSemana.includes(diaKey)
    );

    const ocupados: IntervaloOcupado[] = [
      ...aulasDoDia.map((a) => {
        const startMin = getMinutesOfDay(a.dataHoraInicio);
        return {
          startMin,
          endMin: startMin + a.duracaoMinutos,
          local: locaisMap.get(a.localId),
          isAula: true,
        };
      }),
      ...bloqueiosDoDia.map((b) => {
        const startMin = getMinutesOfDay(b.dataHoraInicio);
        return {
          startMin,
          endMin: startMin + b.duracaoMinutos,
          isAula: false,
        };
      }),
      ...rotinasDoDia.map((r) => ({
        startMin: hhmmToMinutes(r.horaInicio),
        endMin: hhmmToMinutes(r.horaFim),
        isAula: false,
      })),
    ].sort((a, b) => a.startMin - b.startMin);

    const personalTrabalhaNoDia = aulasDoDia.length > 0;

    // Varre dentro do expediente configurado em passos de 30 min
    for (
      let startMin = expInicioMin;
      startMin + duracaoMinutos <= expFimMin;
      startMin += 30
    ) {
      const endMin = startMin + duracaoMinutos;

      const dataObjCheck = new Date(dia);
      dataObjCheck.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
      const dataObjFimCheck = new Date(
        dataObjCheck.getTime() + duracaoMinutos * 60_000
      );

      if (dataObjCheck.getTime() < menorInicioPermitido) continue;

      const temConflito =
        ocupados.some((o) => startMin < o.endMin && endMin > o.startMin) ||
        verificarConflitoHorario({
          inicioNovo: dataObjCheck,
          fimNovo: dataObjFimCheck,
          aulasExistentes: aulas,
          blocosRotina: config?.blocosRotina,
        }).temConflito;
      if (temConflito) continue;

      // Encontra aula imediatamente anterior e imediatamente posterior no dia
      const aulasAntes = ocupados.filter((o) => o.isAula && o.endMin <= startMin);
      const aulasDepois = ocupados.filter(
        (o) => o.isAula && o.startMin >= endMin
      );

      const anterior = aulasAntes[aulasAntes.length - 1];
      const posterior = aulasDepois[0];

      // Verifica se dá tempo de deslocamento caso colado em outro local
      const gapAntes = anterior ? startMin - anterior.endMin : Infinity;
      const gapDepois = posterior ? posterior.startMin - endMin : Infinity;

      const deslAntes =
        anterior?.local && config !== undefined
          ? calcularDeslocamento(anterior.local, localAlvo, config ?? undefined)
          : null;
      const deslDepois =
        posterior?.local && config !== undefined
          ? calcularDeslocamento(localAlvo, posterior.local, config ?? undefined)
          : null;

      if (deslAntes && !deslAntes.mesmaAcademia && gapAntes < deslAntes.tempoMinutos) {
        continue;
      }
      if (
        deslDepois &&
        !deslDepois.mesmaAcademia &&
        gapDepois < deslDepois.tempoMinutos
      ) {
        continue;
      }

      // Avalia aderência (colado <= 30 min de uma aula)
      const coladoAntesMesma =
        Boolean(deslAntes?.mesmaAcademia) && gapAntes <= 30;
      const coladoDepoisMesma =
        Boolean(deslDepois?.mesmaAcademia) && gapDepois <= 30;

      const coladoAntesProxima =
        Boolean(deslAntes && !deslAntes.mesmaAcademia) && gapAntes <= 45;
      const coladoDepoisProxima =
        Boolean(deslDepois && !deslDepois.mesmaAcademia) && gapDepois <= 45;

      let prioridade: 1 | 2 | 3 = 3;
      let tempoDeslocamentoMin = 0;
      let distanciaKm = 0;
      let mesmaAcademia = false;
      let selo = "Horário livre";
      let motivo = personalTrabalhaNoDia
        ? "Dia em que você já atende"
        : "Agenda livre neste dia";
      let score = personalTrabalhaNoDia ? 40 : 10;

      if (coladoAntesMesma || coladoDepoisMesma) {
        prioridade = 1;
        mesmaAcademia = true;
        tempoDeslocamentoMin = 0;
        distanciaKm = 0;
        selo = "Recomendado • 0 min deslocamento";
        const refMin = coladoAntesMesma ? gapAntes : gapDepois;
        motivo =
          refMin === 0
            ? `Colado em outra aula na ${localAlvo.nome}`
            : `${refMin} min de intervalo na ${localAlvo.nome}`;
        score = 100 - refMin * 0.2;
      } else if (coladoAntesProxima || coladoDepoisProxima) {
        prioridade = 2;
        const melhorDesl =
          coladoAntesProxima && coladoDepoisProxima
            ? (deslAntes!.tempoMinutos <= deslDepois!.tempoMinutos
                ? deslAntes!
                : deslDepois!)
            : coladoAntesProxima
              ? deslAntes!
              : deslDepois!;
        tempoDeslocamentoMin = melhorDesl.tempoMinutos;
        distanciaKm = melhorDesl.distanciaKm;
        const vizinhoNome = coladoAntesProxima
          ? anterior?.local?.nome
          : posterior?.local?.nome;
        selo = `~${tempoDeslocamentoMin} min de carro`;
        motivo = `Próximo à aula em ${vizinhoNome ?? "outra academia"}`;
        score = 75 - tempoDeslocamentoMin;
      } else if (personalTrabalhaNoDia) {
        prioridade = 3;
        // Prefere horários cheios (ex: 08:00, 09:00) em vez de quebrados quando soltos
        score = startMin % 60 === 0 ? 45 : 35;
      } else {
        score = startMin % 60 === 0 ? 15 : 10;
      }

      const dataObj = new Date(dia);
      dataObj.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);

      candidatos.push({
        id: `${dateKey}-${minutesToHHMM(startMin)}`,
        dateKey,
        diaSemanaLabel: formatWeekdayShort(dia),
        dataCurta: formatShortDate(dataObj.toISOString()),
        horario: minutesToHHMM(startMin),
        dataHoraInicio: dataObj.toISOString(),
        duracaoMinutos,
        tempoDeslocamentoMin,
        distanciaKm,
        mesmaAcademia,
        prioridade,
        selo,
        motivo,
        score,
      });
    }
  }

  // Ordena por prioridade (1 > 2 > 3) e score descendente
  candidatos.sort((a, b) => {
    if (a.prioridade !== b.prioridade) return a.prioridade - b.prioridade;
    return b.score - a.score;
  });

  // Seleciona os 3 melhores tentando diversificar dias quando frequenciaSemanal > 1
  const selecionados: SugestaoHorarioEncaixe[] = [];
  const diasUsados = new Set<string>();

  for (const item of candidatos) {
    if (selecionados.length >= 3) break;
    if (frequenciaSemanal > 1 && diasUsados.has(item.dateKey)) continue;
    selecionados.push(item);
    diasUsados.add(item.dateKey);
  }

  // Se ainda faltarem sugestões para completar 3, preenche com os próximos melhores
  if (selecionados.length < 3) {
    const idsUsados = new Set(selecionados.map((s) => s.id));
    for (const item of candidatos) {
      if (selecionados.length >= 3) break;
      if (idsUsados.has(item.id)) continue;
      selecionados.push(item);
      idsUsados.add(item.id);
    }
  }

  return selecionados;
}

// ============================================================================
// RANKING DE ALUNOS PARA REPOSIÇÃO / VAGA ABERTA
// ============================================================================

export interface AlunoSugeridoParaVaga {
  aluno: Aluno;
  localPadrao?: Local;
  tier: 1 | 2 | 3;
  deslocamento: ResultadoDeslocamento;
  seloRota: string;
  impactoRota: string;
}

export function ranquearAlunosParaVaga(params: {
  vagaLocalId: string;
  vagaDataHoraInicio: string;
  vagaDuracaoMinutos: number;
  excluirAlunoId?: string;
  alunos: Aluno[];
  locais: Local[];
  aulas: Aula[];
  config?: ConfiguracoesPersonal | null;
}): AlunoSugeridoParaVaga[] {
  const {
    vagaLocalId,
    vagaDataHoraInicio,
    vagaDuracaoMinutos,
    excluirAlunoId,
    alunos,
    locais,
    aulas,
    config,
  } = params;

  const locaisMap = new Map(locais.map((l) => [l.id, l]));
  const localVaga = locaisMap.get(vagaLocalId);
  if (!localVaga) return [];

  const dateKey = isoToDateKey(vagaDataHoraInicio);
  const startMin = getMinutesOfDay(vagaDataHoraInicio);
  const endMin = startMin + vagaDuracaoMinutos;

  // Aulas ativas no dia da vaga para estimar impacto na rota do personal
  const aulasDoDia = aulas
    .filter(
      (a) => isoToDateKey(a.dataHoraInicio) === dateKey && aulaOcupaHorario(a)
    )
    .sort(
      (a, b) =>
        new Date(a.dataHoraInicio).getTime() -
        new Date(b.dataHoraInicio).getTime()
    );

  const anterior = [...aulasDoDia]
    .reverse()
    .find((a) => getMinutesOfDay(a.dataHoraInicio) + a.duracaoMinutos <= startMin);
  const posterior = aulasDoDia.find(
    (a) => getMinutesOfDay(a.dataHoraInicio) >= endMin
  );

  const resultados: AlunoSugeridoParaVaga[] = [];

  for (const aluno of alunos) {
    if (aluno.status !== "ativo") continue;
    if (excluirAlunoId && aluno.id === excluirAlunoId) continue;

    const localAluno = locaisMap.get(aluno.localPadraoId);
    if (!localAluno) continue;

    const deslocamento = calcularDeslocamento(
      localVaga,
      localAluno,
      config ?? undefined
    );

    let tier: 1 | 2 | 3 | null = null;
    if (aluno.creditosReposicao > 0 && deslocamento.mesmaAcademia) {
      tier = 1;
    } else if (aluno.creditosReposicao > 0) {
      tier = 2;
    } else if (deslocamento.mesmaAcademia) {
      tier = 3;
    }

    if (!tier) continue;

    // Impacto na rota do dia considerando o local da vaga
    const localAntes = anterior ? locaisMap.get(anterior.localId) : undefined;
    const localDepois = posterior ? locaisMap.get(posterior.localId) : undefined;

    let impactoRota = `Sem deslocamento extra — você já estará na ${localVaga.nome}.`;
    if (!deslocamento.mesmaAcademia) {
      impactoRota = `Aluno costuma treinar em ${localAluno.nome} (~${deslocamento.tempoMinutos} min de distância), mas pode repor na ${localVaga.nome} sem alterar sua rota.`;
    } else if (localAntes && localAntes.id !== localVaga.id) {
      const d = calcularDeslocamento(localAntes, localVaga, config ?? undefined);
      impactoRota = `~${d.tempoMinutos} min de carro após ${localAntes.nome}.`;
    } else if (localDepois && localDepois.id !== localVaga.id) {
      const d = calcularDeslocamento(localVaga, localDepois, config ?? undefined);
      impactoRota = `Você já atende na ${localVaga.nome} e segue em ~${d.tempoMinutos} min para ${localDepois.nome}.`;
    }

    const seloRota = deslocamento.mesmaAcademia
      ? "0 min deslocamento"
      : `~${deslocamento.tempoMinutos} min • ${deslocamento.distanciaKm.toFixed(1).replace(".", ",")} km`;

    resultados.push({
      aluno,
      localPadrao: localAluno,
      tier,
      deslocamento,
      seloRota,
      impactoRota,
    });
  }

  return resultados.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.deslocamento.tempoMinutos !== b.deslocamento.tempoMinutos) {
      return a.deslocamento.tempoMinutos - b.deslocamento.tempoMinutos;
    }
    return b.aluno.creditosReposicao - a.aluno.creditosReposicao;
  });
}

// ============================================================================
// MOTOR DE SUGESTÃO DE REPOSIÇÃO (PRÓXIMOS 14 DIAS)
// ============================================================================

export interface SugestaoReposicao {
  id: string;
  dateKey: string;
  diaCompleto: string; // "Terça"
  dataDdMm: string; // "15/12"
  horaInicio: string; // "09:00"
  horaFim: string; // "10:00"
  dataHoraInicio: string; // ISO
  duracaoMinutos: number;
  mesmaAcademia: boolean;
  prioridade: 1 | 2 | 3;
  badgeTipo: "positive" | "warning" | "neutral";
  badgeTexto: string;
}

export function sugerirHorariosParaReposicao(params: {
  localId: string;
  duracaoMinutos?: number;
  aulas: Aula[];
  bloqueios: BloqueioHorario[];
  alunos: Aluno[];
  locais: Local[];
  config?: ConfiguracoesPersonal | null;
  diasAnalise?: number;
}): SugestaoReposicao[] {
  const {
    localId,
    duracaoMinutos = 60,
    aulas,
    bloqueios,
    alunos,
    locais,
    config,
    diasAnalise = 14,
  } = params;

  const locaisMap = new Map(locais.map((l) => [l.id, l]));
  const alunosMap = new Map(alunos.map((a) => [a.id, a]));
  const localAlvo = locaisMap.get(localId);
  if (!localAlvo) return [];

  const agora = new Date();
  const hojeKey = toDateKey(agora);
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();

  interface SlotOcupadoRep {
    startMin: number;
    endMin: number;
    local?: Local;
    alunoPrimeiroNome?: string;
    isAula: boolean;
  }

  const candidatos: (SugestaoReposicao & { score: number })[] = [];

  for (let offset = 0; offset < diasAnalise; offset++) {
    const dia = new Date(agora);
    dia.setHours(0, 0, 0, 0);
    dia.setDate(dia.getDate() + offset);

    const diaKey = getDiaSemanaKey(dia);
    const jornada = getJornadaDoDia(config, diaKey);
    if (!jornada.ativo) continue;

    const dateKey = toDateKey(dia);
    const expInicioMin = hhmmToMinutes(jornada.inicio);
    const expFimMin = hhmmToMinutes(jornada.fim);

    const aulasDoDia = aulas.filter(
      (a) =>
        isoToDateKey(a.dataHoraInicio) === dateKey &&
        (a.status === "agendada" ||
          a.status === "realizada" ||
          a.status === "falta_cobrada")
    );
    const bloqueiosDoDia = bloqueios.filter(
      (b) => isoToDateKey(b.dataHoraInicio) === dateKey
    );
    const rotinasDoDia = (config?.blocosRotina ?? []).filter(
      (r) => r.ativo && r.diasSemana.includes(diaKey)
    );

    const ocupados: SlotOcupadoRep[] = [
      ...aulasDoDia.map((a) => {
        const s = getMinutesOfDay(a.dataHoraInicio);
        const nome = alunosMap.get(a.alunoId)?.nome.split(" ")[0] ?? "aluno";
        return {
          startMin: s,
          endMin: s + a.duracaoMinutos,
          local: locaisMap.get(a.localId),
          alunoPrimeiroNome: nome,
          isAula: true,
        };
      }),
      ...bloqueiosDoDia.map((b) => {
        const s = getMinutesOfDay(b.dataHoraInicio);
        return {
          startMin: s,
          endMin: s + b.duracaoMinutos,
          isAula: false,
        };
      }),
      ...rotinasDoDia.map((r) => ({
        startMin: hhmmToMinutes(r.horaInicio),
        endMin: hhmmToMinutes(r.horaFim),
        isAula: false,
      })),
    ].sort((a, b) => a.startMin - b.startMin);

    const diaRaw = dia
      .toLocaleDateString("pt-BR", { weekday: "long" })
      .split("-")[0];
    const diaCompleto = diaRaw.charAt(0).toUpperCase() + diaRaw.slice(1);
    const dataDdMm = `${String(dia.getDate()).padStart(2, "0")}/${String(
      dia.getMonth() + 1
    ).padStart(2, "0")}`;

    for (
      let startMin = expInicioMin;
      startMin + duracaoMinutos <= expFimMin;
      startMin += 30
    ) {
      const slotDateCheck = new Date(dia);
      slotDateCheck.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
      // Filtra rigorosamente qualquer horário no passado
      if (slotDateCheck.getTime() <= agora.getTime()) continue;
      if (dateKey === hojeKey && startMin < agoraMin + 15) continue;

      const endMin = startMin + duracaoMinutos;
      const slotEndCheck = new Date(
        slotDateCheck.getTime() + duracaoMinutos * 60_000
      );
      const conflito =
        ocupados.some((o) => startMin < o.endMin && endMin > o.startMin) ||
        verificarConflitoHorario({
          inicioNovo: slotDateCheck,
          fimNovo: slotEndCheck,
          aulasExistentes: aulas,
          blocosRotina: config?.blocosRotina,
        }).temConflito;
      if (conflito) continue;

      const aulasAntes = ocupados.filter((o) => o.isAula && o.endMin <= startMin);
      const aulasDepois = ocupados.filter(
        (o) => o.isAula && o.startMin >= endMin
      );
      const anterior = aulasAntes[aulasAntes.length - 1];
      const posterior = aulasDepois[0];

      const gapAntes = anterior ? startMin - anterior.endMin : Infinity;
      const gapDepois = posterior ? posterior.startMin - endMin : Infinity;

      const deslAntes = anterior?.local
        ? calcularDeslocamento(anterior.local, localAlvo, config ?? undefined)
        : null;
      const deslDepois = posterior?.local
        ? calcularDeslocamento(localAlvo, posterior.local, config ?? undefined)
        : null;

      if (deslAntes && !deslAntes.mesmaAcademia && gapAntes < deslAntes.tempoMinutos) {
        continue;
      }
      if (
        deslDepois &&
        !deslDepois.mesmaAcademia &&
        gapDepois < deslDepois.tempoMinutos
      ) {
        continue;
      }

      const coladoAntesMesma =
        Boolean(deslAntes?.mesmaAcademia) && gapAntes <= 30;
      const coladoDepoisMesma =
        Boolean(deslDepois?.mesmaAcademia) && gapDepois <= 30;

      const coladoAntesProxima =
        Boolean(deslAntes && !deslAntes.mesmaAcademia) && gapAntes <= 45;
      const coladoDepoisProxima =
        Boolean(deslDepois && !deslDepois.mesmaAcademia) && gapDepois <= 45;

      let prioridade: 1 | 2 | 3 = 3;
      let mesmaAcademia = false;
      let badgeTipo: "positive" | "warning" | "neutral" = "neutral";
      let badgeTexto = "Janela livre na sua jornada";
      // Leve preferência para dias mais próximos dentro dos 14 dias
      let score = (aulasDoDia.length > 0 ? 40 : 15) - offset * 0.6;

      if (coladoAntesMesma || coladoDepoisMesma) {
        prioridade = 1;
        mesmaAcademia = true;
        badgeTipo = "positive";
        if (coladoAntesMesma && anterior) {
          badgeTexto = `★ 0 min deslocamento • Logo após ${anterior.alunoPrimeiroNome}`;
          score = 120 - gapAntes * 0.2 - offset * 0.8;
        } else if (posterior) {
          badgeTexto = `★ 0 min deslocamento • Antes de ${posterior.alunoPrimeiroNome}`;
          score = 118 - gapDepois * 0.2 - offset * 0.8;
        }
      } else if (coladoAntesProxima || coladoDepoisProxima) {
        prioridade = 2;
        badgeTipo = "warning";
        const usarAntes =
          coladoAntesProxima &&
          (!coladoDepoisProxima ||
            deslAntes!.tempoMinutos <= deslDepois!.tempoMinutos);
        const refDesl = usarAntes ? deslAntes! : deslDepois!;
        const refLocal = usarAntes ? anterior?.local?.nome : posterior?.local?.nome;
        badgeTexto = `~${refDesl.tempoMinutos} min de carro de ${refLocal ?? "academia vizinha"}`;
        score = 85 - refDesl.tempoMinutos - offset * 0.8;
      } else if (startMin % 60 === 0) {
        score += 5;
      }

      const dataObj = new Date(dia);
      dataObj.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);

      candidatos.push({
        id: `${dateKey}-${minutesToHHMM(startMin)}`,
        dateKey,
        diaCompleto,
        dataDdMm,
        horaInicio: minutesToHHMM(startMin),
        horaFim: minutesToHHMM(endMin),
        dataHoraInicio: dataObj.toISOString(),
        duracaoMinutos,
        mesmaAcademia,
        prioridade,
        badgeTipo,
        badgeTexto,
        score,
      });
    }
  }

  candidatos.sort((a, b) => {
    if (a.prioridade !== b.prioridade) return a.prioridade - b.prioridade;
    return b.score - a.score;
  });

  // Top 5 diversificando os dias para dar boas opções ao aluno
  const top5: SugestaoReposicao[] = [];
  const diasUsados = new Set<string>();
  const idsUsados = new Set<string>();

  for (const item of candidatos) {
    if (top5.length >= 5) break;
    if (diasUsados.has(item.dateKey)) continue;
    top5.push(item);
    diasUsados.add(item.dateKey);
    idsUsados.add(item.id);
  }

  if (top5.length < 5) {
    for (const item of candidatos) {
      if (top5.length >= 5) break;
      if (idsUsados.has(item.id)) continue;
      top5.push(item);
      idsUsados.add(item.id);
    }
  }

  return top5;
}
