import {
  Aluno,
  Aula,
  Local,
  Pagamento,
  PreferenciasNotificacoes,
} from "@/types";
import {
  formatCurrency,
  formatTime,
  isoToDateKey,
  toDateKey,
} from "@/lib/format";
import { normalizePreferenciasNotificacoes } from "@/services/database";

export type CategoriaAlertaDiario =
  | "recebimentos"
  | "atraso"
  | "agenda"
  | "checkin"
  | "reposicao"
  | "teste";

export interface AlertaDiario {
  id: string;
  categoria: CategoriaAlertaDiario;
  titulo: string;
  descricao: string;
  acaoLabel: "Ver" | "Cobrar" | "Check-in";
  destinoUrl: string;
  tom: "mint" | "amber";
  lido: boolean;
  criadoEm: string;
}

export interface ResultadoVerificacaoAlertas {
  alertas: AlertaDiario[];
  primeiraAberturaDoDia: boolean;
}

function getDailyStorageKey(userId: string): string {
  return `eupersonal_alerta_diario_${userId || "local"}`;
}

export function gerarAlertasAtivosDoDia(params: {
  aulas: Aula[];
  pagamentos: Pagamento[];
  alunos: Aluno[];
  locais: Local[];
  preferencias?: Partial<PreferenciasNotificacoes> | null;
}): AlertaDiario[] {
  const { aulas, pagamentos, alunos, locais, preferencias } = params;
  const prefs = normalizePreferenciasNotificacoes(preferencias);

  const agora = new Date();
  const agoraMs = agora.getTime();
  const hojeKey = toDateKey(agora);
  const ontemDate = new Date(agora);
  ontemDate.setDate(ontemDate.getDate() - 1);
  const ontemKey = toDateKey(ontemDate);
  const agoraIso = agora.toISOString();

  const alunosMap = new Map(alunos.map((a) => [a.id, a]));
  const locaisMap = new Map(locais.map((l) => [l.id, l]));
  const abertos = pagamentos.filter((p) => p.status !== "pago");

  const alertas: AlertaDiario[] = [];

  // 1. Recebimentos do dia
  if (prefs.recebimentosDoDia.ativo) {
    const deHoje = abertos.filter((p) => p.dataVencimento === hojeKey);
    if (deHoje.length > 0) {
      const total = deHoje.reduce((acc, p) => acc + p.valor, 0);
      const nomes = deHoje
        .map((p) => alunosMap.get(p.alunoId)?.nome.split(" ")[0] ?? "Aluno")
        .slice(0, 4)
        .join(", ");
      const extra = deHoje.length > 4 ? ` +${deHoje.length - 4}` : "";
      alertas.push({
        id: `alerta-receb-${hojeKey}`,
        categoria: "recebimentos",
        titulo: `Recebimentos de hoje • ${formatCurrency(total)}`,
        descricao: `${deHoje.length} ${deHoje.length === 1 ? "aluno vence" : "alunos vencem"} hoje: ${nomes}${extra}.`,
        acaoLabel: "Ver",
        destinoUrl: "/financeiro",
        tom: "mint",
        lido: false,
        criadoEm: agoraIso,
      });
    }
  }

  // 2. Atrasos de pagamento
  if (prefs.atrasoPagamento.ativo) {
    const atrasados = abertos.filter((p) => p.dataVencimento < hojeKey);
    if (atrasados.length > 0) {
      const totalAtraso = atrasados.reduce((acc, p) => acc + p.valor, 0);
      const nomes = atrasados
        .map((p) => alunosMap.get(p.alunoId)?.nome.split(" ")[0] ?? "Aluno")
        .slice(0, 3)
        .join(", ");
      const extra = atrasados.length > 3 ? ` +${atrasados.length - 3}` : "";
      alertas.push({
        id: `alerta-atraso-${hojeKey}`,
        categoria: "atraso",
        titulo: `${atrasados.length} ${atrasados.length === 1 ? "pagamento em atraso" : "pagamentos em atraso"} • ${formatCurrency(totalAtraso)}`,
        descricao: `Em aberto: ${nomes}${extra}. Toque para enviar lembrete.`,
        acaoLabel: "Cobrar",
        destinoUrl: "/financeiro",
        tom: "amber",
        lido: false,
        criadoEm: agoraIso,
      });
    }
  }

  // 3. Resumo da agenda de hoje
  if (prefs.resumoAgendaMatinal.ativo) {
    const aulasHoje = aulas
      .filter(
        (a) =>
          a.status === "agendada" && isoToDateKey(a.dataHoraInicio) === hojeKey
      )
      .sort(
        (a, b) =>
          new Date(a.dataHoraInicio).getTime() -
          new Date(b.dataHoraInicio).getTime()
      );

    if (aulasHoje.length > 0) {
      const primeira = aulasHoje[0];
      const alunoPrim = alunosMap.get(primeira.alunoId);
      const localPrim =
        locaisMap.get(primeira.localId) ??
        (alunoPrim?.localPadraoId
          ? locaisMap.get(alunoPrim.localPadraoId)
          : undefined);
      alertas.push({
        id: `alerta-agenda-${hojeKey}`,
        categoria: "agenda",
        titulo: `Agenda de hoje: ${aulasHoje.length} ${aulasHoje.length === 1 ? "aula" : "aulas"}`,
        descricao: `Primeira aula com ${alunoPrim?.nome.split(" ")[0] ?? "aluno"} às ${formatTime(primeira.dataHoraInicio)} (${localPrim?.nome ?? "Academia"}).`,
        acaoLabel: "Ver",
        destinoUrl: "/",
        tom: "mint",
        lido: false,
        criadoEm: agoraIso,
      });
    }
  }

  // 4. Check-ins pendentes (ontem ou hoje já encerrados ainda como 'agendada')
  if (prefs.checkinEsquecido.ativo) {
    const pendentes = aulas
      .filter((a) => {
        if (a.status !== "agendada") return false;
        const key = isoToDateKey(a.dataHoraInicio);
        if (key !== hojeKey && key !== ontemKey) return false;
        const endMs =
          new Date(a.dataHoraInicio).getTime() + a.duracaoMinutos * 60_000;
        return endMs < agoraMs;
      })
      .sort(
        (a, b) =>
          new Date(a.dataHoraInicio).getTime() -
          new Date(b.dataHoraInicio).getTime()
      );

    if (pendentes.length > 0) {
      const primeira = pendentes[0];
      const nome =
        alunosMap.get(primeira.alunoId)?.nome.split(" ")[0] ?? "aluno";
      alertas.push({
        id: `alerta-checkin-${hojeKey}`,
        categoria: "checkin",
        titulo:
          pendentes.length === 1
            ? "1 check-in pendente"
            : `${pendentes.length} check-ins pendentes`,
        descricao: `A aula de ${nome} às ${formatTime(primeira.dataHoraInicio)} já encerrou e segue agendada.`,
        acaoLabel: "Check-in",
        destinoUrl: "/",
        tom: "amber",
        lido: false,
        criadoEm: agoraIso,
      });
    }
  }

  // 5. Reposições acumuladas (alunos ativos com creditosReposicao >= 2)
  if (prefs.acumuloReposicao.ativo) {
    const comAcumulo = alunos.filter(
      (a) => a.status === "ativo" && a.creditosReposicao >= 2
    );
    if (comAcumulo.length > 0) {
      const nomes = comAcumulo
        .map((a) => `${a.nome.split(" ")[0]} (${a.creditosReposicao})`)
        .slice(0, 3)
        .join(", ");
      const extra = comAcumulo.length > 3 ? ` +${comAcumulo.length - 3}` : "";
      alertas.push({
        id: `alerta-reposicao-${hojeKey}`,
        categoria: "reposicao",
        titulo: "Créditos de reposição acumulados",
        descricao: `${nomes}${extra} possuem 2+ aulas para repor. Encaixe na sua rota.`,
        acaoLabel: "Ver",
        destinoUrl: "/encaixe",
        tom: "amber",
        lido: false,
        criadoEm: agoraIso,
      });
    }
  }

  return alertas;
}

