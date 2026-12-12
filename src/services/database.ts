import { ONLINE_LOCAL_ID, ONLINE_LOCAL_LABEL } from "@/lib/online-mode";
import {
  Aluno,
  Aula,
  BlocoRotina,
  BloqueioHorario,
  ConfiguracoesPersonal,
  DiaSemanaKey,
  FormaPagamento,
  Local,
  Pagamento,
  PreferenciasNotificacoes,
  ResumoPublicoAluno,
  RotaFitDatabaseState,
  StatusAula,
} from "@/types";
import {
  buildDefaultJornadaSemanal,
  getCompetenciaAtual,
  getWeekDays,
  toDateKey,
} from "@/lib/format";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

const STORAGE_KEY = "rota_fit_db_v1";
const USER_CACHE_PREFIX = "rotafit_cache_";
const IMPORT_DISMISSED_KEY = "rota_fit_import_done_v1";
export const DB_UPDATED_EVENT = "rota-fit-db-updated";

const SEED_LOCAL_IDS = new Set([
  "loc-smartfit",
  "loc-bodytech",
  "loc-condominio",
]);
const SEED_ALUNO_IDS = new Set([
  "alu-camila",
  "alu-rafael",
  "alu-juliana",
  "alu-bruno",
  "alu-fernanda",
  "alu-lucas",
]);

function generateUuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function makeLocalIso(date: Date, hour: number, minute: number = 0): string {
  const d = new Date(date);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const DEFAULT_DIAS_TRABALHO: DiaSemanaKey[] = [
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sab",
];

function buildDefaultBlocosRotina(): BlocoRotina[] {
  return [
    {
      id: "rot-almoco",
      titulo: "Almoço",
      categoria: "almoco",
      diasSemana: ["seg", "ter", "qua", "qui", "sex"],
      horaInicio: "12:00",
      horaFim: "13:30",
      ativo: true,
    },
    {
      id: "rot-escola",
      titulo: "Buscar filho na escola",
      categoria: "familia",
      diasSemana: ["seg", "qua", "sex"],
      horaInicio: "17:00",
      horaFim: "17:45",
      ativo: true,
    },
  ];
}

export function buildDefaultPreferenciasNotificacoes(): PreferenciasNotificacoes {
  return {
    ativadasNoAparelho: false,
    recebimentosDoDia: { ativo: true, horario: "06:00" },
    atrasoPagamento: { ativo: true, horario: "08:00" },
    resumoAgendaMatinal: { ativo: true },
    alertaTransito: { ativo: true, antecedenciaMinutos: 30 },
    checkinEsquecido: { ativo: true },
    acumuloReposicao: { ativo: true },
  };
}

export function normalizePreferenciasNotificacoes(
  raw?: Partial<PreferenciasNotificacoes> | null
): PreferenciasNotificacoes {
  const def = buildDefaultPreferenciasNotificacoes();
  if (!raw || typeof raw !== "object") return def;
  return {
    ativadasNoAparelho: Boolean(raw.ativadasNoAparelho),
    recebimentosDoDia: {
      ativo: raw.recebimentosDoDia?.ativo ?? def.recebimentosDoDia.ativo,
      horario: raw.recebimentosDoDia?.horario || def.recebimentosDoDia.horario,
    },
    atrasoPagamento: {
      ativo: raw.atrasoPagamento?.ativo ?? def.atrasoPagamento.ativo,
      horario: raw.atrasoPagamento?.horario || def.atrasoPagamento.horario,
    },
    resumoAgendaMatinal: {
      ativo: raw.resumoAgendaMatinal?.ativo ?? def.resumoAgendaMatinal.ativo,
    },
    alertaTransito: {
      ativo: raw.alertaTransito?.ativo ?? def.alertaTransito.ativo,
      antecedenciaMinutos:
        typeof raw.alertaTransito?.antecedenciaMinutos === "number"
          ? raw.alertaTransito.antecedenciaMinutos
          : def.alertaTransito.antecedenciaMinutos,
    },
    checkinEsquecido: {
      ativo: raw.checkinEsquecido?.ativo ?? def.checkinEsquecido.ativo,
    },
    acumuloReposicao: {
      ativo: raw.acumuloReposicao?.ativo ?? def.acumuloReposicao.ativo,
    },
  };
}

function buildDefaultConfig(nomePersonal = "Thiago Personal"): ConfiguracoesPersonal {
  return {
    nomePersonal,
    chavePix: nomePersonal === "Thiago Personal" ? "thiago@rotafit.com.br" : "",
    custoKmDeslocamento: 1.2,
    velocidadeMediaUrbana: 25,
    diasTrabalho: [...DEFAULT_DIAS_TRABALHO],
    horarioInicioExpediente: "06:00",
    horarioFimExpediente: "21:00",
    metaHorasDiarias: 8,
    jornadaSemanal: buildDefaultJornadaSemanal(),
    blocosRotina: buildDefaultBlocosRotina(),
    preferenciasNotificacoes: buildDefaultPreferenciasNotificacoes(),
  };
}

function buildEmptyCloudConfig(nomePersonal = "Personal"): ConfiguracoesPersonal {
  return {
    nomePersonal,
    chavePix: "",
    custoKmDeslocamento: 1.2,
    velocidadeMediaUrbana: 25,
    diasTrabalho: [...DEFAULT_DIAS_TRABALHO],
    horarioInicioExpediente: "06:00",
    horarioFimExpediente: "21:00",
    metaHorasDiarias: 8,
    jornadaSemanal: buildDefaultJornadaSemanal(),
    blocosRotina: buildDefaultBlocosRotina(),
    preferenciasNotificacoes: buildDefaultPreferenciasNotificacoes(),
  };
}

function buildSeedState(): RotaFitDatabaseState {
  const hoje = new Date();
  const weekDays = getWeekDays(hoje);
  const [seg, ter, qua, qui, sex, sab] = weekDays;

  const competenciaAtual = getCompetenciaAtual();
  const diaDoMes = (dia: number) =>
    `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;

  const locais: Local[] = [
    {
      id: "loc-smartfit",
      nome: "Smart Fit Paulista",
      endereco: "Av. Paulista, 1294 - Bela Vista, São Paulo",
      latitude: -23.56321,
      longitude: -46.65425,
      tipoTaxa: "nenhuma",
      valorTaxa: 0,
    },
    {
      id: "loc-bodytech",
      nome: "Bodytech Jardins",
      endereco: "Rua Haddock Lobo, 1626 - Jardins, São Paulo",
      latitude: -23.56489,
      longitude: -46.66891,
      tipoTaxa: "fixa_mensal",
      valorTaxa: 650,
    },
    {
      id: "loc-condominio",
      nome: "Cond. Parque Villa",
      endereco: "Rua Pedroso Alvarenga, 810 - Itaim Bibi, São Paulo",
      latitude: -23.58245,
      longitude: -46.67862,
      tipoTaxa: "nenhuma",
      valorTaxa: 0,
    },
  ];

  const alunos: Aluno[] = [
    {
      id: "alu-camila",
      nome: "Camila Ferreira",
      whatsapp: "11988421034",
      localPadraoId: "loc-bodytech",
      tipoPlano: "mensalidade",
      valorPlano: 1200,
      diaVencimento: 5,
      regraCancelamentoHoras: 4,
      creditosReposicao: 1,
      status: "ativo",
      observacoesGerais: "Hipertrofia • Atenção joelho esquerdo",
      tokenPublico: "11111111-1111-4111-8111-111111111101",
    },
    {
      id: "alu-rafael",
      nome: "Rafael Mendes",
      whatsapp: "11974128890",
      localPadraoId: "loc-smartfit",
      tipoPlano: "pacote",
      valorPlano: 1100,
      aulasNoPacote: 10,
      diaVencimento: 10,
      regraCancelamentoHoras: 6,
      creditosReposicao: 0,
      status: "ativo",
      observacoesGerais: "Mobilidade torácica • Força superiores",
      tokenPublico: "11111111-1111-4111-8111-111111111102",
    },
    {
      id: "alu-juliana",
      nome: "Juliana Costa",
      whatsapp: "11991334512",
      localPadraoId: "loc-condominio",
      tipoPlano: "mensalidade",
      valorPlano: 1440,
      diaVencimento: 10,
      regraCancelamentoHoras: 4,
      creditosReposicao: 2,
      status: "ativo",
      observacoesGerais: "Core e lombar • Treino funcional leve",
      tokenPublico: "11111111-1111-4111-8111-111111111103",
    },
    {
      id: "alu-bruno",
      nome: "Bruno Almeida",
      whatsapp: "11982047761",
      localPadraoId: "loc-bodytech",
      tipoPlano: "pacote",
      valorPlano: 1350,
      aulasNoPacote: 10,
      diaVencimento: 15,
      regraCancelamentoHoras: 4,
      creditosReposicao: 0,
      status: "ativo",
      tokenPublico: "11111111-1111-4111-8111-111111111104",
    },
    {
      id: "alu-fernanda",
      nome: "Fernanda Rocha",
      whatsapp: "11995603128",
      localPadraoId: "loc-smartfit",
      tipoPlano: "hora_avulsa",
      valorPlano: 140,
      diaVencimento: 20,
      regraCancelamentoHoras: 3,
      creditosReposicao: 0,
      status: "ativo",
      tokenPublico: "11111111-1111-4111-8111-111111111105",
    },
    {
      id: "alu-lucas",
      nome: "Lucas Nogueira",
      whatsapp: "11977310945",
      localPadraoId: "loc-condominio",
      tipoPlano: "mensalidade",
      valorPlano: 960,
      diaVencimento: 12,
      regraCancelamentoHoras: 4,
      creditosReposicao: 1,
      status: "ativo",
      tokenPublico: "11111111-1111-4111-8111-111111111106",
    },
  ];

  const hojeKey = toDateKey(hoje);
  const statusPassadoOuAgendado = (dataIso: string): StatusAula => {
    const aulaDate = new Date(dataIso);
    const agora = new Date();
    if (toDateKey(aulaDate) < hojeKey) return "realizada";
    if (
      toDateKey(aulaDate) === hojeKey &&
      aulaDate.getTime() < agora.getTime() - 60 * 60 * 1000
    ) {
      return "realizada";
    }
    return "agendada";
  };

  const rawAulas: Omit<Aula, "status">[] = [
    { id: "aul-01", alunoId: "alu-rafael", localId: "loc-smartfit", dataHoraInicio: makeLocalIso(seg, 7, 0), duracaoMinutos: 60, observacoes: "Treino A — Superiores e mobilidade torácica" },
    { id: "aul-02", alunoId: "alu-camila", localId: "loc-bodytech", dataHoraInicio: makeLocalIso(seg, 8, 30), duracaoMinutos: 60, observacoes: "Foco em glúteos e posterior de coxa" },
    { id: "aul-03", alunoId: "alu-juliana", localId: "loc-condominio", dataHoraInicio: makeLocalIso(seg, 10, 0), duracaoMinutos: 60, observacoes: "Fortalecimento de core + funcional leve" },
    { id: "aul-04", alunoId: "alu-fernanda", localId: "loc-smartfit", dataHoraInicio: makeLocalIso(ter, 7, 30), duracaoMinutos: 60, observacoes: "Avaliação de progressão de carga" },
    { id: "aul-05", alunoId: "alu-bruno", localId: "loc-bodytech", dataHoraInicio: makeLocalIso(ter, 9, 0), duracaoMinutos: 60, observacoes: "Treino de força — membros inferiores" },
    { id: "aul-06", alunoId: "alu-lucas", localId: "loc-condominio", dataHoraInicio: makeLocalIso(ter, 18, 0), duracaoMinutos: 60, observacoes: "Condicionamento metabólico pós-trabalho" },
    { id: "aul-07", alunoId: "alu-rafael", localId: "loc-smartfit", dataHoraInicio: makeLocalIso(qua, 7, 0), duracaoMinutos: 60, observacoes: "Treino B — Inferiores e estabilidade de joelho" },
    { id: "aul-08", alunoId: "alu-camila", localId: "loc-bodytech", dataHoraInicio: makeLocalIso(qua, 8, 30), duracaoMinutos: 60, observacoes: "Superiores + postura escapular" },
    { id: "aul-09", alunoId: "alu-juliana", localId: "loc-condominio", dataHoraInicio: makeLocalIso(qua, 10, 0), duracaoMinutos: 60, observacoes: "Circuito de resistência muscular" },
    { id: "aul-10", alunoId: "alu-bruno", localId: "loc-bodytech", dataHoraInicio: makeLocalIso(qui, 7, 30), duracaoMinutos: 60, observacoes: "Treino superior — empurrar e puxar" },
    { id: "aul-11", alunoId: "alu-camila", localId: "loc-bodytech", dataHoraInicio: makeLocalIso(qui, 9, 0), duracaoMinutos: 60, observacoes: "Reposição agendada — treino full body" },
    { id: "aul-12", alunoId: "alu-fernanda", localId: "loc-smartfit", dataHoraInicio: makeLocalIso(qui, 11, 0), duracaoMinutos: 60, observacoes: "Mobilidade de quadril + pernas" },
    { id: "aul-13", alunoId: "alu-lucas", localId: "loc-condominio", dataHoraInicio: makeLocalIso(qui, 17, 30), duracaoMinutos: 60, observacoes: "Treino B — costas, bíceps e core" },
    { id: "aul-14", alunoId: "alu-rafael", localId: "loc-smartfit", dataHoraInicio: makeLocalIso(sex, 7, 0), duracaoMinutos: 60, observacoes: "Full body de alta intensidade" },
    { id: "aul-15", alunoId: "alu-juliana", localId: "loc-condominio", dataHoraInicio: makeLocalIso(sex, 9, 0), duracaoMinutos: 60, observacoes: "Alongamento ativo e fortalecimento lombar" },
    { id: "aul-16", alunoId: "alu-bruno", localId: "loc-bodytech", dataHoraInicio: makeLocalIso(sex, 11, 0), duracaoMinutos: 60, observacoes: "Treino C — hipertrofia ombros e braços" },
    { id: "aul-17", alunoId: "alu-lucas", localId: "loc-condominio", dataHoraInicio: makeLocalIso(sab, 9, 0), duracaoMinutos: 60, observacoes: "Treino funcional ao ar livre no condomínio" },
  ];

  const aulas: Aula[] = rawAulas.map((aula) => {
    if (aula.id === "aul-13") {
      return { ...aula, status: "falta_repor" as StatusAula };
    }
    return { ...aula, status: statusPassadoOuAgendado(aula.dataHoraInicio) };
  });

  const makeCompetenciaOffset = (offsetMonths: number) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + offsetMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const makeDateOffset = (offsetMonths: number, day: number) =>
    toDateKey(new Date(hoje.getFullYear(), hoje.getMonth() + offsetMonths, day));

  const pagamentosHistorico: Pagamento[] = [
    { id: "pag-h5-1", alunoId: "alu-camila", competenciaMes: makeCompetenciaOffset(-5), valor: 1200, dataVencimento: makeDateOffset(-5, 5), dataPagamento: makeDateOffset(-5, 5), status: "pago", formaPagamento: "pix" },
    { id: "pag-h5-2", alunoId: "alu-rafael", competenciaMes: makeCompetenciaOffset(-5), valor: 1100, dataVencimento: makeDateOffset(-5, 10), dataPagamento: makeDateOffset(-5, 10), status: "pago", formaPagamento: "pix" },
    { id: "pag-h5-3", alunoId: "alu-juliana", competenciaMes: makeCompetenciaOffset(-5), valor: 1440, dataVencimento: makeDateOffset(-5, 10), dataPagamento: makeDateOffset(-5, 11), status: "pago", formaPagamento: "transferencia" },
    { id: "pag-h5-4", alunoId: "alu-lucas", competenciaMes: makeCompetenciaOffset(-5), valor: 960, dataVencimento: makeDateOffset(-5, 12), dataPagamento: makeDateOffset(-5, 12), status: "pago", formaPagamento: "pix" },
    { id: "pag-h4-1", alunoId: "alu-camila", competenciaMes: makeCompetenciaOffset(-4), valor: 1200, dataVencimento: makeDateOffset(-4, 5), dataPagamento: makeDateOffset(-4, 4), status: "pago", formaPagamento: "pix" },
    { id: "pag-h4-2", alunoId: "alu-rafael", competenciaMes: makeCompetenciaOffset(-4), valor: 1100, dataVencimento: makeDateOffset(-4, 10), dataPagamento: makeDateOffset(-4, 9), status: "pago", formaPagamento: "pix" },
    { id: "pag-h4-3", alunoId: "alu-juliana", competenciaMes: makeCompetenciaOffset(-4), valor: 1440, dataVencimento: makeDateOffset(-4, 10), dataPagamento: makeDateOffset(-4, 10), status: "pago", formaPagamento: "pix" },
    { id: "pag-h4-4", alunoId: "alu-bruno", competenciaMes: makeCompetenciaOffset(-4), valor: 1350, dataVencimento: makeDateOffset(-4, 15), dataPagamento: makeDateOffset(-4, 15), status: "pago", formaPagamento: "cartao" },
    { id: "pag-h3-1", alunoId: "alu-camila", competenciaMes: makeCompetenciaOffset(-3), valor: 1200, dataVencimento: makeDateOffset(-3, 5), dataPagamento: makeDateOffset(-3, 5), status: "pago", formaPagamento: "pix" },
    { id: "pag-h3-2", alunoId: "alu-rafael", competenciaMes: makeCompetenciaOffset(-3), valor: 1100, dataVencimento: makeDateOffset(-3, 10), dataPagamento: makeDateOffset(-3, 9), status: "pago", formaPagamento: "pix" },
    { id: "pag-h3-3", alunoId: "alu-juliana", competenciaMes: makeCompetenciaOffset(-3), valor: 1440, dataVencimento: makeDateOffset(-3, 10), dataPagamento: makeDateOffset(-3, 10), status: "pago", formaPagamento: "pix" },
    { id: "pag-h3-4", alunoId: "alu-bruno", competenciaMes: makeCompetenciaOffset(-3), valor: 1350, dataVencimento: makeDateOffset(-3, 15), dataPagamento: makeDateOffset(-3, 14), status: "pago", formaPagamento: "cartao" },
    { id: "pag-h3-5", alunoId: "alu-lucas", competenciaMes: makeCompetenciaOffset(-3), valor: 960, dataVencimento: makeDateOffset(-3, 12), dataPagamento: makeDateOffset(-3, 12), status: "pago", formaPagamento: "transferencia" },
    { id: "pag-h2-1", alunoId: "alu-camila", competenciaMes: makeCompetenciaOffset(-2), valor: 1200, dataVencimento: makeDateOffset(-2, 5), dataPagamento: makeDateOffset(-2, 5), status: "pago", formaPagamento: "pix" },
    { id: "pag-h2-2", alunoId: "alu-rafael", competenciaMes: makeCompetenciaOffset(-2), valor: 1100, dataVencimento: makeDateOffset(-2, 10), dataPagamento: makeDateOffset(-2, 10), status: "pago", formaPagamento: "pix" },
    { id: "pag-h2-3", alunoId: "alu-juliana", competenciaMes: makeCompetenciaOffset(-2), valor: 1440, dataVencimento: makeDateOffset(-2, 10), dataPagamento: makeDateOffset(-2, 12), status: "pago", formaPagamento: "pix" },
    { id: "pag-h2-4", alunoId: "alu-bruno", competenciaMes: makeCompetenciaOffset(-2), valor: 1350, dataVencimento: makeDateOffset(-2, 15), dataPagamento: makeDateOffset(-2, 15), status: "pago", formaPagamento: "cartao" },
    { id: "pag-h2-5", alunoId: "alu-fernanda", competenciaMes: makeCompetenciaOffset(-2), valor: 420, dataVencimento: makeDateOffset(-2, 20), dataPagamento: makeDateOffset(-2, 19), status: "pago", formaPagamento: "pix" },
    { id: "pag-h2-6", alunoId: "alu-lucas", competenciaMes: makeCompetenciaOffset(-2), valor: 960, dataVencimento: makeDateOffset(-2, 12), dataPagamento: makeDateOffset(-2, 11), status: "pago", formaPagamento: "transferencia" },
    { id: "pag-h1-1", alunoId: "alu-camila", competenciaMes: makeCompetenciaOffset(-1), valor: 1200, dataVencimento: makeDateOffset(-1, 5), dataPagamento: makeDateOffset(-1, 4), status: "pago", formaPagamento: "pix" },
    { id: "pag-h1-2", alunoId: "alu-rafael", competenciaMes: makeCompetenciaOffset(-1), valor: 1100, dataVencimento: makeDateOffset(-1, 10), dataPagamento: makeDateOffset(-1, 10), status: "pago", formaPagamento: "pix" },
    { id: "pag-h1-3", alunoId: "alu-juliana", competenciaMes: makeCompetenciaOffset(-1), valor: 1440, dataVencimento: makeDateOffset(-1, 10), dataPagamento: makeDateOffset(-1, 10), status: "pago", formaPagamento: "pix" },
    { id: "pag-h1-4", alunoId: "alu-bruno", competenciaMes: makeCompetenciaOffset(-1), valor: 1350, dataVencimento: makeDateOffset(-1, 15), dataPagamento: makeDateOffset(-1, 15), status: "pago", formaPagamento: "cartao" },
    { id: "pag-h1-5", alunoId: "alu-fernanda", competenciaMes: makeCompetenciaOffset(-1), valor: 560, dataVencimento: makeDateOffset(-1, 20), dataPagamento: makeDateOffset(-1, 20), status: "pago", formaPagamento: "pix" },
    { id: "pag-h1-6", alunoId: "alu-lucas", competenciaMes: makeCompetenciaOffset(-1), valor: 960, dataVencimento: makeDateOffset(-1, 12), dataPagamento: makeDateOffset(-1, 12), status: "pago", formaPagamento: "transferencia" },
  ];

  const pagamentos: Pagamento[] = [
    ...pagamentosHistorico,
    { id: "pag-01", alunoId: "alu-camila", competenciaMes: competenciaAtual, valor: 1200, dataVencimento: diaDoMes(5), dataPagamento: diaDoMes(4), status: "pago", formaPagamento: "pix" },
    { id: "pag-02", alunoId: "alu-rafael", competenciaMes: competenciaAtual, valor: 1100, dataVencimento: diaDoMes(10), dataPagamento: diaDoMes(9), status: "pago", formaPagamento: "pix" },
    { id: "pag-03", alunoId: "alu-juliana", competenciaMes: competenciaAtual, valor: 1440, dataVencimento: diaDoMes(Math.max(1, hoje.getDate() - 3)), status: "atrasado" },
    { id: "pag-04", alunoId: "alu-bruno", competenciaMes: competenciaAtual, valor: 1350, dataVencimento: diaDoMes(15), status: "pendente" },
    { id: "pag-05", alunoId: "alu-fernanda", competenciaMes: competenciaAtual, valor: 560, dataVencimento: diaDoMes(20), status: "pendente" },
    { id: "pag-06", alunoId: "alu-lucas", competenciaMes: competenciaAtual, valor: 960, dataVencimento: diaDoMes(12), dataPagamento: diaDoMes(10), status: "pago", formaPagamento: "transferencia" },
  ];

  return {
    locais,
    alunos,
    aulas,
    bloqueios: [],
    pagamentos,
    configuracoes: buildDefaultConfig(),
  };
}

let memoryFallback: RotaFitDatabaseState | null = null;

function isBrowser(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

function notifyDbUpdated(): void {
  if (isBrowser()) {
    window.dispatchEvent(new CustomEvent(DB_UPDATED_EVENT));
  }
}

function readLocalState(): RotaFitDatabaseState {
  if (!isBrowser()) {
    if (!memoryFallback) memoryFallback = buildSeedState();
    return memoryFallback;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as RotaFitDatabaseState;
    if (
      !parsed.locais ||
      !parsed.alunos ||
      !parsed.aulas ||
      !parsed.configuracoes
    ) {
      const seed = buildSeedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }

    let needsMigration = false;
    let nextState = parsed;

    if (!Array.isArray(nextState.bloqueios)) {
      nextState = { ...nextState, bloqueios: [] };
      needsMigration = true;
    }

    if (
      !Array.isArray(nextState.configuracoes.diasTrabalho) ||
      !Array.isArray(nextState.configuracoes.blocosRotina) ||
      !nextState.configuracoes.horarioInicioExpediente ||
      !nextState.configuracoes.jornadaSemanal
    ) {
      const defaultJornada = buildDefaultJornadaSemanal();
      const diasAtuais = nextState.configuracoes.diasTrabalho;
      const inicioAtual = nextState.configuracoes.horarioInicioExpediente;
      const fimAtual = nextState.configuracoes.horarioFimExpediente;
      const metaAtual = nextState.configuracoes.metaHorasDiarias;

      if (!nextState.configuracoes.jornadaSemanal && Array.isArray(diasAtuais)) {
        (["seg", "ter", "qua", "qui", "sex"] as DiaSemanaKey[]).forEach((d) => {
          defaultJornada[d] = {
            ativo: diasAtuais.includes(d),
            inicio: inicioAtual || "06:00",
            fim: fimAtual || "21:00",
            metaHoras: metaAtual || 8,
          };
        });
        defaultJornada.sab.ativo = diasAtuais.includes("sab");
        defaultJornada.dom.ativo = diasAtuais.includes("dom");
      }

      nextState = {
        ...nextState,
        configuracoes: {
          ...nextState.configuracoes,
          diasTrabalho: diasAtuais ?? [...DEFAULT_DIAS_TRABALHO],
          horarioInicioExpediente: inicioAtual ?? "06:00",
          horarioFimExpediente: fimAtual ?? "21:00",
          metaHorasDiarias: metaAtual ?? 8,
          jornadaSemanal:
            nextState.configuracoes.jornadaSemanal ?? defaultJornada,
          blocosRotina:
            nextState.configuracoes.blocosRotina ?? buildDefaultBlocosRotina(),
        },
      };
      needsMigration = true;
    }

    if (nextState.alunos.some((a) => !a.tokenPublico)) {
      nextState = {
        ...nextState,
        alunos: nextState.alunos.map((a) =>
          a.tokenPublico ? a : { ...a, tokenPublico: generateUuidV4() }
        ),
      };
      needsMigration = true;
    }

    if (needsMigration) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    }
    return nextState;
  } catch {
    const seed = buildSeedState();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
}

function writeLocalState(state: RotaFitDatabaseState): void {
  if (!isBrowser()) {
    memoryFallback = state;
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  notifyDbUpdated();
}

// ============================================================================
// SUPABASE SESSION, CACHE ISOLADO POR USUÁRIO & MAPPERS
// ============================================================================

async function getActiveSessionUser(): Promise<{
  id: string;
  nomeMetadata?: string;
} | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  return {
    id: user.id,
    nomeMetadata:
      typeof user.user_metadata?.nome_personal === "string"
        ? user.user_metadata.nome_personal
        : undefined,
  };
}

async function getActiveUserId(): Promise<string | null> {
  const user = await getActiveSessionUser();
  return user?.id ?? null;
}

function writeUserCacheSlice(userId: string, key: string, value: unknown): void {
  if (!isBrowser()) return;
  try {
    const cacheKey = `${USER_CACHE_PREFIX}${userId}`;
    const raw = window.localStorage.getItem(cacheKey);
    const current = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    current[key] = value;
    window.localStorage.setItem(cacheKey, JSON.stringify(current));
  } catch {
    // ignora quota excedida no cache secundário
  }
}

function readUserCacheSlice<T>(userId: string, key: string): T | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(`${USER_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return (parsed[key] as T) ?? null;
  } catch {
    return null;
  }
}

/**
 * Limpa todo o cache local em memória e no localStorage isolado por usuário.
 * Deve ser chamado ao sair da conta (logout) ou trocar de usuário.
 */
export function clearUserLocalCache(userId?: string): void {
  memoryFallback = null;
  if (!isBrowser()) return;

  if (userId) {
    window.localStorage.removeItem(`${USER_CACHE_PREFIX}${userId}`);
  } else {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(USER_CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  }

  notifyDbUpdated();
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapLocalFromRow(r: any): Local {
  return {
    id: r.id,
    nome: r.nome,
    endereco: r.endereco,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    tipoTaxa: r.tipo_taxa,
    valorTaxa: Number(r.valor_taxa ?? 0),
  };
}

function mapLocalToRow(l: Local, userId: string) {
  return {
    id: l.id,
    user_id: userId,
    nome: l.nome,
    endereco: l.endereco,
    latitude: l.latitude,
    longitude: l.longitude,
    tipo_taxa: l.tipoTaxa,
    valor_taxa: l.valorTaxa,
  };
}

function mapAlunoFromRow(r: any): Aluno {
  return {
    id: r.id,
    nome: r.nome,
    fotoUrl: r.foto_url ?? undefined,
    whatsapp: r.whatsapp,
    localPadraoId: r.local_padrao_id ?? "",
    tipoPlano: r.tipo_plano,
    valorPlano: Number(r.valor_plano ?? 0),
    aulasNoPacote: r.aulas_no_pacote ?? undefined,
    diaVencimento: Number(r.dia_vencimento ?? 10),
    formaPagamentoPadrao: r.forma_pagamento_padrao ?? undefined,
    regraCancelamentoHoras: Number(r.regra_cancelamento_horas ?? 4),
    creditosReposicao: Number(r.creditos_reposicao ?? 0),
    status: r.status,
    observacoesGerais: r.observacoes_gerais ?? undefined,
    tokenPublico: r.token_publico ?? undefined,
    creditoDevolucaoValor: Number(r.credito_devolucao_valor ?? 0),
    creditoDevolucaoDevolvidoEm: r.credito_devolucao_devolvido_em ?? undefined,
  };
}

function mapAlunoToRow(a: Aluno, userId: string) {
  return {
    id: a.id,
    user_id: userId,
    nome: a.nome,
    foto_url: a.fotoUrl ?? null,
    whatsapp: a.whatsapp,
    local_padrao_id: a.localPadraoId || null,
    tipo_plano: a.tipoPlano,
    valor_plano: a.valorPlano,
    aulas_no_pacote: a.aulasNoPacote ?? null,
    dia_vencimento: a.diaVencimento,
    forma_pagamento_padrao: a.formaPagamentoPadrao ?? null,
    regra_cancelamento_horas: a.regraCancelamentoHoras,
    creditos_reposicao: a.creditosReposicao,
    status: a.status,
    observacoes_gerais: a.observacoesGerais ?? null,
    token_publico: a.tokenPublico || generateUuidV4(),
    credito_devolucao_valor: a.creditoDevolucaoValor ?? 0,
    credito_devolucao_devolvido_em: a.creditoDevolucaoDevolvidoEm ?? null,
  };
}

function mapAulaFromRow(r: any): Aula {
  return {
    id: r.id,
    alunoId: r.aluno_id,
    localId: r.local_id,
    dataHoraInicio: r.data_hora_inicio,
    duracaoMinutos: Number(r.duracao_minutos ?? 60),
    status: r.status,
    observacoes: r.observacoes ?? "",
    confirmacaoEnviadaEm: r.confirmacao_enviada_em ?? undefined,
    alunoConfirmou: Boolean(r.aluno_confirmou),
    reagendada: Boolean(r.reagendada),
    dataHoraOriginal: r.data_hora_original ?? undefined,
  };
}

function mapAulaToRow(a: Aula, userId: string) {
  return {
    id: a.id,
    user_id: userId,
    aluno_id: a.alunoId,
    local_id: a.localId,
    data_hora_inicio: a.dataHoraInicio,
    duracao_minutos: a.duracaoMinutos,
    status: a.status,
    observacoes: a.observacoes ?? "",
    confirmacao_enviada_em: a.confirmacaoEnviadaEm ?? null,
    aluno_confirmou: Boolean(a.alunoConfirmou),
    reagendada: Boolean(a.reagendada),
    data_hora_original: a.dataHoraOriginal ?? null,
  };
}

function mapBloqueioFromRow(r: any): BloqueioHorario {
  return {
    id: r.id,
    titulo: r.titulo,
    dataHoraInicio: r.data_hora_inicio,
    duracaoMinutos: Number(r.duracao_minutos ?? 60),
    observacoes: r.observacoes ?? undefined,
  };
}

function mapBloqueioToRow(b: BloqueioHorario, userId: string) {
  return {
    id: b.id,
    user_id: userId,
    titulo: b.titulo,
    data_hora_inicio: b.dataHoraInicio,
    duracao_minutos: b.duracaoMinutos,
    observacoes: b.observacoes ?? null,
  };
}

function mapPagamentoFromRow(r: any): Pagamento {
  return {
    id: r.id,
    alunoId: r.aluno_id ?? "",
    descricao: r.descricao ?? undefined,
    competenciaMes: r.competencia_mes,
    valor: Number(r.valor ?? 0),
    dataVencimento: r.data_vencimento,
    dataPagamento: r.data_pagamento ?? undefined,
    status: r.status,
    formaPagamento: r.forma_pagamento ?? undefined,
    ultimoEnvioCobranca: r.ultimo_envio_cobranca ?? undefined,
  };
}

function mapPagamentoToRow(p: Pagamento, userId: string) {
  return {
    id: p.id,
    user_id: userId,
    aluno_id: p.alunoId || null,
    descricao: p.descricao ?? null,
    competencia_mes: p.competenciaMes,
    valor: p.valor,
    data_vencimento: p.dataVencimento,
    data_pagamento: p.dataPagamento ?? null,
    status: p.status,
    forma_pagamento: p.formaPagamento ?? null,
    ultimo_envio_cobranca: p.ultimoEnvioCobranca ?? null,
  };
}

function mapConfigFromRow(r: any): ConfiguracoesPersonal {
  return {
    nomePersonal: r.nome_personal ?? "Personal",
    cref: r.cref ?? undefined,
    fotoUrl: r.foto_url ?? undefined,
    chavePix: r.chave_pix ?? "",
    custoKmDeslocamento: Number(r.custo_km_deslocamento ?? 1.2),
    velocidadeMediaUrbana: Number(r.velocidade_media_urbana ?? 25),
    googleMapsApiKey: r.google_maps_api_key ?? undefined,
    diasTrabalho: Array.isArray(r.dias_trabalho)
      ? r.dias_trabalho
      : [...DEFAULT_DIAS_TRABALHO],
    horarioInicioExpediente: r.horario_inicio_expediente ?? "06:00",
    horarioFimExpediente: r.horario_fim_expediente ?? "21:00",
    metaHorasDiarias: Number(r.meta_horas_diarias ?? 8),
    jornadaSemanal:
      r.jornada_semanal && typeof r.jornada_semanal === "object"
        ? r.jornada_semanal
        : buildDefaultJornadaSemanal(),
    blocosRotina: Array.isArray(r.blocos_rotina) ? r.blocos_rotina : [],
    preferenciasNotificacoes: normalizePreferenciasNotificacoes(
      r.preferencias_notificacoes
    ),
  };
}

function mapConfigToRow(c: ConfiguracoesPersonal, userId: string) {
  return {
    user_id: userId,
    nome_personal: c.nomePersonal,
    cref: c.cref ?? null,
    foto_url: c.fotoUrl ?? null,
    chave_pix: c.chavePix,
    custo_km_deslocamento: c.custoKmDeslocamento,
    velocidade_media_urbana: c.velocidadeMediaUrbana,
    google_maps_api_key: c.googleMapsApiKey ?? null,
    dias_trabalho: c.diasTrabalho,
    horario_inicio_expediente: c.horarioInicioExpediente,
    horario_fim_expediente: c.horarioFimExpediente,
    meta_horas_diarias: c.metaHorasDiarias,
    jornada_semanal: c.jornadaSemanal,
    blocos_rotina: c.blocosRotina,
    preferencias_notificacoes: normalizePreferenciasNotificacoes(
      c.preferenciasNotificacoes
    ),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ============================================================================
// LOCAIS
// ============================================================================

async function ensureOnlineLocalInSupabase(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from("locais").upsert(
    {
      id: ONLINE_LOCAL_ID,
      user_id: userId,
      nome: ONLINE_LOCAL_LABEL,
      endereco: "Atendimento online (sem deslocamento)",
      latitude: 0,
      longitude: 0,
      tipo_taxa: "nenhuma",
      valor_taxa: 0,
    },
    { onConflict: "id" }
  );
}

export async function getLocais(): Promise<Local[]> {
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) return [];
    const { data, error } = await supabase
      .from("locais")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (!error && data) {
      const mapped = data.map(mapLocalFromRow).filter((l) => l.id !== ONLINE_LOCAL_ID);
      writeUserCacheSlice(userId, "locais", mapped);
      return mapped;
    }
    return readUserCacheSlice<Local[]>(userId, "locais") ?? [];
  }
  return readLocalState().locais.filter((l) => l.id !== ONLINE_LOCAL_ID);
}

export async function getLocalById(id: string): Promise<Local | undefined> {
  const locais = await getLocais();
  return locais.find((l) => l.id === id);
}

export async function saveLocal(local: Local): Promise<Local> {
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para salvar locais.");
    const { error } = await supabase
      .from("locais")
      .upsert(mapLocalToRow(local, userId));
    if (error) throw new Error(`Erro ao salvar local: ${error.message}`);
    notifyDbUpdated();
    return local;
  }
  const state = readLocalState();
  const exists = state.locais.some((l) => l.id === local.id);
  const locais = exists
    ? state.locais.map((l) => (l.id === local.id ? local : l))
    : [...state.locais, local];
  writeLocalState({ ...state, locais });
  return local;
}

export async function deleteLocal(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para excluir locais.");
    const { error } = await supabase
      .from("locais")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    if (error) throw new Error(`Erro ao excluir local: ${error.message}`);
    notifyDbUpdated();
    return;
  }
  const state = readLocalState();
  writeLocalState({
    ...state,
    locais: state.locais.filter((l) => l.id !== id),
  });
}

// ============================================================================
// ALUNOS
// ============================================================================

export async function getAlunos(): Promise<Aluno[]> {
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) return [];
    const { data, error } = await supabase
      .from("alunos")
      .select("*")
      .eq("user_id", userId)
      .order("nome", { ascending: true });
    if (!error && data) {
      const mapped = data.map(mapAlunoFromRow);
      writeUserCacheSlice(userId, "alunos", mapped);
      return mapped;
    }
    return readUserCacheSlice<Aluno[]>(userId, "alunos") ?? [];
  }
  return [...readLocalState().alunos];
}

