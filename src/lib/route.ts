import { isAulaOnline } from "@/lib/online-mode";
import { ConfiguracoesPersonal, Local } from "@/types";

export interface EstimativaDeslocamento {
  distanciaKm: number;
  tempoMinutos: number;
  custoEstimado: number;
}

/**
 * Calcula distância aproximada em km usando fórmula de Haversine
 * com fator urbano de correção viária (1.28x).
 */
export function calcularDistanciaUrbanaKm(
  origem: Pick<Local, "latitude" | "longitude">,
  destino: Pick<Local, "latitude" | "longitude">
): number {
  const R = 6371;
  const dLat = ((destino.latitude - origem.latitude) * Math.PI) / 180;
  const dLon = ((destino.longitude - origem.longitude) * Math.PI) / 180;

  const lat1 = (origem.latitude * Math.PI) / 180;
  const lat2 = (destino.latitude * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanciaReta = R * c;
  const fatorUrbano = 1.28;

  return Math.round(distanciaReta * fatorUrbano * 10) / 10;
}

export function estimarDeslocamento(
  origem: Local,
  destino: Local,
  config: Pick<ConfiguracoesPersonal, "custoKmDeslocamento" | "velocidadeMediaUrbana">
): EstimativaDeslocamento {
  if (isAulaOnline({ local: origem }) || isAulaOnline({ local: destino })) { return { distanciaKm: 0, tempoMinutos: 0, duracaoMin: 0, custoEstimado: 0, mesmaAcademia: false } as any; }
  if (origem.id === destino.id) {
    return { distanciaKm: 0, tempoMinutos: 0, custoEstimado: 0 };
  }

  const distanciaKm = calcularDistanciaUrbanaKm(origem, destino);
  const velocidade = config.velocidadeMediaUrbana > 0 ? config.velocidadeMediaUrbana : 25;
  const tempoMinutos = Math.max(5, Math.round((distanciaKm / velocidade) * 60));
  const custoEstimado = Math.round(distanciaKm * config.custoKmDeslocamento * 100) / 100;

  return {
    distanciaKm,
    tempoMinutos,
    custoEstimado,
  };
}
