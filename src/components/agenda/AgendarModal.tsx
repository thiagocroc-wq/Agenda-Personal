"use client";
import { ONLINE_LOCAL_ID, ONLINE_LOCAL_LABEL } from "@/lib/online-mode";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarPlus, Coffee, Repeat, MapPin, Video } from "lucide-react";
import {
  Aluno,
  Aula,
  BloqueioHorario,
  ConfiguracoesPersonal,
  Local,
} from "@/types";
import { saveAula, saveAulas, saveBloqueio } from "@/services/database";
import {
  ConflitoHorarioDetalhe,
  verificarConflitoHorario,
} from "@/services/routing";
import {
  addDays,
  dateKeyToDate,
  formatShortDate,
  formatTime,
  isoToDateKey,
} from "@/lib/format";
import { Button, Modal } from "@/components/ui";

interface AgendarModalProps {
  open: boolean;
  onClose: () => void;
  defaultDateKey: string;
  initialTime?: string;
  initialDuration?: number;
  initialLocalId?: string;
  initialAlunoId?: string;
  editingAula?: Aula | null;
  aulas?: Aula[];
  config?: ConfiguracoesPersonal | null;
  alunos: Aluno[];
  locais: Local[];
}

const DURACAO_PRESETS = [45, 60, 90];
const BLOQUEIO_PRESETS = ["Almoço", "Feriado", "Compromisso pessoal"];

function buildIsoFromDateAndTime(dateKey: string, timeStr: string): string {
  const base = dateKeyToDate(dateKey);
  const [hours, minutes] = timeStr.split(":").map(Number);
  base.setHours(hours || 0, minutes || 0, 0, 0);
  return base.toISOString();
}