export async function getAlunoById(id: string): Promise<Aluno | undefined> {
  const alunos = await getAlunos();
  return alunos.find((a) => a.id === id);
}

export async function saveAluno(aluno: Aluno): Promise<Aluno> {
  const withToken: Aluno = aluno.tokenPublico
    ? aluno
    : { ...aluno, tokenPublico: generateUuidV4() };

  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para salvar alunos.");

    if (withToken.localPadraoId === ONLINE_LOCAL_ID) {
      await ensureOnlineLocalInSupabase(userId);
    }

    const { data, error } = await supabase
      .from("alunos")
      .upsert(mapAlunoToRow(withToken, userId))
      .select()
      .single();
    if (error) throw new Error(`Erro ao salvar aluno: ${error.message}`);

    // Sincroniza aulas futuras agendadas sem local válido com o local padrão do aluno
    if (withToken.localPadraoId) {
      const [{ data: locaisRows }, { data: aulasFuturas }] = await Promise.all([
        supabase.from("locais").select("id").eq("user_id", userId),
        supabase
          .from("aulas")
          .select("id, local_id")
          .eq("user_id", userId)
          .eq("aluno_id", withToken.id)
          .eq("status", "agendada"),
      ]);

      const validLocalIds = new Set(
        (locaisRows ?? []).map((l: { id: string }) => l.id)
      );
      const aulasParaAtualizar = (aulasFuturas ?? [])
        .filter(
          (a: { id: string; local_id: string | null }) =>
            !a.local_id || !validLocalIds.has(a.local_id)
        )
        .map((a: { id: string }) => a.id);

      if (aulasParaAtualizar.length > 0) {
        await supabase
          .from("aulas")
          .update({ local_id: withToken.localPadraoId })
          .eq("user_id", userId)
          .in("id", aulasParaAtualizar);
      }
    }

    // Sincroniza dataVencimento e status dos pagamentos em aberto do aluno
    const { data: pagsAbertos } = await supabase
      .from("pagamentos")
      .select("id, competencia_mes, status")
      .eq("user_id", userId)
      .eq("aluno_id", withToken.id)
      .neq("status", "pago");

    if (pagsAbertos && pagsAbertos.length > 0) {
      const sb = supabase;
      const hojeKey = toDateKey(new Date());
      await Promise.all(
        pagsAbertos.map((pag: { id: string; competencia_mes: string }) => {
          const [ano, mes] = pag.competencia_mes.split("-").map(Number);
          const ultimoDia = new Date(ano, mes, 0).getDate();
          const dia = Math.min(ultimoDia, Math.max(1, withToken.diaVencimento));
          const novaData = `${pag.competencia_mes}-${String(dia).padStart(2, "0")}`;
          const novoStatus = novaData >= hojeKey ? "pendente" : "atrasado";
          return sb
            .from("pagamentos")
            .update({ data_vencimento: novaData, status: novoStatus })
            .eq("id", pag.id)
            .eq("user_id", userId);
        })
      );
    }

    notifyDbUpdated();
    return data ? mapAlunoFromRow(data) : withToken;
  }

  const state = readLocalState();
  const exists = state.alunos.some((a) => a.id === withToken.id);
  const alunos = exists
    ? state.alunos.map((a) => (a.id === withToken.id ? withToken : a))
    : [...state.alunos, withToken];

  let aulas = state.aulas;
  if (withToken.localPadraoId) {
    const validLocalIds = new Set(state.locais.map((l) => l.id));
    aulas = state.aulas.map((aula) => {
      if (
        aula.alunoId === withToken.id &&
        aula.status === "agendada" &&
        (!aula.localId || !validLocalIds.has(aula.localId))
      ) {
        return { ...aula, localId: withToken.localPadraoId };
      }
      return aula;
    });
  }

  // Sincroniza dataVencimento e status dos pagamentos em aberto do aluno no localStorage
  const hojeKey = toDateKey(new Date());
  const pagamentos = state.pagamentos.map((pag) => {
    if (pag.alunoId !== withToken.id || pag.status === "pago") return pag;
    const [ano, mes] = pag.competenciaMes.split("-").map(Number);
    const ultimoDia = new Date(ano, mes, 0).getDate();
    const dia = Math.min(ultimoDia, Math.max(1, withToken.diaVencimento));
    const novaData = `${pag.competenciaMes}-${String(dia).padStart(2, "0")}`;
    const novoStatus = novaData >= hojeKey ? "pendente" : "atrasado";
    return {
      ...pag,
      dataVencimento: novaData,
      status: novoStatus as Pagamento["status"],
    };
  });

  writeLocalState({ ...state, alunos, aulas, pagamentos });
  return withToken;
}

