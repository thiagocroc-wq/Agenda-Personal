"use client";

import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Aluno, FormaPagamento, Pagamento } from "@/types";
import { savePagamento } from "@/services/database";
import { parseCurrencyInput, toDateKey } from "@/lib/format";
import { Button, CurrencyInput, Modal } from "@/components/ui";

interface LancamentoAvulsoModalProps {
  open: boolean;
  onClose: () => void;
  competenciaMes: string;
  alunos: Aluno[];
  onSaved?: (msg: string) => void;
}

const SUGESTOES_AVULSO = [
  "Avaliação Física",
  "Consultoria Online",
  "Aula Avulsa",
  "Treino em Grupo",
];

const FORMAS: { value: FormaPagamento; label: string }[] = [
  { value: "pix", label: "Pix" },
  { value: "cartao", label: "Cartão" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "transferencia", label: "Transf." },
];

export function LancamentoAvulsoModal({
  open,
  onClose,
  competenciaMes,
  alunos,
  onSaved,
}: LancamentoAvulsoModalProps) {
  const [alunoId, setAlunoId] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState("");
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("pix");
  const [status, setStatus] = useState<"pago" | "pendente">("pago");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setAlunoId("");
    setDescricao("");
    setValor("");
    setFormaPagamento("pix");
    setStatus("pago");
    setError("");

    const hojeKey = toDateKey(new Date());
    if (hojeKey.startsWith(competenciaMes)) {
      setData(hojeKey);
    } else {
      setData(`${competenciaMes}-10`);
    }
  }, [open, competenciaMes]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const parsedValor = parseCurrencyInput(valor);
    if (!Number.isFinite(parsedValor) || parsedValor <= 0) {
      setError("Informe um valor válido em R$.");
      return;
    }

    if (!alunoId && !descricao.trim()) {
      setError("Informe uma descrição ou vincule a um aluno.");
      return;
    }

    if (!data) {
      setError("Informe a data do lançamento.");
      return;
    }

    const compMes = data.slice(0, 7);
    const novo: Pagamento = {
      id: `pag-av-${Date.now()}`,
      alunoId: alunoId || "",
      descricao: descricao.trim() || undefined,
      competenciaMes: compMes,
      valor: parsedValor,
      dataVencimento: data,
      dataPagamento: status === "pago" ? data : undefined,
      status,
      formaPagamento,
    };

    setSaving(true);
    try {
      await savePagamento(novo);
      onSaved?.("Lançamento avulso registrado!");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o lançamento."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novo lançamento avulso"
      subtitle="Registre receitas extras como avaliação física, consultoria ou aula avulsa"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-sand-warm border border-sand-border px-3.5 py-2.5 text-xs font-medium text-amber-dark">
            {error}
          </div>
        )}

        {/* Sugestões rápidas */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Descrição
          </label>
          <div className="flex flex-wrap gap-1.5">
            {SUGESTOES_AVULSO.map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => setDescricao(sug)}
                className={[
                  "rounded-full px-3 py-1 text-[11px] font-semibold transition-colors",
                  descricao === sug
                    ? "bg-mint-soft text-emerald-brand border border-emerald-brand/35"
                    : "bg-canvas text-ink-secondary hover:bg-mint-soft/50",
                ].join(" ")}
              >
                {sug}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex: Avaliação Física, Consultoria Online..."
            className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
          />
        </div>

        {/* Vincular a aluno (opcional) */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Vincular a um aluno (opcional)
          </label>
          <select
            value={alunoId}
            onChange={(e) => setAlunoId(e.target.value)}
            className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
          >
            <option value="">Sem aluno específico (receita avulsa)</option>
            {alunos.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
          </select>
        </div>

        {/* Valor e Data */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Valor
            </label>
            <CurrencyInput
              value={valor}
              onChange={setValor}
              placeholder="150,00"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Data
            </label>
            <input
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              className="w-full rounded-xl bg-canvas px-3 py-2.5 text-sm tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>
        </div>

        {/* Forma de pagamento */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Forma de pagamento
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {FORMAS.map((f) => {
              const active = formaPagamento === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFormaPagamento(f.value)}
                  className={[
                    "rounded-xl py-2 text-[11px] font-semibold transition-colors border",
                    active
                      ? "bg-mint-soft text-emerald-brand border-emerald-brand/40"
                      : "bg-canvas text-ink-secondary border-transparent hover:bg-mint-soft/40",
                  ].join(" ")}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Status
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["pago", "pendente"] as const).map((st) => {
              const active = status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={[
                    "rounded-xl py-2.5 text-xs font-semibold transition-colors border",
                    active
                      ? st === "pago"
                        ? "bg-mint-soft text-emerald-brand border-emerald-brand/40"
                        : "bg-sand-warm text-amber-dark border-sand-border"
                      : "bg-canvas text-ink-secondary border-transparent",
                  ].join(" ")}
                >
                  {st === "pago" ? "Recebido" : "Pendente"}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <Button variant="ghost" size="md" fullWidth onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            disabled={saving}
            leftIcon={<Plus className="h-4 w-4" />}
            className="bg-emerald-brand hover:bg-emerald-hover"
          >
            {saving ? "Salvando..." : "Salvar lançamento"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
