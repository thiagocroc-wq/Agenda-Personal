"use client";

import React, { useEffect, useState } from "react";
import { MessageCircle, Clock, KeyRound, Check } from "lucide-react";
import { Aluno, ConfiguracoesPersonal, Pagamento } from "@/types";
import {
  registrarEnvioCobranca,
  saveConfiguracoes,
} from "@/services/database";
import { buildWhatsappUrl, formatCurrency } from "@/lib/format";
import { Badge, Button, Modal } from "@/components/ui";

type TomCobranca = "lembrete" | "amigavel" | "direto";

interface CobrancaModalProps {
  open: boolean;
  onClose: () => void;
  pagamento: Pagamento | null;
  aluno?: Aluno;
  config: ConfiguracoesPersonal | null;
}

const TONS: { id: TomCobranca; label: string }[] = [
  { id: "lembrete", label: "Lembrete pré-vencimento" },
  { id: "amigavel", label: "Amigável" },
  { id: "direto", label: "Direto e cordial" },
];

function formatDataBr(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split("-");
  return `${d}/${m}/${y}`;
}

function formatUltimoEnvio(iso?: string): string {
  if (!iso) return "Último envio: nunca";
  const d = new Date(iso);
  const dia = String(d.getDate()).padStart(2, "0");
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const hora = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `Último envio: ${dia}/${mes} às ${hora}:${min}`;
}

function gerarMensagem(
  tom: TomCobranca,
  nomeAluno: string,
  valor: number,
  dataVencimento: string,
  chavePix: string
): string {
  const primeiroNome = nomeAluno.split(" ")[0];
  const valorFmt = formatCurrency(valor);
  const vencFmt = formatDataBr(dataVencimento);
  const pixLinha = chavePix.trim()
    ? `Chave Pix: ${chavePix.trim()}`
    : "Se precisar, me avise que te passo a chave Pix.";

  if (tom === "lembrete") {
    return `Oi, ${primeiroNome}, tudo bem? Passando só para lembrar com carinho que o vencimento do seu plano (${valorFmt}) é dia ${vencFmt}. ${pixLinha} Obrigado e bons treinos!`;
  }
  if (tom === "amigavel") {
    return `Oi, ${primeiroNome}, tudo certo por aí? Vi aqui que o pagamento de ${valorFmt} (vencimento ${vencFmt}) ainda está em aberto. Quando puder dar uma olhada, segue minha chave para facilitar — ${pixLinha} Qualquer dúvida estou por aqui!`;
  }
  return `Olá, ${primeiroNome}, tudo bem? Referente ao plano de personal (${valorFmt}, vencimento ${vencFmt}), o pagamento consta em aberto no momento. ${pixLinha} Assim que realizar, pode me enviar o comprovante por aqui. Obrigado!`;
}

export function CobrancaModal({
  open,
  onClose,
  pagamento,
  aluno,
  config,
}: CobrancaModalProps) {
  const [tom, setTom] = useState<TomCobranca>("amigavel");
  const [mensagem, setMensagem] = useState("");
  const [pixInput, setPixInput] = useState("");
  const [editingPix, setEditingPix] = useState(false);
  const [pixSaved, setPixSaved] = useState(false);

  const chavePixAtual = pixInput || config?.chavePix || "";

  useEffect(() => {
    if (!open || !pagamento || !aluno) return;
    const pix = config?.chavePix ?? "";
    setPixInput(pix);
    setEditingPix(!pix.trim());
    setPixSaved(false);
    const defaultTom: TomCobranca =
      pagamento.status === "pendente" ? "lembrete" : "amigavel";
    setTom(defaultTom);
    setMensagem(
      gerarMensagem(
        defaultTom,
        aluno.nome,
        pagamento.valor,
        pagamento.dataVencimento,
        pix
      )
    );
  }, [open, pagamento, aluno, config]);

  if (!pagamento || !aluno) return null;

  function handleChangeTom(novoTom: TomCobranca) {
    if (!pagamento || !aluno) return;
    setTom(novoTom);
    setMensagem(
      gerarMensagem(
        novoTom,
        aluno.nome,
        pagamento.valor,
        pagamento.dataVencimento,
        chavePixAtual
      )
    );
  }

  async function handleSavePix() {
    if (!config || !pagamento || !aluno) return;
    const trimmed = pixInput.trim();
    await saveConfiguracoes({ ...config, chavePix: trimmed });
    setEditingPix(false);
    setPixSaved(true);
    setMensagem(
      gerarMensagem(
        tom,
        aluno.nome,
        pagamento.valor,
        pagamento.dataVencimento,
        trimmed
      )
    );
    setTimeout(() => setPixSaved(false), 2000);
  }

  async function handleEnviarWhatsapp() {
    if (!pagamento || !aluno) return;
    await registrarEnvioCobranca(pagamento.id);
    const url = buildWhatsappUrl(aluno.whatsapp, mensagem);
    window.open(url, "_blank", "noopener,noreferrer");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cobrança sutil"
      subtitle={`${aluno.nome} · ${formatCurrency(pagamento.valor)}`}
    >
      <div className="space-y-4">
        {/* Controle anti-spam */}
        <div className="flex items-center justify-between gap-2">
          <Badge
            variant={pagamento.ultimoEnvioCobranca ? "warning" : "neutral"}
            icon={<Clock className="h-3 w-3" />}
          >
            {formatUltimoEnvio(pagamento.ultimoEnvioCobranca)}
          </Badge>

          <button
            type="button"
            onClick={() => setEditingPix((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {editingPix ? "Fechar Pix" : "Editar Pix"}
          </button>
        </div>

        {/* Edição rápida da chave Pix */}
        {editingPix && (
          <div className="rounded-2xl bg-canvas p-3 space-y-2">
            <label className="text-xs font-semibold text-ink-secondary">
              Sua chave Pix (aparece na mensagem)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={pixInput}
                onChange={(e) => setPixInput(e.target.value)}
                placeholder="CPF, e-mail, celular ou chave aleatória"
                className="flex-1 rounded-xl bg-surface px-3 py-2 text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSavePix}
                leftIcon={pixSaved ? <Check className="h-3.5 w-3.5" /> : undefined}
              >
                Salvar
              </Button>
            </div>
          </div>
        )}

        {/* Seletor de tom */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Tom da mensagem
          </label>
          <div className="flex flex-wrap gap-1.5">
            {TONS.map((item) => {
              const active = tom === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleChangeTom(item.id)}
                  className={[
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-forest text-white"
                      : "bg-canvas text-ink-secondary hover:bg-mint-soft/70",
                  ].join(" ")}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mensagem editável */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Mensagem (editável)
          </label>
          <textarea
            rows={5}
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