export async function verificarAlertasDoDia(params: {
  userId: string;
  aulas: Aula[];
  pagamentos: Pagamento[];
  alunos: Aluno[];
  locais: Local[];
  preferencias?: Partial<PreferenciasNotificacoes> | null;
}): Promise<ResultadoVerificacaoAlertas> {
  const { userId, aulas, pagamentos, alunos, locais, preferencias } = params;
  const alertas = gerarAlertasAtivosDoDia({
    aulas,
    pagamentos,
    alunos,
    locais,
    preferencias,
  });

  if (typeof window === "undefined") {
    return { alertas, primeiraAberturaDoDia: false };
  }

  const hojeKey = toDateKey(new Date());
  const storageKey = getDailyStorageKey(userId);
  const ultimaData = window.localStorage.getItem(storageKey);
  const primeiraAberturaDoDia = ultimaData !== hojeKey;

  if (primeiraAberturaDoDia && alertas.length > 0) {
    window.localStorage.setItem(storageKey, hojeKey);

    // Se a permissão nativa estiver ativa, dispara um resumo consolidado local via Service Worker
    if (
      "Notification" in window &&
      Notification.permission === "granted" &&
      "serviceWorker" in navigator
    ) {
      try {
        await navigator.serviceWorker.register("/sw.js");
        const registration = await navigator.serviceWorker.ready;
        const primeiro = alertas[0];
        const corpoResumo =
          alertas.length === 1
            ? primeiro.descricao
            : `${primeiro.titulo} (+${alertas.length - 1} ${alertas.length - 1 === 1 ? "aviso" : "avisos"} hoje). Toque para abrir.`;

        await registration.showNotification("Eu! Personal! • Resumo de hoje", {
          body: corpoResumo,
          icon: "/icon-192x192.png",
          badge: "/icon-192x192.png",
          tag: `resumo-diario-${hojeKey}`,
          data: {
            url:
              primeiro.destinoUrl === "/financeiro"
                ? "/?tab=financeiro"
                : primeiro.destinoUrl === "/encaixe"
                  ? "/?tab=encaixe"
                  : "/?tab=agenda",
          },
        });
      } catch {
        // Silencioso caso o navegador bloqueie showNotification em primeiro plano
      }
    }
  }

  return { alertas, primeiraAberturaDoDia };
}