export async function deleteAluno(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para excluir alunos.");
    const { error } = await supabase
      .from("alunos")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    if (error) throw new Error(`Erro ao excluir aluno: ${error.message}`);
    notifyDbUpdated();
    return;
  }
  const state = readLocalState();
  writeLocalState({
    ...state,
    alunos: state.alunos.filter((a) => a.id !== id),
  });
}

export async function ajustarCreditosReposicao(
  alunoId: string,
  delta: number
): Promise<Aluno | null> {
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) return null;
    const aluno = await getAlunoById(alunoId);
    if (!aluno) return null;
    const novoSaldo = Math.max(0, aluno.creditosReposicao + delta);
    const { data, error } = await supabase
      .from("alunos")
      .update({ creditos_reposicao: novoSaldo })
      .eq("id", alunoId)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) throw new Error(`Erro ao atualizar créditos: ${error.message}`);
    notifyDbUpdated();
    return data ? mapAlunoFromRow(data) : null;
  }

  const state = readLocalState();
  let updated: Aluno | null = null;
  const alunos = state.alunos.map((aluno) => {
    if (aluno.id !== alunoId) return aluno;
    updated = {
      ...aluno,
      creditosReposicao: Math.max(0, aluno.creditosReposicao + delta),
    };
    return updated;
  });
  if (updated) writeLocalState({ ...state, alunos });
  return updated;
}

