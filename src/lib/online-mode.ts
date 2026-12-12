import type { Local } from "@/types";

export const ONLINE_LOCAL_ID = "__online__";
export const ONLINE_LOCAL_LABEL = "Online";

export function isOnlineLocalId(id?: string | null): boolean {
  return id === ONLINE_LOCAL_ID;
}

export function isAulaOnline(input?: {
  localId?: string | null;
  local?: { id?: string | null; nome?: string | null } | null;
} | null): boolean {
  if (!input) return false;
  if (isOnlineLocalId(input.localId) || isOnlineLocalId(input.local?.id)) {
    return true;
  }
  const nome = (input.local?.nome ?? "").trim().toLowerCase();
  return nome === "online" || nome === "aula online";
}

export function buildOnlineLocal(ref?: Local | null): Local {
  return {
    id: ONLINE_LOCAL_ID,
    nome: ONLINE_LOCAL_LABEL,
    endereco: "Atendimento online (sem deslocamento)",
    latitude: ref?.latitude ?? 0,
    longitude: ref?.longitude ?? 0,
  } as Local;
}
