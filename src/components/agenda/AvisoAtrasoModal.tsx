"use client";

import React, { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { AulaDetalhada } from "@/types";
import { buildWhatsappUrl } from "@/lib/format";
import { Button, Modal } from "@/components/ui";

export interface AlertaAtrasoInfo {
  aula: AulaDetalhada;
  atrasoMinutos: number;
  horaPrevistaStr: string;
  horaAulaStr: string;
  simulado?: boolean;
}

interface AvisoAtrasoModalProps {
  open: boolean;
  onClose: () => void;
  alerta: AlertaAtrasoInfo | null;
}

export function AvisoAtrasoModal({
  open,
  onClose,
  alerta,
}: AvisoAtrasoModalProps) {
  const [mensagem, setMensagem] = useState("");

  useEffect(() => {
    if (!open || !alerta) return;
    const primeiroNome = alerta.aula.aluno?.nome.split(" ")[0] ?? "Aluno";
    setMensagem(
      `Oi, ${primeiroNome}, tudo bem? Peguei um trânsito aqui no trajeto e devo me atrasar cerca de ${alerta.atrasoMinutos} minutinhos, chegando por volta das ${alerta.horaPrevistaStr}. Já estou a caminho!`
    );
  }, [open, alerta]);

  if (!alerta || !alerta.aula.aluno) return null;

  const primeiroNome = alerta.aula.aluno.nome.split(" ")[0];

  function handleEnviarWhatsapp() {
    if (!alerta?.aula.aluno) return;
    const url = buildWhatsappUrl(alerta.aula.aluno.whatsapp, mensagem);
    window.open(url, "_blank", "noopener,noreferrer");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Avisar ${primeiroNome}`}
      subtitle={`Atraso estimado de ~${alerta.atrasoMinutos} min · ${alerta.aula.local?.nome ?? ""}`}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Mensagem de aviso (editável)
          </label>
          <textarea
            rows={4}
            value={mensagem}
            onChange={(e) => setMensagem(e.target.value)}
            className="w-full rounded-2xl bg-canvas p-3.5 text-sm text-ink-primary leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
          />
        </div>

        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={handleEnviarWhatsapp}
          leftIcon={<MessageCircle className="h-4 w-4" />}
          className="bg-emerald-brand hover:bg-emerald-hover"
        >
          Enviar no WhatsApp
        </Button>
      </div>
    </Modal>
  );
}
