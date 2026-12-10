"use client";

import React, { useEffect, useState } from "react";
import {
  RotateCcw,
  Check,
  Car,
  KeyRound,
  Gauge,
  Map as MapIcon,
  Save,
} from "lucide-react";
import { Modal, Button, CurrencyInput } from "@/components/ui";
import { formatCurrencyInput, parseCurrencyInput } from "@/lib/format";
import {
  getConfiguracoes,
  resetDatabase,
  saveConfiguracoes,
} from "@/services/database";
import { ConfiguracoesPersonal } from "@/types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const [config, setConfig] = useState<ConfiguracoesPersonal | null>(null);
  const [chavePix, setChavePix] = useState("");
  const [custoKm, setCustoKm] = useState("1,20");
  const [velocidade, setVelocidade] = useState("25");
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState("");
  const [savedDone, setSavedDone] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSavedDone(false);
    setResetDone(false);
    getConfiguracoes().then((c) => {
      setConfig(c);
      setChavePix(c.chavePix ?? "");
      setCustoKm(formatCurrencyInput(c.custoKmDeslocamento ?? 1.2) || "1,20");
      setVelocidade(String(c.velocidadeMediaUrbana ?? 25));
      setGoogleMapsApiKey(c.googleMapsApiKey ?? "");
    });
  }, [open]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;

    const parsedCusto = parseCurrencyInput(custoKm);
    const parsedVel = parseFloat(velocidade.replace(",", "."));

    const updated: ConfiguracoesPersonal = {
      ...config,
      chavePix: chavePix.trim(),
      custoKmDeslocamento:
        Number.isFinite(parsedCusto) && parsedCusto >= 0 ? parsedCusto : 1.2,
      velocidadeMediaUrbana:
        Number.isFinite(parsedVel) && parsedVel > 0 ? parsedVel : 25,
      googleMapsApiKey: googleMapsApiKey.trim() || undefined,
    };

    await saveConfiguracoes(updated);
    setConfig(updated);
    setSavedDone(true);
    setTimeout(() => setSavedDone(false), 2000);
  }

  async function handleReset() {
    await resetDatabase();
    const fresh = await getConfiguracoes();
    setConfig(fresh);
    setChavePix(fresh.chavePix ?? "");
    setCustoKm(formatCurrencyInput(fresh.custoKmDeslocamento ?? 1.2) || "1,20");
    setVelocidade(String(fresh.velocidadeMediaUrbana ?? 25));
    setGoogleMapsApiKey(fresh.googleMapsApiKey ?? "");
    setResetDone(true);
    setTimeout(() => setResetDone(false), 2200);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configurações"
      subtitle="Chave Pix, parâmetros de rota e trânsito ao vivo"
    >
      <div className="space-y-5">
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <KeyRound className="h-3.5 w-3.5 text-emerald-brand" />
              Chave Pix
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
                <Gauge className="h-3.5 w-3.5 text-emerald-brand" />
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
              Google Maps API Key (opcional)
            </label>
            <input
              type="password"
              value={googleMapsApiKey}
              onChange={(e) => setGoogleMapsApiKey(e.target.value)}
              placeholder="Cole sua chave para ativar trânsito ao vivo"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
            <p className="text-[11px] text-ink-muted leading-relaxed">
              Opcional: ativa o tempo exato com trânsito ao vivo do Google Maps.
              Sem chave, o app usa rotas reais gratuitas via OSRM com fallback
              offline automático.
            </p>
          </div>

          <Button
            type="submit"
            variant={savedDone ? "secondary" : "primary"}
            size="md"
            fullWidth
            leftIcon={
              savedDone ? (
                <Check className="h-4 w-4" />
              ) : (
                <Save className="h-4 w-4" />
              )
            }
            className={
              savedDone ? "" : "bg-emerald-brand hover:bg-emerald-hover"
            }
          >
            {savedDone ? "Configurações salvas!" : "Salvar configurações"}
          </Button>
        </form>

        <div className="rounded-2xl bg-canvas p-4 space-y-3 border-t border-canvas">
          <div>
            <p className="text-sm font-semibold text-ink-primary">
              Dados locais de teste
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary leading-relaxed">
              Restaura os 3 locais, 6 alunos, aulas da semana e pagamentos do
              seed inicial no navegador.
            </p>
          </div>

          <Button
            variant={resetDone ? "secondary" : "warm"}
            size="md"
            fullWidth
            onClick={handleReset}
            leftIcon={
              resetDone ? (
                <Check className="h-4 w-4" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )
            }
          >
            {resetDone ? "Dados restaurados!" : "Resetar dados de teste"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