export async function marcarCreditoDevolvido(
  alunoId: string
): Promise<Aluno | null> {
  const devolvidoEm = new Date().toISOString();
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para registrar a devolução.");
    const { data, error } = await supabase
      .from("alunos")
      .update({ credito_devolucao_devolvido_em: devolvidoEm })
      .eq("id", alunoId)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) throw new Error(`Erro ao registrar a devolução: ${error.message}`);
    notifyDbUpdated();
    return data ? mapAlunoFromRow(data) : null;
  }

  const state = readLocalState();
  let updated: Aluno | null = null;
  const alunos = state.alunos.map((aluno) => {
    if (aluno.id !== alunoId) return aluno;
    updated = { ...aluno, creditoDevolucaoDevolvidoEm: devolvidoEm };
    return updated;
  });
  if (updated) writeLocalState({ ...state, alunos });
  return updated;
}

export async function atualizarObservacoesGeraisAluno(
  alunoId: string,
  observacoesGerais: string
): Promise<Aluno | null> {
  const trimmed = observacoesGerais.trim();
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para salvar observações.");
    const { data, error } = await supabase
      .from("alunos")
      .update({ observacoes_gerais: trimmed || null })
      .eq("id", alunoId)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) throw new Error(`Erro ao salvar observação: ${error.message}`);
    notifyDbUpdated();
    return data ? mapAlunoFromRow(data) : null;
  }

  const state = readLocalState();
  let updated: Aluno | null = null;
  const alunos = state.alunos.map((aluno) => {
    if (aluno.id !== alunoId) return aluno;
    updated = { ...aluno, observacoesGerais: trimmed || undefined };
    return updated;
  });
  if (updated) writeLocalState({ ...state, alunos });
  return updated;
}

