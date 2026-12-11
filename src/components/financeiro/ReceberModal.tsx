"use client";

import React, { useState } from "react";
import { QrCode, Banknote, CreditCard, Landmark, WalletCards } from "lucide-react";
import { Aluno, FormaPagamento, Pagamento } from "@/types";
import { registrarPagamento } from "@/services/database";
import { formatFormaPagamentoLabel } from "@/services/finance";
import { formatCurrency } from "@/lib/format";
import { Modal } from "@/components/ui";

interface ReceberModalProps {
  open: boolean;
  onClose: () => void;
  pagamento: Pagamento | null;
  aluno?: Aluno;
  onConfirmed?: (msg: string) => void;
}

const FORMAS: {
  id: FormaPagamento;
  label: string;
  icon: React.ReactNode;
  destaque?: boolean;
}[] = [
  {
    id: "pix",
    label: "Pix",
    icon: <QrCode className="h-4 w-4" />,
    destaque: true,
  },
  {
    id: "cartao_credito",
    label: "Cartão de Crédito",
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    id: "cartao_debito",
    label: "Cartão de Débito",
    icon: <WalletCards className="h-4 w-4" />,
  },
  {
    id: "dinheiro",
    label: "Dinheiro",
    icon: <Banknote className="h-4 w-4" />,
  },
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
  onConfirmed,
}: ReceberModalProps) {
  const [savingId, setSavingId] = useState<FormaPagamento | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!pagamento) return null;

  const titulo = aluno?.nome ?? pagamento.descricao ?? "Lançamento avulso";

  async function handleConfirm(forma: FormaPagamento) {
    if (!pagamento) return;
    setError(null);
    setSavingId(forma);
    try {
      await registrarPagamento(pagamento.id, forma);
      onConfirmed?.(
        `Recebimento confirmado (${formatFormaPagamentoLabel(forma)})!`
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao confirmar recebimento."
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirmar Recebimento"
      subtitle={`${titulo} · ${formatCurrency(pagamento.valor)}`}
    >
      <div className="space-y-3.5">
        <div className="rounded-2xl bg-mint-soft/70 border border-mint-border/70 px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-ink-secondary">
            Valor a receber
          </span>
          <span className="text-lg font-extrabold tabular-nums text-forest">
            {formatCurrency(pagamento.valor)}
          </span>
        </div>

        {error && (
          <div className="rounded-xl bg-sand-warm border border-sand-border px-3 py-2 text-xs font-medium text-amber-dark">
            {error}
          </div>
        )}

        <p className="text-xs font-semibold text-ink-secondary">
          Escolha a forma de pagamento:
        </p>

        <div className="grid grid-cols-1 gap-2">
          {FORMAS.map((forma) => {
            const isSaving = savingId === forma.id;
            return (
              <button
                key={forma.id}
                type="button"
                disabled={Boolean(savingId)}
                onClick={() => void handleConfirm(forma.id)}
                className={[
                  "flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold transition-all border disabled:opacity-60",
                  forma.destaque
                    ? "bg-emerald-brand text-white border-emerald-brand hover:bg-emerald-hover shadow-sm"
                    : "bg-canvas text-forest border-transparent hover:bg-mint-soft/70 hover:border-mint-border",
                ].join(" ")}
              >
                <span className="inline-flex items-center gap-2.5">
                  {forma.icon}
                  {forma.label}
                </span>
                <span className="text-xs opacity-80">
                  {isSaving ? "Salvando..." : "Selecionar"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
