import { NextResponse } from "next/server";
import {
  createUserSupabaseClient,
  ensureVapidConfigured,
  extractBearerToken,
  getSupabaseUrlAndAnon,
  sendWebPush,
  StoredPushSubscription,
} from "@/lib/webPushServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const vapidCheck = ensureVapidConfigured();
    if (!vapidCheck.ok) {
      return NextResponse.json({ error: vapidCheck.error }, { status: 500 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      subscription?: StoredPushSubscription | null;
    };

    let targets: StoredPushSubscription[] = [];
    const token = extractBearerToken(request);
    const sb =
      token && getSupabaseUrlAndAnon() ? createUserSupabaseClient(token) : null;

    if (sb && token) {
      const { data: userData } = await sb.auth.getUser(token);
      if (userData.user) {
        const { data: rows } = await sb
          .from("push_subscriptions")
          .select("endpoint, p256dh, auth")
          .eq("user_id", userData.user.id);

        if (rows && rows.length > 0) {
          targets = rows as StoredPushSubscription[];
        }
      }
    }

    // Fallback para a assinatura enviada diretamente pelo aparelho atual
    if (
      targets.length === 0 &&
      body.subscription?.endpoint &&
      body.subscription?.p256dh &&
      body.subscription?.auth
    ) {
      targets = [body.subscription];
    }

    if (targets.length === 0) {
      return NextResponse.json(
        {
          error:
            "Nenhum aparelho ativo encontrado. Toque em 'Ativar notificações neste celular' primeiro.",
        },
        { status: 400 }
      );
    }

    let sent = 0;
    const expiredEndpoints: string[] = [];
    const errors: string[] = [];

    for (const sub of targets) {
      const res = await sendWebPush(sub, {
        title: "Eu! Personal! • Notificação de teste",
        body: "Tudo certo! Seus alertas de agenda, trânsito e recebimentos chegarão por aqui.",
        url: "/?tab=agenda",
        tag: `eu-personal-test-${Date.now()}`,
      });

      if (res.ok) {
        sent += 1;
      } else {
        if (res.expired) expiredEndpoints.push(sub.endpoint);
        if (res.error) errors.push(res.error);
      }
    }

    if (sb && expiredEndpoints.length > 0) {
      await sb
        .from("push_subscriptions")
        .delete()
        .in("endpoint", expiredEndpoints);
    }

    if (sent === 0) {
      const motivo =
        errors[0] ||
        "Não foi possível entregar a notificação. Reative as notificações neste aparelho.";
      return NextResponse.json({ error: motivo }, { status: 500 });
    }

    return NextResponse.json({ ok: true, sent });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao enviar notificação de teste.",
      },
      { status: 500 }
    );
  }
}
