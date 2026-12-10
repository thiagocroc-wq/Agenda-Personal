"use client";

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
  X,
} from "lucide-react";
import {
  Aluno,
  Aula,
  BloqueioHorario,
  ConfiguracoesPersonal,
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
  saveAluno,
  saveAulas,
} from "@/services/database";
import { calcularDeslocamento } from "@/services/routing";
import {
  addDays,
  formatCurrencyInput,
  formatWeekdayShort,
  formatWhatsappMask,
  getDiaSemanaKey,
  getJornadaDoDia,
  getWeekDays,
  hhmmToMinutes,
  isoToDateKey,
  parseCurrencyInput,
  stripNonDigits,
  toDateKey,
} from "@/lib/format";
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
  const localAlvo = locaisMap.get(localId);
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
        (a.status === "agendada" || a.status === "realizada")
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
  const [novoLocalOpen, setNovoLocalOpen] = useState(false);
  const [error, setError] = useState("");

  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [fotoUrl, setFotoUrl] = useState("");
  const [localPadraoId, setLocalPadraoId] = useState("");
  const [tipoPlano, setTipoPlano] = useState<TipoPlanoAluno>("mensalidade");
  const [valorPlano, setValorPlano] = useState("");
  const [aulasNoPacote, setAulasNoPacote] = useState("10");
  const [diaVencimento, setDiaVencimento] = useState("10");
  const [formaPagamentoPadrao, setFormaPagamentoPadrao] =
    useState<FormaPagamento>("pix");
  const [regraCancelamentoHoras, setRegraCancelamentoHoras] = useState("4");
  const [status, setStatus] = useState<StatusAluno>("ativo");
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

  // Escolha manual de dia e horário
  const [manualFormOpen, setManualFormOpen] = useState(false);
  const [manualDiaIdx, setManualDiaIdx] = useState(0);
  const [manualHora, setManualHora] = useState("08:00");
  const [manualSlots, setManualSlots] = useState<HorarioEncaixeOpcao[]>([]);

  const weekDaysAtual = useMemo(() => getWeekDays(new Date()), []);

  // Reseta formulário APENAS quando o modal abre ou muda o aluno editado
  // (NÃO depende de `locais`, preservando 100% dos dados ao cadastrar novo local!)
  useEffect(() => {
    if (!open) return;
    setError("");
    setSelectedSlotIds([]);
    setManualSlots([]);
    setShowAllSugestoes(false);
    setManualFormOpen(false);
    setAgendar4Semanas(true);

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
      setObservacoesGerais(aluno.observacoesGerais ?? "");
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
      setObservacoesGerais("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, aluno?.id]);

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

  const todasOpcoes = useMemo(
    () => [...sugestoesEncaixe, ...manualSlots],
    [sugestoesEncaixe, manualSlots]
  );

  const slotsSelecionados = useMemo(
    () => todasOpcoes.filter((s) => selectedSlotIds.includes(s.id)),
    [todasOpcoes, selectedSlotIds]
  );

  const resumoHorarioFixo = useMemo(() => {
    if (slotsSelecionados.length === 0) return "";
    const parts = slotsSelecionados.map((s) => `${s.diaCurto} ${s.horaInicio}`);
    if (parts.length === 1) return parts[0];
    return `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}`;
  }, [slotsSelecionados]);

  function toggleSlot(slotId: string) {
    setSelectedSlotIds((prev) =>
      prev.includes(slotId)
        ? prev.filter((id) => id !== slotId)
        : [...prev, slotId]
    );
  }

  function handleAddManualSlot() {
    const dia = weekDaysAtual[manualDiaIdx] ?? weekDaysAtual[0];
    const [h, m] = manualHora.split(":").map(Number);
    const startMin =
      (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
    const endMin = startMin + 60;
    let dataObj = new Date(dia);
    dataObj.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
    // Garante horário estritamente futuro (+7 dias se já passou)
    while (dataObj.getTime() <= Date.now()) {
      dataObj = addDays(dataObj, 7);
    }

    const id = `manual-${toDateKey(dataObj)}-${minutesToHHMM(startMin)}`;
    if (!todasOpcoes.some((o) => o.id === id)) {
      const novoSlot: HorarioEncaixeOpcao = {
        id,
        dateKey: toDateKey(dataObj),
        diaCompleto: getDiaSemanaCapitalizado(dataObj),
        diaCurto:
          formatWeekdayShort(dataObj).charAt(0).toUpperCase() +
          formatWeekdayShort(dataObj).slice(1),
        horaInicio: minutesToHHMM(startMin),
        horaFim: minutesToHHMM(endMin),
        dataHoraInicio: dataObj.toISOString(),
        duracaoMinutos: 60,
        mesmaAcademia: false,
        tempoDeslocamentoMin: 0,
        prioridade: 3,
        badgeTipo: "neutral",
        badgeTexto: "Horário manual",
        contextoRota: "Escolhido manualmente por você",
        usaPino: false,
        manual: true,
      };
      setManualSlots((prev) => [...prev, novoSlot]);
    }

    setSelectedSlotIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setManualFormOpen(false);
  }

  function handleRemoveManualSlot(slotId: string) {
    setManualSlots((prev) => prev.filter((s) => s.id !== slotId));
    setSelectedSlotIds((prev) => prev.filter((id) => id !== slotId));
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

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
    };

    try {
      const saved = await saveAluno(payload);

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
                setManualSlots([]);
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
              SEÇÃO: MELHORES HORÁRIOS NA SUA ROTA (somente para novo aluno)
             ================================================================= */}
          {!aluno && (
            <div className="rounded-2xl bg-canvas p-4 space-y-3.5">
              {/* 1. Cabeçalho e Frequência Semanal */}
              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-emerald-brand shrink-0" />
                    <h3 className="text-sm font-bold tracking-tight text-ink-primary">
                      Melhores horários na sua rota
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Baseado na academia escolhida e nos seus intervalos livres
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3].map((freq) => {
                      const active = frequenciaSemanal === freq;
                      return (
                        <button
                          key={freq}
                          type="button"
                          onClick={() => {
                            setFrequenciaSemanal(freq);
                            setSelectedSlotIds([]);
                            setShowAllSugestoes(false);
                          }}
                          className={[
                            "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                            active
                              ? "bg-forest text-white shadow-sm"
                              : "bg-surface text-ink-secondary hover:bg-mint-soft/70",
                          ].join(" ")}
                        >
                          {freq}x/sem
                        </button>
                      );
                    })}
                  </div>

                  <span className="text-xs font-semibold tabular-nums text-emerald-brand">
                    {slotsSelecionados.length} de {frequenciaSemanal}{" "}
                    {slotsSelecionados.length === 1
                      ? "selecionado"
                      : "selecionados"}
                  </span>
                </div>
              </div>

              {/* Aviso se ainda não escolheu a academia */}
              {!localPadraoId ? (
                <div className="rounded-2xl bg-sand-warm border border-sand-border/80 px-4 py-3 text-xs font-medium text-amber-dark">
                  Selecione a academia acima para ver os encaixes ideais
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* 2. Cards de Sugestão clicáveis */}
                  {opcoesVisiveis.length === 0 ? (
                    <div className="rounded-2xl bg-surface p-4 text-center text-xs text-ink-secondary">
                      Sem horários livres dentro da sua jornada esta semana.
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
                                {/* Linha 1: Dia + faixa horária + badge */}
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="text-[13px] font-bold text-ink-primary tabular-nums">
                                    {slot.diaCompleto} • {slot.horaInicio} –{" "}
                                    {slot.horaFim}
                                  </span>

                                  <Badge variant={slot.badgeTipo}>
                                    {slot.badgeTexto}
                                  </Badge>
                                </div>

                                {/* Linha 2: Contexto real da rota */}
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

                              {/* Círculo de seleção à direita */}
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

                  {/* Horários manuais adicionados */}
                  {manualSlots.length > 0 && (
                    <div className="space-y-2">
                      {manualSlots.map((slot) => {
                        const checked = selectedSlotIds.includes(slot.id);
                        return (
                          <div
                            key={slot.id}
                            className={[
                              "flex items-center justify-between gap-2 rounded-2xl p-3 border",
                              checked
                                ? "bg-mint-soft/60 border-emerald-brand"
                                : "bg-surface border-slate-200/80",
                            ].join(" ")}
                          >
                            <div className="min-w-0">
                              <p className="text-[13px] font-bold text-ink-primary tabular-nums">
                                {slot.diaCompleto} • {slot.horaInicio} –{" "}
                                {slot.horaFim}
                              </p>
                              <p className="text-[11px] text-ink-secondary">
                                {slot.contextoRota}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveManualSlot(slot.id)}
                              aria-label="Remover horário manual"
                              className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-ink-muted hover:text-amber-dark"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Botão Ver mais horários (expande até 6) */}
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

                  {/* 3. Faixa resumo da seleção em Menta */}
                  {slotsSelecionados.length > 0 && (
                    <div className="rounded-2xl bg-mint-soft border border-mint-border/80 p-3.5 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-forest">
                        <CalendarCheck2 className="h-4 w-4 shrink-0 text-emerald-brand" />
                        <span className="tabular-nums">
                          Horário fixo: {resumoHorarioFixo}
                        </span>
                      </div>

                      <label className="flex cursor-pointer items-center justify-between gap-2.5 pt-2 border-t border-mint-border/70">
                        <span className="text-[11px] font-medium text-ink-secondary leading-snug">
                          Já agendar as próximas 4 semanas automaticamente ao
                          salvar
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

                  {/* Link discreto para escolher dia e horário manualmente */}
                  <div className="pt-0.5">
                    {!manualFormOpen ? (
                      <button
                        type="button"
                        onClick={() => setManualFormOpen(true)}
                        className="w-full text-center text-xs font-semibold text-ink-secondary hover:text-emerald-brand transition-colors py-1"
                      >
                        + Escolher dia e horário manualmente
                      </button>
                    ) : (
                      <div className="rounded-2xl bg-surface p-3 border border-slate-200/80 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-ink-primary">
                            Adicionar horário manual
                          </span>
                          <button
                            type="button"
                            onClick={() => setManualFormOpen(false)}
                            className="text-xs text-ink-muted hover:text-ink-primary"
                          >
                            Fechar
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={manualDiaIdx}
                            onChange={(e) =>
                              setManualDiaIdx(Number(e.target.value))
                            }
                            className="rounded-xl bg-canvas px-3 py-2 text-xs font-semibold text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                          >
                            {weekDaysAtual.map((d, idx) => (
                              <option key={toDateKey(d)} value={idx}>
                                {getDiaSemanaCapitalizado(d)}
                              </option>
                            ))}
                          </select>

                          <input
                            type="time"
                            value={manualHora}
                            onChange={(e) => setManualHora(e.target.value)}
                            className="rounded-xl bg-canvas px-3 py-2 text-xs font-semibold tabular-nums text-ink-primary focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
                          />
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={handleAddManualSlot}
                          leftIcon={<Plus className="h-3.5 w-3.5" />}
                        >
                          Adicionar horário
                        </Button>
                      </div>
                    )}
                  </div>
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
                    onClick={() => setStatus(st)}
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
          </div>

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
              {aluno
                ? "Salvar alterações"
                : slotsSelecionados.length > 0 && agendar4Semanas
                  ? `Cadastrar e agendar (${slotsSelecionados.length})`
                  : "Cadastrar aluno"}
            </Button>
          </div>
        </form>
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
