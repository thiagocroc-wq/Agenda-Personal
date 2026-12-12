"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Copy,
  Check,
  MessageCircle,
  Sparkles,
  CalendarPlus,
} from "lucide-react";
import {
  Aula,
  BloqueioHorario,
  ConfiguracoesPersonal,
  Local,
} from "@/types";
import { calcularDeslocamento } from "@/services/routing";
import {
  addDays,
  getDiaSemanaKey,
  getJornadaDoDia,
  getWeekDays,
  hhmmToMinutes,
  isoToDateKey,
  toDateKey,
} from "@/lib/format";
import { Badge, Button, Modal } from "@/components/ui";

interface HorariosDisponiveisModalProps {
  open: boolean;
  onClose: () => void;
  aulas: Aula[];
  bloqueios: BloqueioHorario[];
  locais: Local[];
  config: ConfiguracoesPersonal | null;
  onAgendarHorario: (params: {
    dateKey: string;
    time: string;
    duracaoMinutos: number;
    localId?: string;
  }) => void;
  onCadastrarNovoAluno?: (params: {
    dateKey: string;
    time: string;
    duracaoMinutos: number;
    localId?: string;
  }) => void;
}

interface JanelaLivre {
  id: string;
  dateKey: string;
  diaCompleto: string;
  dataDdMm: string;
  horario: string; // "HH:MM"
  startMin: number;
  encaixePerfeito: boolean;
  prioridade: number;
}

interface DiaComJanelas {
  dateKey: string;
  diaCompleto: string;
  dataDdMm: string;
  janelas: JanelaLivre[];
}

