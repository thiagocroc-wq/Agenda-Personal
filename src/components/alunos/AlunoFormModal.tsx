"use client";
import { ONLINE_LOCAL_ID, ONLINE_LOCAL_LABEL, buildOnlineLocal, isOnlineLocalId } from "@/lib/online-mode";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Upload,
  Trash2,
  Sparkles,
  Check,
  MapPin,
  Clock,
  ChevronDown,
  ChevronUp,
  CalendarCheck2,
  AlertTriangle,
  SlidersHorizontal,
  Video,
} from "lucide-react";
import {
  Aluno,
  Aula,
  BloqueioHorario,
  ConfiguracoesPersonal,
  DiaSemanaKey,
  FormaPagamento,
  Local,
  StatusAluno,
  TipoPlanoAluno,
} from "@/types";
import {
  getAlunos,
  getAulas,
  getBloqueios,
  getConfiguracoes,
  getPagamentos,
  saveAluno,
  saveAulas,
} from "@/services/database";
import {
  calcularDeslocamento,
  verificarConflitoHorario,
} from "@/services/routing";
import {
  addDays,
  DIAS_SEMANA_LISTA,
  formatCurrencyInput,
  formatWeekdayShort,
  formatWhatsappMask,
  getCompetenciaAtual,
  getDiaSemanaKey,
  getJornadaDoDia,
  getWeekDays,
  hhmmToMinutes,
  isoToDateKey,
  parseCurrencyInput,
  stripNonDigits,
  toDateKey,
} from "@/lib/format";
import { getCompetenciaFromIso } from "@/services/finance";
import { Badge, Button, CurrencyInput, Modal } from "@/components/ui";
import { LocaisModal } from "@/components/locais/LocaisModal";
import { AlunoAvatar } from "./AlunoAvatar";
import { comprimirImagemAvatar } from "@/lib/imageUtils";

interface AlunoFormModalProps {
  open: boolean;
  onClose: () => void;
  aluno?: Aluno | null;
  locais: Local[];
  onSaved?: (aluno: Aluno) => void;
}

const PLANO_OPTIONS: { value: TipoPlanoAluno; label: string }[] = [
  { value: "hora_avulsa", label: "Hora avulsa" },
  { value: "pacote", label: "Pacote de aulas" },
  { value: "mensalidade", label: "Mensalidade" },
];

const FORMA_PAGAMENTO_OPTIONS: { value: FormaPagamento; label: string }[] = [
  { value: "pix", label: "Pix" },
  { value: "cartao", label: "Cartão" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "transferencia", label: "Transferência" },
];

interface HorarioEncaixeOpcao {
  id: string;
  dateKey: string;
  diaCompleto: string;
  diaCurto: string;
  horaInicio: string;
  horaFim: string;
  dataHoraInicio: string;
  duracaoMinutos: number;
  mesmaAcademia: boolean;
  tempoDeslocamentoMin: number;
  prioridade: 1 | 2 | 3;
  badgeTipo: "positive" | "warning" | "neutral";
  badgeTexto: string;
  contextoRota: string;
  usaPino: boolean;
  manual?: boolean;
}

