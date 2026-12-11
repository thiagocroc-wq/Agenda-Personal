import { NextResponse } from "next/server";
import {
  createUserSupabaseClient,
  extractBearerToken,
  getSupabaseUrlAndAnon,
} from "@/lib/webPushServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      endpoint?: string;
      p256dh?: string;
      auth?: string;
    };

    if (!body?.endpoint || !body?.p256dh || !body?.auth) {
      return NextResponse.json(
        { error: "Dados de assinatura Push inválidos." },
        { status: 400 }
      );
    }

    if (!getSupabaseUrlAndAnon()) {
      return NextResponse.json({ ok: true, mode: "local" });
    }

    const token = extractBearerToken(request);
    if (!token) {
      return NextResponse.json(
        { error: "Faça login para salvar as notificações na sua conta." },
        { status: 401 }
      );
    }

    const sb = createUserSupabaseClient(token);
    if (!sb) {
      return NextResponse.json(
        { error: "Supabase não configurado." },
        { status: 500 }
      );
    }

    const { data: userData, error: userErr } = await sb.auth.getUser(token);
    if (userErr || !userData.user) {
      return NextResponse.json(
        { error: "Sessão expirada. Faça login novamente." },
        { status: 401 }
      );
    }

    const { error } = await sb.from("push_subscriptions").upsert(
      {
        user_id: userData.user.id,
        endpoint: body.endpoint,
        p256dh: body.p256dh,
        auth: body.auth,
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      return NextResponse.json(
        { error: `Erro ao salvar assinatura no Supabase: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao registrar assinatura Push.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      endpoint?: string;
    };

    if (!body?.endpoint) {
      return NextResponse.json(
        { error: "Endpoint não informado." },
        { status: 400 }
      );
    }

    if (!getSupabaseUrlAndAnon()) {
      return NextResponse.json({ ok: true, mode: "local" });
    }

    const token = extractBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const sb = createUserSupabaseClient(token);
    if (!sb) {
      return NextResponse.json({ ok: true });
    }

    const { data: userData } = await sb.auth.getUser(token);
    if (!userData.user) {
      return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
    }

    await sb
      .from("push_subscriptions")
      .delete()
      .eq("user_id", userData.user.id)
      .eq("endpoint", body.endpoint);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro interno ao remover assinatura Push.",
      },
      { status: 500 }
    );
  }
}
