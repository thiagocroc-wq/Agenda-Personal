"use client";

import React, { useMemo, useState } from "react";
import { Copy, Check, MessageCircle, FileText, Image as ImageIcon } from "lucide-react";
import { Aluno, Aula, Pagamento } from "@/types";
import {
  formatCompetenciaLabel,
  formatFormaPagamentoLabel,
  getCompetenciaFromIso,
} from "@/services/finance";
import { buildWhatsappUrl, formatCurrency } from "@/lib/format";
import { getAppTheme } from "@/lib/theme";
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
  const dataPgBr = pagamento?.dataPagamento
    ? pagamento.dataPagamento.split("-").reverse().slice(0, 2).join("/")
    : null;
  const formaPgLabel = pagamento?.formaPagamento
    ? formatFormaPagamentoLabel(pagamento.formaPagamento)
    : null;
  const statusFinanceiroLabel =
    pagamento?.status === "pago"
      ? `Pago (${formatCurrency(pagamento.valor)})${dataPgBr ? ` · ${dataPgBr}` : ""}${formaPgLabel ? ` · ${formaPgLabel}` : ""}`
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

    const theme = getAppTheme();
    const palette =
      theme === "classic"
        ? {
            bg: "#F1F5F3",
            card: "#FFFFFF",
            border: "#DCE8E2",
            accent: "#1C6B51",
            primary: "#123B2D",
            ink: "#10241D",
            secondary: "#4B6158",
            muted: "#7A8F86",
            stat1Bg: "#E8F3EE",
            stat2Bg: "#FDF3E3",
            divider: "#E4ECE7",
            badgeBg: "#123B2D",
            badgeText: "#FFFFFF",
          }
        : theme === "fitness"
          ? {
              bg: "#F5F7FA",
              card: "#FFFFFF",
              border: "#E1E6EB",
              accent: "#FF7038",
              primary: "#17212B",
              ink: "#17212B",
              secondary: "#546373",
              muted: "#7E8C9A",
              stat1Bg: "#FFEFE6",
              stat2Bg: "#FDF3E3",
              divider: "#E7EBEF",
              badgeBg: "#FF7038",
              badgeText: "#FFFFFF",
            }
          : {
              bg: "#F5F6F8",
              card: "#FFFFFF",
              border: "#E6E9EE",
              accent: "#111315",
              primary: "#111315",
              ink: "#111315",
              secondary: "#5C6470",
              muted: "#8A93A0",
              stat1Bg: "#F2F4F7",
              stat2Bg: "#FDF3E3",
              divider: "#ECEFF3",
              badgeBg: "#0B0D10",
              badgeText: "#FFFFFF",
            };

    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = palette.card;
    drawRoundedRect(ctx, 60, 54, 960, 1242, 40);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 60, 54, 960, 1242, 40);
    ctx.stroke();
    ctx.fillStyle = palette.accent;
    drawRoundedRect(ctx, 60, 54, 960, 16, 8);
    ctx.fill();

    ctx.fillStyle = palette.badgeBg;
    drawRoundedRect(ctx, 116, 106, 72, 72, 18);
    ctx.fill();
    ctx.fillStyle = palette.badgeText;
    ctx.font = "800 30px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EU!", 152, 152);

    ctx.textAlign = "left";
    ctx.fillStyle = palette.primary;
    ctx.font = "700 36px Arial, sans-serif";
    ctx.fillText("Eu! Personal!", 208, 154);
    ctx.fillStyle = palette.secondary;
    ctx.font = "700 22px Arial, sans-serif";
    ctx.fillText("RESUMO DO MÊS", 116, 224);
    ctx.fillStyle = palette.secondary;
    ctx.font = "500 28px Arial, sans-serif";
    ctx.fillText(mesLabel, 116, 266);
    ctx.fillStyle = palette.ink;
    ctx.font = "700 50px Arial, sans-serif";
    ctx.fillText(aluno.nome, 116, 356, 840);

    const statCards = [
      { x: 116, bg: palette.stat1Bg, label: "AULAS REALIZADAS", value: String(resumo.realizadas) },
      { x: 556, bg: palette.stat2Bg, label: "REPOSIÇÕES GERADAS", value: String(resumo.faltasComCredito) },
    ];
    for (const stat of statCards) {
      ctx.fillStyle = stat.bg;
      drawRoundedRect(ctx, stat.x, 408, 408, 226, 28);
      ctx.fill();
      ctx.fillStyle = palette.secondary;
      ctx.font = "600 23px Arial, sans-serif";
      ctx.fillText(stat.label, stat.x + 30, 458, 348);
      ctx.fillStyle = palette.primary;
      ctx.font = "700 92px Arial, sans-serif";
      ctx.fillText(stat.value, stat.x + 30, 568);
    }

    const rows = [
      ["Faltas cobradas", String(resumo.faltasCobradas)],
      ["Créditos disponíveis", `${aluno.creditosReposicao} ${aluno.creditosReposicao === 1 ? "aula" : "aulas"}`],
      ["Status financeiro", statusFinanceiroLabel],
    ];
    let y = 690;
    for (const [label, value] of rows) {
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(116, y + 76);
      ctx.lineTo(964, y + 76);
      ctx.stroke();
      ctx.fillStyle = palette.secondary;
      ctx.font = "500 28px Arial, sans-serif";
      ctx.fillText(label, 116, y + 48);
      ctx.fillStyle = palette.primary;
      ctx.font = "700 26px Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(value, 964, y + 48, 500);
      ctx.textAlign = "left";
      y += 112;
    }
    ctx.fillStyle = palette.muted;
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
