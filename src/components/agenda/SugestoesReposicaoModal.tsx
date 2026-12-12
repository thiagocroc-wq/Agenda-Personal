"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  MapPin,
  RefreshCw,
  Check,
  MessageCircle,
  CalendarCheck2,
  CalendarOff,
} from "lucide-react";
import {
  Aluno,
  Aula,
  BloqueioHorario,
  ConfiguracoesPersonal,
  Local,
} from "@/types";
import {
  confirmarEncaixeReposicao,
  confirmarEncaixesReposicao,
  getAlunos,
  getAulas,
  getBloqueios,
  getConfiguracoes,
  getLocais,
} from "@/services/database";
import {
  SugestaoReposicao,
  sugerirHorariosParaReposicao,
} from "@/services/routing";
import { buildWhatsappUrl } from "@/lib/format";
import { Badge, Button, Modal } from "@/components/ui";

interface SugestoesReposicaoModalProps {
  open: boolean;
  onClose: () => void;
  aluno: Aluno | null;
  localId?: string;
  duracaoMinutos?: number;
  dataHoraOriginal?: string;
  onReposicaoConfirmada?: (mensagem: string) => void;
}

export function SugestoesReposicaoModal({
  open,
  onClose,
  aluno,
  localId,
  duracaoMinutos = 60,
  dataHoraOriginal,
  onReposicaoConfirmada,
}: SugestoesReposicaoModalProps) {
  const [aulas, setAulas] = useState<Aula[]>([]);
  const [bloqueios, setBloqueios] = useState<BloqueioHorario[]>([]);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [config, setConfig] = useState<ConfiguracoesPersonal | null>(null);
  const [loading, setLoading] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creditosParaUsar, setCreditosParaUsar] = useState<number>(1);
  const [mensagem, setMensagem] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);

  useEffect(() => {
    if (!open || !aluno) return;
    setLoading(true);
    setSavingId(null);
    setSavingBatch(false);
    setCreditosParaUsar(1);
    Promise.all([
      getAulas(),
      getBloqueios(),
      getAlunos(),
      getLocais(),
      getConfiguracoes(),
    ])
      .then(([a, b, al, l, c]) => {
        setAulas(a);
        setBloqueios(b);
        setAlunos(al);
        setLocais(l);
        setConfig(c);
      })
      .finally(() => setLoading(false));
  }, [open, aluno]);

  const alunoAtualizado = useMemo(() => {
    if (!aluno) return null;
    return alunos.find((a) => a.id === aluno.id) ?? aluno;
  }, [aluno, alunos]);

  const effectiveLocalId = useMemo(() => {
    const locaisIds = new Set(locais.map((l) => l.id));
    if (localId && locaisIds.has(localId)) return localId;
    if (
      alunoAtualizado?.localPadraoId &&
      locaisIds.has(alunoAtualizado.localPadraoId)
    ) {
      return alunoAtualizado.localPadraoId;
    }
    return locais[0]?.id ?? "";
  }, [localId, alunoAtualizado, locais]);

  const localReferencia = useMemo(
    () => locais.find((l) => l.id === effectiveLocalId),
    [locais, effectiveLocalId]
  );

  const sugestoes: SugestaoReposicao[] = useMemo(() => {
    if (!open || !effectiveLocalId || loading) return [];
    return sugerirHorariosParaReposicao({
      localId: effectiveLocalId,
      duracaoMinutos,
      aulas,
      bloqueios,
      alunos,
      locais,
      config,
      diasAnalise: 14,
    });
  }, [
    open,
    effectiveLocalId,
    duracaoMinutos,
    aulas,
    bloqueios,
    alunos,
    locais,
    config,
    loading,
  ]);

  // Marca automaticamente as 3 melhores opções ao carregar sugestões
  useEffect(() => {
    if (!open) return;
    setSelectedIds(sugestoes.slice(0, 3).map((s) => s.id));
  }, [open, sugestoes]);

  const opcoesMarcadas = useMemo(
    () => sugestoes.filter((s) => selectedIds.includes(s.id)),
    [sugestoes, selectedIds]
  );

  // Atualiza mensagem do WhatsApp automaticamente conforme checkboxes marcados
  useEffect(() => {
    if (!alunoAtualizado) return;
    const primeiroNome = alunoAtualizado.nome.split(" ")[0];
    const nomeAcademia = localReferencia?.nome ?? "academia";

    if (opcoesMarcadas.length === 0) {
      setMensagem(
        `Oi, ${primeiroNome}! Tudo bem? Vamos combinar a reposição da sua aula na ${nomeAcademia}? Me diga qual dia e horário ficam melhores para você!`
      );
      return;
    }

    const linhas = opcoesMarcadas.map(
      (o) => `• ${o.diaCompleto} (${o.dataDdMm}) às ${o.horaInicio}`
    );

    setMensagem(
      `Oi, ${primeiroNome}! Tudo bem? Separei essas opções de horários livres na ${nomeAcademia} para fazermos a reposição da sua aula:\n${linhas.join(
        "\n"
      )}\nQual desses fica melhor para você?`
    );
  }, [alunoAtualizado, localReferencia, opcoesMarcadas]);

  if (!alunoAtualizado) return null;

  function toggleOpcao(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleMarcarEste(slot: SugestaoReposicao) {
    if (!alunoAtualizado || !effectiveLocalId) return;
    setSavingId(slot.id);
    try {
      const novaAula: Aula = {
        id: `aul-rep-${Date.now()}`,
        alunoId: alunoAtualizado.id,
        localId: effectiveLocalId,
        dataHoraInicio: slot.dataHoraInicio,
        duracaoMinutos: slot.duracaoMinutos,
        status: "agendada",
        observacoes: "Aula de reposição agendada",
        reagendada: Boolean(dataHoraOriginal),
        dataHoraOriginal,
      };
      await confirmarEncaixeReposicao(novaAula);
      onReposicaoConfirmada?.(
        `Reposição agendada para ${slot.diaCompleto} (${slot.dataDdMm}) às ${slot.horaInicio}!`
      );
      onClose();
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmarMultiplas() {
    if (!alunoAtualizado || !effectiveLocalId) return;
    const escolhidas = opcoesMarcadas.slice(0, creditosParaUsar);
    if (escolhidas.length !== creditosParaUsar) return;
    setSavingBatch(true);
    try {
      const now = Date.now();
      const novasAulas: Aula[] = escolhidas.map((slot, idx) => ({
        id: `aul-rep-${now}-${idx}`,
        alunoId: alunoAtualizado.id,
        localId: effectiveLocalId,
        dataHoraInicio: slot.dataHoraInicio,
        duracaoMinutos: slot.duracaoMinutos,
        status: "agendada",
        observacoes: "Aula de reposição agendada",
        reagendada: Boolean(dataHoraOriginal && idx === 0),
        dataHoraOriginal: idx === 0 ? dataHoraOriginal : undefined,
      }));
      await confirmarEncaixesReposicao(novasAulas, creditosParaUsar);
      onReposicaoConfirmada?.(
        `${creditosParaUsar} reposições agendadas! (-${creditosParaUsar} créditos)`
      );
      onClose();
    } finally {
      setSavingBatch(false);
    }
  }

  function handleEnviarWhatsapp() {
    if (!alunoAtualizado) return;
    const url = buildWhatsappUrl(alunoAtualizado.whatsapp, mensagem);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sugestões de Reposição"
      subtitle="Melhores janelas nos próximos 14 dias na sua rota"
    >
      <div className="space-y-4">
        {/* Cabeçalho do aluno, academia e saldo de créditos */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-canvas p-3.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink-primary">
              {alunoAtualizado.nome}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-secondary truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
              {localReferencia?.nome ?? "Academia padrão"}
            </p>
          </div>

          <Badge
            variant={
              alunoAtualizado.creditosReposicao > 0 ? "warning" : "neutral"
            }
            icon={<RefreshCw className="h-3 w-3" />}
            className="shrink-0"
          >
            {alunoAtualizado.creditosReposicao}{" "}
            {alunoAtualizado.creditosReposicao === 1 ? "crédito" : "créditos"}
          </Badge>
        </div>

        {/* Seletor de quantidade de créditos a usar (quando aluno tem > 1 crédito) */}
        {alunoAtualizado.creditosReposicao > 1 && (
          <div className="rounded-2xl bg-mint-soft/70 border border-mint-border/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-forest">
                Quantos créditos deseja usar agora?
              </span>
              <span className="text-[11px] font-semibold tabular-nums text-emerald-brand">
                Restarão{" "}
                {Math.max(
                  0,
                  alunoAtualizado.creditosReposicao - creditosParaUsar
                )}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(
                { length: Math.min(alunoAtualizado.creditosReposicao, 5) },
                (_, idx) => idx + 1
              ).map((qtd) => {
                const active = creditosParaUsar === qtd;
                return (
                  <button
                    key={qtd}
                    type="button"
                    onClick={() => {
                      setCreditosParaUsar(qtd);
                      if (qtd > 1) {
                        setSelectedIds(
                          sugestoes.slice(0, qtd).map((s) => s.id)
                        );
                      }
                    }}
                    className={[
                      "rounded-full px-3.5 py-1 text-xs font-bold tabular-nums transition-colors",
                      active
                        ? "bg-forest text-white shadow-sm"
                        : "bg-surface text-ink-secondary hover:bg-mint-soft",
                    ].join(" ")}
                  >
                    {qtd} {qtd === 1 ? "crédito" : "créditos"}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Lista de até 5 sugestões */}
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl bg-canvas animate-pulse"
              />
            ))}
          </div>
        ) : sugestoes.length === 0 ? (
          <div className="rounded-2xl bg-canvas p-6 text-center space-y-2">
            <CalendarOff className="mx-auto h-6 w-6 text-ink-muted" />
            <p className="text-xs font-semibold text-ink-primary">
              Nenhuma janela livre encontrada nos próximos 14 dias
            </p>
            <p className="text-[11px] text-ink-secondary">
              Verifique sua jornada e horários protegidos em Meu Personal.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {sugestoes.map((slot) => {
              const checked = selectedIds.includes(slot.id);
              const isSaving = savingId === slot.id;

              return (
                <div
                  key={slot.id}
                  className={[
                    "rounded-2xl border p-3.5 transition-all space-y-2.5",
                    checked
                      ? "bg-mint-soft/50 border-emerald-brand/50"
                      : "bg-surface border-slate-200/80",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleOpcao(slot.id)}
                      className="flex items-start gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span
                        className={[
                          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                          checked
                            ? "bg-emerald-brand border-emerald-brand text-white"
                            : "bg-surface border-slate-300",
                        ].join(" ")}
                      >
                        {checked && (
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        )}
                      </span>

                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-ink-primary tabular-nums">
                          {slot.diaCompleto}, {slot.dataDdMm} •{" "}
                          {slot.horaInicio} – {slot.horaFim}
                        </p>
                        <div className="mt-1.5">
                          <Badge
                            variant={slot.badgeTipo}
                            className="max-w-full whitespace-normal text-left leading-snug py-1"
                          >
                            {slot.badgeTexto}
                          </Badge>
                        </div>
                      </div>
                    </button>

                    {creditosParaUsar === 1 && (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={Boolean(savingId) || savingBatch}
                        onClick={() => handleMarcarEste(slot)}
                        leftIcon={<CalendarCheck2 className="h-3.5 w-3.5" />}
                        className="shrink-0 bg-emerald-brand hover:bg-emerald-hover h-8 px-2.5 text-[11px]"
                      >
                        {isSaving ? "..." : "Marcar este"}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Botão para confirmar múltiplas reposições quando creditosParaUsar > 1 */}
            {creditosParaUsar > 1 && (
              <Button
                variant="primary"
                size="md"
                fullWidth
                disabled={
                  savingBatch || opcoesMarcadas.length !== creditosParaUsar
                }
                onClick={() => void handleConfirmarMultiplas()}
                leftIcon={<CalendarCheck2 className="h-4 w-4" />}
                className="bg-emerald-brand hover:bg-emerald-hover"
              >
                {savingBatch
                  ? "Agendando..."
                  : opcoesMarcadas.length === creditosParaUsar
                    ? `Confirmar e agendar ${creditosParaUsar} reposições`
                    : `Selecione ${creditosParaUsar} horários (${opcoesMarcadas.length}/${creditosParaUsar})`}
              </Button>
            )}
          </div>
        )}

        {/* Rodapé fixo para envio das opções no WhatsApp */}
        <div className="rounded-2xl bg-canvas p-3.5 space-y-3 border border-mint-border/60">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-forest">
              Mensagem para o WhatsApp ({opcoesMarcadas.length}{" "}
              {opcoesMarcadas.length === 1
                ? "opção marcada"
                : "opções marcadas"}
              )
            </label>
            <textarea
              rows={4}
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              className="w-full rounded-xl bg-surface p-2.5 text-xs text-ink-primary leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleEnviarWhatsapp}
            leftIcon={<MessageCircle className="h-4 w-4" />}
            className="bg-forest hover:bg-emerald-brand"
          >
            Enviar opções no WhatsApp
          </Button>
        </div>
      </div>
    </Modal>
  );
}
