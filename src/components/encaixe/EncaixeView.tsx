"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  RefreshCw,
  MapPin,
  Clock,
  MessageCircle,
  CheckCircle2,
  CalendarPlus,
  Car,
  AlertCircle,
  CircleHelp,
  X,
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
  DB_UPDATED_EVENT,
  getAlunos,
  getAulas,
  getBloqueios,
  getConfiguracoes,
  getLocais,
  saveAulas,
} from "@/services/database";
import {
  AlunoSugeridoParaVaga,
  ranquearAlunosParaVaga,
  sugerirHorariosParaNovoAluno,
  SugestaoHorarioEncaixe,
  verificarConflitoRotina,
} from "@/services/routing";
import {
  addDays,
  buildWhatsappUrl,
  dateKeyToDate,
  formatShortDate,
  formatTime,
  formatWeekdayShort,
  getWeekDaysMonToSat,
  isoToDateKey,
  toDateKey,
} from "@/lib/format";
import { Badge, Button, Card, Modal } from "@/components/ui";
import { AlunoAvatar } from "@/components/alunos/AlunoAvatar";
import { useAlunoProfile } from "@/components/alunos/AlunoProfileProvider";

interface VagaAberta {
  id: string;
  localId: string;
  localNome: string;
  dataHoraInicio: string;
  duracaoMinutos: number;
  origem: "desmarcacao" | "manual";
  titulo: string;
  subtitulo: string;
  excluirAlunoId?: string;
}

const STATUS_DESMARCACAO = new Set([
  "falta_repor",
  "falta_cobrada",
  "cancelada_personal",
]);

function formatDiaRelativo(isoDate: string): string {
  const target = new Date(isoDate);
  const hoje = new Date();
  const amanha = addDays(hoje, 1);

  const keyTarget = toDateKey(target);
  if (keyTarget === toDateKey(hoje)) return "hoje";
  if (keyTarget === toDateKey(amanha)) return "amanhã";

  const weekday = target
    .toLocaleDateString("pt-BR", { weekday: "long" })
    .split("-")[0];
  return `${weekday} (${formatShortDate(isoDate)})`;
}

