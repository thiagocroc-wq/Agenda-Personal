"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronRight,
  Clock,
  RefreshCw,
  Wallet,
  X,
} from "lucide-react";
import {
  DB_UPDATED_EVENT,
  getAlunos,
  getAulas,
  getConfiguracoes,
  getLocais,
  getPagamentos,
} from "@/services/database";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  AlertaDiario,
  CategoriaAlertaDiario,
  verificarAlertasDoDia,
} from "@/services/dailyAlerts";
import { Badge, Button, Modal } from "@/components/ui";
import { toDateKey } from "@/lib/format";

interface InAppNotificationContextValue {
  alertas: AlertaDiario[];
  unreadCount: number;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  markAsRead: (id: string) => void;
  markAllRead: () => void;
  triggerTestBanner: () => void;
}

const InAppNotificationContext = createContext<InAppNotificationContextValue>({
  alertas: [],
  unreadCount: 0,
  drawerOpen: false,
  openDrawer: () => {},
  closeDrawer: () => {},
  markAsRead: () => {},
  markAllRead: () => {},
  triggerTestBanner: () => {},
});

export function useInAppNotifications() {
  return useContext(InAppNotificationContext);
}

function getCategoriaIcon(cat: CategoriaAlertaDiario) {
  switch (cat) {
    case "recebimentos":
    case "atraso":
      return <Wallet className="h-3.5 w-3.5" />;
    case "agenda":
      return <Calendar className="h-3.5 w-3.5" />;
    case "checkin":
      return <Clock className="h-3.5 w-3.5" />;
    case "reposicao":
      return <RefreshCw className="h-3.5 w-3.5" />;
    default:
      return <Bell className="h-3.5 w-3.5" />;
  }
}

