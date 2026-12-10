import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export interface SerializedPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function getNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function serializeSubscription(
  sub: PushSubscription
): SerializedPushSubscription | null {
  const json = sub.toJSON();
  const endpoint = json.endpoint || sub.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, p256dh, auth };
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToPushNotifications(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      error:
        "Seu navegador não suporta notificações Push. No iPhone, instale o app na Tela de Início (Compartilhar → Adicionar à Tela de Início).",
    };
  }

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidPublicKey) {
    return {
      ok: false,
      error:
        "Chave pública VAPID não configurada no servidor (NEXT_PUBLIC_VAPID_PUBLIC_KEY).",
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        ok: false,
        error:
          permission === "denied"
            ? "Permissão negada no aparelho. Ative as notificações nas configurações do navegador/app."
            : "Permissão de notificação não foi concedida.",
      };
    }

    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const appServerKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const serialized = serializeSubscription(subscription);
    if (!serialized) {
      return {
        ok: false,
        error: "Não foi possível ler as chaves da assinatura Push do aparelho.",
      };
    }

    const headers = await getAuthHeaders();
    const res = await fetch("/api/notifications/subscribe", {
      method: "POST",
      headers,
      body: JSON.stringify(serialized),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return {
        ok: false,
        error:
          data?.error ||
          "Não foi possível salvar a assinatura de notificação no servidor.",
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro inesperado ao ativar notificações neste aparelho.",
    };
  }
}

export async function unsubscribeFromPushNotifications(): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!isPushSupported()) return { ok: true };
  try {
    const sub = await getExistingPushSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      const headers = await getAuthHeaders();
      await fetch("/api/notifications/subscribe", {
        method: "DELETE",
        headers,
        body: JSON.stringify({ endpoint }),
      });
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro ao desativar notificações neste aparelho.",
    };
  }
}

export async function sendTestPushNotification(): Promise<{
  ok: boolean;
  error?: string;
  sent?: number;
}> {
  try {
    const existing = await getExistingPushSubscription();
    const serialized = existing ? serializeSubscription(existing) : null;

    const headers = await getAuthHeaders();
    const res = await fetch("/api/notifications/test", {
      method: "POST",
      headers,
      body: JSON.stringify({
        subscription: serialized,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error:
          data?.error ||
          "Não foi possível enviar a notificação de teste agora.",
      };
    }

    return { ok: true, sent: data?.sent ?? 1 };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro de conexão ao disparar notificação de teste.",
    };
  }
}