export async function atualizarFotoAluno(
  alunoId: string,
  fotoUrl?: string
): Promise<Aluno | null> {
  const trimmed = fotoUrl?.trim() || "";
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para salvar a foto.");
    const { data, error } = await supabase
      .from("alunos")
      .update({ foto_url: trimmed || null })
      .eq("id", alunoId)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) throw new Error(`Erro ao salvar foto: ${error.message}`);
    notifyDbUpdated();
    return data ? mapAlunoFromRow(data) : null;
  }

  const state = readLocalState();
  let updated: Aluno | null = null;
  const alunos = state.alunos.map((aluno) => {
    if (aluno.id !== alunoId) return aluno;
    updated = { ...aluno, fotoUrl: trimmed || undefined };
    return updated;
  });
  if (updated) writeLocalState({ ...state, alunos });
  return updated;
}

// ============================================================================
// AULAS & CHECK-IN
// ============================================================================

export interface FiltroAulas {
  dataKey?: string;
  alunoId?: string;
  localId?: string;
  status?: StatusAula;
}

function statusGeraCreditoReposicao(status: StatusAula): boolean {
  return status === "falta_repor" || status === "cancelada_personal";
}

export async function getAulas(filtro?: FiltroAulas): Promise<Aula[]> {
  let aulas: Aula[] = [];
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) return [];
    const { data, error } = await supabase
      .from("aulas")
      .select("*")
      .eq("user_id", userId)
      .order("data_hora_inicio", { ascending: true });
    if (!error && data) {
      aulas = data.map(mapAulaFromRow);
      writeUserCacheSlice(userId, "aulas", aulas);
    } else {
      aulas = readUserCacheSlice<Aula[]>(userId, "aulas") ?? [];
    }
  } else {
    aulas = [...readLocalState().aulas];
  }

  if (filtro?.dataKey) {
    aulas = aulas.filter(
      (a) => toDateKey(new Date(a.dataHoraInicio)) === filtro.dataKey
    );
  }
  if (filtro?.alunoId) {
    aulas = aulas.filter((a) => a.alunoId === filtro.alunoId);
  }
  if (filtro?.localId) {
    aulas = aulas.filter((a) => a.localId === filtro.localId);
  }
  if (filtro?.status) {
    aulas = aulas.filter((a) => a.status === filtro.status);
  }

  return aulas.sort(
    (a, b) =>
      new Date(a.dataHoraInicio).getTime() -
      new Date(b.dataHoraInicio).getTime()
  );
}

export async function saveAula(aula: Aula): Promise<Aula> {
  let aulaNormalizada = aula;
  if (!aula.localId) {
    const aluno = await getAlunoById(aula.alunoId);
    if (aluno?.localPadraoId) {
      aulaNormalizada = { ...aula, localId: aluno.localPadraoId };
    }
  }

  const userId = await getActiveUserId();
  if (userId && supabase) {
    if (aulaNormalizada.localId === ONLINE_LOCAL_ID) {
      await ensureOnlineLocalInSupabase(userId);
    }
    await supabase.from("aulas").upsert(mapAulaToRow(aulaNormalizada, userId));
    notifyDbUpdated();
    return aulaNormalizada;
  }
  const state = readLocalState();
  const exists = state.aulas.some((a) => a.id === aulaNormalizada.id);
  const aulas = exists
    ? state.aulas.map((a) => (a.id === aulaNormalizada.id ? aulaNormalizada : a))
    : [...state.aulas, aulaNormalizada];
  writeLocalState({ ...state, aulas });
  return aulaNormalizada;
}

export async function saveAulas(novasAulas: Aula[]): Promise<Aula[]> {
  if (novasAulas.length === 0) return [];
  const alunos = await getAlunos();
  const alunosMap = new Map(alunos.map((a) => [a.id, a]));

  const normalizadas = novasAulas.map((aula) => {
    if (aula.localId) return aula;
    const padrao = alunosMap.get(aula.alunoId)?.localPadraoId;
    return padrao ? { ...aula, localId: padrao } : aula;
  });

  const userId = await getActiveUserId();
  if (userId && supabase) {
    if (normalizadas.some((a) => a.localId === ONLINE_LOCAL_ID)) {
      await ensureOnlineLocalInSupabase(userId);
    }
    await supabase
      .from("aulas")
      .upsert(normalizadas.map((a) => mapAulaToRow(a, userId)));
    notifyDbUpdated();
    return normalizadas;
  }
  const state = readLocalState();
  const existingIds = new Set(normalizadas.map((a) => a.id));
  const aulas = [
    ...state.aulas.filter((a) => !existingIds.has(a.id)),
    ...normalizadas,
  ];
  writeLocalState({ ...state, aulas });
  return normalizadas;
}

export async function confirmarEncaixeReposicao(novaAula: Aula): Promise<Aula> {
  await confirmarEncaixesReposicao([novaAula], 1);
  return novaAula;
}

/**
 * Agenda 1 ou mais aulas de reposição e desconta exatamente `creditosUsados`
 * do saldo `creditosReposicao` do aluno (mínimo 0).
 */
export async function confirmarEncaixesReposicao(
  novasAulas: Aula[],
  creditosUsados: number
): Promise<Aula[]> {
  if (novasAulas.length === 0) return [];
  const alunoId = novasAulas[0].alunoId;
  const descontar = Math.max(0, creditosUsados);

  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para confirmar reposição.");
    const { error } = await supabase
      .from("aulas")
      .upsert(novasAulas.map((a) => mapAulaToRow(a, userId)));
    if (error) throw new Error(`Erro ao agendar reposição: ${error.message}`);

    if (descontar > 0) {
      const aluno = await getAlunoById(alunoId);
      if (aluno && aluno.creditosReposicao > 0) {
        await supabase
          .from("alunos")
          .update({
            creditos_reposicao: Math.max(0, aluno.creditosReposicao - descontar),
          })
          .eq("id", aluno.id)
          .eq("user_id", userId);
      }
    }
    notifyDbUpdated();
    return novasAulas;
  }

  const state = readLocalState();
  const aulas = [...state.aulas, ...novasAulas];
  const alunos = state.alunos.map((aluno) =>
    aluno.id === alunoId && descontar > 0
      ? {
          ...aluno,
          creditosReposicao: Math.max(0, aluno.creditosReposicao - descontar),
        }
      : aluno
  );
  writeLocalState({ ...state, aulas, alunos });
  return novasAulas;
}

export async function deleteAula(id: string): Promise<void> {
  const userId = await getActiveUserId();
  if (userId && supabase) {
    const { data: alvo } = await supabase
      .from("aulas")
      .select("*")
      .eq("id", id)
      .single();
    await supabase.from("aulas").delete().eq("id", id);
    if (alvo && statusGeraCreditoReposicao(alvo.status)) {
      await ajustarCreditosReposicao(alvo.aluno_id, -1);
    }
    notifyDbUpdated();
    return;
  }

  const state = readLocalState();
  const aulaAlvo = state.aulas.find((a) => a.id === id);
  let alunos = state.alunos;
  if (aulaAlvo && statusGeraCreditoReposicao(aulaAlvo.status)) {
    alunos = state.alunos.map((aluno) =>
      aluno.id === aulaAlvo.alunoId
        ? {
            ...aluno,
            creditosReposicao: Math.max(0, aluno.creditosReposicao - 1),
          }
        : aluno
    );
  }
  writeLocalState({
    ...state,
    aulas: state.aulas.filter((a) => a.id !== id),
    alunos,
  });
}

export async function registrarCheckin(
  aulaId: string,
  novoStatus: StatusAula,
  observacoes?: string
): Promise<Aula | null> {
  const userId = await getActiveUserId();
  if (userId && supabase) {
    const { data: row } = await supabase
      .from("aulas")
      .select("*")
      .eq("id", aulaId)
      .single();
    if (!row) return null;

    const aulaAtual = mapAulaFromRow(row);
    const geravaAntes = statusGeraCreditoReposicao(aulaAtual.status);
    const geraAgora = statusGeraCreditoReposicao(novoStatus);

    const { data: updatedRow } = await supabase
      .from("aulas")
      .update({
        status: novoStatus,
        observacoes:
          observacoes !== undefined ? observacoes : aulaAtual.observacoes,
      })
      .eq("id", aulaId)
      .select()
      .single();

    if (!geravaAntes && geraAgora) {
      await ajustarCreditosReposicao(aulaAtual.alunoId, 1);
    } else if (geravaAntes && !geraAgora) {
      await ajustarCreditosReposicao(aulaAtual.alunoId, -1);
    } else {
      notifyDbUpdated();
    }

    return updatedRow ? mapAulaFromRow(updatedRow) : null;
  }

  const state = readLocalState();
  const aulaAtual = state.aulas.find((a) => a.id === aulaId);
  if (!aulaAtual) return null;

  const geravaCreditoAntes = statusGeraCreditoReposicao(aulaAtual.status);
  const geraCreditoAgora = statusGeraCreditoReposicao(novoStatus);

  const aulaAtualizada: Aula = {
    ...aulaAtual,
    status: novoStatus,
    observacoes:
      observacoes !== undefined ? observacoes : aulaAtual.observacoes,
  };

  let alunos = state.alunos;
  if (!geravaCreditoAntes && geraCreditoAgora) {
    alunos = state.alunos.map((aluno) =>
      aluno.id === aulaAtual.alunoId
        ? { ...aluno, creditosReposicao: aluno.creditosReposicao + 1 }
        : aluno
    );
  } else if (geravaCreditoAntes && !geraCreditoAgora) {
    alunos = state.alunos.map((aluno) =>
      aluno.id === aulaAtual.alunoId
        ? {
            ...aluno,
            creditosReposicao: Math.max(0, aluno.creditosReposicao - 1),
          }
        : aluno
    );
  }

  const aulas = state.aulas.map((a) => (a.id === aulaId ? aulaAtualizada : a));
  writeLocalState({ ...state, aulas, alunos });
  return aulaAtualizada;
}

