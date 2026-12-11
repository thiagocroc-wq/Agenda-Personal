import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  getAlunos,
  getConfiguracoes,
  getPagamentos,
  normalizePreferenciasNotificacoes,
} from "@/services/database";
import { formatCurrency, toDateKey } from "@/lib/format";

export interface SerializedPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function isIosOutsideStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  if (!isIos) return false;
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return !isStandalone;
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
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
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
  if (isIosOutsideStandalone()) {
    return {
      ok: false,
      error:
        "No iPhone, adicione o app à Tela de Início e abra pelo ícone para ativar notificações",
    };
  }

  if (!isPushSupported()) {
    return {
      ok: false,
      error:
        "Seu navegador não suporta notificações Push. Tente abrir pelo Chrome (Android) ou pela Tela de Início (iPhone).",
    };
  }

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidPublicKey) {
    return {
      ok: false,
      error:
        "Chave pública VAPID não configurada (NEXT_PUBLIC_VAPID_PUBLIC_KEY).",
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
          `Erro HTTP ${res.status} ao salvar a assinatura de notificação no servidor.`,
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
    if (isIosOutsideStandalone()) {
      return {
        ok: false,
        error:
          "No iPhone, adicione o app à Tela de Início e abra pelo ícone para ativar notificações",
      };
    }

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
          `Erro HTTP ${res.status} ao enviar a notificação de teste.`,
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

/**
 * Fallback inteligente em primeiro plano:
 * Ao abrir o app com notificações ativas, se já passou do horário configurado hoje
 * para Recebimentos do dia ou Atraso de pagamento (e ainda não disparou hoje),
 * exibe a notificação nativa imediatamente via Service Worker.
 */
export async function verificarEDispararNotificacoesLocaisDoDia(): Promise<void> {
  if (typeof window === "undefined" || !isPushSupported()) return;
  if (Notification.permission !== "granted") return;

  try {
    const [config, existingSub] = await Promise.all([
      getConfiguracoes(),
      getExistingPushSubscription(),
    ]);
    const prefs = normalizePreferenciasNotificacoes(
      config.preferenciasNotificacoes
    );

    if (!prefs.ativadasNoAparelho && !existingSub) return;

    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;

    const agora = new Date();
    const hojeKey = toDateKey(agora);
    const horaAtualHHMM = `${String(agora.getHours()).padStart(2, "0")}:${String(
      agora.getMinutes()
    ).padStart(2, "0")}`;

    const keyReceb = `eupersonal_notif_fired_${hojeKey}_recebimentos`;
    const keyAtraso = `eupersonal_notif_fired_${hojeKey}_atraso`;

    const precisaChecarReceb =
      prefs.recebimentosDoDia.ativo &&
      horaAtualHHMM >= (prefs.recebimentosDoDia.horario || "06:00") &&
      !window.localStorage.getItem(keyReceb);

    const precisaChecarAtraso =
      prefs.atrasoPagamento.ativo &&
      horaAtualHHMM >= (prefs.atrasoPagamento.horario || "08:00") &&
      !window.localStorage.getItem(keyAtraso);

    if (!precisaChecarReceb && !precisaChecarAtraso) return;

    const [pagamentos, alunos] = await Promise.all([
      getPagamentos(),
      getAlunos(),
    ]);
    const alunosMap = new Map(alunos.map((a) => [a.id, a]));
    const abertos = pagamentos.filter((p) => p.status !== "pago");

    if (precisaChecarReceb) {
      window.localStorage.setItem(keyReceb, "1");
      const deHoje = abertos.filter((p) => p.dataVencimento === hojeKey);
      if (deHoje.length > 0) {
        const total = deHoje.reduce((acc, p) => acc + p.valor, 0);
        const nomes = deHoje
          .map((p) => alunosMap.get(p.alunoId)?.nome.split(" ")[0] ?? "Aluno")
          .slice(0, 4)
          .join(", ");
        await registration.showNotification(
          `Recebimentos de hoje • ${formatCurrency(total)}`,
          {
            body: `${deHoje.length} ${deHoje.length === 1 ? "aluno" : "alunos"} com vencimento hoje: ${nomes}. Toque para ver no Financeiro.`,
            icon: "/icon-192x192.png",
            badge: "/icon-192x192.png",
            tag: `local-recebimentos-${hojeKey}`,
            data: { url: "/?tab=financeiro" },
          }
        );
      }
    }

    if (precisaChecarAtraso) {
      window.localStorage.setItem(keyAtraso, "1");
      const atrasados = abertos.filter((p) => p.dataVencimento < hojeKey);
      if (atrasados.length > 0) {
        const primeiro = atrasados[0];
        const nome = alunosMap.get(primeiro.alunoId)?.nome ?? "Aluno";
        const extra =
          atrasados.length > 1
            ? ` (+${atrasados.length - 1} outro${atrasados.length > 2 ? "s" : ""})`
            : "";
        await registration.showNotification("Pagamento em atraso", {
          body: `O pagamento de ${nome} (${formatCurrency(primeiro.valor)}) venceu e segue em aberto${extra}.`,
          icon: "/icon-192x192.png",
          badge: "/icon-192x192.png",
          tag: `local-atraso-${hojeKey}`,
          data: { url: "/?tab=financeiro" },
        });
      }
    }
  } catch {
    // Falha silenciosa no disparo em primeiro plano para não impactar abertura do app
  }
}
