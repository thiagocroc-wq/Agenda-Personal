export type TipoTaxaLocal = "nenhuma" | "fixa_mensal" | "por_aluno" | "por_aula";

export interface Local {
  id: string;
  nome: string;
  endereco: string;
  latitude: number;
  longitude: number;
  tipoTaxa: TipoTaxaLocal;
  valorTaxa: number;
}

export type TipoPlanoAluno = "hora_avulsa" | "pacote" | "mensalidade";
export type StatusAluno = "ativo" | "inativo";

export interface Aluno {
  id: string;
  nome: string;
  fotoUrl?: string;
  whatsapp: string;
  localPadraoId: string;
  linkAulaOnline?: string;
  tipoPlano: TipoPlanoAluno;
  valorPlano: number;
  aulasNoPacote?: number;
  diaVencimento: number;
  formaPagamentoPadrao?: FormaPagamento;
  regraCancelamentoHoras: number;
  creditosReposicao: number;
  status: StatusAluno;
  observacoesGerais?: string;
  tokenPublico?: string;
  creditoDevolucaoValor?: number;
  creditoDevolucaoDevolvidoEm?: string;
}

export type StatusAula =
  | "agendada"
  | "realizada"
  | "falta_cobrada"
  | "falta_repor"
  | "cancelada_personal";

export interface Aula {
  id: string;
  alunoId: string;
  localId: string;
  linkAulaOnline?: string;
  dataHoraInicio: string; // ISO 8601 local/UTC string
  duracaoMinutos: number;
  status: StatusAula;
  observacoes: string;
  confirmacaoEnviadaEm?: string; // ISO 8601
  alunoConfirmou?: boolean;
  reagendada?: boolean;
  dataHoraOriginal?: string; // ISO 8601; primeiro horário antes do reagendamento
}

export type StatusPagamento = "pago" | "pendente" | "atrasado";
export type FormaPagamento =
  | "pix"
  | "cartao"
  | "cartao_credito"
  | "cartao_debito"
  | "dinheiro"
  | "transferencia";

export interface Pagamento {
  id: string;
  alunoId: string; // vazio ("") quando for lançamento avulso sem aluno vinculado
  descricao?: string; // ex: "Avaliação Física", "Consultoria Online"
  competenciaMes: string; // formato "YYYY-MM"
  valor: number;
  dataVencimento: string; // formato "YYYY-MM-DD"
  dataPagamento?: string; // formato "YYYY-MM-DD"
  status: StatusPagamento;
  formaPagamento?: FormaPagamento;
  ultimoEnvioCobranca?: string; // ISO 8601
}

export type DiaSemanaKey =
  | "seg"
  | "ter"
  | "qua"
  | "qui"
  | "sex"
  | "sab"
  | "dom";

export type CategoriaRotina = "almoco" | "familia" | "descanso" | "outro";

export interface BlocoRotina {
  id: string;
  titulo: string;
  categoria: CategoriaRotina;
  diasSemana: DiaSemanaKey[];
  horaInicio: string; // "HH:MM"
  horaFim: string; // "HH:MM"
  ativo: boolean;
}

export interface JornadaDia {
  ativo: boolean;
  inicio: string; // "HH:MM"
  fim: string; // "HH:MM"
  metaHoras: number;
}

export type JornadaSemanal = Record<DiaSemanaKey, JornadaDia>;

export interface PreferenciasNotificacoes {
  ativadasNoAparelho: boolean;
  recebimentosDoDia: { ativo: boolean; horario: string };
  atrasoPagamento: { ativo: boolean; horario: string };
  resumoAgendaMatinal: { ativo: boolean };
  alertaTransito: { ativo: boolean; antecedenciaMinutos: number };
  checkinEsquecido: { ativo: boolean };
  acumuloReposicao: { ativo: boolean };
}

export interface ConfiguracoesPersonal {
  nomePersonal: string;
  cref?: string;
  fotoUrl?: string;
  chavePix: string;
  custoKmDeslocamento: number; // padrão 1.20 (R$/km)
  velocidadeMediaUrbana: number; // padrão 25 (km/h)
  googleMapsApiKey?: string;
  diasTrabalho: DiaSemanaKey[];
  horarioInicioExpediente: string; // padrão "06:00"
  horarioFimExpediente: string; // padrão "21:00"
  metaHorasDiarias: number; // padrão 8
  jornadaSemanal: JornadaSemanal;
  blocosRotina: BlocoRotina[];
  preferenciasNotificacoes?: PreferenciasNotificacoes;
}

export interface BloqueioHorario {
  id: string;
  titulo: string;
  dataHoraInicio: string; // ISO 8601
  duracaoMinutos: number;
  observacoes?: string;
}

export interface AulaDetalhada extends Aula {
  aluno?: Aluno;
  local?: Local;
}

export interface ResumoPublicoAula {
  id: string;
  dataHoraInicio: string;
  duracaoMinutos: number;
  localNome: string;
}

export interface ResumoPublicoAluno {
  alunoNome: string;
  personalNome: string;
  personalCref?: string | null;
  creditosReposicao: number;
  competenciaMes: string;
  statusFinanceiro: "pago" | "pendente" | "atrasado" | "em_dia";
  valorMes?: number | null;
  dataVencimento?: string | null;
  proximasAulas: ResumoPublicoAula[];
}

export interface RotaFitDatabaseState {
  locais: Local[];
  alunos: Aluno[];
  aulas: Aula[];
  bloqueios: BloqueioHorario[];
  pagamentos: Pagamento[];
  configuracoes: ConfiguracoesPersonal;
}