export async function registrarConfirmacaoEnviada(
  aulaId: string
): Promise<Aula | null> {
  const agoraIso = new Date().toISOString();
  const userId = await getActiveUserId();
  if (userId && supabase) {
    const { data } = await supabase
      .from("aulas")
      .update({ confirmacao_enviada_em: agoraIso })
      .eq("id", aulaId)
      .select()
      .single();
    notifyDbUpdated();
    return data ? mapAulaFromRow(data) : null;
  }

  const state = readLocalState();
  const alvo = state.aulas.find((a) => a.id === aulaId);
  if (!alvo) return null;
  const atualizada: Aula = { ...alvo, confirmacaoEnviadaEm: agoraIso };
  writeLocalState({
    ...state,
    aulas: state.aulas.map((a) => (a.id === aulaId ? atualizada : a)),
  });
  return atualizada;
}

export async function alternarAlunoConfirmou(
  aulaId: string,
  confirmou: boolean
): Promise<Aula | null> {
  const agoraIso = new Date().toISOString();
  const userId = await getActiveUserId();
  if (userId && supabase) {
    const { data } = await supabase
      .from("aulas")
      .update({
        aluno_confirmou: confirmou,
        confirmacao_enviada_em: agoraIso,
      })
      .eq("id", aulaId)
      .select()
      .single();
    notifyDbUpdated();
    return data ? mapAulaFromRow(data) : null;
  }

  const state = readLocalState();
  const alvo = state.aulas.find((a) => a.id === aulaId);
  if (!alvo) return null;
  const atualizada: Aula = {
    ...alvo,
    alunoConfirmou: confirmou,
    confirmacaoEnviadaEm: alvo.confirmacaoEnviadaEm ?? agoraIso,
  };
  writeLocalState({
    ...state,
    aulas: state.aulas.map((a) => (a.id === aulaId ? atualizada : a)),
  });
  return atualizada;
}

// ============================================================================
// BLOQUEIOS DE HORÁRIO
// ============================================================================

export async function getBloqueios(filtro?: {
  dataKey?: string;
}): Promise<BloqueioHorario[]> {
  let bloqueios: BloqueioHorario[] = [];
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) return [];
    const { data, error } = await supabase
      .from("bloqueios_horario")
      .select("*")
      .eq("user_id", userId)
      .order("data_hora_inicio", { ascending: true });
    if (!error && data) {
      bloqueios = data.map(mapBloqueioFromRow);
      writeUserCacheSlice(userId, "bloqueios", bloqueios);
    } else {
      bloqueios = readUserCacheSlice<BloqueioHorario[]>(userId, "bloqueios") ?? [];
    }
  } else {
    bloqueios = [...readLocalState().bloqueios];
  }

  if (filtro?.dataKey) {
    bloqueios = bloqueios.filter(
      (b) => toDateKey(new Date(b.dataHoraInicio)) === filtro.dataKey
    );
  }
  return bloqueios.sort(
    (a, b) =>
      new Date(a.dataHoraInicio).getTime() -
      new Date(b.dataHoraInicio).getTime()
  );
}

export async function saveBloqueio(
  bloqueio: BloqueioHorario
): Promise<BloqueioHorario> {
  const userId = await getActiveUserId();
  if (userId && supabase) {
    await supabase
      .from("bloqueios_horario")
      .upsert(mapBloqueioToRow(bloqueio, userId));
    notifyDbUpdated();
    return bloqueio;
  }
  const state = readLocalState();
  const exists = state.bloqueios.some((b) => b.id === bloqueio.id);
  const bloqueios = exists
    ? state.bloqueios.map((b) => (b.id === bloqueio.id ? bloqueio : b))
    : [...state.bloqueios, bloqueio];
  writeLocalState({ ...state, bloqueios });
  return bloqueio;
}

export async function deleteBloqueio(id: string): Promise<void> {
  const userId = await getActiveUserId();
  if (userId && supabase) {
    await supabase.from("bloqueios_horario").delete().eq("id", id);
    notifyDbUpdated();
    return;
  }
  const state = readLocalState();
  writeLocalState({
    ...state,
    bloqueios: state.bloqueios.filter((b) => b.id !== id),
  });
}

// ============================================================================
// PAGAMENTOS
// ============================================================================

export async function getPagamentos(
  competenciaMes?: string
): Promise<Pagamento[]> {
  let pagamentos: Pagamento[] = [];
  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) return [];
    let query = supabase
      .from("pagamentos")
      .select("*")
      .eq("user_id", userId);
    if (competenciaMes) {
      query = query.eq("competencia_mes", competenciaMes);
    }
    const { data, error } = await query;
    if (!error && data) {
      pagamentos = data.map(mapPagamentoFromRow);
      if (!competenciaMes) writeUserCacheSlice(userId, "pagamentos", pagamentos);
    } else {
      const cached = readUserCacheSlice<Pagamento[]>(userId, "pagamentos") ?? [];
      pagamentos = competenciaMes
        ? cached.filter((p) => p.competenciaMes === competenciaMes)
        : cached;
    }
  } else {
    pagamentos = [...readLocalState().pagamentos];
    if (competenciaMes) {
      pagamentos = pagamentos.filter(
        (p) => p.competenciaMes === competenciaMes
      );
    }
  }
  return pagamentos;
}

export async function savePagamento(pagamento: Pagamento): Promise<Pagamento> {
  const userId = await getActiveUserId();
  if (userId && supabase) {
    const row = mapPagamentoToRow(pagamento, userId);
    const { error } = await supabase.from("pagamentos").upsert(row);
    if (error) {
      if (pagamento.alunoId && error.message.toLowerCase().includes("descricao")) {
        const { descricao: _ignored, ...rowWithoutDesc } = row;
        void _ignored;
        const retry = await supabase.from("pagamentos").upsert(rowWithoutDesc);
        if (retry.error) {
          throw new Error(`Erro ao salvar pagamento: ${retry.error.message}`);
        }
      } else {
        throw new Error(`Erro ao salvar lançamento no Supabase: ${error.message}`);
      }
    }
    notifyDbUpdated();
    return pagamento;
  }
  const state = readLocalState();
  const exists = state.pagamentos.some((p) => p.id === pagamento.id);
  const pagamentos = exists
    ? state.pagamentos.map((p) => (p.id === pagamento.id ? pagamento : p))
    : [...state.pagamentos, pagamento];
  writeLocalState({ ...state, pagamentos });
  return pagamento;
}

export async function registrarPagamento(
  pagamentoId: string,
  formaPagamento: FormaPagamento
): Promise<Pagamento | null> {
  const hojeKey = toDateKey(new Date());
  const userId = await getActiveUserId();
  if (userId && supabase) {
    let { data, error } = await supabase
      .from("pagamentos")
      .update({
        status: "pago",
        forma_pagamento: formaPagamento,
        data_pagamento: hojeKey,
      })
      .eq("id", pagamentoId)
      .select()
      .single();

    // Fallback automático caso o banco antigo ainda tenha CHECK restrito a 'cartao'
    if (
      error &&
      (formaPagamento === "cartao_credito" ||
        formaPagamento === "cartao_debito")
    ) {
      const retry = await supabase
        .from("pagamentos")
        .update({
          status: "pago",
          forma_pagamento: "cartao",
          data_pagamento: hojeKey,
        })
        .eq("id", pagamentoId)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(`Erro ao confirmar recebimento: ${error.message}`);
    }
    notifyDbUpdated();
    return data ? mapPagamentoFromRow(data) : null;
  }

  const state = readLocalState();
  const target = state.pagamentos.find((p) => p.id === pagamentoId);
  if (!target) return null;
  const atualizado: Pagamento = {
    ...target,
    status: "pago",
    formaPagamento,
    dataPagamento: hojeKey,
  };
  writeLocalState({
    ...state,
    pagamentos: state.pagamentos.map((p) =>
      p.id === pagamentoId ? atualizado : p
    ),
  });
  return atualizado;
}

export async function registrarEnvioCobranca(
  pagamentoId: string
): Promise<Pagamento | null> {
  const agoraIso = new Date().toISOString();
  const userId = await getActiveUserId();
  if (userId && supabase) {
    const { data } = await supabase
      .from("pagamentos")
      .update({ ultimo_envio_cobranca: agoraIso })
      .eq("id", pagamentoId)
      .select()
      .single();
    notifyDbUpdated();
    return data ? mapPagamentoFromRow(data) : null;
  }

  const state = readLocalState();
  const target = state.pagamentos.find((p) => p.id === pagamentoId);
  if (!target) return null;
  const atualizado: Pagamento = { ...target, ultimoEnvioCobranca: agoraIso };
  writeLocalState({
    ...state,
    pagamentos: state.pagamentos.map((p) =>
      p.id === pagamentoId ? atualizado : p
    ),
  });
  return atualizado;
}

