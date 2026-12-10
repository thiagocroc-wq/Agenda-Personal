import {
  ConfiguracoesPersonal,
  DiaSemanaKey,
  JornadaDia,
  JornadaSemanal,
  TipoPlanoAluno,
  TipoTaxaLocal,
} from "@/types";

export const DIAS_SEMANA_LISTA: {
  key: DiaSemanaKey;
  label: string;
  labelCompleto: string;
}[] = [
  { key: "seg", label: "Seg", labelCompleto: "Segunda" },
  { key: "ter", label: "Ter", labelCompleto: "Terça" },
  { key: "qua", label: "Qua", labelCompleto: "Quarta" },
  { key: "qui", label: "Qui", labelCompleto: "Quinta" },
  { key: "sex", label: "Sex", labelCompleto: "Sexta" },
  { key: "sab", label: "Sáb", labelCompleto: "Sábado" },
  { key: "dom", label: "Dom", labelCompleto: "Domingo" },
];

export function buildDefaultJornadaSemanal(): JornadaSemanal {
  return {
    seg: { ativo: true, inicio: "06:00", fim: "21:00", metaHoras: 8 },
    ter: { ativo: true, inicio: "06:00", fim: "21:00", metaHoras: 8 },
    qua: { ativo: true, inicio: "06:00", fim: "21:00", metaHoras: 8 },
    qui: { ativo: true, inicio: "06:00", fim: "21:00", metaHoras: 8 },
    sex: { ativo: true, inicio: "06:00", fim: "21:00", metaHoras: 8 },
    sab: { ativo: true, inicio: "07:00", fim: "13:00", metaHoras: 5 },
    dom: { ativo: false, inicio: "08:00", fim: "12:00", metaHoras: 4 },
  };
}

export function getJornadaDoDia(
  config: ConfiguracoesPersonal | null | undefined,
  diaKey: DiaSemanaKey
): JornadaDia {
  if (config?.jornadaSemanal?.[diaKey]) {
    return config.jornadaSemanal[diaKey];
  }
  const fallback = buildDefaultJornadaSemanal()[diaKey];
  if (!config) return fallback;

  const ativo = Array.isArray(config.diasTrabalho)
    ? config.diasTrabalho.includes(diaKey)
    : fallback.ativo;
  return {
    ativo,
    inicio: config.horarioInicioExpediente || fallback.inicio,
    fim: config.horarioFimExpediente || fallback.fim,
    metaHoras: config.metaHorasDiarias || fallback.metaHoras,
  };
}

export function getDiaSemanaKey(date: Date): DiaSemanaKey {
  const map: DiaSemanaKey[] = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
  return map[date.getDay()];
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatCurrencyInput(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function maskCurrencyInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  const numeric = parseInt(digits, 10) / 100;
  return numeric.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseCurrencyInput(masked: string): number {
  const digits = masked.replace(/\D/g, "");
  if (!digits) return 0;
  return parseInt(digits, 10) / 100;
}

export function formatCurrencyCompact(value: number): string {
  const isInteger = Number.isInteger(value);
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: isInteger ? 0 : 2,
    maximumFractionDigits: isInteger ? 0 : 2,
  }).format(value);
}

export function formatTime(isoDate: string): string {
  const date = new Date(isoDate);
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatEndTime(isoDate: string, durationMinutes: number): string {
  const date = new Date(isoDate);
  date.setMinutes(date.getMinutes() + durationMinutes);
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateKeyToDate(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isoToDateKey(isoDate: string): string {
  return toDateKey(new Date(isoDate));
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function getInitials(nome: string): string {
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatWeekdayShort(date: Date): string {
  return date
    .toLocaleDateString("pt-BR", { weekday: "short" })
    .replace(".", "")
    .slice(0, 3);
}

export function formatHeroDatePtBR(date: Date): string {
  const weekday = date
    .toLocaleDateString("pt-BR", { weekday: "long" })
    .split("-")[0];
  const weekdayCap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  const day = date.getDate();
  const monthShort = date
    .toLocaleDateString("pt-BR", { month: "short" })
    .replace(".", "");
  const monthCap = monthShort.charAt(0).toUpperCase() + monthShort.slice(1);
  return `${weekdayCap}, ${day} ${monthCap}`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  }).replace(".", "");
}

export function formatFullDatePtBR(date: Date): string {
  const formatted = date.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

/**
 * Retorna os 7 dias da semana (Seg a Dom) contendo a data de referência.
 */
export function getWeekDays(referenceDate: Date = new Date()): Date[] {
  const base = new Date(referenceDate);
  base.setHours(0, 0, 0, 0);
  const dayOfWeek = base.getDay(); // 0 = domingo, 1 = segunda
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMonday);

  return Array.from({ length: 7 }, (_, index) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + index);
    return d;
  });
}

/**
 * Retorna Seg a Sáb da semana contendo a data de referência.
 */
export function getWeekDaysMonToSat(referenceDate: Date = new Date()): Date[] {
  return getWeekDays(referenceDate).slice(0, 6);
}

export function stripNonDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatWhatsappMask(value: string): string {
  const digits = stripNonDigits(value).slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function buildWhatsappUrl(phone: string, text?: string): string {
  const digits = stripNonDigits(phone);
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${withCountry}${query}`;
}

export function formatPlanoResumo(
  tipoPlano: TipoPlanoAluno,
  valorPlano: number,
  aulasNoPacote?: number
): string {
  const valor = formatCurrencyCompact(valorPlano);
  if (tipoPlano === "hora_avulsa") return `${valor}/h`;
  if (tipoPlano === "pacote") {
    return aulasNoPacote ? `Pacote ${aulasNoPacote}x • ${valor}` : `Pacote • ${valor}`;
  }
  return `${valor}/mês`;
}

export function formatPlanoLabel(tipoPlano: TipoPlanoAluno): string {
  switch (tipoPlano) {
    case "hora_avulsa":
      return "Hora avulsa";
    case "pacote":
      return "Pacote de aulas";
    case "mensalidade":
      return "Mensalidade";
  }
}

export function formatTaxaLocal(tipoTaxa: TipoTaxaLocal, valorTaxa: number): string {
  if (tipoTaxa === "nenhuma" || valorTaxa <= 0) return "Sem taxa";
  const valor = formatCurrencyCompact(valorTaxa);
  switch (tipoTaxa) {
    case "fixa_mensal":
      return `${valor}/mês`;
    case "por_aluno":
      return `${valor}/aluno`;
    case "por_aula":
      return `${valor}/aula`;
    default:
      return "Sem taxa";
  }
}

export function getCompetenciaAtual(): string {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
}