export function AgendarModal({
  open,
  onClose,
  defaultDateKey,
  initialTime,
  initialDuration,
  initialLocalId,
  initialAlunoId,
  editingAula = null,
  aulas = [],
  config = null,
  alunos,
  locais,
}: AgendarModalProps) {
  const [tab, setTab] = useState<"aula" | "bloqueio">("aula");
  const [error, setError] = useState("");

  // Campos Aula
  const [alunoId, setAlunoId] = useState("");
  const [localId, setLocalId] = useState("");
  const [data, setData] = useState(defaultDateKey);
  const [horario, setHorario] = useState("08:00");
  const [duracao, setDuracao] = useState("60");
  const [observacoes, setObservacoes] = useState("");
  const [linkAulaOnline, setLinkAulaOnline] = useState("");
  const [repetir4Semanas, setRepetir4Semanas] = useState(false);

  // Campos Bloqueio
  const [tituloBloqueio, setTituloBloqueio] = useState("Almoço");

  const alunosAtivos = alunos.filter((a) => a.status === "ativo");

  useEffect(() => {
    if (!open) return;
    setError("");
    setTab("aula");

    if (editingAula) {
      setAlunoId(editingAula.alunoId);
      const alunoEdit = alunos.find((a) => a.id === editingAula.alunoId);
      setLocalId(
        editingAula.localId || alunoEdit?.localPadraoId || locais[0]?.id || ""
      );
      setData(isoToDateKey(editingAula.dataHoraInicio));
      setHorario(formatTime(editingAula.dataHoraInicio));
      setDuracao(String(editingAula.duracaoMinutos || 60));
      setObservacoes(editingAula.observacoes || "");
      setRepetir4Semanas(false);
      setTituloBloqueio("Almoço");
      return;
    }

    setData(defaultDateKey);
    setHorario(initialTime || "08:00");
    setDuracao(String(initialDuration || 60));
    setObservacoes("");
    setRepetir4Semanas(false);
    setTituloBloqueio("Almoço");

    const primeiroAluno = alunosAtivos[0] ?? alunos[0];
    if (primeiroAluno) {
      setAlunoId(initialAlunoId || primeiroAluno.id);
      setLocalId(
        initialLocalId || primeiroAluno.localPadraoId || locais[0]?.id || ""
      );
    } else {
      setAlunoId(initialAlunoId || "");
      setLocalId(initialLocalId || locais[0]?.id || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingAula?.id, defaultDateKey, initialTime, initialDuration, initialLocalId, initialAlunoId, alunos, locais]);

  /* sync-online-link */
  useEffect(() => {
    if (!open) return;
    if (editingAula) {
      setLinkAulaOnline(editingAula.linkAulaOnline ?? "");
      return;
    }
    const alunoSel = alunos.find((a) => a.id === alunoId);
    if (alunoSel?.linkAulaOnline) {
      setLinkAulaOnline(alunoSel.linkAulaOnline);
    } else {
      setLinkAulaOnline("");
    }
  }, [open, editingAula, alunoId, alunos]);

  const conflitoAtual = useMemo(() => {
    if (!open || tab !== "aula" || !data || !horario) {
      return {
        temConflito: false,
        mensagens: [] as string[],
      };
    }

    const duracaoMinutos = Math.max(15, parseInt(duracao, 10) || 60);
    const baseDate = dateKeyToDate(data);
    const [h, m] = horario.split(":").map(Number);
    baseDate.setHours(h || 0, m || 0, 0, 0);

    const totalOcorrencias = !editingAula && repetir4Semanas ? 4 : 1;
    const mensagens: string[] = [];

    for (let idx = 0; idx < totalOcorrencias; idx++) {
      const inicio = addDays(baseDate, idx * 7);
      const fim = new Date(inicio.getTime() + duracaoMinutos * 60_000);
      const res = verificarConflitoHorario({
        inicioNovo: inicio,
        fimNovo: fim,
        aulasExistentes: aulas,
        blocosRotina: config?.blocosRotina,
        ignorarAulaId: editingAula?.id,
        alunos,
        locais,
      });

      if (res.temConflito) {
        const prefixoData =
          totalOcorrencias > 1 ? `${formatShortDate(inicio.toISOString())}: ` : "";
        res.detalhes.forEach((det: ConflitoHorarioDetalhe) => {
          const alvo =
            det.tipo === "rotina" ? `bloco ${det.titulo}` : det.titulo;
          mensagens.push(
            `${prefixoData}Sobrepõe ${det.minutosSobrepostos} min com ${alvo} (${det.inicio}–${det.fim})`
          );
        });
      }
    }

    return {
      temConflito: mensagens.length > 0,
      mensagens: Array.from(new Set(mensagens)),
    };
  }, [
    open,
    tab,
    data,
    horario,
    duracao,
    repetir4Semanas,
    editingAula,
    aulas,
    config,
    alunos,
    locais,
  ]);

  function handleAlunoChange(newAlunoId: string) {
    setAlunoId(newAlunoId);
    const chosen = alunos.find((a) => a.id === newAlunoId);
    if (chosen?.localPadraoId) {
      setLocalId(chosen.localPadraoId);
    }
  }

  async function salvarFormulario(ignorarConflito = false) {
    setError("");

    if (!data || !horario) {
      setError("Informe a data e o horário.");
      return;
    }

    const duracaoMinutos = Math.max(15, parseInt(duracao, 10) || 60);

    if (tab === "aula") {
      if (!ignorarConflito && conflitoAtual.temConflito) {
        return;
      }
      if (!alunoId) {
        setError("Selecione um aluno para agendar.");
        return;
      }
      if (!localId) {
        setError("Selecione o local da aula.");
        return;
      }

      const baseDate = dateKeyToDate(data);
      const [h, m] = horario.split(":").map(Number);
      baseDate.setHours(h || 0, m || 0, 0, 0);

      if (editingAula) {
        const novaDataHora = baseDate.toISOString();
        const mudouHorario = novaDataHora !== editingAula.dataHoraInicio;
        await saveAula({
          ...editingAula,
          alunoId,
          localId,
          linkAulaOnline: localId === ONLINE_LOCAL_ID ? (linkAulaOnline.trim() || undefined) : undefined,
          dataHoraInicio: novaDataHora,
          duracaoMinutos,
          observacoes: observacoes.trim(),
          reagendada: Boolean(editingAula.reagendada || mudouHorario),
          dataHoraOriginal:
            editingAula.dataHoraOriginal ??
            (mudouHorario ? editingAula.dataHoraInicio : undefined),
        });
        onClose();
        return;
      }

      const totalOcorrencias = repetir4Semanas ? 4 : 1;
      const now = Date.now();
      const novasAulas: Aula[] = Array.from(
        { length: totalOcorrencias },
        (_, idx) => {
          const dataAula = addDays(baseDate, idx * 7);
          return {
            id: `aul-${now}-${idx}`,
            alunoId,
            localId,
            linkAulaOnline: localId === ONLINE_LOCAL_ID ? (linkAulaOnline.trim() || undefined) : undefined,
            dataHoraInicio: dataAula.toISOString(),
            duracaoMinutos,
            status: "agendada",
            observacoes: observacoes.trim(),
          };
        }
      );

      await saveAulas(novasAulas);
      onClose();
      return;
    }

    // Bloqueio de horário
    if (!tituloBloqueio.trim()) {
      setError("Informe um título para o bloqueio (ex: Almoço).");
      return;
    }

    const bloqueio: BloqueioHorario = {
      id: `blq-${Date.now()}`,
      titulo: tituloBloqueio.trim(),
      dataHoraInicio: buildIsoFromDateAndTime(data, horario),
      duracaoMinutos,
      observacoes: observacoes.trim() || undefined,
    };

    await saveBloqueio(bloqueio);
    onClose();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void salvarFormulario(false);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingAula ? "Reagendar aula" : "Agendar na rotina"}
      subtitle={
        editingAula
          ? "Ajuste a data, o horário ou a duração da aula selecionada"
          : "Adicione uma nova aula ou bloqueie um horário na agenda"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Seletor de tipo (oculto ao reagendar aula existente) */}
        {!editingAula && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-canvas p-1">
            <button
              type="button"
              onClick={() => setTab("aula")}
              className={[
                "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors",
                tab === "aula"
                  ? "bg-surface text-forest shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary",
              ].join(" ")}
            >
              <CalendarPlus className="h-3.5 w-3.5 text-emerald-brand" />
              Nova aula
            </button>
            <button
              type="button"
              onClick={() => setTab("bloqueio")}
              className={[
                "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors",
                tab === "bloqueio"
                  ? "bg-surface text-forest shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary",
              ].join(" ")}
            >
              <Coffee className="h-3.5 w-3.5 text-amber-brand" />
              Bloquear horário
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-sand-warm px-3.5 py-2.5 text-xs font-medium text-amber-dark">
            {error}
          </div>
        )}

        {tab === "aula" ? (
          <>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Aluno
              </label>
              <select
                value={alunoId}
                onChange={(e) => handleAlunoChange(e.target.value)}
                className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              >
                {alunos.length === 0 && (
                  <option value="">Cadastre um aluno primeiro</option>
                )}
                {alunos.map((aluno) => (
                  <option key={aluno.id} value={aluno.id}>
                    {aluno.nome}
                    {aluno.status === "inativo" ? " (Inativo)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-secondary">
                  Modalidade da aula
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (localId === ONLINE_LOCAL_ID) {
                        const alunoSel = alunos.find((a) => a.id === alunoId);
                        const fallbackLocal =
                          alunoSel?.localPadraoId && alunoSel.localPadraoId !== ONLINE_LOCAL_ID
                            ? alunoSel.localPadraoId
                            : (locais[0]?.id ?? "");
                        setLocalId(fallbackLocal);
                      }
                    }}
                    className={[
                      "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors border",
                      localId !== ONLINE_LOCAL_ID
                        ? "bg-mint-soft text-emerald-brand border-emerald-brand/40"
                        : "bg-canvas text-ink-secondary border-transparent hover:bg-mint-soft/40",
                    ].join(" ")}
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Presencial
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalId(ONLINE_LOCAL_ID);
                      const alunoSel = alunos.find((a) => a.id === alunoId);
                      if (!linkAulaOnline && alunoSel?.linkAulaOnline) {
                        setLinkAulaOnline(alunoSel.linkAulaOnline);
                      }
                    }}
                    className={[
                      "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors border",
                      localId === ONLINE_LOCAL_ID
                        ? "bg-sky-50 text-sky-700 border-sky-300"
                        : "bg-canvas text-ink-secondary border-transparent hover:bg-sky-50/60",
                    ].join(" ")}
                  >
                    <Video className="h-3.5 w-3.5" />
                    Online
                  </button>
                </div>
              </div>

              {localId !== ONLINE_LOCAL_ID ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink-secondary">
                    Local / Academia
                  </label>
                  <select
                    value={localId}
                    onChange={(e) => setLocalId(e.target.value)}
                    className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                  >
                    {locais.length === 0 && (
                      <option value="">Cadastre um local primeiro</option>
                    )}
                    {locais.map((local) => (
                      <option key={local.id} value={local.id}>
                        {local.nome}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink-secondary">
                    Link da chamada (opcional)
                  </label>
                  <input
                    type="url"
                    value={linkAulaOnline}
                    onChange={(e) => setLinkAulaOnline(e.target.value)}
                    placeholder="https://meet.google.com/... ou Zoom"
                    className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                  />
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <label className="text-xs font-semibold text-ink-secondary">
              Motivo do bloqueio
            </label>
            <div className="flex flex-wrap gap-1.5">
              {BLOQUEIO_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTituloBloqueio(preset)}
                  className={[
                    "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    tituloBloqueio === preset
                      ? "bg-sand-warm text-amber-dark border border-sand-border"
                      : "bg-canvas text-ink-secondary hover:bg-sand-warm/60",
                  ].join(" ")}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={tituloBloqueio}
              onChange={(e) => setTituloBloqueio(e.target.value)}
              placeholder="Ex: Almoço, Feriado, Consulta..."
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>
        )}

        {/* Data e horário */}
        <div className="grid grid-cols-2 gap-2.5">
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
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Horário
            </label>
            <input
              type="time"
              value={horario}
              onChange={(e) => setHorario(e.target.value)}
              className="w-full rounded-xl bg-canvas px-3 py-2.5 text-sm tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>
        </div>

        {/* Duração */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-ink-secondary">
              Duração (minutos)
            </label>
            <div className="flex items-center gap-1.5">
              {DURACAO_PRESETS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setDuracao(String(min))}
                  className={[
                    "rounded-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors",
                    duracao === String(min)
                      ? "bg-mint-soft text-emerald-brand"
                      : "bg-canvas text-ink-muted hover:text-ink-primary",
                  ].join(" ")}
                >
                  {min} min
                </button>
              ))}
            </div>
          </div>
          <input
            type="number"
            min="15"
            max="480"
            step="5"
            value={duracao}
            onChange={(e) => setDuracao(e.target.value)}
            className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
          />
        </div>

        {/* Observações */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ink-secondary">
            Observações (opcional)
          </label>
          <input
            type="text"
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            placeholder={
              tab === "aula"
                ? "Ex: Treino A — foco em superiores"
                : "Ex: Pausa entre turnos"
            }
            className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
          />
        </div>

        {/* Recorrência 4 semanas (apenas para nova aula) */}
        {tab === "aula" && !editingAula && (
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-mint-soft/70 px-4 py-3 border border-mint-border/70">
            <div className="flex items-center gap-2.5">
              <Repeat className="h-4 w-4 text-emerald-brand shrink-0" />
              <div>
                <p className="text-xs font-semibold text-forest">
                  Repetir semanalmente por 4 semanas
                </p>
                <p className="text-[11px] text-ink-secondary">
                  Cria automaticamente as próximas 4 aulas neste dia e horário
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={repetir4Semanas}
              onChange={(e) => setRepetir4Semanas(e.target.checked)}
              className="h-4 w-4 accent-emerald-brand rounded"
            />
          </label>
        )}

        {/* Alerta em tempo real de sobreposição */}
        {tab === "aula" && conflitoAtual.temConflito && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-3 text-red-800 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>Conflito de horário detectado</span>
            </div>
            <div className="space-y-1 pl-6">
              {conflitoAtual.mensagens.map((msg, idx) => (
                <p
                  key={idx}
                  className="text-xs font-medium leading-snug tabular-nums"
                >
                  • {msg}
                </p>
              ))}
            </div>
          </div>
        )}

        {tab === "aula" && conflitoAtual.temConflito ? (
          <div className="space-y-2.5 pt-2">
            <div className="flex gap-2.5">
              <Button variant="ghost" size="md" fullWidth onClick={onClose}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                disabled
                className="bg-emerald-brand/50 cursor-not-allowed"
              >
                {editingAula ? "Salvar horário" : "Confirmar aula"}
              </Button>
            </div>
            <button
              type="button"
              onClick={() => void salvarFormulario(true)}
              className="w-full py-1.5 text-center text-xs font-semibold text-red-700 hover:text-red-800 hover:underline transition-colors"
            >
              Salvar mesmo assim (treino em dupla/grupo)
            </button>
          </div>
        ) : (
          <div className="flex gap-2.5 pt-2">
            <Button variant="ghost" size="md" fullWidth onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              className="bg-emerald-brand hover:bg-emerald-hover"
            >
              {tab === "aula"
                ? editingAula
                  ? "Salvar novo horário"
                  : repetir4Semanas
                    ? "Agendar 4 aulas"
                    : "Confirmar aula"
                : "Salvar bloqueio"}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
