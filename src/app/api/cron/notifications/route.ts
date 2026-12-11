import { NextResponse } from "next/server";
import {
  createAdminSupabaseClient,
  ensureVapidConfigured,
  PushPayload,
  sendWebPush,
  StoredPushSubscription,
} from "@/lib/webPushServer";
import { PreferenciasNotificacoes } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PREFS: PreferenciasNotificacoes = {
  ativadasNoAparelho: true,
  recebimentosDoDia: { ativo: true, horario: "06:00" },
  atrasoPagamento: { ativo: true, horario: "08:00" },
  resumoAgendaMatinal: { ativo: true },
  alertaTransito: { ativo: true, antecedenciaMinutos: 30 },
  checkinEsquecido: { ativo: true },
  acumuloReposicao: { ativo: true },
};

function mergePrefs(
  raw?: Partial<PreferenciasNotificacoes> | null
): PreferenciasNotificacoes {
  if (!raw || typeof raw !== "object") return DEFAULT_PREFS;
  return {
    ativadasNoAparelho: raw.ativadasNoAparelho ?? true,
    recebimentosDoDia: {
      ativo: raw.recebimentosDoDia?.ativo ?? true,
      horario: raw.recebimentosDoDia?.horario || "06:00",
    },
    atrasoPagamento: {
      ativo: raw.atrasoPagamento?.ativo ?? true,
      horario: raw.atrasoPagamento?.horario || "08:00",
    },
    resumoAgendaMatinal: {
      ativo: raw.resumoAgendaMatinal?.ativo ?? true,
    },
    alertaTransito: {
      ativo: raw.alertaTransito?.ativo ?? true,
      antecedenciaMinutos:
        typeof raw.alertaTransito?.antecedenciaMinutos === "number"
          ? raw.alertaTransito.antecedenciaMinutos
          : 30,
    },
    checkinEsquecido: {
      ativo: raw.checkinEsquecido?.ativo ?? true,
    },
    acumuloReposicao: {
      ativo: raw.acumuloReposicao?.ativo ?? true,
    },
  };
}

function getSaoPauloParts(date: Date): {
  dateKey: string; // YYYY-MM-DD
  hour: string; // HH
  minute: string; // mm
  hhmm: string; // HH:mm
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = get("hour") === "24" ? "00" : get("hour");
  const minute = get("minute");
  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    hhmm: `${hour}:${minute}`,
  };
}

