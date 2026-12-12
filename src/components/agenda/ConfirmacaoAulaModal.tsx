"use client";

import React, { useEffect, useState } from "react";
import { MessageCircle, CheckCircle2 } from "lucide-react";
import { AulaDetalhada } from "@/types";
import { registrarConfirmacaoEnviada } from "@/services/database";
import {
  addDays,
  buildWhatsappUrl,
  formatShortDate,
  formatTime,
  toDateKey,
} from "@/lib/format";
import { Badge, Button, Modal } from "@/components/ui";

type ModeloConfirmacaoId = "parceiro" | "direto" | "regra" | "retomada";

interface ConfirmacaoAulaModalProps {
  open: boolean;
  onClose: () => void;
  aula: AulaDetalhada | null;
}

const MODELOS: { id: ModeloConfirmacaoId; label: string }[] = [
  { id: "parceiro", label: "Parceiro / Descontraído" },
  { id: "direto", label: "Direto e objetivo" },
  { id: "regra", label: "Com regra de cancelamento" },
  { id: "retomada", label: "Atenção extra / Retomada" },
];

function getQuandoAula(isoDate: string): string {
  const hoje = new Date();
  const amanha = addDays(hoje, 1);
  const key = toDateKey(new Date(isoDate));
  if (key === toDateKey(hoje)) return "hoje";
  if (key === toDateKey(amanha)) return "amanhã";
  const dia = new Date(isoDate).toLocaleDateString("pt-BR", {
    weekday: "long",
  });
  return `${dia} (${formatShortDate(isoDate)})`;
}

function montarTextoModelo(
  modeloId: ModeloConfirmacaoId,
  aula: AulaDetalhada
): string {
  const nome = aula.aluno?.nome.split(" ")[0] ?? "Aluno";
  const hora = formatTime(aula.dataHoraInicio);
  const academia = aula.local?.nome ?? "academia";
  const quando = getQuandoAula(aula.dataHoraInicio);
  const regraHoras = aula.aluno?.regraCancelamentoHoras ?? 4;

  switch (modeloId) {
    case "parceiro":
      return `Fala, ${nome}! Tudo certo pro nosso treino ${quando} às ${hora} na ${academia}? Bora pra cima! 💪`;
    case "direto":
      return `Oi, ${nome}, passando para confirmar nosso treino ${quando}, às ${hora}, na ${academia}. Tudo certo?`;
    case "regra":
      return `Oi, ${nome}! Confirmando nosso treino ${quando} às ${hora} na ${academia}. Lembrando que reagendamentos precisam ser avisados com pelo menos ${regraHoras}h de antecedência. Até lá!`;
    case "retomada":
      return `Oi, ${nome}, tudo bem? Animado para nosso treino ${quando} às ${hora} na ${academia}! Qualquer imprevisto me avisa por aqui. Até lá!`;
  }
}

export function ConfirmacaoAulaModal({
  open,
  onClose,
  aula,
}: ConfirmacaoAulaModalProps) {
  const [modelo, setModelo] = useState<ModeloConfirmacaoId>("parceiro");
  const [texto, setTexto] = useState("");

  useEffect(() => {
    if (!open || !aula) return;
    setModelo("parceiro");
    setTexto(montarTextoModelo("parceiro", aula));
  }, [open, aula]);

  if (!aula || !aula.aluno) return null;

  function handleSelectModelo(novoModelo: ModeloConfirmacaoId) {
    if (!aula) return;
    setModelo(novoModelo);
    setTexto(montarTextoModelo(novoModelo, aula));
  }

  async function handleEnviarWhatsapp() {
    if (!aula || !aula.aluno) return;
    await registrarConfirmacaoEnviada(aula.id);
    const url = buildWhatsappUrl(aula.aluno.whatsapp, texto);
    window.open(url, "_blank", "noopener,noreferrer");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirmar aula"
      subtitle={`${aula.aluno.nome} · ${formatShortDate(aula.dataHoraInicio)} às ${formatTime(aula.dataHoraInicio)} · ${aula.local?.nome ?? ""}`}
    >
      <div className="space-y-4">
        {aula.confirmacaoEnviadaEm && (
          <Badge variant="positive" icon={<CheckCircle2 className="h-3 w-3" />}>
            Aviso enviado anteriormente
          </Badge>
        )}

        <div className="space-y-2">
          <label className="text-xs font-semibold text-ink-secondary">
            Escolha um modelo rápido
          </label>
          <div className="flex flex-wrap gap-1.5">
            {MODELOS.map((item) => {
              const active = modelo === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectModelo(item.id)}
                  className={[
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-forest text-white shadow-sm"
                      : "bg-canvas text-ink-secondary hover:bg-mint-soft/70",
                  ].join(" ")}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Mensagem (editável antes de enviar)
          </label>
          <textarea
            rows={4}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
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
