"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Compass,
  ArrowLeft,
  Building2,
  Search,
  Loader2,
  Check,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Local, TipoTaxaLocal } from "@/types";
import {
  DB_UPDATED_EVENT,
  deleteLocal,
  getConfiguracoes,
  getLocais,
  saveLocal,
} from "@/services/database";
import {
  formatCurrencyInput,
  formatTaxaLocal,
  parseCurrencyInput,
} from "@/lib/format";
import { Badge, Button, Card, CurrencyInput, Modal } from "@/components/ui";

interface PlaceSearchResult {
  nome: string;
  endereco: string;
  latitude: number;
  longitude: number;
  fonte: "google" | "osm";
  distanciaKm?: number;
}

function formatDistanceBadge(distanciaKm?: number): string | null {
  if (typeof distanciaKm !== "number" || !Number.isFinite(distanciaKm)) {
    return null;
  }
  if (distanciaKm < 1) {
    const meters = Math.max(50, Math.round((distanciaKm * 1000) / 10) * 10);
    return `${meters} m`;
  }
  return `${distanciaKm.toFixed(1).replace(".", ",")} km`;
}

interface LocaisModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: "list" | "create";
  onLocalCreated?: (local: Local) => void;
}

const TAXA_OPTIONS: { value: TipoTaxaLocal; label: string }[] = [
  { value: "nenhuma", label: "Nenhuma" },
  { value: "fixa_mensal", label: "Taxa fixa mensal" },
  { value: "por_aluno", label: "Por aluno" },
  { value: "por_aula", label: "Por aula" },
];

const EMPTY_FORM = {
  id: "",
  nome: "",
  endereco: "",
  latitude: "",
  longitude: "",
  tipoTaxa: "nenhuma" as TipoTaxaLocal,
  valorTaxa: "",
};