export function EncaixeView() {
  const { openAlunoProfile } = useAlunoProfile();
  const [mode, setMode] = useState<"reposicao" | "simulador">("reposicao");
  const [aulas, setAulas] = useState<Aula[]>([]);
  const [bloqueios, setBloqueios] = useState<BloqueioHorario[]>([]);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [config, setConfig] = useState<ConfiguracoesPersonal | null>(null);
  const [loading, setLoading] = useState(true);

  // Estado modo Reposição
  const [selectedVagaId, setSelectedVagaId] = useState<string | null>(null);
  const [vagasDispensadas, setVagasDispensadas] = useState<string[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [manualDateKey, setManualDateKey] = useState<string>(() =>
    toDateKey(new Date())
  );
  const [manualTime, setManualTime] = useState("14:00");
  const [manualLocalId, setManualLocalId] = useState("");
  const [manualVaga, setManualVaga] = useState<VagaAberta | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);

  // Modal WhatsApp / Confirmar Encaixe
  const [whatsappTarget, setWhatsappTarget] =
    useState<AlunoSugeridoParaVaga | null>(null);
  const [mensagemWhatsapp, setMensagemWhatsapp] = useState("");
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Estado modo Simular Encaixe
  const [simLocalId, setSimLocalId] = useState("");
  const [simFrequencia, setSimFrequencia] = useState(2);
  const [simDuracao, setSimDuracao] = useState(60);
  const [simScheduleSlot, setSimScheduleSlot] =
    useState<SugestaoHorarioEncaixe | null>(null);
  const [simInfoOpen, setSimInfoOpen] = useState(false);
  const [simAlunoId, setSimAlunoId] = useState("");
  const [simRepetir4, setSimRepetir4] = useState(true);

  const loadData = useCallback(async () => {
    const [aulasData, bloqueiosData, alunosData, locaisData, configData] =
      await Promise.all([
        getAulas(),
        getBloqueios(),
        getAlunos(),
        getLocais(),
        getConfiguracoes(),
      ]);
    setAulas(aulasData);
    setBloqueios(bloqueiosData);
    setAlunos(alunosData);
    setLocais(locaisData);
    setConfig(configData);
    setLoading(false);

    if (locaisData.length > 0) {
      setManualLocalId((prev) => prev || locaisData[0].id);
      setSimLocalId((prev) => prev || locaisData[0].id);
    }
    const ativos = alunosData.filter((a) => a.status === "ativo");
    if (ativos.length > 0) {
      setSimAlunoId((prev) => prev || ativos[0].id);
    }
  }, []);

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener(DB_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(DB_UPDATED_EVENT, handleUpdate);
  }, [loadData]);

  const alunosMap = useMemo(
    () => new Map(alunos.map((a) => [a.id, a])),
    [alunos]
  );
  const locaisMap = useMemo(
    () => new Map(locais.map((l) => [l.id, l])),
    [locais]
  );

  // Vagas abertas na semana atual por desmarcação
  const vagasDesmarcacao: VagaAberta[] = useMemo(() => {
    const weekKeys = new Set(getWeekDaysMonToSat(new Date()).map(toDateKey));

    // Horários já preenchidos por aula ativa (para não listar vaga já ocupada)
    const ocupadas = aulas.filter(
      (a) => a.status === "agendada" || a.status === "realizada"
    );

    return aulas
      .filter((aula) => {
        if (!STATUS_DESMARCACAO.has(aula.status)) return false;
        const key = isoToDateKey(aula.dataHoraInicio);
        if (!weekKeys.has(key)) return false;

        const startMs = new Date(aula.dataHoraInicio).getTime();
        if (!Number.isFinite(startMs) || startMs <= Date.now()) return false;
        const endMs = startMs + aula.duracaoMinutos * 60_000;
        const jaPreenchida = ocupadas.some((o) => {
          const oStart = new Date(o.dataHoraInicio).getTime();
          const oEnd = oStart + o.duracaoMinutos * 60_000;
          return startMs < oEnd && endMs > oStart;
        });
        if (jaPreenchida) return false;

        // Respeita dias de trabalho, expediente e horários protegidos da rotina
        const check = verificarConflitoRotina(
          aula.dataHoraInicio,
          aula.duracaoMinutos,
          config
        );
        return check.valido;
      })
      .map((aula) => {
        const aluno = alunosMap.get(aula.alunoId);
        const local = locaisMap.get(aula.localId);
        const primeiroNome = aluno?.nome.split(" ")[0] ?? "Aluno";
        const hora = formatTime(aula.dataHoraInicio);
        const localNome = local?.nome ?? "Academia";
        const diaStr = `${formatWeekdayShort(new Date(aula.dataHoraInicio))}, ${formatShortDate(aula.dataHoraInicio)}`;

        return {
          id: aula.id,
          localId: aula.localId,
          localNome,
          dataHoraInicio: aula.dataHoraInicio,
          duracaoMinutos: aula.duracaoMinutos,
          origem: "desmarcacao",
          titulo: `${primeiroNome} desmarcou ${hora} na ${localNome}`,
          subtitulo: `${diaStr} · ${aula.duracaoMinutos} min`,
          excluirAlunoId: aula.alunoId,
        };
      });
  }, [aulas, alunosMap, locaisMap, config]);

  const vagasVisiveis = useMemo(
    () => vagasDesmarcacao.filter((vaga) => !vagasDispensadas.includes(vaga.id)),
    [vagasDesmarcacao, vagasDispensadas]
  );

  // Vaga ativa (selecionada ou primeira da lista ou manual)
  const vagaAtiva: VagaAberta | null = useMemo(() => {
    if (manualVaga && selectedVagaId === manualVaga.id) return manualVaga;
    if (selectedVagaId) {
      const found = vagasVisiveis.find((v) => v.id === selectedVagaId);
      if (found) return found;
    }
    return vagasVisiveis[0] ?? manualVaga ?? null;
  }, [vagasVisiveis, selectedVagaId, manualVaga]);

  const candidatos: AlunoSugeridoParaVaga[] = useMemo(() => {
    if (!vagaAtiva) return [];
    return ranquearAlunosParaVaga({
      vagaLocalId: vagaAtiva.localId,
      vagaDataHoraInicio: vagaAtiva.dataHoraInicio,
      vagaDuracaoMinutos: vagaAtiva.duracaoMinutos,
      excluirAlunoId: vagaAtiva.excluirAlunoId,
      alunos,
      locais,
      aulas,
      config,
    });
  }, [vagaAtiva, alunos, locais, aulas, config]);

  const sugestoesSimulador: SugestaoHorarioEncaixe[] = useMemo(() => {
    if (!simLocalId) return [];
    return sugerirHorariosParaNovoAluno({
      localId: simLocalId,
      frequenciaSemanal: simFrequencia,
      duracaoMinutos: simDuracao,
      aulas,
      bloqueios,
      locais,
      config,
    });
  }, [simLocalId, simFrequencia, simDuracao, aulas, bloqueios, locais, config]);

  function showToast(msg: string) {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 3200);
  }

  function handleCriarVagaManual(e: React.FormEvent) {
    e.preventDefault();
    setManualError(null);
    if (!manualLocalId || !manualDateKey || !manualTime) return;
    const base = dateKeyToDate(manualDateKey);
    const [h, m] = manualTime.split(":").map(Number);
    base.setHours(h || 0, m || 0, 0, 0);

    const check = verificarConflitoRotina(base.toISOString(), 60, config);
    if (!check.valido) {
      setManualError(check.motivo ?? "Horário protegido pela sua rotina.");
      return;
    }

    const local = locaisMap.get(manualLocalId);
    const localNome = local?.nome ?? "Academia";
    const diaStr = `${formatWeekdayShort(base)}, ${formatShortDate(base.toISOString())}`;

    const novaVaga: VagaAberta = {
      id: `manual-${Date.now()}`,
      localId: manualLocalId,
      localNome,
      dataHoraInicio: base.toISOString(),
      duracaoMinutos: 60,
      origem: "manual",
      titulo: `Horário livre às ${manualTime} na ${localNome}`,
      subtitulo: `${diaStr} · 60 min`,
    };
    setManualVaga(novaVaga);
    setSelectedVagaId(novaVaga.id);
    setSelectedCandidateId(null);
    setManualOpen(false);
  }

  function openWhatsappModal(candidate: AlunoSugeridoParaVaga) {
    if (!vagaAtiva) return;
    const primeiroNome = candidate.aluno.nome.split(" ")[0];
    const hora = formatTime(vagaAtiva.dataHoraInicio);
    const diaRelativo = formatDiaRelativo(vagaAtiva.dataHoraInicio);
    const temCredito = candidate.aluno.creditosReposicao > 0;

    const texto = temCredito
      ? `Oi, ${primeiroNome}, tudo bem? Abriu uma vaga ${diaRelativo} às ${hora} na ${vagaAtiva.localNome}. Quer aproveitar para repor sua aula?`
      : `Oi, ${primeiroNome}, tudo bem? Abriu uma vaga ${diaRelativo} às ${hora} na ${vagaAtiva.localNome}. Gostaria de encaixar um treino extra nesse horário?`;

    setMensagemWhatsapp(texto);
    setWhatsappTarget(candidate);
  }

  async function handleConfirmarEncaixe() {
    if (!vagaAtiva || !whatsappTarget) return;

    const novaAula: Aula = {
      id: `aul-enc-${Date.now()}`,
      alunoId: whatsappTarget.aluno.id,
      localId: vagaAtiva.localId,
      dataHoraInicio: vagaAtiva.dataHoraInicio,
      duracaoMinutos: vagaAtiva.duracaoMinutos,
      status: "agendada",
      observacoes:
        whatsappTarget.aluno.creditosReposicao > 0
          ? "Reposição encaixada pela aba Encaixe"
          : "Treino extra encaixado pela aba Encaixe",
    };

    await confirmarEncaixeReposicao(novaAula);
    const nome = whatsappTarget.aluno.nome.split(" ")[0];
    const descontou = whatsappTarget.aluno.creditosReposicao > 0;
    setWhatsappTarget(null);
    setSelectedCandidateId(null);
    if (vagaAtiva.origem === "manual") {
      setManualVaga(null);
    }
    showToast(
      descontou
        ? `Encaixe confirmado para ${nome} (-1 crédito de reposição).`
        : `Encaixe confirmado na agenda para ${nome}.`
    );
  }

  async function handleAgendarDoSimulador() {
    if (!simScheduleSlot || !simAlunoId || !simLocalId) return;
    const total = simRepetir4 ? 4 : 1;
    const base = new Date(simScheduleSlot.dataHoraInicio);
    const now = Date.now();
    const novas: Aula[] = Array.from({ length: total }, (_, idx) => ({
      id: `aul-sim-${now}-${idx}`,
      alunoId: simAlunoId,
      localId: simLocalId,
      dataHoraInicio: addDays(base, idx * 7).toISOString(),
      duracaoMinutos: simScheduleSlot.duracaoMinutos,
      status: "agendada",
      observacoes: "Agendado via Simulador de Encaixe",
    }));
    await saveAulas(novas);
    const alunoNome = alunosMap.get(simAlunoId)?.nome.split(" ")[0] ?? "Aluno";
    setSimScheduleSlot(null);
    showToast(
      simRepetir4
        ? `4 aulas recorrentes criadas para ${alunoNome}.`
        : `Aula agendada para ${alunoNome}.`
    );
  }

  return (
    <div className="px-5 pt-6 space-y-5">
      {/* Header */}
      <header className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="app-premium-only mt-1 h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B0D10] font-display text-[11px] font-extrabold tracking-tighter text-white shadow-sm"
        >
          EU!
        </span>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-brand">
            Inteligência geográfica
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-ink-primary">
            Encaixe Inteligente
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Preencha horários vagos sem aumentar seu deslocamento.
          </p>
        </div>
      </header>

      {/* Toast discreto de confirmação */}
      {feedbackToast && (
        <div className="flex items-center gap-2 rounded-2xl bg-forest px-4 py-3 text-xs font-semibold text-white shadow-card animate-slide-up">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-mint-soft" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Seletor de modo */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface p-1 shadow-card">
        <button
          type="button"
          onClick={() => setMode("reposicao")}
          className={[
            "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors",
            mode === "reposicao"
              ? "bg-forest text-white shadow-sm"
              : "text-ink-secondary hover:text-ink-primary",
          ].join(" ")}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reposições
          {vagasVisiveis.length > 0 && (
            <span
              className={[
                "ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                mode === "reposicao"
                  ? "bg-white/20 text-white"
                  : "bg-sand-warm text-amber-brand",
              ].join(" ")}
            >
              {vagasVisiveis.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setMode("simulador")}
          className={[
            "flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-colors",
            mode === "simulador"
              ? "bg-forest text-white shadow-sm"
              : "text-ink-secondary hover:text-ink-primary",
          ].join(" ")}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Simular Encaixe
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-surface/70 animate-pulse shadow-card"
            />
          ))}
        </div>
      ) : mode === "reposicao" ? (
        <div className="space-y-5">
          {/* Seção 1: Vagas abertas na semana */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink-primary">
                Vagas abertas na semana
              </h2>
              <button
                type="button"
                onClick={() => setManualOpen((v) => !v)}
                className="text-xs font-semibold text-emerald-brand hover:underline"
              >
                {manualOpen ? "Fechar" : "+ Escolher horário"}
              </button>
            </div>

            {manualOpen && (
              <Card variant="default" padding="md">
                <form onSubmit={handleCriarVagaManual} className="space-y-3">
                  <p className="text-xs font-semibold text-ink-primary">
                    Simular preenchimento de um horário livre
                  </p>
                  {manualError && (
                    <div className="rounded-xl bg-sand-warm px-3 py-2 text-xs font-medium text-amber-dark">
                      {manualError}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={manualDateKey}
                      onChange={(e) => setManualDateKey(e.target.value)}
                      className="rounded-xl bg-canvas px-3 py-2 text-xs tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                    />
                    <input
                      type="time"
                      value={manualTime}
                      onChange={(e) => setManualTime(e.target.value)}
                      className="rounded-xl bg-canvas px-3 py-2 text-xs tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                    />
                  </div>
                  <select
                    value={manualLocalId}
                    onChange={(e) => setManualLocalId(e.target.value)}
                    className="w-full rounded-xl bg-canvas px-3 py-2 text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                  >
                    {locais.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nome}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    fullWidth
                  >
                    Buscar alunos para este horário
                  </Button>
                </form>
              </Card>
            )}

            {vagasVisiveis.length === 0 && !manualVaga ? (
              <Card variant="default" padding="lg" className="text-center space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-mint-soft text-emerald-brand">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-ink-primary">
                    Nenhuma desmarcação nesta semana
                  </h3>
                  <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                    Quando algum aluno desmarcar na Agenda, a vaga aparecerá
                    aqui automaticamente. Ou escolha qualquer horário livre para
                    preencher agora.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setManualOpen(true)}
                  leftIcon={<CalendarPlus className="h-3.5 w-3.5" />}
                >
                  Escolher horário livre da semana
                </Button>
              </Card>
            ) : (
              <div className="space-y-2">
                {[
                  ...vagasVisiveis,
                  ...(manualVaga ? [manualVaga] : []),
                ].map((vaga) => {
                  const isSelected = vagaAtiva?.id === vaga.id;
                  return (
                    <div key={vaga.id} className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVagaId(vaga.id);
                          setSelectedCandidateId(null);
                        }}
                        className={[
                          "w-full rounded-2xl border p-4 pr-12 text-left transition-all",
                          isSelected
                            ? "bg-sand-warm border-amber-brand shadow-card"
                            : "bg-sand-warm/70 border-sand-border/80 hover:bg-sand-warm",
                        ].join(" ")}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-surface/90 text-amber-brand">
                              <AlertCircle className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold leading-snug text-ink-primary">
                                {vaga.titulo}
                              </p>
                              <p className="mt-0.5 text-xs font-medium capitalize tabular-nums text-amber-dark">
                                {vaga.subtitulo}
                              </p>
                            </div>
                          </div>
                          {isSelected && <Badge variant="forest">Selecionada</Badge>}
                        </div>
                      </button>
                      {vaga.origem === "desmarcacao" && (
                        <button
                          type="button"
                          aria-label={`Dispensar vaga: ${vaga.titulo}`}
                          title="Dispensar esta sugestão"
                          onClick={() => {
                            setVagasDispensadas((atual) => [...atual, vaga.id]);
                            if (selectedVagaId === vaga.id) setSelectedVagaId(null);
                            setSelectedCandidateId(null);
                          }}
                          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-ink-muted shadow-sm transition-colors hover:bg-white hover:text-ink-primary"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Seção 2: Ranking de alunos elegíveis */}
          {vagaAtiva && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink-primary">
                  Melhores alunos para esta vaga
                </h2>
                <span className="text-xs text-ink-muted tabular-nums">
                  {candidatos.length} sugeridos
                </span>
              </div>

              {candidatos.length === 0 ? (
                <Card variant="default" padding="md" className="text-center">
                  <p className="text-xs text-ink-secondary">
                    Nenhum aluno elegível encontrado para este local.
                  </p>
                </Card>
              ) : (
                <div className="space-y-2.5">
                  {candidatos.map((item) => {
                    const isExpanded = selectedCandidateId === item.aluno.id;
                    return (
                      <Card
                        key={item.aluno.id}
                        variant="default"
                        padding="sm"
                        className={[
                          "transition-all",
                          isExpanded ? "ring-2 ring-emerald-brand/35" : "",
                        ].join(" ")}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setSelectedCandidateId(
                              isExpanded ? null : item.aluno.id
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedCandidateId(
                                isExpanded ? null : item.aluno.id
                              );
                            }
                          }}
                          className="flex w-full items-center gap-3 text-left cursor-pointer"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openAlunoProfile(item.aluno.id);
                            }}
                            className="group flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl -m-1 p-1 hover:bg-canvas/70 transition-colors cursor-pointer"
                          >
                            <AlunoAvatar
                              nome={item.aluno.nome}
                              fotoUrl={item.aluno.fotoUrl}
                              size="sm"
                            />

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-ink-primary group-hover:text-emerald-brand transition-colors">
                                {item.aluno.nome}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-ink-secondary">
                                {item.localPadrao?.nome ?? "Sem local padrão"}
                              </p>
                            </div>
                          </button>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <Badge
                              variant={
                                item.deslocamento.mesmaAcademia
                                  ? "positive"
                                  : "warning"
                              }
                            >
                              {item.seloRota}
                            </Badge>
                            {item.aluno.creditosReposicao > 0 && (
                              <Badge
                                variant="warning"
                                icon={<RefreshCw className="h-2.5 w-2.5" />}
                              >
                                {item.aluno.creditosReposicao}{" "}
                                {item.aluno.creditosReposicao === 1
                                  ? "crédito"
                                  : "créditos"}
                              </Badge>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-3 pt-3 border-t border-canvas space-y-3">
                            <div className="flex items-start gap-2 rounded-xl bg-canvas p-3 text-xs text-ink-secondary">
                              <Car className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                              <span className="leading-relaxed">
                                {item.impactoRota}
                              </span>
                            </div>

                            <Button
                              variant="primary"
                              size="md"
                              fullWidth
                              onClick={() => openWhatsappModal(item)}
                              leftIcon={<MessageCircle className="h-4 w-4" />}
                              className="bg-emerald-brand hover:bg-emerald-hover"
                            >
                              Sugerir horário no WhatsApp
                            </Button>
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        /* Modo Simular Encaixe */
        <div className="space-y-5">
          <Card variant="default" padding="md" className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-ink-secondary">
                  Academia / Local do aluno
                </label>
                <button
                  type="button"
                  aria-label="Sobre a simulação de encaixe"
                  aria-expanded={simInfoOpen}
                  onClick={() => setSimInfoOpen((open) => !open)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-canvas hover:text-ink-secondary"
                >
                  <CircleHelp className="h-4 w-4" />
                </button>
              </div>
              {simInfoOpen && (
                <p role="note" className="rounded-xl border border-line bg-canvas px-3 py-2 text-[11px] leading-relaxed text-ink-secondary">
                  Use esta simulação para encontrar horários para a rotina de um aluno. A academia define o local de referência; a frequência indica quantas aulas por semana; e a duração, o tempo de cada aula. As sugestões só entram na agenda quando você escolhe e confirma um horário.
                </p>
              )}
              <select
                value={simLocalId}
                onChange={(e) => setSimLocalId(e.target.value)}
                className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              >
                {locais.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-secondary">
                  Frequência semanal
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3].map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => setSimFrequencia(freq)}
                      className={[
                        "rounded-xl py-2 text-xs font-semibold transition-colors",
                        simFrequencia === freq
                          ? "bg-mint-soft text-emerald-brand border border-emerald-brand/40"
                          : "bg-canvas text-ink-secondary",
                      ].join(" ")}
                    >
                      {freq}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-secondary">
                  Duração
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[45, 60].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => setSimDuracao(min)}
                      className={[
                        "rounded-xl py-2 text-xs font-semibold tabular-nums transition-colors",
                        simDuracao === min
                          ? "bg-mint-soft text-emerald-brand border border-emerald-brand/40"
                          : "bg-canvas text-ink-secondary",
                      ].join(" ")}
                    >
                      {min}m
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink-primary">
                3 melhores horários livres
              </h2>
              <span className="text-xs text-ink-muted tabular-nums">
                {config?.horarioInicioExpediente ?? "06:00"} –{" "}
                {config?.horarioFimExpediente ?? "21:00"}
              </span>
            </div>

            {sugestoesSimulador.length === 0 ? (
              <Card variant="default" padding="md" className="text-center">
                <p className="text-xs text-ink-secondary">
                  Nenhum horário disponível encontrado para esta configuração.
                </p>
              </Card>
            ) : (
              <div className="space-y-2.5">
                {sugestoesSimulador.map((slot, index) => (
                  <Card
                    key={slot.id}
                    variant="default"
                    padding="md"
                    className="space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                          Opção #{index + 1}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-ink-primary capitalize tabular-nums">
                          {slot.diaSemanaLabel}, {slot.dataCurta} •{" "}
                          {slot.horario}
                        </h3>
                      </div>

                      <Badge
                        variant={
                          slot.mesmaAcademia
                            ? "positive"
                            : slot.prioridade === 2
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {slot.selo}
                      </Badge>
                    </div>

                    <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                      {slot.motivo}
                    </p>

                    <div className="pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth
                        onClick={() => setSimScheduleSlot(slot)}
                        leftIcon={<CalendarPlus className="h-3.5 w-3.5" />}
                      >
                        Agendar este horário
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal WhatsApp + Confirmar Encaixe */}
      <Modal
        open={Boolean(whatsappTarget && vagaAtiva)}
        onClose={() => setWhatsappTarget(null)}
        title={`Sugerir para ${whatsappTarget?.aluno.nome.split(" ")[0] ?? ""}`}
        subtitle={
          vagaAtiva
            ? `${vagaAtiva.localNome} · ${formatTime(vagaAtiva.dataHoraInicio)}`
            : undefined
        }
      >
        {whatsappTarget && vagaAtiva && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Mensagem para o WhatsApp (editável)
              </label>
              <textarea
                rows={4}
                value={mensagemWhatsapp}
                onChange={(e) => setMensagemWhatsapp(e.target.value)}
                className="w-full rounded-2xl bg-canvas p-3.5 text-sm text-ink-primary leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>

            <div className="space-y-2.5">
              <a
                href={buildWhatsappUrl(
                  whatsappTarget.aluno.whatsapp,
                  mensagemWhatsapp
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-brand px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-hover"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar no WhatsApp
              </a>

              <Button
                variant="secondary"
                size="lg"
                fullWidth
                onClick={handleConfirmarEncaixe}
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
              >
                Confirmar encaixe na agenda
              </Button>

              {whatsappTarget.aluno.creditosReposicao > 0 && (
                <p className="text-center text-[11px] text-ink-muted">
                  Ao confirmar, será descontado 1 crédito de reposição (saldo
                  atual: {whatsappTarget.aluno.creditosReposicao}).
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Agendar do Simulador */}
      <Modal
        open={Boolean(simScheduleSlot)}
        onClose={() => setSimScheduleSlot(null)}
        title="Confirmar horário simulado"
        subtitle={
          simScheduleSlot
            ? `${simScheduleSlot.diaSemanaLabel}, ${simScheduleSlot.dataCurta} às ${simScheduleSlot.horario}`
            : undefined
        }
      >
        {simScheduleSlot && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Para qual aluno?
              </label>
              <select
                value={simAlunoId}
                onChange={(e) => setSimAlunoId(e.target.value)}
                className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              >
                {alunos
                  .filter((a) => a.status === "ativo")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nome}
                    </option>
                  ))}
              </select>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-mint-soft/70 px-4 py-3 border border-mint-border/70">
              <span className="flex items-center gap-2 text-xs font-semibold text-forest">
                <Clock className="h-4 w-4 text-emerald-brand" />
                Repetir semanalmente por 4 semanas
              </span>
              <input
                type="checkbox"
                checked={simRepetir4}
                onChange={(e) => setSimRepetir4(e.target.checked)}
                className="h-4 w-4 accent-emerald-brand rounded"
              />
            </label>

            <div className="flex gap-2.5">
              <Button
                variant="ghost"
                size="md"
                fullWidth
                onClick={() => setSimScheduleSlot(null)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={handleAgendarDoSimulador}
                className="bg-emerald-brand hover:bg-emerald-hover"
              >
                Confirmar na agenda
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
