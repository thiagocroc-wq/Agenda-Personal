"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Coffee,
  Heart,
  Dumbbell,
  CalendarClock,
  Plus,
  Trash2,
  KeyRound,
  Car,
  Map as MapIcon,
  User,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Download,
  LogOut,
  Upload,
  Wand2,
  Compass,
  Bell,
  BellRing,
  Send,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  BlocoRotina,
  CategoriaRotina,
  ConfiguracoesPersonal,
  DiaSemanaKey,
  JornadaDia,
  JornadaSemanal,
  PreferenciasNotificacoes,
} from "@/types";
import {
  buildDefaultPreferenciasNotificacoes,
  clearUserLocalCache,
  getConfiguracoes,
  normalizePreferenciasNotificacoes,
  resetDatabase,
  saveConfiguracoes,
  savePreferenciasNotificacoes,
} from "@/services/database";
import {
  getExistingPushSubscription,
  getNotificationPermission,
  isIosOutsideStandalone,
  sendTestPushNotification,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
} from "@/services/pushService";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { comprimirImagemAvatar } from "@/lib/imageUtils";
import { OPEN_TOUR_EVENT } from "@/components/onboarding/FirstTimeTourOverlay";
import {
  buildDefaultJornadaSemanal,
  DIAS_SEMANA_LISTA,
  formatCurrencyInput,
  getInitials,
  parseCurrencyInput,
} from "@/lib/format";
import { Button, Card, CurrencyInput, Modal } from "@/components/ui";
import { useInAppNotifications } from "@/components/InAppNotificationBanner";
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  subscribeInstallPrompt,
} from "./PwaRegister";

interface MeuPersonalDrawerProps {
  open: boolean;
  onClose: () => void;
}

const ATALHOS_ROTINA: {
  label: string;
  titulo: string;
  categoria: CategoriaRotina;
  horaInicio: string;
  horaFim: string;
  diasSemana: DiaSemanaKey[];
}[] = [
  {
    label: "+ Almoço",
    titulo: "Almoço",
    categoria: "almoco",
    horaInicio: "12:00",
    horaFim: "13:30",
    diasSemana: ["seg", "ter", "qua", "qui", "sex"],
  },
  {
    label: "+ Escola / Família",
    titulo: "Buscar filho na escola",
    categoria: "familia",
    horaInicio: "17:00",
    horaFim: "17:45",
    diasSemana: ["seg", "qua", "sex"],
  },
  {
    label: "+ Descanso",
    titulo: "Descanso",
    categoria: "descanso",
    horaInicio: "14:00",
    horaFim: "15:00",
    diasSemana: ["seg", "ter", "qua", "qui", "sex"],
  },
  {
    label: "+ Meu Treino",
    titulo: "Meu Treino",
    categoria: "descanso",
    horaInicio: "11:00",
    horaFim: "12:00",
    diasSemana: ["seg", "qua", "sex"],
  },
];

function getCategoriaIcon(categoria: CategoriaRotina) {
  switch (categoria) {
    case "almoco":
      return <Coffee className="h-4 w-4" />;
    case "familia":
      return <Heart className="h-4 w-4" />;
    case "descanso":
      return <Dumbbell className="h-4 w-4" />;
    default:
      return <CalendarClock className="h-4 w-4" />;
  }
}

