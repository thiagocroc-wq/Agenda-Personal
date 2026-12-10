"use client";

import React from "react";
import { QrCode, Banknote, CreditCard, Landmark } from "lucide-react";
import { Aluno, FormaPagamento, Pagamento } from "@/types";
import { registrarPagamento } from "@/services/database";
import { formatCurrency } from "@/lib/format";
import { Button, Modal } from "@/components/ui";

interface ReceberModalProps {
  open: boolean;
  onClose: () => void;
  pagamento: Pagamento | null;
  aluno?: Aluno;
}

const FORMAS: {
  id: FormaPagamento;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: "pix", label: "Pix", icon: <QrCode className="h-4 w-4" /> },
  { id: "dinheiro", label: "Dinheiro", icon: <Banknote className="h-4 w-4" /> },
  { id: "cartao", label: "Cartão", icon: <CreditCard className="h-4 w-4" /> },
  {
    id: "transferencia",
    label: "Transferência",
    icon: <Landmark className="h-4 w-4" />,
  },
];

export function ReceberModal({
  open,
  onClose,
  pagamento,
  aluno,
}: ReceberModalProps) {
  if (!pagamento) return null;

  async function handleConfirm(forma: FormaPagamento) {
    if (!pagamento) return;
    await registrarPagamento(pagamento.id, forma);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirmar recebimento"
      subtitle={`${aluno?.nome ?? "Aluno"} · ${formatCurrency(pagamento.valor)}`}
    >
      <div className="space-y-3">
        <p className="text-xs font-medium text-ink-secondary">
          Selecione a forma de pagamento para baixar esta cobrança agora:
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          {FORMAS.map((forma) => (
            <Button
              key={forma.id}
              variant={forma.id === "pix" ? "primary" : "secondary"}
              size="lg"
              fullWidth
              onClick={() => handleConfirm(forma.id)}
              leftIcon={forma.icon}
              className={
                forma.id === "pix"
                  ? "bg-emerald-brand hover:bg-emerald-hover"
                  : ""
              }
            >
              {forma.label}
            </Button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
