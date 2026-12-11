import { createClient, SupabaseClient } from "@supabase/supabase-js";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface StoredPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loadWebPush(): any {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
  const mod = require("web-push");
  return mod?.default ?? mod;
}

export function ensureVapidConfigured(): { ok: boolean; error?: string } {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:contato@eupersonal.app";

  if (!publicKey || !privateKey) {
    return {
      ok: false,
      error:
        "Chaves VAPID não configuradas no ambiente (NEXT_PUBLIC_VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY).",
    };
  }

  try {
    const webpush = loadWebPush();
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Erro ao configurar VAPID: ${err.message}`
          : "Erro ao configurar chaves VAPID.",
    };
  }
}

export async function sendWebPush(
  sub: StoredPushSubscription,
  payload: PushPayload
): Promise<{ ok: boolean; expired?: boolean; error?: string }> {
  const cfg = ensureVapidConfigured();
  if (!cfg.ok) {
    return { ok: false, error: cfg.error };
  }

  try {
    const webpush = loadWebPush();
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      },
      JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url || "/?tab=agenda",
        tag: payload.tag || "eu-personal-push",
        icon: payload.icon || "/icon-192x192.png",
        badge: payload.badge || "/icon-192x192.png",
      })
    );
    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 0;
    const errBody =
      typeof err === "object" && err !== null && "body" in err
        ? String((err as { body?: unknown }).body || "").trim()
        : "";
    if (statusCode === 404 || statusCode === 410) {
      return {
        ok: false,
        expired: true,
        error: `Assinatura expirada (HTTP ${statusCode}). Desative e ative as notificações novamente.`,
      };
    }
    const baseMsg = err instanceof Error ? err.message : "Erro ao enviar push.";
    const detail = [
      statusCode ? `HTTP ${statusCode}` : "",
      baseMsg,
      errBody && !baseMsg.includes(errBody) ? errBody : "",
    ]
      .filter(Boolean)
      .join(" — ");
    return {
      ok: false,
      error: detail || "Erro desconhecido ao enviar notificação Push.",
    };
  }
}

export function getSupabaseUrlAndAnon(): {
  url: string;
  anonKey: string;
} | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "";
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function createUserSupabaseClient(
  accessToken: string
): SupabaseClient | null {
  const creds = getSupabaseUrlAndAnon();
  if (!creds) return null;
  return createClient(creds.url, creds.anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function createAdminSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "";
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  return auth.slice(7).trim() || null;
}