export async function gerarCobrancasDoMes(
  competenciaMes: string
): Promise<Pagamento[]> {
  const [alunos, aulas, existentesNoMes] = await Promise.all([
    getAlunos(),
    getAulas(),
    getPagamentos(competenciaMes),
  ]);

  const [ano, mes] = competenciaMes.split("-").map(Number);
  const ultimoDiaMes = new Date(ano, mes, 0).getDate();
  const hojeKey = toDateKey(new Date());

  const ativos = alunos.filter((a) => a.status === "ativo");
  const alunosComCobranca = new Set(existentesNoMes.map((p) => p.alunoId));
  const novosPagamentos: Pagamento[] = [];

  for (const aluno of ativos) {
    if (alunosComCobranca.has(aluno.id)) continue;

    let valor = aluno.valorPlano;
    if (aluno.tipoPlano === "hora_avulsa") {
      const aulasCobraveis = aulas.filter((a) => {
        if (a.alunoId !== aluno.id) return false;
        if (a.status !== "realizada" && a.status !== "falta_cobrada") {
          return false;
        }
        const d = new Date(a.dataHoraInicio);
        const comp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        return comp === competenciaMes;
      }).length;
      valor =
        aulasCobraveis > 0 ? aulasCobraveis * aluno.valorPlano : aluno.valorPlano;
    }

    const dia = Math.min(ultimoDiaMes, Math.max(1, aluno.diaVencimento));
    const dataVencimento = `${competenciaMes}-${String(dia).padStart(2, "0")}`;
    const status = dataVencimento < hojeKey ? "atrasado" : "pendente";

    novosPagamentos.push({
      id: `pag-${competenciaMes}-${aluno.id}-${Date.now()}`,
      alunoId: aluno.id,
      competenciaMes,
      valor,
      dataVencimento,
      status,
    });
  }

  if (novosPagamentos.length > 0) {
    const userId = await getActiveUserId();
    if (userId && supabase) {
      await supabase
        .from("pagamentos")
        .upsert(novosPagamentos.map((p) => mapPagamentoToRow(p, userId)));
      notifyDbUpdated();
    } else {
      const state = readLocalState();
      writeLocalState({
        ...state,
        pagamentos: [...state.pagamentos, ...novosPagamentos],
      });
    }
  }

  return novosPagamentos;
}

// ============================================================================
// CONFIGURAÇÕES, RESET E MIGRAÇÃO LOCAL -> SUPABASE
// ============================================================================

export async function getConfiguracoes(): Promise<ConfiguracoesPersonal> {
  if (isSupabaseConfigured && supabase) {
    const user = await getActiveSessionUser();
    if (!user) return buildEmptyCloudConfig();
    const { data, error } = await supabase
      .from("perfis_personal")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!error && data) {
      const mapped = mapConfigFromRow(data);
      writeUserCacheSlice(user.id, "configuracoes", mapped);
      return mapped;
    }
    const cached = readUserCacheSlice<ConfiguracoesPersonal>(
      user.id,
      "configuracoes"
    );
    if (cached) {
      return {
        ...cached,
        preferenciasNotificacoes: normalizePreferenciasNotificacoes(
          cached.preferenciasNotificacoes
        ),
      };
    }
    return buildEmptyCloudConfig(user.nomeMetadata || "Personal");
  }
  const localCfg = readLocalState().configuracoes;
  return {
    ...localCfg,
    preferenciasNotificacoes: normalizePreferenciasNotificacoes(
      localCfg.preferenciasNotificacoes
    ),
  };
}

export async function saveConfiguracoes(
  config: ConfiguracoesPersonal
): Promise<ConfiguracoesPersonal> {
  const normalized: ConfiguracoesPersonal = {
    ...config,
    preferenciasNotificacoes: normalizePreferenciasNotificacoes(
      config.preferenciasNotificacoes
    ),
  };

  if (isSupabaseConfigured && supabase) {
    const userId = await getActiveUserId();
    if (!userId) throw new Error("Faça login para salvar configurações.");
    const { error } = await supabase
      .from("perfis_personal")
      .upsert(mapConfigToRow(normalized, userId), { onConflict: "user_id" });
    if (error) {
      throw new Error(`Erro ao salvar perfil no Supabase: ${error.message}`);
    }
    writeUserCacheSlice(userId, "configuracoes", normalized);
    notifyDbUpdated();
    return normalized;
  }
  const state = readLocalState();
  writeLocalState({ ...state, configuracoes: normalized });
  return normalized;
}

export async function savePreferenciasNotificacoes(
  prefs: PreferenciasNotificacoes
): Promise<PreferenciasNotificacoes> {
  const normalizedPrefs = normalizePreferenciasNotificacoes(prefs);
  const current = await getConfiguracoes();
  const updated: ConfiguracoesPersonal = {
    ...current,
    preferenciasNotificacoes: normalizedPrefs,
  };
  await saveConfiguracoes(updated);
  return normalizedPrefs;
}

export async function resetDatabase(): Promise<RotaFitDatabaseState> {
  const seed = buildSeedState();
  writeLocalState(seed);
  return seed;
}

/**
 * Retorna true apenas se houver dados reais cadastrados manualmente no localStorage
 * (ignora completamente dados fictícios do seed de demonstração).
 */
export function hasLocalDataToImport(): boolean {
  if (!isBrowser()) return false;
  if (window.localStorage.getItem(IMPORT_DISMISSED_KEY) === "1") return false;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as RotaFitDatabaseState;
    const hasCustomLocal = (parsed.locais ?? []).some(
      (l) => !SEED_LOCAL_IDS.has(l.id)
    );
    const hasCustomAluno = (parsed.alunos ?? []).some(
      (a) => !SEED_ALUNO_IDS.has(a.id)
    );
    return hasCustomLocal || hasCustomAluno;
  } catch {
    return false;
  }
}

export function dismissLocalDataImport(): void {
  if (isBrowser()) {
    window.localStorage.setItem(IMPORT_DISMISSED_KEY, "1");
  }
}

export async function importLocalDataToSupabase(): Promise<{
  locais: number;
  alunos: number;
  aulas: number;
  pagamentos: number;
}> {
  const userId = await getActiveUserId();
  if (!userId || !supabase) {
    throw new Error("Sessão Supabase não encontrada.");
  }

  const localState = readLocalState();

  await supabase
    .from("perfis_personal")
    .upsert(mapConfigToRow(localState.configuracoes, userId));

  if (localState.locais.length > 0) {
    await supabase
      .from("locais")
      .upsert(localState.locais.map((l) => mapLocalToRow(l, userId)));
  }

  if (localState.alunos.length > 0) {
    await supabase
      .from("alunos")
      .upsert(localState.alunos.map((a) => mapAlunoToRow(a, userId)));
  }

  if (localState.aulas.length > 0) {
    await supabase
      .from("aulas")
      .upsert(localState.aulas.map((a) => mapAulaToRow(a, userId)));
  }

  if (localState.bloqueios.length > 0) {
    await supabase
      .from("bloqueios_horario")
      .upsert(localState.bloqueios.map((b) => mapBloqueioToRow(b, userId)));
  }

  if (localState.pagamentos.length > 0) {
    await supabase
      .from("pagamentos")
      .upsert(localState.pagamentos.map((p) => mapPagamentoToRow(p, userId)));
  }

  dismissLocalDataImport();
  notifyDbUpdated();

  return {
    locais: localState.locais.length,
    alunos: localState.alunos.length,
    aulas: localState.aulas.length,
    pagamentos: localState.pagamentos.length,
  };
}

// ============================================================================
// LINK PÚBLICO DE CONSULTA DO ALUNO (/aluno/[token])
// ============================================================================

export async function getResumoPublicoAluno(
  token: string
): Promise<ResumoPublicoAluno | null> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc("get_resumo_publico_aluno", {
      p_token: token,
    });
    if (!error && data) {
      return data as ResumoPublicoAluno;
    }
  }

  // Fallback local (permite testar /aluno/[token] mesmo em modo offline local)
  const state = readLocalState();
  const aluno = state.alunos.find(
    (a) => a.tokenPublico === token || a.id === token
  );
  if (!aluno) return null;

  const locaisMap = new Map(state.locais.map((l) => [l.id, l]));
  const competenciaMes = getCompetenciaAtual();
  const pagamentoMes = state.pagamentos.find(
    (p) => p.alunoId === aluno.id && p.competenciaMes === competenciaMes
  );

  const agoraMs = Date.now() - 60 * 60 * 1000;
  const proximasAulas = state.aulas
    .filter(
      (a) =>
        a.alunoId === aluno.id &&
        a.status === "agendada" &&
        new Date(a.dataHoraInicio).getTime() >= agoraMs
    )
    .sort(
      (a, b) =>
        new Date(a.dataHoraInicio).getTime() -
        new Date(b.dataHoraInicio).getTime()
    )
    .slice(0, 8)
    .map((a) => ({
      id: a.id,
      dataHoraInicio: a.dataHoraInicio,
      duracaoMinutos: a.duracaoMinutos,
      localNome: locaisMap.get(a.localId)?.nome ?? "Academia",
    }));

  return {
    alunoNome: aluno.nome,
    personalNome: state.configuracoes.nomePersonal,
    personalCref: state.configuracoes.cref ?? null,
    creditosReposicao: aluno.creditosReposicao,
    competenciaMes,
    statusFinanceiro: pagamentoMes?.status ?? "em_dia",
    valorMes: pagamentoMes?.valor ?? null,
    dataVencimento: pagamentoMes?.dataVencimento ?? null,
    proximasAulas,
  };
}