export function MeuPersonalDrawer({ open, onClose }: MeuPersonalDrawerProps) {
  const router = useRouter();
  const { triggerTestBanner } = useInAppNotifications();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [nomePersonal, setNomePersonal] = useState("");
  const [cref, setCref] = useState("");
  const [fotoUrl, setFotoUrl] = useState("");
  const [chavePix, setChavePix] = useState("");
  const [custoKm, setCustoKm] = useState("1,20");
  const [velocidade, setVelocidade] = useState("25");
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState("");

  // Jornada semanal dia a dia + atalho Seg-Sex
  const [jornadaSemanal, setJornadaSemanal] = useState<JornadaSemanal>(() =>
    buildDefaultJornadaSemanal()
  );
  const [atalhoInicio, setAtalhoInicio] = useState("06:00");
  const [atalhoFim, setAtalhoFim] = useState("21:00");
  const [atalhoMeta, setAtalhoMeta] = useState("8");
  const [atalhoApplied, setAtalhoApplied] = useState(false);

  const [blocosRotina, setBlocosRotina] = useState<BlocoRotina[]>([]);
  const [prefsNotif, setPrefsNotif] = useState<PreferenciasNotificacoes>(() =>
    buildDefaultPreferenciasNotificacoes()
  );
  const [pushActiveOnDevice, setPushActiveOnDevice] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushTestBusy, setPushTestBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);

  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Form adicionar compromisso
  const [addingBloco, setAddingBloco] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState("");
  const [novaCategoria, setNovaCategoria] =
    useState<CategoriaRotina>("almoco");
  const [novosDias, setNovosDias] = useState<DiaSemanaKey[]>([
    "seg",
    "ter",
    "qua",
    "qui",
    "sex",
  ]);
  const [novaHoraInicio, setNovaHoraInicio] = useState("12:00");
  const [novaHoraFim, setNovaHoraFim] = useState("13:00");

  const [savedToast, setSavedToast] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const hydrateFromConfig = (c: ConfiguracoesPersonal) => {
    setNomePersonal(c.nomePersonal ?? "");
    setCref(c.cref ?? "");
    setFotoUrl(c.fotoUrl ?? "");
    setChavePix(c.chavePix ?? "");
    setCustoKm(formatCurrencyInput(c.custoKmDeslocamento ?? 1.2) || "1,20");
    setVelocidade(String(c.velocidadeMediaUrbana ?? 25));
    setGoogleMapsApiKey(c.googleMapsApiKey ?? "");

    const j = c.jornadaSemanal ?? buildDefaultJornadaSemanal();
    setJornadaSemanal(j);
    setAtalhoInicio(j.seg?.inicio ?? "06:00");
    setAtalhoFim(j.seg?.fim ?? "21:00");
    setAtalhoMeta(String(j.seg?.metaHoras ?? 8));
    setBlocosRotina(c.blocosRotina ?? []);
    setPrefsNotif(normalizePreferenciasNotificacoes(c.preferenciasNotificacoes));
  };

  useEffect(() => {
    if (!open) return;
    setSavedToast(false);
    setPhotoFeedback(null);
    setSaveError(null);
    setResetDone(false);
    setAtalhoApplied(false);
    setAddingBloco(false);
    setPushFeedback(null);
    setPushError(null);
    setCanInstallPwa(Boolean(getDeferredInstallPrompt()));
    getConfiguracoes().then(hydrateFromConfig);

    getExistingPushSubscription().then((sub) => {
      const perm = getNotificationPermission();
      setPushActiveOnDevice(Boolean(sub) && perm === "granted");
    });

    if (isSupabaseConfigured && supabase) {
      supabase.auth.getSession().then(({ data }) => {
        setIsLoggedIn(Boolean(data.session));
      });
    } else {
      setIsLoggedIn(false);
    }

    return subscribeInstallPrompt(() => {
      setCanInstallPwa(Boolean(getDeferredInstallPrompt()));
    });
  }, [open]);

  function buildPayload(
    overrides?: Partial<ConfiguracoesPersonal>
  ): ConfiguracoesPersonal {
    const parsedCusto = parseCurrencyInput(custoKm);
    const parsedVel = parseFloat(velocidade.replace(",", "."));
    const j = overrides?.jornadaSemanal ?? jornadaSemanal;

    const diasAtivos = DIAS_SEMANA_LISTA.map((d) => d.key).filter(
      (key) => j[key]?.ativo
    );

    return {
      nomePersonal: nomePersonal.trim() || "Personal",
      cref: cref.trim() || undefined,
      fotoUrl: fotoUrl.trim() || undefined,
      chavePix: chavePix.trim(),
      custoKmDeslocamento:
        Number.isFinite(parsedCusto) && parsedCusto >= 0 ? parsedCusto : 1.2,
      velocidadeMediaUrbana:
        Number.isFinite(parsedVel) && parsedVel > 0 ? parsedVel : 25,
      googleMapsApiKey: googleMapsApiKey.trim() || undefined,
      diasTrabalho: diasAtivos.length > 0 ? diasAtivos : ["seg"],
      horarioInicioExpediente: j.seg?.inicio || "06:00",
      horarioFimExpediente: j.seg?.fim || "21:00",
      metaHorasDiarias: j.seg?.metaHoras || 8,
      jornadaSemanal: j,
      blocosRotina,
      preferenciasNotificacoes: prefsNotif,
      ...overrides,
    };
  }

  async function updatePrefsNotif(
    updater: (prev: PreferenciasNotificacoes) => PreferenciasNotificacoes,
    showSavedBanner = true
  ) {
    setPushError(null);
    const next = updater(prefsNotif);
    setPrefsNotif(next);
    try {
      await savePreferenciasNotificacoes(next);
      if (showSavedBanner) {
        setPushFeedback("Configuração salva");
        setTimeout(() => {
          setPushFeedback((curr) =>
            curr === "Configuração salva" ? null : curr
          );
        }, 2200);
      }
    } catch (err) {
      setPushError(
        err instanceof Error
          ? err.message
          : "Erro ao salvar preferências de notificação no Supabase."
      );
    }
  }

  async function handleTogglePushDevice() {
    setPushError(null);
    setPushFeedback(null);
    setPushBusy(true);
    try {
      if (pushActiveOnDevice) {
        const res = await unsubscribeFromPushNotifications();
        if (!res.ok) {
          setPushError(res.error || "Erro ao desativar notificações.");
          return;
        }
        setPushActiveOnDevice(false);
        await updatePrefsNotif(
          (prev) => ({
            ...prev,
            ativadasNoAparelho: false,
          }),
          false
        );
        setPushFeedback("Notificações desativadas neste aparelho.");
      } else {
        const res = await subscribeToPushNotifications();
        if (!res.ok) {
          setPushError(res.error || "Não foi possível ativar notificações.");
          return;
        }
        setPushActiveOnDevice(true);
        await updatePrefsNotif(
          (prev) => ({
            ...prev,
            ativadasNoAparelho: true,
          }),
          false
        );
        setPushFeedback("Notificações ativadas com sucesso neste celular!");
      }
    } finally {
      setPushBusy(false);
    }
  }

  async function handleSendTestPush() {
    setPushError(null);
    setPushFeedback(null);
    setPushTestBusy(true);
    // Dispara imediatamente o banner flutuante estilo celular descendo do topo
    triggerTestBanner();
    try {
      if (pushActiveOnDevice) {
        const res = await sendTestPushNotification();
        if (!res.ok) {
          setPushError(
            res.error ||
              "Banner no app exibido, mas o Web Push nativo retornou erro."
          );
          return;
        }
        setPushFeedback(
          "Notificação de teste exibida no topo e enviada via Push!"
        );
      } else {
        setPushFeedback(
          "Notificação de teste exibida no topo da tela! Ative o Push acima para receber também com o app fechado."
        );
      }
      setTimeout(() => setPushFeedback(null), 4500);
    } finally {
      setPushTestBusy(false);
    }
  }

  function updateDia(diaKey: DiaSemanaKey, patch: Partial<JornadaDia>) {
    setJornadaSemanal((prev) => ({
      ...prev,
      [diaKey]: {
        ...prev[diaKey],
        ...patch,
      },
    }));
  }

  function handleAplicarDiasUteis() {
    const meta = Math.max(1, Math.min(16, parseInt(atalhoMeta, 10) || 8));
    setJornadaSemanal((prev) => {
      const next = { ...prev };
      (["seg", "ter", "qua", "qui", "sex"] as DiaSemanaKey[]).forEach((d) => {
        next[d] = {
          ativo: true,
          inicio: atalhoInicio || "06:00",
          fim: atalhoFim || "21:00",
          metaHoras: meta,
        };
      });
      return next;
    });
    setAtalhoApplied(true);
    setTimeout(() => setAtalhoApplied(false), 1800);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaveError(null);
    setPhotoFeedback("Salvando foto...");
    try {
      const base64 = await comprimirImagemAvatar(file);
      setFotoUrl(base64);
      await saveConfiguracoes(buildPayload({ fotoUrl: base64 }));
      setPhotoFeedback("Foto salva!");
      setTimeout(() => setPhotoFeedback(null), 2500);
    } catch (err) {
      setPhotoFeedback(null);
      setSaveError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a foto de perfil."
      );
    }
  }

  async function handleRemovePhoto() {
    setSaveError(null);
    setFotoUrl("");
    try {
      await saveConfiguracoes(buildPayload({ fotoUrl: undefined }));
      setPhotoFeedback("Foto removida!");
      setTimeout(() => setPhotoFeedback(null), 2000);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Erro ao remover a foto."
      );
    }
  }

  function toggleDiaNovoBloco(dia: DiaSemanaKey) {
    setNovosDias((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]
    );
  }

  function applyAtalho(atalho: (typeof ATALHOS_ROTINA)[number]) {
    setNovoTitulo(atalho.titulo);
    setNovaCategoria(atalho.categoria);
    setNovaHoraInicio(atalho.horaInicio);
    setNovaHoraFim(atalho.horaFim);
    setNovosDias([...atalho.diasSemana]);
    setAddingBloco(true);
  }

  async function handleToggleBlocoAtivo(id: string) {
    const updatedBlocos = blocosRotina.map((b) =>
      b.id === id ? { ...b, ativo: !b.ativo } : b
    );
    setBlocosRotina(updatedBlocos);
    await saveConfiguracoes(buildPayload({ blocosRotina: updatedBlocos }));
  }

  async function handleDeleteBloco(id: string) {
    const updatedBlocos = blocosRotina.filter((b) => b.id !== id);
    setBlocosRotina(updatedBlocos);
    await saveConfiguracoes(buildPayload({ blocosRotina: updatedBlocos }));
  }

  async function handleAddBloco(e: React.FormEvent) {
    e.preventDefault();
    if (!novoTitulo.trim() || novosDias.length === 0) return;

    const novo: BlocoRotina = {
      id: `rot-${Date.now()}`,
      titulo: novoTitulo.trim(),
      categoria: novaCategoria,
      diasSemana: novosDias,
      horaInicio: novaHoraInicio,
      horaFim: novaHoraFim,
      ativo: true,
    };

    const updatedBlocos = [...blocosRotina, novo];
    setBlocosRotina(updatedBlocos);
    await saveConfiguracoes(buildPayload({ blocosRotina: updatedBlocos }));
    setAddingBloco(false);
    setNovoTitulo("");
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSavingAll(true);
    try {
      await saveConfiguracoes(buildPayload());
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Erro ao salvar alterações no servidor."
      );
    } finally {
      setSavingAll(false);
    }
  }

  async function handleReset() {
    await resetDatabase();
    const fresh = await getConfiguracoes();
    hydrateFromConfig(fresh);
    setResetDone(true);
    setTimeout(() => setResetDone(false), 2200);
  }

  async function handleInstallPwa() {
    const promptEvt = getDeferredInstallPrompt();
    if (!promptEvt) return;
    await promptEvt.prompt();
    await promptEvt.userChoice;
    clearDeferredInstallPrompt();
  }

  async function handleSignOut() {
    clearUserLocalCache();
    if (supabase) {
      await supabase.auth.signOut();
    }
    onClose();
    router.replace("/login");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Eu! Personal! & Rotina"
      subtitle="Foto de perfil, jornada dia a dia e horários protegidos"
    >
      <div className="space-y-6">
        {saveError && (
          <div className="rounded-2xl bg-sand-warm border border-sand-border px-3.5 py-2.5 text-xs font-medium text-amber-dark">
            {saveError}
          </div>
        )}

        {/* Foto de Perfil do Personal */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-canvas p-3.5">
          {fotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={fotoUrl}
              alt={nomePersonal || "Personal"}
              className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-emerald-brand/40"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-forest text-base font-bold text-mint-soft ring-2 ring-emerald-brand/35">
              {getInitials(nomePersonal || "TP")}
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                leftIcon={<Upload className="h-3.5 w-3.5" />}
              >
                Foto de perfil
              </Button>
              {fotoUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  aria-label="Remover foto de perfil"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-ink-muted hover:text-amber-brand transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              {photoFeedback && (
                <span className="text-[11px] font-semibold text-emerald-brand">
                  {photoFeedback}
                </span>
              )}
            </div>
            <input
              type="url"
              value={fotoUrl.startsWith("data:") ? "" : fotoUrl}
              onChange={(e) => setFotoUrl(e.target.value)}
              placeholder="Ou cole a URL da sua foto"
              className="w-full rounded-lg bg-surface px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/30"
            />
          </div>
        </div>

        {/* BLOCO 1 — Minha Jornada (Atalho Seg–Sex + 7 dias individuais) */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-mint-soft text-xs font-bold text-emerald-brand">
              1
            </span>
            <h3 className="text-sm font-bold text-ink-primary">
              Minha Jornada
            </h3>
          </div>

          {/* Atalho rápido para Dias Úteis */}
          <Card variant="soft" padding="sm" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-forest">
                Atalho rápido para dias úteis
              </span>
              {atalhoApplied && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-brand">
                  <Check className="h-3 w-3" />
                  Aplicado!
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-ink-secondary">
                  Início
                </label>
                <input
                  type="time"
                  value={atalhoInicio}
                  onChange={(e) => setAtalhoInicio(e.target.value)}
                  className="w-full rounded-xl bg-surface px-2 py-1.5 text-xs font-semibold tabular-nums text-ink-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-ink-secondary">
                  Fim
                </label>
                <input
                  type="time"
                  value={atalhoFim}
                  onChange={(e) => setAtalhoFim(e.target.value)}
                  className="w-full rounded-xl bg-surface px-2 py-1.5 text-xs font-semibold tabular-nums text-ink-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-ink-secondary">
                  Meta (h)
                </label>
                <input
                  type="number"
                  min="1"
                  max="16"
                  value={atalhoMeta}
                  onChange={(e) => setAtalhoMeta(e.target.value)}
                  className="w-full rounded-xl bg-surface px-2.5 py-1.5 text-xs font-semibold tabular-nums text-ink-primary"
                />
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={handleAplicarDiasUteis}
              leftIcon={<Wand2 className="h-3.5 w-3.5" />}
              className="bg-surface border-emerald-brand/30"
            >
              Aplicar a Seg–Sex
            </Button>
          </Card>

          {/* Lista compacta e individual dos 7 dias */}
          <div className="space-y-1.5">
            {DIAS_SEMANA_LISTA.map((d) => {
              const dia = jornadaSemanal[d.key];
              return (
                <div
                  key={d.key}
                  className={[
                    "flex items-center gap-2 rounded-2xl px-3 py-2 transition-colors",
                    dia.ativo ? "bg-canvas" : "bg-canvas/50 opacity-60",
                  ].join(" ")}
                >
                  {/* Toggle + Nome do dia */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dia.ativo}
                    aria-label={`Ativar ${d.labelCompleto}`}
                    onClick={() => updateDia(d.key, { ativo: !dia.ativo })}
                    className={[
                      "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                      dia.ativo ? "bg-emerald-brand" : "bg-ink-muted/40",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                        dia.ativo ? "translate-x-4" : "translate-x-1",
                      ].join(" ")}
                    />
                  </button>

                  <span className="w-14 shrink-0 text-xs font-semibold text-ink-primary">
                    {d.labelCompleto}
                  </span>

                  <input
                    type="time"
                    disabled={!dia.ativo}
                    value={dia.inicio}
                    onChange={(e) =>
                      updateDia(d.key, { inicio: e.target.value })
                    }
                    className="w-[74px] rounded-lg bg-surface px-1.5 py-1 text-[11px] font-semibold tabular-nums text-ink-primary disabled:opacity-50"
                  />

                  <span className="text-[10px] text-ink-muted">–</span>

                  <input
                    type="time"
                    disabled={!dia.ativo}
                    value={dia.fim}
                    onChange={(e) => updateDia(d.key, { fim: e.target.value })}
                    className="w-[74px] rounded-lg bg-surface px-1.5 py-1 text-[11px] font-semibold tabular-nums text-ink-primary disabled:opacity-50"
                  />

                  <div className="ml-auto flex items-center gap-0.5 shrink-0">
                    <input
                      type="number"
                      min="1"
                      max="16"
                      disabled={!dia.ativo}
                      value={dia.metaHoras}
                      onChange={(e) =>
                        updateDia(d.key, {
                          metaHoras: Math.max(
                            1,
                            Math.min(16, parseInt(e.target.value, 10) || 1)
                          ),
                        })
                      }
                      aria-label={`Meta de horas de ${d.labelCompleto}`}
                      className="w-10 rounded-lg bg-surface px-1.5 py-1 text-center text-[11px] font-bold tabular-nums text-forest disabled:opacity-50"
                    />
                    <span className="text-[10px] font-medium text-ink-muted">
                      h
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* BLOCO 2 — Rotina Pessoal & Horários Protegidos */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sand-warm text-xs font-bold text-amber-brand">
                2
              </span>
              <h3 className="text-sm font-bold text-ink-primary">
                Rotina Pessoal & Horários Protegidos
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setAddingBloco((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              {addingBloco ? "Fechar" : "Adicionar"}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ATALHOS_ROTINA.map((atalho) => (
              <button
                key={atalho.label}
                type="button"
                onClick={() => applyAtalho(atalho)}
                className="rounded-full bg-sand-warm px-3 py-1 text-xs font-semibold text-amber-dark border border-sand-border/80 hover:bg-sand-warm/75 transition-colors"
              >
                {atalho.label}
              </button>
            ))}
          </div>

          {addingBloco && (
            <form
              onSubmit={handleAddBloco}
              className="rounded-2xl bg-canvas p-3.5 space-y-3 border border-mint-border/70"
            >
              <input
                type="text"
                value={novoTitulo}
                onChange={(e) => setNovoTitulo(e.target.value)}
                placeholder="Ex: Almoço, Buscar filho, Meu treino..."
                className="w-full rounded-xl bg-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />

              <div className="grid grid-cols-7 gap-1">
                {DIAS_SEMANA_LISTA.map((d) => {
                  const active = novosDias.includes(d.key);
                  return (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => toggleDiaNovoBloco(d.key)}
                      className={[
                        "rounded-lg py-1.5 text-[10px] font-semibold transition-colors",
                        active
                          ? "bg-emerald-brand text-white"
                          : "bg-surface text-ink-muted",
                      ].join(" ")}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={novaHoraInicio}
                  onChange={(e) => setNovaHoraInicio(e.target.value)}
                  className="rounded-xl bg-surface px-3 py-2 text-xs font-semibold tabular-nums text-ink-primary"
                />
                <input
                  type="time"
                  value={novaHoraFim}
                  onChange={(e) => setNovaHoraFim(e.target.value)}
                  className="rounded-xl bg-surface px-3 py-2 text-xs font-semibold tabular-nums text-ink-primary"
                />
              </div>

              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  onClick={() => setAddingBloco(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  fullWidth
                  className="bg-emerald-brand hover:bg-emerald-hover"
                >
                  Salvar compromisso
                </Button>
              </div>
            </form>
          )}

          {blocosRotina.length === 0 ? (
            <div className="rounded-2xl bg-canvas p-4 text-center text-xs text-ink-secondary">
              Nenhum horário protegido cadastrado. Use os atalhos acima para
              proteger seu almoço ou descanso.
            </div>
          ) : (
            <div className="space-y-2">
              {blocosRotina.map((bloco) => (
                <div
                  key={bloco.id}
                  className={[
                    "rounded-2xl border p-3 transition-opacity",
                    bloco.ativo
                      ? "bg-sand-warm/65 border-sand-border/80"
                      : "bg-canvas border-transparent opacity-60",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-amber-brand">
                        {getCategoriaIcon(bloco.categoria)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-primary">
                          {bloco.titulo}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs font-medium tabular-nums text-amber-dark">
                          <Clock className="h-3 w-3" />
                          {bloco.horaInicio} – {bloco.horaFim}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {bloco.diasSemana.map((dia) => (
                            <span
                              key={dia}
                              className="rounded-md bg-surface/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink-secondary"
                            >
                              {dia}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={bloco.ativo}
                        aria-label={`Alternar ${bloco.titulo}`}
                        onClick={() => handleToggleBlocoAtivo(bloco.id)}
                        className={[
                          "relative inline-flex h-6 w-10 items-center rounded-full transition-colors",
                          bloco.ativo ? "bg-emerald-brand" : "bg-ink-muted/40",
                        ].join(" ")}
                      >
                        <span
                          className={[
                            "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                            bloco.ativo ? "translate-x-5" : "translate-x-1",
                          ].join(" ")}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteBloco(bloco.id)}
                        aria-label={`Excluir ${bloco.titulo}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface/80 text-ink-muted hover:text-amber-dark"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
            <span>
              Horários protegidos ativos nunca são sugeridos pelo Motor de
              Encaixe.
            </span>
          </div>
        </section>

        {/* BLOCO 3 — Dados Profissionais & Integrações */}
        <form onSubmit={handleSaveAll} className="space-y-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-mint-soft text-xs font-bold text-emerald-brand">
              3
            </span>
            <h3 className="text-sm font-bold text-ink-primary">
              Dados Profissionais & Integrações
            </h3>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <User className="h-3.5 w-3.5 text-emerald-brand" />
              Nome do Personal
            </label>
            <input
              type="text"
              value={nomePersonal}
              onChange={(e) => setNomePersonal(e.target.value)}
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-brand" />
              CREF (opcional)
            </label>
            <input
              type="text"
              value={cref}
              onChange={(e) => setCref(e.target.value)}
              placeholder="Ex: CREF 012345-G/UF"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <KeyRound className="h-3.5 w-3.5 text-emerald-brand" />
              Chave Pix (usada nas cobranças)
            </label>
            <input
              type="text"
              value={chavePix}
              onChange={(e) => setChavePix(e.target.value)}
              placeholder="CPF, e-mail, celular ou chave aleatória"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                <Car className="h-3.5 w-3.5 text-emerald-brand" />
                Custo por km
              </label>
              <CurrencyInput
                value={custoKm}
                onChange={setCustoKm}
                placeholder="1,20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                <Clock className="h-3.5 w-3.5 text-emerald-brand" />
                Velocidade (km/h)
              </label>
              <input
                type="number"
                min="5"
                max="120"
                value={velocidade}
                onChange={(e) => setVelocidade(e.target.value)}
                className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <MapIcon className="h-3.5 w-3.5 text-emerald-brand" />
              Chave API Google Maps (opcional)
            </label>
            <input
              type="password"
              value={googleMapsApiKey}
              onChange={(e) => setGoogleMapsApiKey(e.target.value)}
              placeholder="Ativa trânsito ao vivo na Agenda"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          <Button
            type="submit"
            variant={savedToast ? "secondary" : "primary"}
            size="lg"
            fullWidth
            disabled={savingAll}
            leftIcon={
              savedToast ? (
                <Check className="h-4 w-4" />
              ) : (
                <Save className="h-4 w-4" />
              )
            }
            className={
              savedToast ? "" : "bg-emerald-brand hover:bg-emerald-hover"
            }
          >
            {savingAll
              ? "Salvando..."
              : savedToast
                ? "Alterações salvas!"
                : "Salvar rotina e dados"}
          </Button>
        </form>

        {/* BLOCO 4 — Notificações no Celular (Web Push Nativas) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-mint-soft text-xs font-bold text-emerald-brand">
                4
              </span>
              <h3 className="text-sm font-bold text-ink-primary">
                Notificações no Celular
              </h3>
            </div>
            {pushActiveOnDevice && (
              <span className="inline-flex items-center gap-1 rounded-full bg-mint-soft px-2.5 py-0.5 text-[11px] font-semibold text-emerald-brand">
                <Check className="h-3 w-3" />
                Ativo neste aparelho
              </span>
            )}
          </div>

          <div className="rounded-2xl bg-surface border border-mint-border/70 p-4 shadow-card space-y-3.5">
            {isIosOutsideStandalone() && !pushError && (
              <div className="rounded-xl bg-sand-warm border border-sand-border px-3 py-2 text-xs font-medium text-amber-dark leading-relaxed">
                No iPhone, adicione o app à Tela de Início e abra pelo ícone
                para ativar notificações.
              </div>
            )}

            {pushError && (
              <div className="rounded-xl bg-sand-warm border border-sand-border px-3 py-2 text-xs font-medium text-amber-dark leading-relaxed">
                {pushError}
              </div>
            )}

            {pushFeedback && (
              <div className="rounded-xl bg-mint-soft px-3 py-2 text-xs font-semibold text-emerald-brand">
                {pushFeedback}
              </div>
            )}

            {/* Botão principal de ativação */}
            {!pushActiveOnDevice ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                fullWidth
                disabled={pushBusy}
                onClick={() => void handleTogglePushDevice()}
                leftIcon={<BellRing className="h-4 w-4" />}
                className="bg-forest hover:bg-emerald-brand"
              >
                {pushBusy
                  ? "Ativando..."
                  : "Ativar notificações neste celular"}
              </Button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-mint-soft/75 px-3.5 py-2.5 border border-mint-border/70">
                <div className="flex items-center gap-2 text-xs font-semibold text-forest">
                  <Bell className="h-4 w-4 text-emerald-brand shrink-0" />
                  <span>✓ Ativo neste aparelho</span>
                </div>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleTogglePushDevice()}
                  className="text-[11px] font-semibold text-ink-secondary hover:text-amber-dark transition-colors"
                >
                  {pushBusy ? "..." : "Desativar"}
                </button>
              </div>
            )}

            {/* Lista de alertas configuráveis */}
            <div className="divide-y divide-canvas">
              {/* 1. Recebimentos do dia */}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-primary">
                    Recebimentos do dia
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Resumo de alunos com vencimento hoje
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="time"
                    value={prefsNotif.recebimentosDoDia.horario}
                    disabled={!prefsNotif.recebimentosDoDia.ativo}
                    onChange={(e) =>
                      void updatePrefsNotif((prev) => ({
                        ...prev,
                        recebimentosDoDia: {
                          ...prev.recebimentosDoDia,
                          horario: e.target.value,
                        },
                      }))
                    }
                    className="w-[74px] rounded-lg bg-canvas px-1.5 py-1 text-[11px] font-semibold tabular-nums text-forest disabled:opacity-45"
                  />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefsNotif.recebimentosDoDia.ativo}
                    aria-label="Ativar alerta de recebimentos do dia"
                    onClick={() =>
                      void updatePrefsNotif((prev) => ({
                        ...prev,
                        recebimentosDoDia: {
                          ...prev.recebimentosDoDia,
                          ativo: !prev.recebimentosDoDia.ativo,
                        },
                      }))
                    }
                    className={[
                      "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                      prefsNotif.recebimentosDoDia.ativo
                        ? "bg-emerald-brand"
                        : "bg-ink-muted/40",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                        prefsNotif.recebimentosDoDia.ativo
                          ? "translate-x-4"
                          : "translate-x-1",
                      ].join(" ")}
                    />
                  </button>
                </div>
              </div>

              {/* 2. Aviso de atraso de pagamento */}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-primary">
                    Aviso de atraso de pagamento
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Alerta quando uma mensalidade vencer sem baixa
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="time"
                    value={prefsNotif.atrasoPagamento.horario}
                    disabled={!prefsNotif.atrasoPagamento.ativo}
                    onChange={(e) =>
                      void updatePrefsNotif((prev) => ({
                        ...prev,
                        atrasoPagamento: {
                          ...prev.atrasoPagamento,
                          horario: e.target.value,
                        },
                      }))
                    }
                    className="w-[74px] rounded-lg bg-canvas px-1.5 py-1 text-[11px] font-semibold tabular-nums text-forest disabled:opacity-45"
                  />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefsNotif.atrasoPagamento.ativo}
                    aria-label="Ativar aviso de atraso de pagamento"
                    onClick={() =>
                      void updatePrefsNotif((prev) => ({
                        ...prev,
                        atrasoPagamento: {
                          ...prev.atrasoPagamento,
                          ativo: !prev.atrasoPagamento.ativo,
                        },
                      }))
                    }
                    className={[
                      "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                      prefsNotif.atrasoPagamento.ativo
                        ? "bg-emerald-brand"
                        : "bg-ink-muted/40",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                        prefsNotif.atrasoPagamento.ativo
                          ? "translate-x-4"
                          : "translate-x-1",
                      ].join(" ")}
                    />
                  </button>
                </div>
              </div>

              {/* 3. Resumo matinal da agenda */}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-primary">
                    Resumo matinal da agenda
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Dispara às {prefsNotif.recebimentosDoDia.horario} com a 1ª aula do dia
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefsNotif.resumoAgendaMatinal.ativo}
                  aria-label="Ativar resumo matinal da agenda"
                  onClick={() =>
                    void updatePrefsNotif((prev) => ({
                      ...prev,
                      resumoAgendaMatinal: {
                        ativo: !prev.resumoAgendaMatinal.ativo,
                      },
                    }))
                  }
                  className={[
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                    prefsNotif.resumoAgendaMatinal.ativo
                      ? "bg-emerald-brand"
                      : "bg-ink-muted/40",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                      prefsNotif.resumoAgendaMatinal.ativo
                        ? "translate-x-4"
                        : "translate-x-1",
                    ].join(" ")}
                  />
                </button>
              </div>

              {/* 4. Alerta de trânsito antes da aula */}
              <div className="py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink-primary">
                      Alerta de trânsito antes da aula
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Avisa quando a próxima aula for em outra academia
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefsNotif.alertaTransito.ativo}
                    aria-label="Ativar alerta de trânsito"
                    onClick={() =>
                      void updatePrefsNotif((prev) => ({
                        ...prev,
                        alertaTransito: {
                          ...prev.alertaTransito,
                          ativo: !prev.alertaTransito.ativo,
                        },
                      }))
                    }
                    className={[
                      "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                      prefsNotif.alertaTransito.ativo
                        ? "bg-emerald-brand"
                        : "bg-ink-muted/40",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                        prefsNotif.alertaTransito.ativo
                          ? "translate-x-4"
                          : "translate-x-1",
                      ].join(" ")}
                    />
                  </button>
                </div>

                {prefsNotif.alertaTransito.ativo && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-ink-secondary mr-1">
                      Antecedência:
                    </span>
                    {[20, 30, 45].map((mins) => {
                      const active =
                        prefsNotif.alertaTransito.antecedenciaMinutos === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() =>
                            void updatePrefsNotif((prev) => ({
                              ...prev,
                              alertaTransito: {
                                ...prev.alertaTransito,
                                antecedenciaMinutos: mins,
                              },
                            }))
                          }
                          className={[
                            "rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors",
                            active
                              ? "bg-mint-soft text-emerald-brand border border-emerald-brand/35"
                              : "bg-canvas text-ink-secondary hover:bg-mint-soft/50",
                          ].join(" ")}
                        >
                          {mins} min
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 5. Lembrete de check-in esquecido */}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-primary">
                    Lembrete de check-in esquecido
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Avisa após 30 min do fim da aula ainda em aberto
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefsNotif.checkinEsquecido.ativo}
                  aria-label="Ativar lembrete de check-in esquecido"
                  onClick={() =>
                    void updatePrefsNotif((prev) => ({
                      ...prev,
                      checkinEsquecido: {
                        ativo: !prev.checkinEsquecido.ativo,
                      },
                    }))
                  }
                  className={[
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                    prefsNotif.checkinEsquecido.ativo
                      ? "bg-emerald-brand"
                      : "bg-ink-muted/40",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                      prefsNotif.checkinEsquecido.ativo
                        ? "translate-x-4"
                        : "translate-x-1",
                    ].join(" ")}
                  />
                </button>
              </div>

              {/* 6. Alerta de créditos de reposição acumulados */}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-primary">
                    Alerta de créditos de reposição acumulados
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Avisa quando alunos acumularem 2+ reposições
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefsNotif.acumuloReposicao.ativo}
                  aria-label="Ativar alerta de créditos de reposição acumulados"
                  onClick={() =>
                    void updatePrefsNotif((prev) => ({
                      ...prev,
                      acumuloReposicao: {
                        ativo: !prev.acumuloReposicao.ativo,
                      },
                    }))
                  }
                  className={[
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                    prefsNotif.acumuloReposicao.ativo
                      ? "bg-emerald-brand"
                      : "bg-ink-muted/40",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                      prefsNotif.acumuloReposicao.ativo
                        ? "translate-x-4"
                        : "translate-x-1",
                    ].join(" ")}
                  />
                </button>
              </div>
            </div>

            {/* Botão discreto de teste imediato */}
            <button
              type="button"
              disabled={pushTestBusy}
              onClick={() => void handleSendTestPush()}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-canvas py-2 text-xs font-semibold text-emerald-brand hover:bg-mint-soft/70 transition-colors disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {pushTestBusy
                ? "Enviando teste..."
                : "Enviar notificação de teste agora"}
            </button>
          </div>
        </section>

        {/* Card Instalar aplicativo no celular (PWA) */}
        <div className="rounded-2xl bg-mint-soft/75 border border-mint-border/80 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-emerald-brand shadow-sm">
              <Smartphone className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-forest">
                Instalar aplicativo no celular
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary leading-relaxed">
                Abra o Eu! Personal! em tela cheia sem barra do navegador.
              </p>
            </div>
          </div>

          {canInstallPwa && (
            <Button
              variant="primary"
              size="sm"
              fullWidth
              onClick={handleInstallPwa}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              className="bg-emerald-brand hover:bg-emerald-hover"
            >
              Instalar agora no Android
            </Button>
          )}

          <div className="space-y-1 text-[11px] text-ink-secondary">
            <p>
              <strong className="text-forest">Android (Chrome):</strong> toque
              em <em>⋮</em> → <em>Instalar aplicativo</em>.
            </p>
            <p>
              <strong className="text-forest">iPhone (Safari):</strong> toque em{" "}
              <em>Compartilhar</em> → <em>Adicionar à Tela de Início</em>.
            </p>
          </div>
        </div>

        {/* Atalho discreto para rever o passo a passo guiado */}
        <Button
          variant="ghost"
          size="sm"
          fullWidth
          onClick={() => {
            onClose();
            window.dispatchEvent(new CustomEvent(OPEN_TOUR_EVENT));
          }}
          leftIcon={<Compass className="h-3.5 w-3.5 text-emerald-brand" />}
          className="bg-canvas text-ink-secondary hover:text-forest"
        >
          Rever passo a passo do aplicativo
        </Button>

        {/* Rodapé discreto: Reset de dados de teste (apenas no modo offline local) */}
        {!isSupabaseConfigured && (
          <div className="rounded-2xl bg-canvas p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-primary">
                Ambiente de testes
              </p>
              <p className="text-[11px] text-ink-muted">
                Restaura o seed inicial completo
              </p>
            </div>
            <Button
              variant={resetDone ? "secondary" : "warm"}
              size="sm"
              onClick={handleReset}
              leftIcon={
                resetDone ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )
              }
            >
              {resetDone ? "Restaurado!" : "Resetar dados"}
            </Button>
          </div>
        )}

        {isLoggedIn && (
          <Button
            variant="ghost"
            size="md"
            fullWidth
            onClick={handleSignOut}
            leftIcon={<LogOut className="h-4 w-4 text-amber-brand" />}
            className="text-amber-dark hover:bg-sand-warm"
          >
            Sair da conta
          </Button>
        )}
      </div>
    </Modal>
  );
}