export function LocaisModal({
  open,
  onClose,
  initialMode = "list",
  onLocalCreated,
}: LocaisModalProps) {
  const [locais, setLocais] = useState<Local[]>([]);
  const [googleApiKey, setGoogleApiKey] = useState<string>("");
  const [mode, setMode] = useState<"list" | "form">(
    initialMode === "create" ? "form" : "list"
  );
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Busca inteligente (Autocomplete) + localização de referência
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [autoFilledGps, setAutoFilledGps] = useState(false);
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const requestGpsLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {},
      { timeout: 4000, enableHighAccuracy: false, maximumAge: 300_000 }
    );
  }, []);

  // Referência ativa: GPS atual ou fallback para a 1ª academia cadastrada
  const refCoords =
    gpsCoords ??
    (locais[0]
      ? { lat: locais[0].latitude, lng: locais[0].longitude }
      : null);

  const loadLocais = useCallback(async () => {
    const [data, cfg] = await Promise.all([getLocais(), getConfiguracoes()]);
    setLocais(data);
    setGoogleApiKey(cfg.googleMapsApiKey ?? "");
  }, []);

  useEffect(() => {
    if (!open) return;
    loadLocais();
    requestGpsLocation();
    setMode(initialMode === "create" ? "form" : "list");
    setForm(EMPTY_FORM);
    setError("");
    setConfirmDeleteId(null);
    setSearchQuery("");
    setSearchResults([]);
    setShowDropdown(false);
    setAutoFilledGps(false);
    setShowManualCoords(false);

    const handleUpdate = () => loadLocais();
    window.addEventListener(DB_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(DB_UPDATED_EVENT, handleUpdate);
  }, [open, initialMode, loadLocais, requestGpsLocation]);

  // Debounce de 400ms para busca inteligente (mínimo 3 caracteres)
  useEffect(() => {
    if (mode !== "form") return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      setSearchResults([]);
      setSearching(false);
      setShowDropdown(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch("/api/places/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: trimmed,
            apiKey: googleApiKey,
            userLat: refCoords?.lat,
            userLng: refCoords?.lng,
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: PlaceSearchResult[] };
          const list = Array.isArray(data.results) ? data.results.slice(0, 5) : [];
          setSearchResults(list);
          setShowDropdown(true);
        }
      } catch {
        // Silencioso ao abortar ou sem rede
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, googleApiKey, mode, refCoords?.lat, refCoords?.lng]);

  function resetFormSearchState() {
    setSearchQuery("");
    setSearchResults([]);
    setShowDropdown(false);
    setAutoFilledGps(false);
    setShowManualCoords(false);
  }

  function startCreate() {
    setForm(EMPTY_FORM);
    setError("");
    resetFormSearchState();
    setMode("form");
  }

  function startEdit(local: Local) {
    setForm({
      id: local.id,
      nome: local.nome,
      endereco: local.endereco,
      latitude: String(local.latitude),
      longitude: String(local.longitude),
      tipoTaxa: local.tipoTaxa,
      valorTaxa: formatCurrencyInput(local.valorTaxa),
    });
    setError("");
    resetFormSearchState();
    setMode("form");
  }

  function handleSelectPlace(place: PlaceSearchResult) {
    setForm((prev) => ({
      ...prev,
      nome: place.nome,
      endereco: place.endereco || place.nome,
      latitude: place.latitude.toFixed(5),
      longitude: place.longitude.toFixed(5),
    }));
    setSearchQuery("");
    setSearchResults([]);
    setShowDropdown(false);
    setAutoFilledGps(true);
  }

  function fillTestCoordinates() {
    const lat = -23.56 + (Math.random() - 0.5) * 0.04;
    const lng = -46.66 + (Math.random() - 0.5) * 0.04;
    setForm((prev) => ({
      ...prev,
      latitude: lat.toFixed(5),
      longitude: lng.toFixed(5),
    }));
    setAutoFilledGps(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!form.nome.trim()) {
      setError("Informe o nome do local ou academia.");
      return;
    }
    if (!form.endereco.trim()) {
      setError("Informe o endereço completo.");
      return;
    }

    const parsedLat = parseFloat(form.latitude.replace(",", "."));
    const parsedLng = parseFloat(form.longitude.replace(",", "."));
    const latitude = Number.isFinite(parsedLat) ? parsedLat : -23.5642;
    const longitude = Number.isFinite(parsedLng) ? parsedLng : -46.6615;

    const parsedTaxa = parseCurrencyInput(form.valorTaxa);
    const valorTaxa =
      form.tipoTaxa === "nenhuma"
        ? 0
        : Number.isFinite(parsedTaxa) && parsedTaxa >= 0
          ? parsedTaxa
          : 0;

    const payload: Local = {
      id: form.id || `loc-${Date.now()}`,
      nome: form.nome.trim(),
      endereco: form.endereco.trim(),
      latitude,
      longitude,
      tipoTaxa: form.tipoTaxa,
      valorTaxa,
    };

    const saved = await saveLocal(payload);

    if (initialMode === "create" && onLocalCreated) {
      onLocalCreated(saved);
      onClose();
      return;
    }

    if (!form.id && onLocalCreated) {
      onLocalCreated(saved);
    }

    setMode("list");
    setForm(EMPTY_FORM);
    resetFormSearchState();
  }

  async function handleDelete(id: string) {
    await deleteLocal(id);
    setConfirmDeleteId(null);
  }

  const isEditing = Boolean(form.id);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === "list"
          ? "Locais e Academias"
          : isEditing
            ? "Editar local"
            : "Novo local"
      }
      subtitle={
        mode === "list"
          ? "Gerencie academias, condomínios e taxas de atendimento"
          : "Busque a academia para preencher endereço e GPS automaticamente"
      }
    >
      {mode === "list" ? (
        <div className="space-y-3">
          <Button
            variant="primary"
            size="md"
            fullWidth
            onClick={startCreate}
            leftIcon={<Plus className="h-4 w-4" />}
            className="bg-emerald-brand hover:bg-emerald-hover"
          >
            Novo local
          </Button>

          {locais.length === 0 ? (
            <div className="rounded-2xl bg-canvas p-6 text-center">
              <Building2 className="mx-auto h-7 w-7 text-ink-muted" />
              <p className="mt-2 text-sm font-semibold text-ink-primary">
                Nenhum local cadastrado
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Adicione academias ou condomínios onde você atende seus alunos.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              {locais.map((local) => (
                <Card
                  key={local.id}
                  variant="default"
                  padding="sm"
                  className="border border-canvas"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-emerald-brand" />
                        <p className="truncate text-sm font-semibold text-ink-primary">
                          {local.nome}
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                        {local.endereco}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            local.tipoTaxa === "nenhuma" ? "positive" : "warning"
                          }
                        >
                          {formatTaxaLocal(local.tipoTaxa, local.valorTaxa)}
                        </Badge>
                        <span className="text-[11px] tabular-nums text-ink-muted">
                          {local.latitude.toFixed(4)}, {local.longitude.toFixed(4)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(local)}
                        aria-label={`Editar ${local.nome}`}
                        className="flex h-8 w-8 items-center justify-center rounded-xl bg-canvas text-ink-secondary hover:text-emerald-brand transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(
                            confirmDeleteId === local.id ? null : local.id
                          )
                        }
                        aria-label={`Excluir ${local.nome}`}
                        className="flex h-8 w-8 items-center justify-center rounded-xl bg-canvas text-ink-secondary hover:text-amber-brand transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {confirmDeleteId === local.id && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-sand-warm px-3 py-2 text-xs">
                      <span className="font-medium text-amber-dark">
                        Excluir este local?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="font-medium text-ink-secondary hover:underline"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(local.id)}
                          className="font-semibold text-amber-dark hover:underline"
                        >
                          Confirmar
                        </button>
                      </div>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {initialMode === "list" && (
            <button
              type="button"
              onClick={() => setMode("list")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-brand hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para a lista
            </button>
          )}

          {error && (
            <div className="rounded-xl bg-sand-warm px-3.5 py-2.5 text-xs font-medium text-amber-dark">
              {error}
            </div>
          )}

          {/* Campo de Busca Inteligente (Autocomplete) */}
          <div className="relative space-y-1.5">
            <label className="text-xs font-semibold text-forest">
              Busca rápida de local ou endereço
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-brand" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (searchResults.length > 0) setShowDropdown(true);
                }}
                placeholder="Buscar academia, condomínio ou endereço..."
                className="w-full rounded-2xl border border-mint-border bg-mint-soft/45 py-3 pl-10 pr-10 text-sm text-ink-primary placeholder:text-ink-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-emerald-brand/40 transition-colors"
              />
              {searching && (
                <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-emerald-brand" />
              )}
            </div>

            {/* Lista suspensa de resultados */}
            {showDropdown && (
              <div className="relative z-20 mt-1 rounded-2xl bg-white shadow-lg border border-slate-100 overflow-hidden divide-y divide-slate-100">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-ink-secondary">
                    Nenhum local encontrado. Tente incluir o bairro ou a cidade.
                  </p>
                ) : (
                  searchResults.map((place, index) => {
                    const distLabel = formatDistanceBadge(place.distanciaKm);
                    return (
                      <button
                        key={`${place.latitude}-${place.longitude}-${index}`}
                        type="button"
                        onClick={() => handleSelectPlace(place)}
                        className="flex w-full items-start justify-between gap-2.5 px-3.5 py-3 text-left hover:bg-mint-soft/50 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink-primary">
                            {place.nome}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-ink-secondary">
                            {place.endereco}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0 mt-0.5">
                          {distLabel && (
                            <Badge variant="positive" className="tabular-nums">
                              {distLabel}
                            </Badge>
                          )}
                          <Badge
                            variant={
                              place.fonte === "google" ? "positive" : "neutral"
                            }
                          >
                            {place.fonte === "google" ? "Google" : "Mapa"}
                          </Badge>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {autoFilledGps && (
              <div className="pt-1">
                <Badge variant="positive" icon={<Check className="h-3 w-3" />}>
                  Localização e GPS preenchidos automaticamente
                </Badge>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Nome do local
            </label>
            <input
              type="text"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              placeholder="Ex: Smart Fit Freguesia"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Endereço completo
            </label>
            <input
              type="text"
              value={form.endereco}
              onChange={(e) => setForm({ ...form, endereco: e.target.value })}
              placeholder="Rua, número, bairro e cidade"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          {/* Coordenadas recolhidas por padrão */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowManualCoords((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-emerald-brand transition-colors"
            >
              {showManualCoords ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              Ver / ajustar coordenadas manualmente
            </button>

            {showManualCoords && (
              <div className="rounded-2xl bg-canvas p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-ink-secondary">
                    Coordenadas GPS
                  </span>
                  <button
                    type="button"
                    onClick={fillTestCoordinates}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Preencher coordenadas de teste
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.latitude}
                    onChange={(e) =>
                      setForm({ ...form, latitude: e.target.value })
                    }
                    placeholder="Latitude (ex: -23.5632)"
                    className="w-full rounded-xl bg-surface px-3 py-2 text-xs tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.longitude}
                    onChange={(e) =>
                      setForm({ ...form, longitude: e.target.value })
                    }
                    placeholder="Longitude (ex: -46.6542)"
                    className="w-full rounded-xl bg-surface px-3 py-2 text-xs tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-ink-secondary">
              Custo / Taxa cobrada do personal
            </label>
            <div className="grid grid-cols-2 gap-2">
              {TAXA_OPTIONS.map((opt) => {
                const active = form.tipoTaxa === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        tipoTaxa: opt.value,
                        valorTaxa: opt.value === "nenhuma" ? "" : form.valorTaxa,
                      })
                    }
                    className={[
                      "rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors text-left",
                      active
                        ? "bg-mint-soft text-emerald-brand border border-emerald-brand/40"
                        : "bg-canvas text-ink-secondary border border-transparent hover:bg-mint-soft/40",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {form.tipoTaxa !== "nenhuma" && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Valor da taxa
              </label>
              <CurrencyInput
                value={form.valorTaxa}
                onChange={(val) => setForm({ ...form, valorTaxa: val })}
                placeholder="0,00"
              />
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <Button
              variant="ghost"
              size="md"
              fullWidth
              onClick={() =>
                initialMode === "create" ? onClose() : setMode("list")
              }
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              className="bg-emerald-brand hover:bg-emerald-hover"
            >
              {isEditing ? "Salvar alterações" : "Cadastrar local"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