function minutesToHHMM(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatDiaCompleto(date: Date): string {
  const raw = date
    .toLocaleDateString("pt-BR", { weekday: "long" })
    .split("-")[0];
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function formatDdMm(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

export function HorariosDisponiveisModal({
  open,
  onClose,
  aulas,
  bloqueios,
  locais,
  config,
  onAgendarHorario,
  onCadastrarNovoAluno,
}: HorariosDisponiveisModalProps) {
  const [semana, setSemana] = useState<"atual" | "proxima">("atual");
  const [localFiltroId, setLocalFiltroId] = useState<string>("");
  const [duracaoMin, setDuracaoMin] = useState<45 | 60>(60);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mensagem, setMensagem] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedIds([]);
    setCopied(false);
  }, [open]);

  const locaisMap = useMemo(
    () => new Map(locais.map((l) => [l.id, l])),
    [locais]
  );
  const localFiltro = localFiltroId ? locaisMap.get(localFiltroId) : undefined;

  // Calcula dias com janelas livres respeitando jornadaSemanal dia a dia
  const diasDisponiveis: DiaComJanelas[] = useMemo(() => {
    const refDate =
      semana === "atual" ? new Date() : addDays(new Date(), 7);

    const diasSemana = getWeekDays(refDate).filter(
      (d) => getJornadaDoDia(config, getDiaSemanaKey(d)).ativo
    );

    const resultado: DiaComJanelas[] = [];

    for (const dia of diasSemana) {
      const dateKey = toDateKey(dia);
      const diaKey = getDiaSemanaKey(dia);
      const jornadaDia = getJornadaDoDia(config, diaKey);
      const expInicio = hhmmToMinutes(jornadaDia.inicio);
      const expFim = hhmmToMinutes(jornadaDia.fim);

      const aulasDoDia = aulas.filter(
        (a) =>
          isoToDateKey(a.dataHoraInicio) === dateKey &&
          (a.status === "agendada" ||
            a.status === "realizada" ||
            a.status === "falta_cobrada")
      );
      const bloqueiosDoDia = bloqueios.filter(
        (b) => isoToDateKey(b.dataHoraInicio) === dateKey
      );
      const rotinasDoDia = (config?.blocosRotina ?? []).filter(
        (r) => r.ativo && r.diasSemana.includes(diaKey)
      );

      interface Ocupado {
        startMin: number;
        endMin: number;
        local?: Local;
        isAula: boolean;
      }

      const ocupados: Ocupado[] = [
        ...aulasDoDia.map((a) => {
          const d = new Date(a.dataHoraInicio);
          const s = d.getHours() * 60 + d.getMinutes();
          return {
            startMin: s,
            endMin: s + a.duracaoMinutos,
            local: locaisMap.get(a.localId),
            isAula: true,
          };
        }),
        ...bloqueiosDoDia.map((b) => {
          const d = new Date(b.dataHoraInicio);
          const s = d.getHours() * 60 + d.getMinutes();
          return {
            startMin: s,
            endMin: s + b.duracaoMinutos,
            isAula: false,
          };
        }),
        ...rotinasDoDia.map((r) => ({
          startMin: hhmmToMinutes(r.horaInicio),
          endMin: hhmmToMinutes(r.horaFim),
          isAula: false,
        })),
      ].sort((a, b) => a.startMin - b.startMin);

      const janelas: JanelaLivre[] = [];
      const passo = 60;
      const agoraMs = Date.now();

      for (
        let startMin = expInicio;
        startMin + duracaoMin <= expFim;
        startMin += passo
      ) {
        const slotDate = new Date(dia);
        slotDate.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
        // Filtra rigorosamente qualquer horário passado ou igual ao momento atual
        if (slotDate.getTime() <= agoraMs) continue;

        const endMin = startMin + duracaoMin;
        const conflito = ocupados.some(
          (o) => startMin < o.endMin && endMin > o.startMin
        );
        if (conflito) continue;

        let encaixePerfeito = false;
        let prioridade = aulasDoDia.length > 0 ? 2 : 3;

        if (localFiltro) {
          const aulasAntes = ocupados.filter(
            (o) => o.isAula && o.endMin <= startMin
          );
          const aulasDepois = ocupados.filter(
            (o) => o.isAula && o.startMin >= endMin
          );
          const anterior = aulasAntes[aulasAntes.length - 1];
          const posterior = aulasDepois[0];

          const gapAntes = anterior ? startMin - anterior.endMin : Infinity;
          const gapDepois = posterior ? posterior.startMin - endMin : Infinity;

          const deslAntes = anterior?.local
            ? calcularDeslocamento(
                anterior.local,
                localFiltro,
                config ?? undefined
              )
            : null;
          const deslDepois = posterior?.local
            ? calcularDeslocamento(
                localFiltro,
                posterior.local,
                config ?? undefined
              )
            : null;

          // Exclui horários sem tempo hábil para deslocamento
          if (
            deslAntes &&
            !deslAntes.mesmaAcademia &&
            gapAntes < deslAntes.tempoMinutos
          ) {
            continue;
          }
          if (
            deslDepois &&
            !deslDepois.mesmaAcademia &&
            gapDepois < deslDepois.tempoMinutos
          ) {
            continue;
          }

          const coladoMesma =
            (Boolean(deslAntes?.mesmaAcademia) && gapAntes <= 30) ||
            (Boolean(deslDepois?.mesmaAcademia) && gapDepois <= 30);

          if (coladoMesma) {
            encaixePerfeito = true;
            prioridade = 1;
          }
        }

        const horario = minutesToHHMM(startMin);
        janelas.push({
          id: `${dateKey}-${horario}`,
          dateKey,
          diaCompleto: formatDiaCompleto(dia),
          dataDdMm: formatDdMm(dia),
          horario,
          startMin,
          encaixePerfeito,
          prioridade,
        });
      }

      if (janelas.length > 0) {
        resultado.push({
          dateKey,
          diaCompleto: formatDiaCompleto(dia),
          dataDdMm: formatDdMm(dia),
          janelas,
        });
      }
    }

    return resultado;
  }, [semana, localFiltro, duracaoMin, aulas, bloqueios, locaisMap, config]);

  const todasJanelas = useMemo(
    () => diasDisponiveis.flatMap((d) => d.janelas),
    [diasDisponiveis]
  );

  const selecionadas = useMemo(
    () => todasJanelas.filter((j) => selectedIds.includes(j.id)),
    [todasJanelas, selectedIds]
  );

  // Atualiza mensagem automaticamente quando a seleção muda
  useEffect(() => {
    if (selecionadas.length === 0) {
      setMensagem("");
      return;
    }

    const porDia = new Map<string, JanelaLivre[]>();
    for (const j of selecionadas) {
      const list = porDia.get(j.dateKey) ?? [];
      list.push(j);
      porDia.set(j.dateKey, list);
    }

    const linhas: string[] = [];
    for (const [, list] of Array.from(porDia.entries())) {
      list.sort((a, b) => a.startMin - b.startMin);
      const first = list[0];
      const horas = list.map((i) => i.horario);
      const horasStr =
        horas.length === 1
          ? horas[0]
          : `${horas.slice(0, -1).join(", ")} e ${horas[horas.length - 1]}`;
      linhas.push(`• ${first.diaCompleto} (${first.dataDdMm}): ${horasStr}`);
    }

    const localStr = localFiltro ? ` na ${localFiltro.nome}` : "";
    setMensagem(
      `Oi! Tudo bem? Separei esses horários livres na minha agenda${localStr} para você:\n${linhas.join("\n")}\nQual fica melhor para você?`
    );
  }, [selecionadas, localFiltro]);

  function toggleHorario(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelecionarSugeridos() {
    const ordenadas = [...todasJanelas].sort((a, b) => {
      if (a.prioridade !== b.prioridade) return a.prioridade - b.prioridade;
      return a.startMin - b.startMin;
    });

    const escolhidas: JanelaLivre[] = [];
    const diasCount = new Map<string, number>();

    for (const item of ordenadas) {
      if (escolhidas.length >= 4) break;
      const count = diasCount.get(item.dateKey) ?? 0;
      if (count >= 2) continue;
      escolhidas.push(item);
      diasCount.set(item.dateKey, count + 1);
    }

    setSelectedIds(escolhidas.map((e) => e.id));
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(mensagem);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function handleSendWhatsapp() {
    const url = `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Meus Horários Disponíveis"
      subtitle="Selecione janelas livres para enviar no WhatsApp ou agendar"
    >
      <div className="space-y-4">
        {/* Controles no topo */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-canvas p-1">
            {(["atual", "proxima"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSemana(s);
                  setSelectedIds([]);
                }}
                className={[
                  "rounded-xl py-2 text-xs font-semibold transition-colors",
                  semana === s
                    ? "bg-forest text-white shadow-sm"
                    : "text-ink-secondary hover:text-ink-primary",
                ].join(" ")}
              >
                {s === "atual" ? "Esta semana" : "Próxima semana"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={localFiltroId}
              onChange={(e) => {
                setLocalFiltroId(e.target.value);
                setSelectedIds([]);
              }}
              className="flex-1 rounded-xl bg-canvas px-3 py-2 text-xs font-semibold text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            >
              <option value="">Todas as academias</option>
              {locais.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-xl bg-canvas p-1 shrink-0">
              {([60, 45] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDuracaoMin(d);
                    setSelectedIds([]);
                  }}
                  className={[
                    "rounded-lg px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors",
                    duracaoMin === d
                      ? "bg-surface text-emerald-brand shadow-sm"
                      : "text-ink-muted hover:text-ink-primary",
                  ].join(" ")}
                >
                  {d} min
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Atalho Selecionar sugeridos */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-ink-secondary tabular-nums">
            {selecionadas.length > 0
              ? `${selecionadas.length} ${selecionadas.length === 1 ? "horário selecionado" : "horários selecionados"}`
              : "Toque nos horários que deseja oferecer"}
          </span>
          {todasJanelas.length > 0 && (
            <button
              type="button"
              onClick={handleSelecionarSugeridos}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Selecionar sugeridos
            </button>
          )}
        </div>

        {/* Lista agrupada por dia */}
        {diasDisponiveis.length === 0 ? (
          <div className="rounded-2xl bg-canvas p-6 text-center">
            <Clock className="mx-auto h-6 w-6 text-ink-muted" />
            <p className="mt-2 text-xs font-semibold text-ink-primary">
              Nenhum horário livre nesta semana
            </p>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              Tente alternar para a próxima semana ou remover o filtro de
              academia.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-60 overflow-y-auto pr-0.5">
            {diasDisponiveis.map((dia) => {
              const temEncaixePerfeito = dia.janelas.some(
                (j) => j.encaixePerfeito
              );
              return (
                <div
                  key={dia.dateKey}
                  className="rounded-2xl bg-canvas p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink-primary tabular-nums">
                      {dia.diaCompleto}{" "}
                      <span className="font-medium text-ink-muted">
                        ({dia.dataDdMm})
                      </span>
                    </span>
                    {temEncaixePerfeito && (
                      <Badge variant="positive">
                        ★ Encaixe perfeito (0 min)
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {dia.janelas.map((j) => {
                      const active = selectedIds.includes(j.id);
                      return (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => toggleHorario(j.id)}
                          className={[
                            "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors border",
                            active
                              ? "bg-emerald-brand text-white border-emerald-brand shadow-sm"
                              : j.encaixePerfeito
                                ? "bg-mint-soft text-emerald-brand border-mint-border hover:bg-mint-soft/80"
                                : "bg-surface text-ink-primary border-transparent hover:border-mint-border",
                          ].join(" ")}
                        >
                          {j.encaixePerfeito && !active && (
                            <span className="text-[10px]">★</span>
                          )}
                          {j.horario}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Rodapé de compartilhamento (quando >= 1 horário selecionado) */}
        {selecionadas.length > 0 && (
          <div className="rounded-2xl bg-mint-soft/65 border border-mint-border p-3.5 space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-forest">
                Pré-visualização da mensagem (editável)
              </label>
              <textarea
                rows={4}
                value={mensagem}
                onChange={(e) => setMensagem(e.target.value)}
                className="w-full rounded-xl bg-surface p-2.5 text-xs text-ink-primary leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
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
                className="bg-surface"
              >
                {copied ? "Copiado!" : "Copiar texto"}
              </Button>

              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={handleSendWhatsapp}
                leftIcon={<MessageCircle className="h-4 w-4" />}
                className="bg-emerald-brand hover:bg-emerald-hover"
              >
                Enviar no WhatsApp
              </Button>
            </div>

            {/* Quando apenas 1 horário selecionado: atalho para agendar aluno cadastrado */}
            {selecionadas.length === 1 && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const unico = selecionadas[0];
                    onAgendarHorario({
                      dateKey: unico.dateKey,
                      time: unico.horario,
                      duracaoMinutos: duracaoMin,
                      localId: localFiltroId || undefined,
                    });
                  }}
                  className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-surface px-2 text-xs font-semibold text-emerald-brand hover:bg-mint-soft"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Aluno cadastrado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const unico = selecionadas[0];
                    onCadastrarNovoAluno?.({
                      dateKey: unico.dateKey,
                      time: unico.horario,
                      duracaoMinutos: duracaoMin,
                      localId: localFiltroId || undefined,
                    });
                  }}
                  className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-forest px-2 text-xs font-semibold text-white hover:bg-emerald-brand"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  + Novo aluno
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