function minutesToHHMM(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getDiaSemanaCapitalizado(date: Date): string {
  const raw = date
    .toLocaleDateString("pt-BR", { weekday: "long" })
    .split("-")[0];
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function gerarOpcoesEncaixeDetalhadas(params: {
  localId: string;
  frequenciaSemanal: number;
  duracaoMinutos: number;
  aulas: Aula[];
  bloqueios: BloqueioHorario[];
  alunos: Aluno[];
  locais: Local[];
  config: ConfiguracoesPersonal | null;
}): HorarioEncaixeOpcao[] {
  const {
    localId,
    frequenciaSemanal,
    duracaoMinutos,
    aulas,
    bloqueios,
    alunos,
    locais,
    config,
  } = params;

  const locaisMap = new Map(locais.map((l) => [l.id, l]));
  const alunosMap = new Map(alunos.map((a) => [a.id, a]));
  const localAlvo = isOnlineLocalId(localId) ? buildOnlineLocal(locais[0]) : locaisMap.get(localId);
  if (!localAlvo) return [];

  const diasSemana = getWeekDays(new Date()).filter(
    (dia) => getJornadaDoDia(config, getDiaSemanaKey(dia)).ativo
  );

  interface SlotOcupado {
    startMin: number;
    endMin: number;
    local?: Local;
    alunoPrimeiroNome?: string;
    isAula: boolean;
  }

  const candidatos: (HorarioEncaixeOpcao & { score: number })[] = [];

  for (const dia of diasSemana) {
    const dateKey = toDateKey(dia);
    const diaKey = getDiaSemanaKey(dia);
    const jornadaDia = getJornadaDoDia(config, diaKey);
    const expInicioMin = hhmmToMinutes(jornadaDia.inicio);
    const expFimMin = hhmmToMinutes(jornadaDia.fim);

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

    const ocupados: SlotOcupado[] = [
      ...aulasDoDia.map((a) => {
        const d = new Date(a.dataHoraInicio);
        const startMin = d.getHours() * 60 + d.getMinutes();
        const nome = alunosMap.get(a.alunoId)?.nome.split(" ")[0] ?? "aluno";
        return {
          startMin,
          endMin: startMin + a.duracaoMinutos,
          local: locaisMap.get(a.localId),
          alunoPrimeiroNome: nome,
          isAula: true,
        };
      }),
      ...bloqueiosDoDia.map((b) => {
        const d = new Date(b.dataHoraInicio);
        const startMin = d.getHours() * 60 + d.getMinutes();
        return {
          startMin,
          endMin: startMin + b.duracaoMinutos,
          isAula: false,
        };
      }),
      ...rotinasDoDia.map((r) => ({
        startMin: hhmmToMinutes(r.horaInicio),
        endMin: hhmmToMinutes(r.horaFim),
        isAula: false,
      })),
    ].sort((a, b) => a.startMin - b.startMin);

    const personalTrabalhaNoDia = aulasDoDia.length > 0;

    for (
      let startMin = expInicioMin;
      startMin + duracaoMinutos <= expFimMin;
      startMin += 30
    ) {
      const endMin = startMin + duracaoMinutos;

      const temConflito = ocupados.some(
        (o) => startMin < o.endMin && endMin > o.startMin
      );
      if (temConflito) continue;

      const aulasAntes = ocupados.filter((o) => o.isAula && o.endMin <= startMin);
      const aulasDepois = ocupados.filter(
        (o) => o.isAula && o.startMin >= endMin
      );

      const anterior = aulasAntes[aulasAntes.length - 1];
      const posterior = aulasDepois[0];

      const gapAntes = anterior ? startMin - anterior.endMin : Infinity;
      const gapDepois = posterior ? posterior.startMin - endMin : Infinity;

      const deslAntes = anterior?.local
        ? calcularDeslocamento(anterior.local, localAlvo, config ?? undefined)
        : null;
      const deslDepois = posterior?.local
        ? calcularDeslocamento(localAlvo, posterior.local, config ?? undefined)
        : null;

      if (deslAntes && !deslAntes.mesmaAcademia && gapAntes < deslAntes.tempoMinutos) {
        continue;
      }
      if (
        deslDepois &&
        !deslDepois.mesmaAcademia &&
        gapDepois < deslDepois.tempoMinutos
      ) {
        continue;
      }

      const coladoAntesMesma =
        Boolean(deslAntes?.mesmaAcademia) && gapAntes <= 30;
      const coladoDepoisMesma =
        Boolean(deslDepois?.mesmaAcademia) && gapDepois <= 30;

      const coladoAntesProxima =
        Boolean(deslAntes && !deslAntes.mesmaAcademia) && gapAntes <= 45;
      const coladoDepoisProxima =
        Boolean(deslDepois && !deslDepois.mesmaAcademia) && gapDepois <= 45;

      let prioridade: 1 | 2 | 3 = 3;
      let mesmaAcademia = false;
      let tempoDeslocamentoMin = 0;
      let badgeTipo: "positive" | "warning" | "neutral" = "neutral";
      let badgeTexto = "Janela livre";
      let contextoRota = personalTrabalhaNoDia
        ? "Horário livre em dia de atendimento"
        : "Dia livre na sua jornada";
      let usaPino = false;
      let score = personalTrabalhaNoDia ? 40 : 10;

      if (coladoAntesMesma || coladoDepoisMesma) {
        prioridade = 1;
        mesmaAcademia = true;
        tempoDeslocamentoMin = 0;
        badgeTipo = "positive";
        badgeTexto = "★ 0 min deslocamento";
        usaPino = true;

        if (coladoAntesMesma && coladoDepoisMesma && anterior && posterior) {
          contextoRota = `Janela livre entre ${anterior.alunoPrimeiroNome} (${minutesToHHMM(anterior.startMin)}) e ${posterior.alunoPrimeiroNome} (${minutesToHHMM(posterior.startMin)})`;
          score = 105;
        } else if (coladoAntesMesma && anterior) {
          contextoRota = `Logo após ${anterior.alunoPrimeiroNome} (${minutesToHHMM(anterior.startMin)}) na mesma academia`;
          score = 100 - gapAntes * 0.2;
        } else if (posterior) {
          contextoRota = `Logo antes de ${posterior.alunoPrimeiroNome} (${minutesToHHMM(posterior.startMin)}) na mesma academia`;
          score = 98 - gapDepois * 0.2;
        }
      } else if (coladoAntesProxima || coladoDepoisProxima) {
        prioridade = 2;
        const melhorAntes =
          coladoAntesProxima &&
          (!coladoDepoisProxima ||
            deslAntes!.tempoMinutos <= deslDepois!.tempoMinutos);
        const refDesl = melhorAntes ? deslAntes! : deslDepois!;
        const refVizinho = melhorAntes ? anterior! : posterior!;
        tempoDeslocamentoMin = refDesl.tempoMinutos;
        badgeTipo = "warning";
        badgeTexto = `~${tempoDeslocamentoMin} min de carro`;
        usaPino = true;

        if (anterior && posterior) {
          contextoRota = `Janela livre entre ${anterior.alunoPrimeiroNome} (${minutesToHHMM(anterior.startMin)}) e ${posterior.alunoPrimeiroNome} (${minutesToHHMM(posterior.startMin)})`;
        } else {
          contextoRota = melhorAntes
            ? `Logo após ${refVizinho.alunoPrimeiroNome} (${minutesToHHMM(refVizinho.startMin)}) em ${refVizinho.local?.nome ?? "local próximo"}`
            : `Antes de ${refVizinho.alunoPrimeiroNome} (${minutesToHHMM(refVizinho.startMin)}) em ${refVizinho.local?.nome ?? "local próximo"}`;
        }
        score = 75 - tempoDeslocamentoMin;
      } else if (anterior && posterior) {
        contextoRota = `Janela livre entre ${anterior.alunoPrimeiroNome} (${minutesToHHMM(anterior.startMin)}) e ${posterior.alunoPrimeiroNome} (${minutesToHHMM(posterior.startMin)})`;
        score = startMin % 60 === 0 ? 50 : 40;
      } else if (anterior) {
        contextoRota = `Livre após ${anterior.alunoPrimeiroNome} (${minutesToHHMM(anterior.startMin)})`;
        score = startMin % 60 === 0 ? 45 : 35;
      } else if (posterior) {
        contextoRota = `Livre antes de ${posterior.alunoPrimeiroNome} (${minutesToHHMM(posterior.startMin)})`;
        score = startMin % 60 === 0 ? 45 : 35;
      } else {
        score = startMin % 60 === 0 ? 15 : 10;
      }

      let dataObj = new Date(dia);
      dataObj.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
      // Nunca sugerir horário no passado: se já passou, avança +7 dias
      const agoraMs = Date.now();
      while (dataObj.getTime() <= agoraMs) {
        dataObj = addDays(dataObj, 7);
      }

      // Garante 0 minutos de sobreposição com aulas existentes ou blocos protegidos
      const dataObjFim = new Date(
        dataObj.getTime() + duracaoMinutos * 60_000
      );
      const conflitoSugestao = verificarConflitoHorario({
        inicioNovo: dataObj,
        fimNovo: dataObjFim,
        aulasExistentes: aulas,
        blocosRotina: config?.blocosRotina,
        checarRecorrenciaPorDiaSemana: true,
      });
      if (conflitoSugestao.temConflito) continue;

      candidatos.push({
        id: `${toDateKey(dataObj)}-${minutesToHHMM(startMin)}`,
        dateKey: toDateKey(dataObj),
        diaCompleto: getDiaSemanaCapitalizado(dataObj),
        diaCurto:
          formatWeekdayShort(dataObj).charAt(0).toUpperCase() +
          formatWeekdayShort(dataObj).slice(1),
        horaInicio: minutesToHHMM(startMin),
        horaFim: minutesToHHMM(endMin),
        dataHoraInicio: dataObj.toISOString(),
        duracaoMinutos,
        mesmaAcademia,
        tempoDeslocamentoMin,
        prioridade,
        badgeTipo,
        badgeTexto,
        contextoRota,
        usaPino,
        score,
      });
    }
  }

  candidatos.sort((a, b) => {
    if (a.prioridade !== b.prioridade) return a.prioridade - b.prioridade;
    return b.score - a.score;
  });

  // Seleciona até 6 opções: primeiro tenta diversificar dias nos 3 primeiros quando frequencia > 1
  const selecionados: HorarioEncaixeOpcao[] = [];
  const diasUsados = new Set<string>();
  const idsUsados = new Set<string>();

  for (const item of candidatos) {
    if (selecionados.length >= 3) break;
    if (frequenciaSemanal > 1 && diasUsados.has(item.dateKey)) continue;
    selecionados.push(item);
    diasUsados.add(item.dateKey);
    idsUsados.add(item.id);
  }

  for (const item of candidatos) {
    if (selecionados.length >= 6) break;
    if (idsUsados.has(item.id)) continue;
    selecionados.push(item);
    idsUsados.add(item.id);
  }

  return selecionados;
}

export function AlunoFormModal({
  open,
  onClose,
  aluno,
  locais,
  onSaved,
}: AlunoFormModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scheduleSectionRef = useRef<HTMLDivElement | null>(null);
  const [novoLocalOpen, setNovoLocalOpen] = useState(false);
  const [error, setError] = useState("");

  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [fotoUrl, setFotoUrl] = useState("");
  const [localPadraoId, setLocalPadraoId] = useState("");
  const [linkAulaOnline, setLinkAulaOnline] = useState("");
  const [tipoPlano, setTipoPlano] = useState<TipoPlanoAluno>("mensalidade");
  const [valorPlano, setValorPlano] = useState("");
  const [aulasNoPacote, setAulasNoPacote] = useState("10");
  const [diaVencimento, setDiaVencimento] = useState("10");
  const [formaPagamentoPadrao, setFormaPagamentoPadrao] =
    useState<FormaPagamento>("pix");
  const [regraCancelamentoHoras, setRegraCancelamentoHoras] = useState("4");
  const [status, setStatus] = useState<StatusAluno>("ativo");
  const [inativacaoConfirmOpen, setInativacaoConfirmOpen] = useState(false);
  const [checkingInativacao, setCheckingInativacao] = useState(false);
  const [aulasFuturasAluno, setAulasFuturasAluno] = useState<Aula[]>([]);
  const [liberarAulasFuturas, setLiberarAulasFuturas] = useState(false);
  const [creditoDevolucaoDraft, setCreditoDevolucaoDraft] = useState("");
  const [creditoDevolucaoEstimado, setCreditoDevolucaoEstimado] = useState(0);
  const [observacoesGerais, setObservacoesGerais] = useState("");

  // Sugestão inteligente de horários (apenas para novo aluno)
  const [frequenciaSemanal, setFrequenciaSemanal] = useState<number>(2);
  const [aulasExistentes, setAulasExistentes] = useState<Aula[]>([]);
  const [bloqueiosExistentes, setBloqueiosExistentes] = useState<
    BloqueioHorario[]
  >([]);
  const [alunosExistentes, setAlunosExistentes] = useState<Aluno[]>([]);
  const [configPersonal, setConfigPersonal] =
    useState<ConfiguracoesPersonal | null>(null);
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>([]);
  const [showAllSugestoes, setShowAllSugestoes] = useState(false);
  const [agendar4Semanas, setAgendar4Semanas] = useState(true);

  // Alternador Sugestões da Rota | Escolher Manualmente
  const [scheduleMode, setScheduleMode] = useState<"sugestoes" | "manual">(
    "sugestoes"
  );
  const [manualSelectedDays, setManualSelectedDays] = useState<DiaSemanaKey[]>([
    "seg",
    "qua",
  ]);
  const [horarioDiferentePorDia, setHorarioDiferentePorDia] = useState(false);
  const [manualHoraGlobal, setManualHoraGlobal] = useState("07:00");
  const [manualHorasPorDia, setManualHorasPorDia] = useState<
    Record<DiaSemanaKey, string>
  >({
    seg: "07:00",
    ter: "07:00",
    qua: "07:00",
    qui: "07:00",
    sex: "07:00",
    sab: "08:00",
    dom: "08:00",
  });

  const weekDaysAtual = useMemo(() => getWeekDays(new Date()), []);
  const weekDayByKey = useMemo(() => {
    const map = new Map<DiaSemanaKey, Date>();
    weekDaysAtual.forEach((d) => map.set(getDiaSemanaKey(d), d));
    return map;
  }, [weekDaysAtual]);

  // Reseta formulário APENAS quando o modal abre ou muda o aluno editado
  // (NÃO depende de `locais`, preservando 100% dos dados ao cadastrar novo local!)
  useEffect(() => {
    if (!open) return;
    setError("");
    setSelectedSlotIds([]);
    setShowAllSugestoes(false);
    setScheduleMode("sugestoes");
    setManualSelectedDays(["seg", "qua"]);
    setHorarioDiferentePorDia(false);
    setManualHoraGlobal("07:00");
    setAgendar4Semanas(true);
    setInativacaoConfirmOpen(false);
    setCheckingInativacao(false);
    setAulasFuturasAluno([]);
    setLiberarAulasFuturas(false);

    if (!aluno) {
      Promise.all([
        getAulas(),
        getBloqueios(),
        getAlunos(),
        getConfiguracoes(),
      ]).then(([a, b, al, c]) => {
        setAulasExistentes(a);
        setBloqueiosExistentes(b);
        setAlunosExistentes(al);
        setConfigPersonal(c);
      });
    }
    if (aluno) {
      setNome(aluno.nome);
      setWhatsapp(formatWhatsappMask(aluno.whatsapp));
      setFotoUrl(aluno.fotoUrl ?? "");
      setLocalPadraoId(aluno.localPadraoId);
      setTipoPlano(aluno.tipoPlano);
      setValorPlano(formatCurrencyInput(aluno.valorPlano));
      setAulasNoPacote(String(aluno.aulasNoPacote ?? 10));
      setDiaVencimento(String(aluno.diaVencimento));
      setFormaPagamentoPadrao(aluno.formaPagamentoPadrao ?? "pix");
      setRegraCancelamentoHoras(String(aluno.regraCancelamentoHoras));
      setStatus(aluno.status);
      setCreditoDevolucaoDraft(formatCurrencyInput(aluno.creditoDevolucaoValor ?? 0));
      setCreditoDevolucaoEstimado(aluno.creditoDevolucaoValor ?? 0);
      setObservacoesGerais(aluno.observacoesGerais ?? "");
      setLinkAulaOnline(aluno.linkAulaOnline ?? "");
    } else {
      setNome("");
      setWhatsapp("");
      setFotoUrl("");
      setLocalPadraoId((prev) => prev || locais[0]?.id || "");
      setTipoPlano("mensalidade");
      setValorPlano("");
      setAulasNoPacote("10");
      setDiaVencimento("10");
      setFormaPagamentoPadrao("pix");
      setRegraCancelamentoHoras("4");
      setStatus("ativo");
      setCreditoDevolucaoDraft("");
      setCreditoDevolucaoEstimado(0);
      setLiberarAulasFuturas(false);
      setObservacoesGerais("");
      setLinkAulaOnline("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, aluno?.id]);

  async function handleStatusChange(novoStatus: StatusAluno) {
    if (novoStatus === "ativo") {
      setStatus("ativo");
      setInativacaoConfirmOpen(false);
      setLiberarAulasFuturas(false);
      return;
    }
    if (!aluno || aluno.status !== "ativo") {
      setStatus("inativo");
      return;
    }

    setCheckingInativacao(true);
    setError("");
    try {
      const agora = Date.now();
      const competencia = getCompetenciaAtual();
      const [todasAulas, pagamentos] = await Promise.all([
        getAulas(),
        getPagamentos(competencia),
      ]);
      const futuras = todasAulas.filter(
        (aula) =>
          aula.alunoId === aluno.id &&
          aula.status === "agendada" &&
          new Date(aula.dataHoraInicio).getTime() > agora
      );
      const pagtoPago = pagamentos.find(
        (pagamento) => pagamento.alunoId === aluno.id && pagamento.status === "pago"
      );
      const aulasDoCiclo = todasAulas.filter(
        (aula) =>
          aula.alunoId === aluno.id &&
          getCompetenciaFromIso(aula.dataHoraInicio) === competencia
      );
      const restantesNoCiclo = futuras.filter(
        (aula) => getCompetenciaFromIso(aula.dataHoraInicio) === competencia
      ).length;
      const totalAulasPlano = aluno.aulasNoPacote ?? aulasDoCiclo.length;
      const estimado =
        pagtoPago && totalAulasPlano > 0
          ? Math.round((pagtoPago.valor / totalAulasPlano) * restantesNoCiclo * 100) / 100
          : 0;

      setAulasFuturasAluno(futuras);
      setLiberarAulasFuturas(false);
      setCreditoDevolucaoEstimado(estimado);
      setCreditoDevolucaoDraft(formatCurrencyInput(estimado) || "0,00");
      setStatus("inativo");
      setInativacaoConfirmOpen(futuras.length > 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível verificar as aulas futuras.");
    } finally {
      setCheckingInativacao(false);
    }
  }

  // Se o localPadraoId ainda estiver vazio quando locais carregar, seleciona o primeiro
  useEffect(() => {
    if (open && !localPadraoId && locais.length > 0) {
      setLocalPadraoId(locais[0].id);
    }
  }, [open, localPadraoId, locais]);

  const sugestoesEncaixe: HorarioEncaixeOpcao[] = useMemo(() => {
    if (aluno || !localPadraoId) return [];
    return gerarOpcoesEncaixeDetalhadas({
      localId: localPadraoId,
      frequenciaSemanal,
      duracaoMinutos: 60,
      aulas: aulasExistentes,
      bloqueios: bloqueiosExistentes,
      alunos: alunosExistentes,
      locais,
      config: configPersonal,
    });
  }, [
    aluno,
    localPadraoId,
    frequenciaSemanal,
    aulasExistentes,
    bloqueiosExistentes,
    alunosExistentes,
    locais,
    configPersonal,
  ]);

  const opcoesVisiveis = showAllSugestoes
    ? sugestoesEncaixe
    : sugestoesEncaixe.slice(0, 3);

  // Dias clicáveis no modo manual: Seg a Sáb (e Dom se ativo na jornada)
  const diasDisponiveisManual = useMemo(() => {
    const domAtivo = getJornadaDoDia(configPersonal, "dom").ativo;
    return DIAS_SEMANA_LISTA.filter((d) => d.key !== "dom" || domAtivo);
  }, [configPersonal]);

  // Converte os dias + horários do modo manual em HorarioEncaixeOpcao (estritamente futuros)
  const manualOpcoesGeradas: HorarioEncaixeOpcao[] = useMemo(() => {
    const nowMs = Date.now();
    const orderKeys = DIAS_SEMANA_LISTA.map((d) => d.key);
    const orderedDays = [...manualSelectedDays].sort(
      (a, b) => orderKeys.indexOf(a) - orderKeys.indexOf(b)
    );

    return orderedDays.map((diaKey) => {
      const baseDay = weekDayByKey.get(diaKey) ?? weekDaysAtual[0];
      const horaStr = horarioDiferentePorDia
        ? manualHorasPorDia[diaKey] || manualHoraGlobal
        : manualHoraGlobal;
      const [h, m] = horaStr.split(":").map(Number);
      const startMin =
        (Number.isFinite(h) ? h : 7) * 60 + (Number.isFinite(m) ? m : 0);
      const endMin = startMin + 60;

      let dataObj = new Date(baseDay);
      dataObj.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
      while (dataObj.getTime() <= nowMs) {
        dataObj = addDays(dataObj, 7);
      }

      const diaInfo = DIAS_SEMANA_LISTA.find((d) => d.key === diaKey);
      return {
        id: `manual-${diaKey}-${minutesToHHMM(startMin)}`,
        dateKey: toDateKey(dataObj),
        diaCompleto: diaInfo?.labelCompleto ?? getDiaSemanaCapitalizado(dataObj),
        diaCurto: diaInfo?.label ?? formatWeekdayShort(dataObj),
        horaInicio: minutesToHHMM(startMin),
        horaFim: minutesToHHMM(endMin),
        dataHoraInicio: dataObj.toISOString(),
        duracaoMinutos: 60,
        mesmaAcademia: false,
        tempoDeslocamentoMin: 0,
        prioridade: 3,
        badgeTipo: "neutral",
        badgeTexto: "Manual",
        contextoRota: "Escolhido manualmente",
        usaPino: false,
        manual: true,
      };
    });
  }, [
    manualSelectedDays,
    horarioDiferentePorDia,
    manualHorasPorDia,
    manualHoraGlobal,
    weekDayByKey,
    weekDaysAtual,
  ]);

  // Validação exata de conflitos (total e parcial) via verificarConflitoHorario
  const { conflitosSobreposicao, avisosJornada } = useMemo(() => {
    if (scheduleMode !== "manual" || manualOpcoesGeradas.length === 0) {
      return { conflitosSobreposicao: [] as string[], avisosJornada: [] as string[] };
    }

    const sobreposicoes: string[] = [];
    const jornadaAvisos: string[] = [];

    for (const slot of manualOpcoesGeradas) {
      const slotStart = new Date(slot.dataHoraInicio);
      const slotEnd = new Date(
        slotStart.getTime() + slot.duracaoMinutos * 60_000
      );
      const diaKey = getDiaSemanaKey(slotStart);
      const startMin = slotStart.getHours() * 60 + slotStart.getMinutes();
      const endMin = startMin + slot.duracaoMinutos;

      // 1. Checagem exata de sobreposição com aulas e blocos protegidos
      const resConflito = verificarConflitoHorario({
        inicioNovo: slotStart,
        fimNovo: slotEnd,
        aulasExistentes,
        blocosRotina: configPersonal?.blocosRotina,
        alunos: alunosExistentes,
        locais,
        checarRecorrenciaPorDiaSemana: true,
      });

      if (resConflito.temConflito) {
        for (const det of resConflito.detalhes) {
          const alvo =
            det.tipo === "rotina" ? `bloco ${det.titulo}` : det.titulo;
          sobreposicoes.push(
            `${slot.diaCompleto} (${slot.horaInicio}–${slot.horaFim}) sobrepõe ${det.minutosSobrepostos} min com ${alvo} (${det.inicio}–${det.fim})`
          );
        }
      }

      // 2. Checagem de expediente/jornada
      const jornada = getJornadaDoDia(configPersonal, diaKey);
      if (!jornada.ativo) {
        jornadaAvisos.push(
          `${slot.diaCompleto} está desativado na sua jornada de trabalho`
        );
      } else {
        const expInicio = hhmmToMinutes(jornada.inicio);
        const expFim = hhmmToMinutes(jornada.fim);
        if (startMin < expInicio || endMin > expFim) {
          jornadaAvisos.push(
            `${slot.diaCompleto} às ${slot.horaInicio} está fora do seu expediente (${jornada.inicio}–${jornada.fim})`
          );
        }
      }
    }

    return {
      conflitosSobreposicao: Array.from(new Set(sobreposicoes)),
      avisosJornada: Array.from(new Set(jornadaAvisos)),
    };
  }, [
    scheduleMode,
    manualOpcoesGeradas,
    configPersonal,
    aulasExistentes,
    alunosExistentes,
    locais,
  ]);

  const temConflitoBloqueante =
    !aluno &&
    scheduleMode === "manual" &&
    agendar4Semanas &&
    manualOpcoesGeradas.length > 0 &&
    conflitosSobreposicao.length > 0;

  const slotsSelecionados = useMemo(() => {
    if (scheduleMode === "manual") return manualOpcoesGeradas;
    return sugestoesEncaixe.filter((s) => selectedSlotIds.includes(s.id));
  }, [scheduleMode, manualOpcoesGeradas, sugestoesEncaixe, selectedSlotIds]);

  const resumoHorarioFixo = useMemo(() => {
    if (slotsSelecionados.length === 0) return "";
    if (
      scheduleMode === "manual" &&
      !horarioDiferentePorDia &&
      manualSelectedDays.length === 5 &&
      (["seg", "ter", "qua", "qui", "sex"] as DiaSemanaKey[]).every((d) =>
        manualSelectedDays.includes(d)
      )
    ) {
      return `Seg a Sex • ${manualHoraGlobal}`;
    }
    const parts = slotsSelecionados.map((s) => `${s.diaCurto} ${s.horaInicio}`);
    if (parts.length === 1) return parts[0];
    return `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}`;
  }, [
    slotsSelecionados,
    scheduleMode,
    horarioDiferentePorDia,
    manualSelectedDays,
    manualHoraGlobal,
  ]);

  function toggleSlot(slotId: string) {
    setSelectedSlotIds((prev) =>
      prev.includes(slotId)
        ? prev.filter((id) => id !== slotId)
        : [...prev, slotId]
    );
  }

  function handleSelectFrequencia(freq: number) {
    setFrequenciaSemanal(freq);
    setSelectedSlotIds([]);
    setShowAllSugestoes(false);

    // Pré-seleção inteligente de dias para o modo manual
    const presets: Record<number, DiaSemanaKey[]> = {
      1: ["seg"],
      2: ["seg", "qua"],
      3: ["seg", "qua", "sex"],
      4: ["seg", "ter", "qui", "sex"],
      5: ["seg", "ter", "qua", "qui", "sex"],
      6: ["seg", "ter", "qua", "qui", "sex", "sab"],
    };
    setManualSelectedDays(presets[freq] ?? ["seg", "qua"]);

    // Para 4x, 5x ou 6x sem sugestões suficientes, já abre direto o modo manual
    if (freq >= 4 && sugestoesEncaixe.length < freq) {
      setScheduleMode("manual");
    }
  }

  function toggleManualDay(diaKey: DiaSemanaKey) {
    setManualSelectedDays((prev) =>
      prev.includes(diaKey)
        ? prev.filter((d) => d !== diaKey)
        : [...prev, diaKey]
    );
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const base64 = await comprimirImagemAvatar(file);
      setFotoUrl(base64);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar a imagem selecionada."
      );
    }
  }

  async function submitAluno(ignorarConflito = false) {
    setError("");

    if (checkingInativacao) {
      setError("Aguarde a verificação das aulas futuras antes de salvar.");
      return;
    }

    if (!ignorarConflito && temConflitoBloqueante) {
      scheduleSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return;
    }

    if (!nome.trim()) {
      setError("Informe o nome completo do aluno.");
      return;
    }

    const phoneDigits = stripNonDigits(whatsapp);
    if (phoneDigits.length < 10) {
      setError("Informe um número de WhatsApp válido com DDD.");
      return;
    }

    if (!localPadraoId) {
      setError("Selecione ou cadastre uma academia padrão.");
      return;
    }

    const parsedValor = parseCurrencyInput(valorPlano);
    if (!Number.isFinite(parsedValor) || parsedValor <= 0) {
      setError("Informe um valor de plano válido em R$.");
      return;
    }

    const parsedDia = Math.min(31, Math.max(1, parseInt(diaVencimento, 10) || 10));
    const parsedRegra = Math.max(0, parseInt(regraCancelamentoHoras, 10) || 4);
    const parsedPacote = Math.max(1, parseInt(aulasNoPacote, 10) || 10);
    const creditoDevolucaoFinal =
      status === "inativo"
        ? parseCurrencyInput(creditoDevolucaoDraft)
        : aluno?.creditoDevolucaoValor ?? 0;
    const novoCreditoPendente =
      creditoDevolucaoFinal > 0 &&
      (aluno?.status === "ativo" ||
        creditoDevolucaoFinal !== (aluno?.creditoDevolucaoValor ?? 0));

    const payload: Aluno = {
      id: aluno?.id ?? `alu-${Date.now()}`,
      nome: nome.trim(),
      fotoUrl: fotoUrl.trim() || undefined,
      whatsapp: phoneDigits,
      localPadraoId,
      tipoPlano,
      valorPlano: parsedValor,
      aulasNoPacote: tipoPlano === "pacote" ? parsedPacote : undefined,
      diaVencimento: parsedDia,
      formaPagamentoPadrao,
      regraCancelamentoHoras: parsedRegra,
      creditosReposicao: aluno?.creditosReposicao ?? 0,
      status,
      observacoesGerais: observacoesGerais.trim() || undefined,
      linkAulaOnline: isOnlineLocalId(localPadraoId) ? (linkAulaOnline.trim() || undefined) : undefined,
      creditoDevolucaoValor: creditoDevolucaoFinal,
      creditoDevolucaoDevolvidoEm: novoCreditoPendente
        ? undefined
        : aluno?.creditoDevolucaoDevolvidoEm,
    };

    try {
      const saved = await saveAluno(payload);

      if (status === "inativo" && liberarAulasFuturas && aulasFuturasAluno.length > 0) {
        await saveAulas(
          aulasFuturasAluno.map((aula) => ({ ...aula, status: "cancelada_personal" }))
        );
      }

      // Se for novo aluno, tiver horários escolhidos e o switch de agendar 4 semanas estiver ativo
      if (!aluno && slotsSelecionados.length > 0 && agendar4Semanas) {
        const now = Date.now();
        const novasAulas: Aula[] = [];
        slotsSelecionados.forEach((slot, slotIdx) => {
          let baseDate = new Date(slot.dataHoraInicio);
          // Garante estritamente futuro: se já passou, avança para a próxima semana
          while (baseDate.getTime() <= Date.now()) {
            baseDate = addDays(baseDate, 7);
          }
          for (let week = 0; week < 4; week++) {
            novasAulas.push({
              id: `aul-${now}-${slotIdx}-${week}`,
              alunoId: saved.id,
              localId: saved.localPadraoId,
              linkAulaOnline: saved.linkAulaOnline,
              dataHoraInicio: addDays(baseDate, week * 7).toISOString(),
              duracaoMinutos: slot.duracaoMinutos,
              status: "agendada",
              observacoes: slot.manual
                ? "Horário fixo definido no cadastro"
                : "Encaixe sugerido no cadastro",
            });
          }
        });
        if (novasAulas.length > 0) {
          await saveAulas(novasAulas);
        }
      }

      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o aluno no servidor."
      );
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitAluno(false);
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={aluno ? "Editar aluno" : "Novo aluno"}
        subtitle="Preencha os dados operacionais e o plano contratado"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl bg-sand-warm px-3.5 py-2.5 text-xs font-medium text-amber-dark">
              {error}
            </div>
          )}

          {/* Foto opcional */}
          <div className="flex items-center gap-3.5 rounded-2xl bg-canvas p-3">
            <AlunoAvatar nome={nome || "Novo Aluno"} fotoUrl={fotoUrl} size="md" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                >
                  Enviar foto
                </Button>
                {fotoUrl && (
                  <button
                    type="button"
                    onClick={() => setFotoUrl("")}
                    aria-label="Remover foto"
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-ink-muted hover:text-amber-brand transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <input
                type="url"
                value={fotoUrl.startsWith("data:") ? "" : fotoUrl}
                onChange={(e) => setFotoUrl(e.target.value)}
                placeholder="Ou cole a URL da foto (opcional)"
                className="w-full rounded-lg bg-surface px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/30"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Nome completo
            </label>
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Mariana Oliveira"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              WhatsApp
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={whatsapp}
              onChange={(e) => setWhatsapp(formatWhatsappMask(e.target.value))}
              placeholder="(11) 99999-9999"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          {/* Academia padrão + Novo local */}
          <div className="space-y-2.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Modalidade padrão
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isOnlineLocalId(localPadraoId)) {
                      setLocalPadraoId(locais[0]?.id ?? "");
                      setSelectedSlotIds([]);
                    }
                  }}
                  className={[
                    "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors border",
                    !isOnlineLocalId(localPadraoId)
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
                    setLocalPadraoId(ONLINE_LOCAL_ID);
                    setSelectedSlotIds([]);
                  }}
                  className={[
                    "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors border",
                    isOnlineLocalId(localPadraoId)
                      ? "bg-sky-50 text-sky-700 border-sky-300"
                      : "bg-canvas text-ink-secondary border-transparent hover:bg-sky-50/60",
                  ].join(" ")}
                >
                  <Video className="h-3.5 w-3.5" />
                  Online
                </button>
              </div>
            </div>

            {!isOnlineLocalId(localPadraoId) ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-ink-secondary">
                    Academia padrão
                  </label>
                  <button
                    type="button"
                    onClick={() => setNovoLocalOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Novo local
                  </button>
                </div>
                <select
                  value={localPadraoId}
                  onChange={(e) => {
                    setLocalPadraoId(e.target.value);
                    setSelectedSlotIds([]);
                  }}
                  className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                >
                  <option value="">Selecione a academia...</option>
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
                  Link fixo da chamada (opcional)
                </label>
                <input
                  type="url"
                  value={linkAulaOnline}
                  onChange={(e) => setLinkAulaOnline(e.target.value)}
                  placeholder="https://meet.google.com/... ou Zoom"
                  className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                />
                <p className="text-[11px] text-ink-muted">
                  Aulas online têm deslocamento zero e não entram na rota do mapa.
                </p>
              </div>
            )}
          </div>

                    {/* Tipo de plano */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Tipo de plano
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {PLANO_OPTIONS.map((opt) => {
                const active = tipoPlano === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTipoPlano(opt.value)}
                    className={[
                      "rounded-xl px-2 py-2.5 text-xs font-semibold transition-colors",
                      active
                        ? "bg-mint-soft text-emerald-brand border border-emerald-brand/40"
                        : "bg-canvas text-ink-secondary border border-transparent hover:bg-mint-soft/40",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={[
              "grid gap-2.5",
              tipoPlano === "pacote" ? "grid-cols-2" : "grid-cols-1",
            ].join(" ")}
          >
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Valor do plano
              </label>
              <CurrencyInput
                value={valorPlano}
                onChange={setValorPlano}
                placeholder="1.200,00"
              />
            </div>

            {tipoPlano === "pacote" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-secondary">
                  Aulas no pacote
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={aulasNoPacote}
                  onChange={(e) => setAulasNoPacote(e.target.value)}
                  placeholder="10"
                  className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm tabular-nums text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Dia de vencimento
              </label>
              <input
                type="number"
                min="1"
                max="31"
                value={diaVencimento}
                onChange={(e) => setDiaVencimento(e.target.value)}
                className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Cancelamento (horas)
              </label>
              <input
                type="number"
                min="0"
                max="72"
                value={regraCancelamentoHoras}
                onChange={(e) => setRegraCancelamentoHoras(e.target.value)}
                className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>
          </div>

          {/* Forma de pagamento */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Forma de pagamento
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {FORMA_PAGAMENTO_OPTIONS.map((opt) => {
                const active = formaPagamentoPadrao === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFormaPagamentoPadrao(opt.value)}
                    className={[
                      "rounded-xl px-1.5 py-2 text-[11px] font-semibold transition-colors",
                      active
                        ? "bg-mint-soft text-emerald-brand border border-emerald-brand/40"
                        : "bg-canvas text-ink-secondary border border-transparent hover:bg-mint-soft/40",
                    ].join(" ")}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Foco / Observação rápida do aluno */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Foco / Observação rápida (opcional)
            </label>
            <input
              type="text"
              value={observacoesGerais}
              onChange={(e) => setObservacoesGerais(e.target.value)}
              placeholder="Ex: Hipertrofia • Atenção joelho esquerdo"
              className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
            />
          </div>

          {/* =================================================================
              SEÇÃO: FREQUÊNCIA E ESCOLHA DE HORÁRIOS (somente para novo aluno)
             ================================================================= */}
          {!aluno && (
            <div
              ref={scheduleSectionRef}
              className="rounded-2xl bg-canvas p-4 space-y-3.5"
            >
              {/* 1. Cabeçalho e Frequência Semanal (1x a 6x/sem) */}
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-emerald-brand shrink-0" />
                      <h3 className="text-sm font-bold tracking-tight text-ink-primary">
                        Frequência e horários
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Escolha quantas vezes na semana e defina os horários
                    </p>
                  </div>

                  <span className="shrink-0 text-xs font-semibold tabular-nums text-emerald-brand">
                    {slotsSelecionados.length} de {frequenciaSemanal}
                  </span>
                </div>

                {/* Pílulas compactas 1x a 6x/sem */}
                <div className="grid grid-cols-6 gap-1">
                  {[1, 2, 3, 4, 5, 6].map((freq) => {
                    const active = frequenciaSemanal === freq;
                    return (
                      <button
                        key={freq}
                        type="button"
                        onClick={() => handleSelectFrequencia(freq)}
                        className={[
                          "rounded-full py-1.5 text-xs font-semibold tabular-nums transition-colors",
                          active
                            ? "bg-forest text-white shadow-sm"
                            : "bg-surface text-ink-secondary hover:bg-mint-soft/70",
                        ].join(" ")}
                      >
                        {freq}x
                      </button>
                    );
                  })}
                </div>

                {/* 2. Alternador: Sugestões da Rota | Escolher Manualmente */}
                <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setScheduleMode("sugestoes")}
                    className={[
                      "flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold leading-tight transition-colors",
                      scheduleMode === "sugestoes"
                        ? "bg-forest text-white shadow-sm"
                        : "text-ink-secondary hover:text-ink-primary",
                    ].join(" ")}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Sugestões da Rota
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleMode("manual")}
                    className={[
                      "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors",
                      scheduleMode === "manual"
                        ? "bg-forest text-white shadow-sm"
                        : "text-ink-secondary hover:text-ink-primary",
                    ].join(" ")}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                    Escolher Manualmente
                  </button>
                </div>
              </div>

              {/* Aviso se ainda não escolheu a academia */}
              {!localPadraoId ? (
                <div className="rounded-2xl bg-sand-warm border border-sand-border/80 px-4 py-3 text-xs font-medium text-amber-dark">
                  Selecione a academia acima para ver os encaixes ideais
                </div>
              ) : scheduleMode === "sugestoes" ? (
                <div className="space-y-2.5">
                  {opcoesVisiveis.length === 0 ? (
                    <div className="rounded-2xl bg-surface p-4 text-center space-y-2">
                      <p className="text-xs text-ink-secondary">
                        Sem sugestões automáticas disponíveis nesta semana.
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setScheduleMode("manual")}
                      >
                        Montar horários manualmente
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {opcoesVisiveis.map((slot) => {
                        const checked = selectedSlotIds.includes(slot.id);
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => toggleSlot(slot.id)}
                            className={[
                              "w-full rounded-2xl p-3.5 text-left transition-all border",
                              checked
                                ? "bg-mint-soft/60 border-emerald-brand shadow-sm"
                                : "bg-surface border-slate-200/80 hover:border-mint-border",
                            ].join(" ")}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="text-[13px] font-bold text-ink-primary tabular-nums">
                                    {slot.diaCompleto} • {slot.horaInicio} –{" "}
                                    {slot.horaFim}
                                  </span>

                                  <Badge variant={slot.badgeTipo}>
                                    {slot.badgeTexto}
                                  </Badge>
                                </div>

                                <p className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
                                  {slot.usaPino ? (
                                    <MapPin className="h-3 w-3 shrink-0 text-emerald-brand" />
                                  ) : (
                                    <Clock className="h-3 w-3 shrink-0 text-ink-muted" />
                                  )}
                                  <span className="truncate">
                                    {slot.contextoRota}
                                  </span>
                                </p>
                              </div>

                              <span
                                className={[
                                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                  checked
                                    ? "bg-emerald-brand border-emerald-brand text-white"
                                    : "border-slate-300 bg-surface",
                                ].join(" ")}
                              >
                                {checked && (
                                  <Check className="h-3 w-3" strokeWidth={3} />
                                )}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {sugestoesEncaixe.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllSugestoes((v) => !v)}
                      className="flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-semibold text-emerald-brand hover:bg-mint-soft/50 transition-colors"
                    >
                      {showAllSugestoes ? (
                        <>
                          Ver menos horários
                          <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Ver mais horários ({sugestoesEncaixe.length - 3})
                          <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                /* 3. MODO MANUAL RÁPIDO */
                <div className="space-y-3.5">
                  {/* Passo 1 — Dias da semana */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-ink-primary">
                        1. Dias da semana
                      </span>
                      <span className="text-[11px] font-semibold tabular-nums text-emerald-brand">
                        {manualSelectedDays.length} de {frequenciaSemanal} dias
                        selecionados
                      </span>
                    </div>

                    <div
                      className={[
                        "grid gap-1.5",
                        diasDisponiveisManual.length === 7
                          ? "grid-cols-7"
                          : "grid-cols-6",
                      ].join(" ")}
                    >
                      {diasDisponiveisManual.map((d) => {
                        const active = manualSelectedDays.includes(d.key);
                        return (
                          <button
                            key={d.key}
                            type="button"
                            onClick={() => toggleManualDay(d.key)}
                            className={[
                              "rounded-xl py-2 text-xs font-semibold transition-colors border",
                              active
                                ? "bg-emerald-brand text-white border-emerald-brand shadow-sm"
                                : "bg-surface text-ink-secondary border-slate-200/80 hover:border-mint-border",
                            ].join(" ")}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Passo 2 — Definição de Horário (2 modos) */}
                  {manualSelectedDays.length > 0 && (
                    <div className="space-y-2.5 rounded-2xl bg-surface p-3.5 border border-slate-200/80">
                      <span className="text-xs font-semibold text-ink-primary">
                        2. Horário das aulas
                      </span>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHorarioDiferentePorDia(false)}
                          className={[
                            "rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-colors border text-left",
                            !horarioDiferentePorDia
                              ? "bg-mint-soft text-emerald-brand border-emerald-brand/40"
                              : "bg-canvas text-ink-secondary border-transparent",
                          ].join(" ")}
                        >
                          Mesmo horário em todos os dias
                        </button>

                        <button
                          type="button"
                          onClick={() => setHorarioDiferentePorDia(true)}
                          className={[
                            "rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-colors border text-left",
                            horarioDiferentePorDia
                              ? "bg-mint-soft text-emerald-brand border-emerald-brand/40"
                              : "bg-canvas text-ink-secondary border-transparent",
                          ].join(" ")}
                        >
                          Horário diferente por dia
                        </button>
                      </div>

                      {!horarioDiferentePorDia ? (
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <span className="text-xs text-ink-secondary">
                            Horário fixo para os {manualSelectedDays.length}{" "}
                            {manualSelectedDays.length === 1 ? "dia" : "dias"}:
                          </span>
                          <input
                            type="time"
                            value={manualHoraGlobal}
                            onChange={(e) => {
                              const val = e.target.value;
                              setManualHoraGlobal(val);
                              setManualHorasPorDia((prev) => {
                                const next = { ...prev };
                                manualSelectedDays.forEach((k) => {
                                  next[k] = val;
                                });
                                return next;
                              });
                            }}
                            className="rounded-xl bg-canvas px-3 py-2 text-sm font-bold tabular-nums text-forest focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                          />
                        </div>
                      ) : (
                        <div className="space-y-1.5 pt-1">
                          {manualOpcoesGeradas.map((slot) => {
                            const diaKey = getDiaSemanaKey(
                              new Date(slot.dataHoraInicio)
                            );
                            return (
                              <div
                                key={diaKey}
                                className="flex items-center justify-between gap-2 rounded-xl bg-canvas px-3 py-1.5"
                              >
                                <span className="text-xs font-semibold text-ink-primary">
                                  {slot.diaCompleto}
                                </span>
                                <input
                                  type="time"
                                  value={
                                    manualHorasPorDia[diaKey] ||
                                    manualHoraGlobal
                                  }
                                  onChange={(e) =>
                                    setManualHorasPorDia((prev) => ({
                                      ...prev,
                                      [diaKey]: e.target.value,
                                    }))
                                  }
                                  className="rounded-lg bg-surface px-2.5 py-1 text-xs font-bold tabular-nums text-forest focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4. Validação Exata de Conflitos (Sobreposição Total/Parcial + Jornada) */}
                  {manualSelectedDays.length > 0 && (
                    <div className="space-y-2">
                      {conflitosSobreposicao.length > 0 && (
                        <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-3 text-red-800 space-y-1.5">
                          <div className="flex items-center gap-2 text-xs font-bold text-red-800">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                            <span>Conflito de horário detectado</span>
                          </div>
                          <div className="space-y-1 pl-6">
                            {conflitosSobreposicao.map((msg, idx) => (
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

                      {avisosJornada.length > 0 && (
                        <div className="rounded-2xl bg-sand-warm border border-sand-border px-3.5 py-2.5 space-y-1">
                          {avisosJornada.map((msg, idx) => (
                            <p
                              key={idx}
                              className="flex items-start gap-2 text-xs font-medium text-amber-dark leading-snug"
                            >
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-brand" />
                              <span>{msg}</span>
                            </p>
                          ))}
                        </div>
                      )}

                      {conflitosSobreposicao.length === 0 &&
                        avisosJornada.length === 0 && (
                          <div className="flex items-center gap-2 rounded-2xl bg-mint-soft border border-mint-border/80 px-3.5 py-2.5 text-xs font-semibold text-emerald-brand">
                            <Check className="h-4 w-4 shrink-0" />
                            <span>
                              Todos os horários selecionados estão livres na sua
                              agenda
                            </span>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}

              {/* Faixa resumo da seleção em Menta (ambos os modos) */}
              {localPadraoId && slotsSelecionados.length > 0 && (
                <div className="rounded-2xl bg-mint-soft border border-mint-border/80 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-forest">
                    <CalendarCheck2 className="h-4 w-4 shrink-0 text-emerald-brand" />
                    <span className="tabular-nums">
                      Horário fixo: {resumoHorarioFixo}
                    </span>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-2.5 pt-2 border-t border-mint-border/70">
                    <span className="text-[11px] font-medium text-ink-secondary leading-snug">
                      Já agendar as próximas 4 semanas automaticamente ao salvar
                    </span>
                    <input
                      type="checkbox"
                      checked={agendar4Semanas}
                      onChange={(e) => setAgendar4Semanas(e.target.checked)}
                      className="h-4 w-4 shrink-0 accent-emerald-brand rounded"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Status */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Status do aluno
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["ativo", "inativo"] as StatusAluno[]).map((st) => {
                const active = status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void handleStatusChange(st)}
                    disabled={checkingInativacao}
                    className={[
                      "rounded-xl py-2.5 text-xs font-semibold transition-colors capitalize",
                      active
                        ? st === "ativo"
                          ? "bg-mint-soft text-emerald-brand border border-emerald-brand/40"
                          : "bg-sand-warm text-amber-dark border border-sand-border"
                        : "bg-canvas text-ink-secondary border border-transparent",
                    ].join(" ")}
                  >
                    {st === "ativo" ? "Ativo" : "Inativo"}
                  </button>
                );
              })}
            </div>
            {checkingInativacao && (
              <p className="text-[11px] text-ink-muted">Verificando aulas futuras e o pagamento do ciclo...</p>
            )}
            {status === "inativo" && (
                <div className="rounded-xl border border-sand-border bg-sand-warm p-3 space-y-2">
                  <p className="text-xs font-semibold text-amber-dark">
                    Estimativa de crédito a devolver: R$ {formatCurrencyInput(creditoDevolucaoEstimado) || "0,00"}
                  </p>
                  <label className="block text-[11px] font-medium text-ink-secondary">
                    Ajuste o valor final antes de salvar (ou deixe 0,00)
                  </label>
                  <CurrencyInput
                    value={creditoDevolucaoDraft}
                    onChange={setCreditoDevolucaoDraft}
                    aria-label="Valor do crédito a devolver"
                  />
                </div>
              )}
          </div>

          {temConflitoBloqueante ? (
            <div className="space-y-2.5 pt-2">
              <div className="flex gap-2.5">
                <Button variant="ghost" size="md" fullWidth onClick={onClose}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  fullWidth
                  onClick={() =>
                    scheduleSectionRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "center",
                    })
                  }
                  className="bg-emerald-brand hover:bg-emerald-hover"
                >
                  Ajustar horários acima
                </Button>
              </div>
              <button
                type="button"
                onClick={() => void submitAluno(true)}
                disabled={checkingInativacao}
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
                disabled={checkingInativacao}
                className="bg-emerald-brand hover:bg-emerald-hover"
              >
                {aluno
                  ? "Salvar alterações"
                  : slotsSelecionados.length > 0 && agendar4Semanas
                    ? `Cadastrar e agendar (${slotsSelecionados.length})`
                    : "Cadastrar aluno"}
              </Button>
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={inativacaoConfirmOpen}
        onClose={() => {
          setInativacaoConfirmOpen(false);
          setStatus("ativo");
        }}
        title="Aluno com aulas futuras"
        subtitle={`${aulasFuturasAluno.length} ${aulasFuturasAluno.length === 1 ? "aula agendada" : "aulas agendadas"}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-secondary">
            Ao inativar, deseja liberar esses horários na agenda ou manter as aulas agendadas?
          </p>
          <div className="rounded-2xl bg-sand-warm p-3 space-y-2">
            <p className="text-xs font-semibold text-amber-dark">
              Estimativa de crédito a devolver: R$ {formatCurrencyInput(creditoDevolucaoEstimado) || "0,00"}
            </p>
            <label className="block text-[11px] font-medium text-ink-secondary">
              Você pode ajustar o valor:
            </label>
            <CurrencyInput
              value={creditoDevolucaoDraft}
              onChange={setCreditoDevolucaoDraft}
              aria-label="Valor editável do crédito a devolver"
            />
            <p className="text-[10px] text-ink-muted">
              Estimativa proporcional ao pagamento do ciclo atual e às aulas futuras ainda não realizadas.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setLiberarAulasFuturas(true);
                setInativacaoConfirmOpen(false);
              }}
              className="bg-emerald-brand hover:bg-emerald-hover"
            >
              Liberar horários
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setLiberarAulasFuturas(false);
                setInativacaoConfirmOpen(false);
              }}
            >
              Manter aulas
            </Button>
          </div>
        </div>
      </Modal>

      <LocaisModal
        open={novoLocalOpen}
        onClose={() => setNovoLocalOpen(false)}
        initialMode="create"
        onLocalCreated={(novoLocal) => {
          setLocalPadraoId(novoLocal.id);
        }}
      />
    </>
  );
}
