"use client";

import React, { useEffect, useMemo, useState } from "react";
import { MessageCircle, Check } from "lucide-react";
import { Aluno, ConfiguracoesPersonal, Pagamento } from "@/types";
import { registrarEnvioCobranca } from "@/services/database";
import {
  calcularDiasAtraso,
  calcularDiasRestantes,
} from "@/services/finance";
import { buildWhatsappUrl, formatCurrency } from "@/lib/format";
import { Button, Modal } from "@/components/ui";

export type ModoMensagemFinanceiro = "lembrar" | "cobrar";

interface MensagemCobrancaModalProps {
  open: boolean;
  onClose: () => void;
  modo: ModoMensagemFinanceiro;
  pagamento: Pagamento | null;
  aluno?: Aluno;
  config?: ConfiguracoesPersonal | null;
}

interface ModeloMensagem {
  id: string;
  titulo: string;
  subtitulo: string;
  texto: string;
}

function formatDataBr(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split("-");
  return `${d}/${m}/${y}`;
}

export function MensagemCobrancaModal({
  open,
  onClose,
  modo,
  pagamento,
  aluno,
  config,
}: MensagemCobrancaModalProps) {
  const [selectedId, setSelectedId] = useState<string>("");
  const [mensagemEditada, setMensagemEditada] = useState<string>("");

  const modelos = useMemo<ModeloMensagem[]>(() => {
    if (!pagamento || !aluno) return [];
    const primeiroNome = aluno.nome.split(" ")[0];
    const valorStr = formatCurrency(pagamento.valor);
    const dataStr = formatDataBr(pagamento.dataVencimento);
    const chavePix = config?.chavePix?.trim();
    const pixBloco = chavePix
      ? `\nChave Pix: ${chavePix}`
      : "\nSe preferir, me chama aqui que te envio o Pix.";

    if (modo === "lembrar") {
      const dias = calcularDiasRestantes(pagamento.dataVencimento);
      const quando =
        dias === 0
          ? "hoje"
          : dias === 1
            ? "amanhã"
            : `em ${dias} dias (${dataStr})`;

      return [
        {
          id: "lembrar-amigavel",
          titulo: "Amigável / Lembrete leve",
          subtitulo: "Tom próximo e descontraído",
          texto: `Oi, ${primeiroNome}, tudo bem? Passando só para lembrar com carinho que sua mensalidade de ${valorStr} vence ${quando}. Qualquer coisa me avisa por aqui! 💪`,
        },
        {
          id: "lembrar-pix",
          titulo: "Lembrete com chave Pix",
          subtitulo: "Já facilita o pagamento na hora",
          texto: `Oi, ${primeiroNome}! Tudo certo? Lembrando que seu pagamento de ${valorStr} vence ${quando}. Já deixo a chave Pix aqui para facilitar:${pixBloco}\nObrigado e bons treinos!`,
        },
        {
          id: "lembrar-formal",
          titulo: "Formal",
          subtitulo: "Direto e profissional",
          texto: `Olá, ${primeiroNome}, tudo bem? Informo que o vencimento da sua mensalidade no valor de ${valorStr} está previsto para ${dataStr}.${pixBloco}\nFico à disposição!`,
        },
      ];
    }

    // modo === "cobrar" (Em atraso)
    const diasAtraso = calcularDiasAtraso(pagamento.dataVencimento);
    const atrasoTexto =
      diasAtraso === 1 ? "1 dia" : `${diasAtraso} dias`;

    return [
      {
        id: "cobrar-amigavel",
        titulo: "Lembrete amigável de atraso",
        subtitulo: "Gentil, sem constrangimento",
        texto: `Oi, ${primeiroNome}, tudo bem? Notei aqui que o pagamento de ${valorStr} (venc. ${dataStr}, há ${atrasoTexto}) ainda ficou em aberto. Caso já tenha feito, pode me mandar o comprovante? Qualquer dúvida estou por aqui!`,
      },
      {
        id: "cobrar-pix",
        titulo: "Cobrança objetiva com Pix",
        subtitulo: "Claro e pronto para quitar",
        texto: `Oi, ${primeiroNome}! Passando para atualizar sobre o pagamento de ${valorStr} com vencimento em ${dataStr} (em atraso há ${atrasoTexto}). Segue minha chave Pix para facilitar:${pixBloco}\nAssim que concluir, me avisa por favor!`,
      },
      {
        id: "cobrar-regularizacao",
        titulo: "Aviso de regularização",
        subtitulo: "Tom firme e cordial",
        texto: `Olá, ${primeiroNome}, tudo bem? Consta em aberto em nosso controle o valor de ${valorStr} referente ao vencimento de ${dataStr} (${atrasoTexto} de atraso). Podemos regularizar hoje para mantermos sua agenda confirmada?${pixBloco}`,
      },
    ];
  }, [pagamento, aluno, config, modo]);

  useEffect(() => {
    if (!open || modelos.length === 0) return;
    setSelectedId(modelos[0].id);
    setMensagemEditada(modelos[0].texto);
  }, [open, modelos]);

  if (!pagamento || !aluno) return null;

  function handleSelectModelo(m: ModeloMensagem) {
    setSelectedId(m.id);
    setMensagemEditada(m.texto);
  }

  async function handleEnviarWhatsapp() {
    if (!pagamento || !aluno) return;
    await registrarEnvioCobranca(pagamento.id);
    window.open(
      buildWhatsappUrl(aluno.whatsapp, mensagemEditada),
      "_blank",
      "noopener,noreferrer"
    );
    onClose();
  }

  const isCobrar = modo === "cobrar";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isCobrar
          ? "Escolher modelo de cobrança"
          : "Escolher modelo de lembrete"
      }
      subtitle={`${aluno.nome} · ${formatCurrency(pagamento.valor)}`}
    >
      <div className="space-y-4">
        {/* Lista de modelos clicáveis */}
        <div className="space-y-2">
          {modelos.map((m) => {
            const active = selectedId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectModelo(m)}
                className={[
                  "w-full rounded-2xl border p-3 text-left transition-all flex items-center justify-between gap-2.5",
                  active
                    ? isCobrar
                      ? "bg-[#FEF2F2] border-[#DC2626]/40"
                      : "bg-mint-soft/75 border-emerald-brand"
                    : "bg-canvas border-transparent hover:bg-surface",
                ].join(" ")}
              >
                <div className="min-w-0">
                  <p
                    className={[
                      "text-xs font-bold",
                      active && isCobrar ? "text-[#DC2626]" : "text-forest",
                    ].join(" ")}
                  >
                    {m.titulo}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    {m.subtitulo}
                  </p>
                </div>

                <span
                  className={[
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                    active
                      ? isCobrar
                        ? "bg-[#DC2626] border-[#DC2626] text-white"
                        : "bg-emerald-brand border-emerald-brand text-white"
                      : "bg-surface border-slate-300",
                  ].join(" ")}
                >
                  {active && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Prévia editável da mensagem */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Prévia da mensagem (você pode editar antes de enviar)
          </label>
          <textarea
            rows={4}
            value={mensagemEditada}
            onChange={(e) => setMensagemEditada(e.target.value)}
            className="w-full rounded-2xl bg-canvas p-3 text-xs text-ink-primary leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
          />
        </div>

        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={() => void handleEnviarWhatsapp()}
          leftIcon={<MessageCircle className="h-4 w-4" />}
          className={
            isCobrar
              ? "bg-[#DC2626] hover:bg-[#B91C1C]"
              : "bg-emerald-brand hover:bg-emerald-hover"
          }
        >
          Enviar no WhatsApp
        </Button>
      </div>
    </Modal>
  );
}