export function InAppNotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublicOrLogin =
    pathname.startsWith("/login") || pathname.startsWith("/aluno/");

  const [alertas, setAlertas] = useState<AlertaDiario[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Fila ativa do banner flutuante no topo
  const [bannerQueue, setBannerQueue] = useState<AlertaDiario[]>([]);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [bannerVisible, setBannerVisible] = useState(false);

  // Estado de gesto de arrastar para cima (swipe-up)
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const lastCheckDayRef = useRef<string | null>(null);

  const loadReadIdsForToday = useCallback(() => {
    if (typeof window === "undefined") return [] as string[];
    const key = `eupersonal_alertas_lidos_${toDateKey(new Date())}`;
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  }, []);

  const persistReadIdsForToday = useCallback((ids: string[]) => {
    if (typeof window === "undefined") return;
    const key = `eupersonal_alertas_lidos_${toDateKey(new Date())}`;
    try {
      window.localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      // Silencioso
    }
  }, []);

  const runDailyCheck = useCallback(async () => {
    if (isPublicOrLogin || typeof window === "undefined") return;

    try {
      let userId = "local";
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase.auth.getSession();
        if (!data.session?.user) return;
        userId = data.session.user.id;
      }

      const [aulas, pagamentos, alunos, locais, config] = await Promise.all([
        getAulas(),
        getPagamentos(),
        getAlunos(),
        getLocais(),
        getConfiguracoes(),
      ]);

      const { alertas: gerados, primeiraAberturaDoDia } =
        await verificarAlertasDoDia({
          userId,
          aulas,
          pagamentos,
          alunos,
          locais,
          preferencias: config.preferenciasNotificacoes,
        });

      const savedRead = loadReadIdsForToday();
      setReadIds(savedRead);
      setAlertas(gerados);
      lastCheckDayRef.current = toDateKey(new Date());

      if (primeiraAberturaDoDia && gerados.length > 0) {
        setBannerQueue(gerados);
        setBannerIndex(0);
        // Pequeno delay para garantir transição suave de entrada
        setTimeout(() => setBannerVisible(true), 80);
      }
    } catch {
      // Silencioso para não interromper uso do app
    }
  }, [isPublicOrLogin, loadReadIdsForToday]);

  useEffect(() => {
    void runDailyCheck();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void runDailyCheck();
      }
    };
    const handleDbUpdate = () => {
      if (lastCheckDayRef.current !== toDateKey(new Date())) {
        void runDailyCheck();
      } else {
        // Atualiza contagem de avisos silenciosamente sem reabrir banner
        void runDailyCheck();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener(DB_UPDATED_EVENT, handleDbUpdate);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener(DB_UPDATED_EVENT, handleDbUpdate);
    };
  }, [runDailyCheck]);

  const alertasComEstado = useMemo(
    () =>
      alertas.map((a) => ({
        ...a,
        lido: readIds.includes(a.id),
      })),
    [alertas, readIds]
  );

  const unreadCount = useMemo(
    () => alertasComEstado.filter((a) => !a.lido).length,
    [alertasComEstado]
  );

  const markAsRead = useCallback(
    (id: string) => {
      setReadIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        persistReadIdsForToday(next);
        return next;
      });
    },
    [persistReadIdsForToday]
  );

  const markAllRead = useCallback(() => {
    const allIds = alertas.map((a) => a.id);
    setReadIds(allIds);
    persistReadIdsForToday(allIds);
  }, [alertas, persistReadIdsForToday]);

  const dismissBanner = useCallback(() => {
    setBannerVisible(false);
    setDragOffsetY(0);
    setIsDragging(false);
    setTimeout(() => {
      setBannerQueue([]);
      setBannerIndex(0);
    }, 350);
  }, []);

  const nextBanner = useCallback(() => {
    if (bannerIndex + 1 < bannerQueue.length) {
      setBannerIndex((i) => i + 1);
      setDragOffsetY(0);
    } else {
      dismissBanner();
    }
  }, [bannerIndex, bannerQueue.length, dismissBanner]);

  // Avança automaticamente a cada 7 segundos quando não há interação de arrasto
  useEffect(() => {
    if (!bannerVisible || bannerQueue.length === 0 || isDragging) return;
    const timer = setTimeout(() => {
      if (bannerIndex + 1 < bannerQueue.length) {
        setBannerIndex((i) => i + 1);
      } else {
        dismissBanner();
      }
    }, 7000);
    return () => clearTimeout(timer);
  }, [bannerVisible, bannerQueue.length, bannerIndex, isDragging, dismissBanner]);

  const triggerTestBanner = useCallback(() => {
    const testAlert: AlertaDiario = {
      id: `alerta-teste-${Date.now()}`,
      categoria: "teste",
      titulo: "Notificações funcionando!",
      descricao:
        "É assim que seus avisos de agenda, check-in e recebimentos aparecerão no topo do Eu! Personal!.",
      acaoLabel: "Ver",
      destinoUrl: "/",
      tom: "mint",
      lido: false,
      criadoEm: new Date().toISOString(),
    };
    setBannerQueue([testAlert]);
    setBannerIndex(0);
    setDragOffsetY(0);
    setBannerVisible(false);
    setTimeout(() => setBannerVisible(true), 40);
  }, []);

  const currentBanner = bannerQueue[bannerIndex] ?? null;

  function handleBannerClick(alerta: AlertaDiario) {
    markAsRead(alerta.id);
    dismissBanner();
    if (alerta.destinoUrl && alerta.destinoUrl !== pathname) {
      router.push(alerta.destinoUrl);
    }
  }

  function handleTouchStart(e: React.TouchEvent) {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    setIsDragging(true);
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (touchStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = currentY - touchStartYRef.current;
    // Permite arrastar apenas para cima (ou leve resistência para baixo)
    setDragOffsetY(deltaY < 0 ? deltaY : Math.min(10, deltaY * 0.15));
  }

  function handleTouchEnd() {
    if (dragOffsetY < -30) {
      dismissBanner();
    } else {
      setDragOffsetY(0);
      setIsDragging(false);
    }
    touchStartYRef.current = null;
  }

  const contextValue = useMemo<InAppNotificationContextValue>(
    () => ({
      alertas: alertasComEstado,
      unreadCount,
      drawerOpen,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      markAsRead,
      markAllRead,
      triggerTestBanner,
    }),
    [
      alertasComEstado,
      unreadCount,
      drawerOpen,
      markAsRead,
      markAllRead,
      triggerTestBanner,
    ]
  );

  return (
    <InAppNotificationContext.Provider value={contextValue}>
      {children}

      {/* Overlay Global — Banner Flutuante Estilo Celular (Slide-Down) */}
      {currentBanner && (
        <div
          className="fixed top-0 left-0 right-0 z-[100] pointer-events-none pt-[max(12px,env(safe-area-inset-top))] px-3"
          aria-live="polite"
        >
          <div
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            style={{
              transform: bannerVisible
                ? `translateY(${dragOffsetY}px)`
                : "translateY(-130%)",
              transition: isDragging
                ? "none"
                : "transform 350ms cubic-bezier(0.22, 1, 0.36, 1), opacity 350ms ease",
            }}
            className={[
              "max-w-md mx-auto pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-2xl rounded-2xl p-3.5 select-none",
              bannerVisible ? "opacity-100" : "opacity-0",
            ].join(" ")}
          >
            {/* Cabeçalho estilo notificação de smartphone */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-forest text-[9px] font-extrabold tracking-tight text-white shadow-sm">
                  Eu!
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted truncate">
                  EU! PERSONAL!
                </span>
                {bannerQueue.length > 1 && (
                  <span className="rounded-full bg-canvas px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-ink-secondary">
                    {bannerIndex + 1} de {bannerQueue.length}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-medium text-ink-muted">
                  agora
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissBanner();
                  }}
                  aria-label="Fechar aviso"
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-canvas text-ink-muted hover:text-ink-primary transition-colors"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Conteúdo clicável */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => handleBannerClick(currentBanner)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  handleBannerClick(currentBanner);
                }
              }}
              className="mt-2 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span
                  className={[
                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                    currentBanner.tom === "amber"
                      ? "bg-sand-warm text-amber-brand"
                      : "bg-mint-soft text-emerald-brand",
                  ].join(" ")}
                >
                  {getCategoriaIcon(currentBanner.categoria)}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-forest leading-snug">
                    {currentBanner.titulo}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-secondary leading-relaxed line-clamp-2">
                    {currentBanner.descricao}
                  </p>
                </div>
              </div>

              <span
                className={[
                  "shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors",
                  currentBanner.tom === "amber"
                    ? "bg-sand-warm text-amber-brand border border-sand-border"
                    : "bg-mint-soft text-emerald-brand border border-mint-border",
                ].join(" ")}
              >
                {currentBanner.acaoLabel}
              </span>
            </div>

            {/* Botão "Próximo" quando há fila com mais de 1 aviso */}
            {bannerQueue.length > 1 && (
              <div className="mt-2.5 flex items-center justify-end border-t border-canvas pt-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    nextBanner();
                  }}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-brand hover:underline"
                >
                  {bannerIndex + 1 < bannerQueue.length
                    ? "Próximo"
                    : "Concluir"}
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Puxador inferior estilo notificação de smartphone */}
            <div className="w-9 h-1 bg-slate-300 rounded-full mx-auto mt-2" />
          </div>
        </div>
      )}

      {/* Drawer "Avisos de Hoje" aberto pelo ícone de Sino */}
      <Modal
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Avisos de Hoje"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} ${unreadCount === 1 ? "aviso não lido" : "avisos não lidos"}`
            : "Tudo acompanhado por aqui"
        }
      >
        <div className="space-y-3">
          {alertasComEstado.length === 0 ? (
            <div className="rounded-2xl bg-canvas p-6 text-center space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-mint-soft text-emerald-brand">
                <Bell className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-ink-primary">
                Nenhum aviso pendente hoje
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Quando houver vencimentos do dia, atrasos, check-ins pendentes
                ou reposições acumuladas, eles aparecerão aqui.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {alertasComEstado.map((alerta) => (
                  <button
                    key={alerta.id}
                    type="button"
                    onClick={() => {
                      markAsRead(alerta.id);
                      setDrawerOpen(false);
                      if (alerta.destinoUrl !== pathname) {
                        router.push(alerta.destinoUrl);
                      }
                    }}
                    className={[
                      "w-full rounded-2xl border p-3.5 text-left transition-colors flex items-start justify-between gap-3",
                      alerta.lido
                        ? "bg-canvas/70 border-transparent opacity-75"
                        : alerta.tom === "amber"
                          ? "bg-sand-warm/55 border-sand-border"
                          : "bg-mint-soft/50 border-mint-border",
                    ].join(" ")}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span
                        className={[
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface shadow-sm",
                          alerta.tom === "amber"
                            ? "text-amber-brand"
                            : "text-emerald-brand",
                        ].join(" ")}
                      >
                        {getCategoriaIcon(alerta.categoria)}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-forest leading-snug">
                            {alerta.titulo}
                          </p>
                          {!alerta.lido && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-brand" />
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-secondary leading-relaxed">
                          {alerta.descricao}
                        </p>
                      </div>
                    </div>

                    <Badge
                      variant={alerta.tom === "amber" ? "warning" : "positive"}
                      className="shrink-0 mt-0.5"
                    >
                      {alerta.acaoLabel}
                    </Badge>
                  </button>
                ))}
              </div>

              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  onClick={markAllRead}
                  leftIcon={<CheckCheck className="h-4 w-4 text-emerald-brand" />}
                  className="bg-canvas text-forest hover:bg-mint-soft/70"
                >
                  Marcar todos como lidos
                </Button>
              )}
            </>
          )}
        </div>
      </Modal>
    </InAppNotificationContext.Provider>
  );
}
