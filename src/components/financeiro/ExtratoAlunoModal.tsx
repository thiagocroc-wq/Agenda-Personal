"use client";

import React, { useMemo, useState } from "react";
import { Copy, Check, MessageCircle, FileText } from "lucide-react";
import { Aluno, Aula, Pagamento } from "@/types";
import {
  formatCompetenciaLabel,
  getCompetenciaFromIso,
} from "@/services/finance";
import { buildWhatsappUrl, formatCurrency } from "@/lib/format";
import { Badge, Button, Card, Modal } from "@/components/ui";

interface ExtratoAlunoModalProps {
  open: boolean;
  onClose: () => void;
  aluno: Aluno | null;
  competenciaMes: string;
  aulas: Aula[];
  pagamento?: Pagamento | null;
}

export function ExtratoAlunoModal({
  open,
  onClose,
  aluno,
  competenciaMes,
  aulas,
  pagamento,
}: ExtratoAlunoModalProps) {
  const [copied, setCopied] = useState(false);

  const resumo = useMemo(() => {
    if (!aluno) {
      return {
        realizadas: 0,
        faltasCobradas: 0,
        faltasComCredito: 0,
      };
    }

    const aulasDoMes = aulas.filter(
      (a) =>
        a.alunoId === aluno.id &&
        getCompetenciaFromIso(a.dataHoraInicio) === competenciaMes
    );

    const realizadas = aulasDoMes.filter((a) => a.status === "realizada").length;
    const faltasCobradas = aulasDoMes.filter(
      (a) => a.status === "falta_cobrada"
    ).length;
    const faltasComCredito = aulasDoMes.filter(
      (a) => a.status === "falta_repor" || a.status === "cancelada_personal"
    ).length;

    return { realizadas, faltasCobradas, faltasComCredito };
  }, [aluno, aulas, competenciaMes]);

  if (!aluno) return null;

  const mesLabel = formatCompetenciaLabel(competenciaMes);
  const statusFinanceiroLabel =
    pagamento?.status === "pago"
      ? `Pago (${formatCurrency(pagamento.valor)})`
      : pagamento?.status === "atrasado"
        ? `Em atraso (${formatCurrency(pagamento.valor)})`
        : pagamento?.status === "pendente"
          ? `Pendente (${formatCurrency(pagamento.valor)})`
          : "Sem cobrança gerada no mês";

  const textoExtrato = [
    `*Resumo Mensal — ${mesLabel}*`,
    `Aluno: ${aluno.nome}`,
    ``,
    `• Aulas realizadas: ${resumo.realizadas}`,
    `• Faltas cobradas: ${resumo.faltasCobradas}`,
    `• Faltas c/ reposição gerada: ${resumo.faltasComCredito}`,
    `• Saldo atual de reposições: ${aluno.creditosReposicao} ${aluno.creditosReposicao === 1 ? "aula" : "aulas"}`,
    `• Financeiro: ${statusFinanceiroLabel}`,
    ``,
    `Qualquer dúvida, estou à disposição!`,
  ].join("\n");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(textoExtrato);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Resumo do mês"
      subtitle={`${aluno.nome} · ${mesLabel}`}
    >
      <div className="space-y-4">
        <Card variant="soft" padding="md" className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-mint-border/70">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest">
              <FileText className="h-3.5 w-3.5 text-emerald-brand" />
              Extrato de frequência
            </span>
            <span className="text-xs font-medium text-ink-secondary">
              {mesLabel}
            </span>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-ink-secondary">Aulas realizadas</span>
              <span className="font-semibold tabular-nums text-forest">
                {resumo.realizadas}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-secondary">Faltas cobradas</span>
              <span className="font-semibold tabular-nums text-forest">
                {resumo.faltasCobradas}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-secondary">
                Faltas c/ crédito gerado
              </span>
              <span className="font-semibold tabular-nums text-forest">
                {resumo.faltasComCredito}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-mint-border/70">
              <span className="text-ink-secondary">
                Saldo atual de reposições
              </span>
              <Badge
                variant={aluno.creditosReposicao > 0 ? "warning" : "positive"}
              >
                {aluno.creditosReposicao}{" "}
                {aluno.creditosReposicao === 1 ? "aula" : "aulas"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-secondary">Status financeiro</span>
              <Badge
                variant={
                  pagamento?.status === "pago"
                    ? "positive"
                    : pagamento
                      ? "warning"
                      : "neutral"
                }
              >
                {statusFinanceiroLabel}
              </Badge>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="secondary"
            size="md"
            fullWidth
            onClick={handleCopy}
            leftIcon={
              copied ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )
            }
          >
            {copied ? "Copiado!" : "Copiar texto"}
          </Button>

          <a
            href={buildWhatsappUrl(aluno.whatsapp, textoExtrato)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-brand px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-hover"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>
        </div>
      </div>
    </Modal>
  );
}