function formatBRL(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function hourMatches(configuredHHMM: string, currentHourSP: string): boolean {
  const configuredHour = (configuredHHMM || "06:00").split(":")[0]?.padStart(2, "0");
  return configuredHour === currentHourSP;
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = request.headers.get("authorization") || "";
    const urlSecret = new URL(request.url).searchParams.get("secret") || "";
    const isAuthorized =
      authHeader === `Bearer ${cronSecret}` || urlSecret === cronSecret;
    if (!isAuthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const vapidCheck = ensureVapidConfigured();
  if (!vapidCheck.ok) {
    return NextResponse.json({ error: vapidCheck.error }, { status: 500 });
  }

  const sb = createAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY não configurada para o motor agendado de notificações.",
      },
      { status: 500 }
    );
  }

  const agora = new Date();
  const spAgora = getSaoPauloParts(agora);
  const ontemDate = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
  const spOntem = getSaoPauloParts(ontemDate);

  const { data: subsRows, error: subsErr } = await sb
    .from("push_subscriptions")
    .select("user_id, endpoint, p256dh, auth");

  if (subsErr) {
    return NextResponse.json(
      { error: `Erro ao consultar subscriptions: ${subsErr.message}` },
      { status: 500 }
    );
  }

  if (!subsRows || subsRows.length === 0) {
    return NextResponse.json({
      ok: true,
      saoPauloNow: `${spAgora.dateKey} ${spAgora.hhmm}`,
      usersProcessed: 0,
      notificationsSent: 0,
    });
  }

  // Agrupa subscriptions por personal (user_id)
  const subsByUser = new Map<string, StoredPushSubscription[]>();
  for (const row of subsRows) {
    const list = subsByUser.get(row.user_id) ?? [];
    list.push({
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
    });
    subsByUser.set(row.user_id, list);
  }

  let totalSent = 0;
  const expiredEndpoints: string[] = [];

  for (const [userId, userSubs] of Array.from(subsByUser.entries())) {
    const [perfilRes, alunosRes, locaisRes, aulasRes, pagsRes] =
      await Promise.all([
        sb
          .from("perfis_personal")
          .select("preferencias_notificacoes")
          .eq("user_id", userId)
          .maybeSingle(),
        sb
          .from("alunos")
          .select("id, nome, local_padrao_id, creditos_reposicao, status")
          .eq("user_id", userId),
        sb.from("locais").select("id, nome").eq("user_id", userId),
        sb
          .from("aulas")
          .select("id, aluno_id, local_id, data_hora_inicio, duracao_minutos, status")
          .eq("user_id", userId)
          .gte(
            "data_hora_inicio",
            new Date(agora.getTime() - 18 * 60 * 60 * 1000).toISOString()
          )
          .lte(
            "data_hora_inicio",
            new Date(agora.getTime() + 30 * 60 * 60 * 1000).toISOString()
          ),
        sb
          .from("pagamentos")
          .select("id, aluno_id, valor, data_vencimento, status")
          .eq("user_id", userId)
          .neq("status", "pago"),
      ]);

    const prefs = mergePrefs(
      perfilRes.data?.preferencias_notificacoes as
        | Partial<PreferenciasNotificacoes>
        | undefined
    );

    const alunos = alunosRes.data ?? [];
    const locais = locaisRes.data ?? [];
    const aulas = aulasRes.data ?? [];
    const pagamentosAbertos = pagsRes.data ?? [];

    const alunosMap = new Map(alunos.map((a) => [a.id, a]));
    const locaisMap = new Map(locais.map((l) => [l.id, l]));

    const payloadsToSend: PushPayload[] = [];

    // 1. RECEBIMENTOS DO DIA (no horário configurado, ex: 06:00)
    if (
      prefs.recebimentosDoDia.ativo &&
      hourMatches(prefs.recebimentosDoDia.horario, spAgora.hour)
    ) {
      const pagHoje = pagamentosAbertos.filter(
        (p) => p.data_vencimento === spAgora.dateKey
      );
      if (pagHoje.length > 0) {
        const totalHoje = pagHoje.reduce(
          (acc, p) => acc + Number(p.valor || 0),
          0
        );
        const nomes = pagHoje
          .map((p) => alunosMap.get(p.aluno_id)?.nome?.split(" ")[0] ?? "Aluno")
          .slice(0, 4)
          .join(", ");
        payloadsToSend.push({
          title: `Recebimentos de hoje • R$ ${formatBRL(totalHoje)}`,
          body: `${pagHoje.length} ${pagHoje.length === 1 ? "aluno" : "alunos"} com vencimento hoje: ${nomes}. Toque para ver no Financeiro.`,
          url: "/?tab=financeiro",
          tag: `recebimentos-${spAgora.dateKey}`,
        });
      }
    }

    // 2. RESUMO DA AGENDA MATINAL (no mesmo horário matinal de recebimentosDoDia)
    if (
      prefs.resumoAgendaMatinal.ativo &&
      hourMatches(prefs.recebimentosDoDia.horario, spAgora.hour)
    ) {
      const aulasHoje = aulas
        .filter(
          (a) =>
            a.status === "agendada" &&
            getSaoPauloParts(new Date(a.data_hora_inicio)).dateKey ===
              spAgora.dateKey
        )
        .sort(
          (a, b) =>
            new Date(a.data_hora_inicio).getTime() -
            new Date(b.data_hora_inicio).getTime()
        );

      if (aulasHoje.length > 0) {
        const primeira = aulasHoje[0];
        const alunoPrim = alunosMap.get(primeira.aluno_id);
        const localPrim =
          locaisMap.get(primeira.local_id) ??
          (alunoPrim?.local_padrao_id
            ? locaisMap.get(alunoPrim.local_padrao_id)
            : undefined);
        const horaPrim = getSaoPauloParts(
          new Date(primeira.data_hora_inicio)
        ).hhmm;

        payloadsToSend.push({
          title: `Agenda de hoje: ${aulasHoje.length} ${aulasHoje.length === 1 ? "aula" : "aulas"}`,
          body: `Sua primeira aula é com ${alunoPrim?.nome ?? "aluno"} às ${horaPrim} (${localPrim?.nome ?? "Academia"}).`,
          url: "/?tab=agenda",
          tag: `agenda-matinal-${spAgora.dateKey}`,
        });
      }
    }

    // 3. ATRASO DE PAGAMENTO (no horário configurado, ex: 08:00)
    if (
      prefs.atrasoPagamento.ativo &&
      hourMatches(prefs.atrasoPagamento.horario, spAgora.hour)
    ) {
      const atrasados = pagamentosAbertos
        .filter((p) => p.data_vencimento <= spOntem.dateKey)
        .sort((a, b) => (b.data_vencimento > a.data_vencimento ? 1 : -1));

      if (atrasados.length > 0) {
        const principal = atrasados[0];
        const nomeAluno =
          alunosMap.get(principal.aluno_id)?.nome ?? "Aluno";
        const extra =
          atrasados.length > 1
            ? ` (+${atrasados.length - 1} outro${atrasados.length > 2 ? "s" : ""})`
            : "";
        payloadsToSend.push({
          title: "Pagamento em atraso",
          body: `O pagamento de ${nomeAluno} (R$ ${formatBRL(Number(principal.valor || 0))}) venceu e segue em aberto${extra}.`,
          url: "/?tab=financeiro",
          tag: `atraso-${spAgora.dateKey}`,
        });
      }
    }

    // 4. CHECK-IN ESQUECIDO (aulas encerradas entre 30 e 120 min atrás ainda 'agendada')
    if (prefs.checkinEsquecido.ativo) {
      const esquecidas = aulas.filter((a) => {
        if (a.status !== "agendada") return false;
        const endMs =
          new Date(a.data_hora_inicio).getTime() +
          Number(a.duracao_minutos || 60) * 60_000;
        const diffMin = (agora.getTime() - endMs) / 60_000;
        return diffMin >= 30 && diffMin < 120;
      });

      if (esquecidas.length > 0) {
        const aula = esquecidas[0];
        const nomeAluno = alunosMap.get(aula.aluno_id)?.nome ?? "aluno";
        const horaAula = getSaoPauloParts(new Date(aula.data_hora_inicio)).hhmm;
        payloadsToSend.push({
          title: "Check-in pendente",
          body: `A aula de ${nomeAluno} (${horaAula}) já terminou. Toque para marcar o check-in.`,
          url: "/?tab=agenda",
          tag: `checkin-${aula.id}`,
        });
      }
    }

    // 5. ALERTA DE TRÂNSITO PRÓXIMO (aula nos próximos antecedenciaMinutos..60min em local diferente)
    if (prefs.alertaTransito.ativo) {
      const aulasHojeOrdenadas = aulas
        .filter(
          (a) =>
            (a.status === "agendada" || a.status === "realizada") &&
            getSaoPauloParts(new Date(a.data_hora_inicio)).dateKey ===
              spAgora.dateKey
        )
        .sort(
          (a, b) =>
            new Date(a.data_hora_inicio).getTime() -
            new Date(b.data_hora_inicio).getTime()
        );

      const janelaMaxMin = Math.max(
        60,
        prefs.alertaTransito.antecedenciaMinutos
      );

      for (let i = 0; i < aulasHojeOrdenadas.length; i++) {
        const curr = aulasHojeOrdenadas[i];
        if (curr.status !== "agendada") continue;
        const diffAteInicioMin =
          (new Date(curr.data_hora_inicio).getTime() - agora.getTime()) /
          60_000;
        if (diffAteInicioMin <= 0 || diffAteInicioMin > janelaMaxMin) continue;

        const prev = i > 0 ? aulasHojeOrdenadas[i - 1] : null;
        if (prev && prev.local_id !== curr.local_id) {
          const alunoCurr = alunosMap.get(curr.aluno_id);
          const localCurr = locaisMap.get(curr.local_id);
          const horaCurr = getSaoPauloParts(
            new Date(curr.data_hora_inicio)
          ).hhmm;
          payloadsToSend.push({
            title: `Deslocamento próximo • ${horaCurr}`,
            body: `Sua próxima aula é com ${alunoCurr?.nome ?? "aluno"} na ${localCurr?.nome ?? "outra academia"}. Confira o trânsito antes de sair.`,
            url: "/?tab=agenda",
            tag: `transito-${curr.id}`,
          });
          break;
        }
      }
    }

    // 6. ACÚMULO DE CRÉDITOS DE REPOSIÇÃO (no horário de atrasoPagamento, ex: 08:00)
    if (
      prefs.acumuloReposicao.ativo &&
      hourMatches(prefs.atrasoPagamento.horario, spAgora.hour)
    ) {
      const comAcumulo = alunos.filter(
        (a) => a.status === "ativo" && Number(a.creditos_reposicao || 0) >= 2
      );
      if (comAcumulo.length > 0) {
        const nomes = comAcumulo
          .map((a) => `${a.nome.split(" ")[0]} (${a.creditos_reposicao})`)
          .slice(0, 3)
          .join(", ");
        payloadsToSend.push({
          title: "Créditos de reposição acumulados",
          body: `${nomes} têm reposições acumuladas. Toque para encaixar na agenda.`,
          url: "/?tab=encaixe",
          tag: `reposicao-${spAgora.dateKey}`,
        });
      }
    }

    // Dispara todos os payloads gerados para todos os aparelhos do personal
    for (const payload of payloadsToSend) {
      for (const sub of userSubs) {
        const res = await sendWebPush(sub, payload);
        if (res.ok) {
          totalSent += 1;
        } else if (res.expired) {
          expiredEndpoints.push(sub.endpoint);
        }
      }
    }
  }

  if (expiredEndpoints.length > 0) {
    await sb
      .from("push_subscriptions")
      .delete()
      .in("endpoint", Array.from(new Set(expiredEndpoints)));
  }

  return NextResponse.json({
    ok: true,
    saoPauloNow: `${spAgora.dateKey} ${spAgora.hhmm}`,
    usersProcessed: subsByUser.size,
    notificationsSent: totalSent,
    expiredCleaned: expiredEndpoints.length,
  });
}
