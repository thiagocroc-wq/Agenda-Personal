"use client";

import React, { useMemo, useState } from "react";
import { Copy, Check, MessageCircle, FileText, Image as ImageIcon } from "lucide-react";
import { Aluno, Aula, Pagamento } from "@/types";
import {
  formatCompetenciaLabel,
  getCompetenciaFromIso,
} from "@/services/finance";
import { buildWhatsappUrl, formatCurrency } from "@/lib/format";
import { Badge, Button, Card, Modal } from "@/components/ui";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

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
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);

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

  async function handleShareImage() {
    if (!aluno) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#F1F5F3";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, 60, 54, 960, 1242, 40);
    ctx.fill();
    ctx.strokeStyle = "#DCE8E2";
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 60, 54, 960, 1242, 40);
    ctx.stroke();
    ctx.fillStyle = "#1C6B51";
    drawRoundedRect(ctx, 60, 54, 960, 16, 8);
    ctx.fill();

    ctx.textAlign = "left";
    ctx.fillStyle = "#123B2D";
    ctx.font = "700 38px Arial, sans-serif";
    ctx.fillText("Eu! Personal!", 116, 142);
    ctx.fillStyle = "#1C6B51";
    ctx.font = "600 24px Arial, sans-serif";
    ctx.fillText("RESUMO DO MÊS", 116, 204);
    ctx.fillStyle = "#4B6158";
    ctx.font = "500 28px Arial, sans-serif";
    ctx.fillText(mesLabel, 116, 250);
    ctx.fillStyle = "#10241D";
    ctx.font = "700 50px Arial, sans-serif";
    ctx.fillText(aluno.nome, 116, 348, 840);

    const statCards = [
      { x: 116, bg: "#E8F3EE", label: "AULAS REALIZADAS", value: String(resumo.realizadas) },
      { x: 556, bg: "#FDF3E3", label: "REPOSIÇÕES GERADAS", value: String(resumo.faltasComCredito) },
    ];
    for (const stat of statCards) {
      ctx.fillStyle = stat.bg;
      drawRoundedRect(ctx, stat.x, 402, 408, 226, 28);
      ctx.fill();
      ctx.fillStyle = "#4B6158";
      ctx.font = "600 23px Arial, sans-serif";
      ctx.fillText(stat.label, stat.x + 30, 452, 348);
      ctx.fillStyle = "#123B2D";
      ctx.font = "700 92px Arial, sans-serif";
      ctx.fillText(stat.value, stat.x + 30, 562);
    }

    const rows = [
      ["Faltas cobradas", String(resumo.faltasCobradas)],
      ["Créditos disponíveis", `${aluno.creditosReposicao} ${aluno.creditosReposicao === 1 ? "aula" : "aulas"}`],
      ["Status financeiro", statusFinanceiroLabel],
    ];
    let y = 682;
    for (const [label, value] of rows) {
      ctx.strokeStyle = "#E4ECE7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(116, y + 76);
      ctx.lineTo(964, y + 76);
      ctx.stroke();
      ctx.fillStyle = "#4B6158";
      ctx.font = "500 28px Arial, sans-serif";
      ctx.fillText(label, 116, y + 48);
      ctx.fillStyle = "#123B2D";
      ctx.font = "700 28px Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(value, 964, y + 48, 470);
      ctx.textAlign = "left";
      y += 112;
    }
    ctx.fillStyle = "#7A8F86";
    ctx.font = "500 24px Arial, sans-serif";
    ctx.fillText("Obrigado por treinar comigo!", 116, 1185);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      setImageFeedback("Não foi possível gerar a imagem neste navegador.");
      return;
    }
    const fileName = `resumo-${competenciaMes}-${aluno.nome.trim().replace(/\s+/g, "-").toLowerCase()}.png`;
    const file = new File([blob], fileName, { type: "image/png" });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };

    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: `Resumo de ${mesLabel}` });
        setImageFeedback("Imagem pronta para compartilhar.");
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    setImageFeedback("Imagem baixada. Você pode anexá-la no WhatsApp.");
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

        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={handleShareImage}
          leftIcon={<ImageIcon className="h-4 w-4" />}
          className="bg-forest hover:bg-emerald-brand"
        >
          Gerar resumo em imagem
        </Button>
        {imageFeedback && <p className="text-center text-xs font-medium text-emerald-brand">{imageFeedback}</p>}
      </div>
    </Modal>
  );
}
