import {
  Aluno,
  Aula,
  ConfiguracoesPersonal,
  Local,
  Pagamento,
} from "@/types";
import { calcularDeslocamento } from "./routing";
import { isoToDateKey, toDateKey } from "@/lib/format";

export function formatCompetenciaLabel(competenciaMes: string): string {
  const [ano, mes] = competenciaMes.split("-").map(Number);
  const date = new Date(ano, mes - 1, 1);
  const label = date.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatCompetenciaShort(competenciaMes: string): string {
  const [ano, mes] = competenciaMes.split("-").map(Number);
  const date = new Date(ano, mes - 1, 1);
  const m = date
    .toLocaleDateString("pt-BR", { month: "short" })
    .replace(".", "");
  return m.charAt(0).toUpperCase() + m.slice(1);
}

export function shiftCompetencia(
  competenciaMes: string,
  deltaMonths: number
): string {
  const [ano, mes] = competenciaMes.split("-").map(Number);
  const date = new Date(ano, mes - 1 + deltaMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function getCompetenciaFromIso(isoDate: string): string {
  const d = new Date(isoDate);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function calcularDiasAtraso(dataVencimento: string): number {
  const hojeKey = toDateKey(new Date());
  if (dataVencimento >= hojeKey) return 0;
  const [y1, m1, d1] = dataVencimento.split("-").map(Number);
  const [y2, m2, d2] = hojeKey.split("-").map(Number);
  const dtVenc = new Date(y1, m1 - 1, d1);
  const dtHoje = new Date(y2, m2 - 1, d2);
  return Math.max(
    1,
    Math.round((dtHoje.getTime() - dtVenc.getTime()) / (1000 * 60 * 60 * 24))
  );
}

export function calcularDiasRestantes(dataVencimento: string): number {
  const hojeKey = toDateKey(new Date());
  const [y1, m1, d1] = dataVencimento.split("-").map(Number);
  const [y2, m2, d2] = hojeKey.split("-").map(Number);
  const dtVenc = new Date(y1, m1 - 1, d1);
  const dtHoje = new Date(y2, m2 - 1, d2);
  return Math.round(
    (dtVenc.getTime() - dtHoje.getTime()) / (1000 * 60 * 60 * 24)
  );
}

export function formatFormaPagamentoLabel(forma?: string): string {
  switch (forma) {
    case "pix":
      return "Pix";
    case "cartao_credito":
      return "Crédito";
    case "cartao_debito":
      return "Débito";
    case "cartao":
      return "Cartão";
    case "dinheiro":
      return "Dinheiro";
    case "transferencia":
      return "Transferência";
    default:
      return "Pix";
  }
}

export function calcularValorHoraAluno(aluno: Aluno): number {
  if (aluno.tipoPlano === "hora_avulsa") return aluno.valorPlano;
  if (aluno.tipoPlano === "pacote") {
    const qtd = aluno.aulasNoPacote && aluno.aulasNoPacote > 0 ? aluno.aulasNoPacote : 10;
    return aluno.valorPlano / qtd;
  }
  // Mensalidade: estimativa padrão de 8 aulas/mês (2x/semana)
  return aluno.valorPlano / 8;
}

export function formatCompetenciaShortWithYear(competenciaMes: string): string {
  const [ano, mes] = competenciaMes.split("-").map(Number);
  const date = new Date(ano, mes - 1, 1);
  const m = date
    .toLocaleDateString("pt-BR", { month: "short" })
    .replace(".", "");
  return `${m.charAt(0).toUpperCase() + m.slice(1)} ${ano}`;
}

export interface EvolucaoMesItem {
  competenciaMes: string;
  labelCurto: string;
  valorBruto: number;
  valorRecebido: number;
  valorAReceber: number;
  valorEmAtraso: number;
  isSelecionado: boolean;
}

export function calcularEvolucao6Meses(
  competenciaMes: string,
  pagamentos: Pagamento[]
): EvolucaoMesItem[] {
  const items: EvolucaoMesItem[] = [];
  const hojeKey = toDateKey(new Date());

  for (let offset = -5; offset <= 0; offset++) {
    const comp = shiftCompetencia(competenciaMes, offset);
    const pagsMes = pagamentos.filter((p) => p.competenciaMes === comp);
    const valorBruto = pagsMes.reduce((acc, p) => acc + p.valor, 0);
    const valorRecebido = pagsMes
      .filter((p) => p.status === "pago")
      .reduce((acc, p) => acc + p.valor, 0);
    const valorEmAtraso = pagsMes
      .filter((p) => p.status !== "pago" && p.dataVencimento < hojeKey)
      .reduce((acc, p) => acc + p.valor, 0);
    const valorAReceber = pagsMes
      .filter((p) => p.status !== "pago" && p.dataVencimento >= hojeKey)
      .reduce((acc, p) => acc + p.valor, 0);

    items.push({
      competenciaMes: comp,
      labelCurto: formatCompetenciaShort(comp),
      valorBruto,
      valorRecebido,
      valorAReceber,
      valorEmAtraso,
      isSelecionado: offset === 0,
    });
  }

  return items;
}

export type DiagnosticoRentabilidade =
  | "compensa_muito"
  | "na_media"
  | "alerta";

export interface RentabilidadeLocal {
  local: Local;
  alunosAtivosNoLocal: number;
  aulasNoMes: number;
  receitaBruta: number;
  taxaAcademia: number;
  custoDeslocamento: number;
  kmDeslocamento: number;
  horasAula: number;
  horasTransito: number;
  minutosTransito: number;
  tempoTotalHoras: number;
  lucroLiquido: number;
  horaLiquidaReal: number;
  percentualTransito: number;
  diagnostico: DiagnosticoRentabilidade;
  horaLiquidaSimulada: number;
}

export function calcularRentabilidadePorLocal(params: {
  competenciaMes: string;
  locais: Local[];
  aulas: Aula[];
  alunos: Aluno[];
  pagamentos: Pagamento[];
  config?: ConfiguracoesPersonal | null;
}): RentabilidadeLocal[] {
  const { competenciaMes, locais, aulas, alunos, pagamentos, config } = params;

  const locaisMap = new Map(locais.map((l) => [l.id, l]));
  const alunosMap = new Map(alunos.map((a) => [a.id, a]));
  const alunosAtivos = alunos.filter((a) => a.status === "ativo");

  // Valor/hora médio cobrado pelo personal (referência para diagnóstico)
  const valorHoraMedioPersonal =
    alunosAtivos.length > 0
      ? alunosAtivos.reduce((acc, a) => acc + calcularValorHoraAluno(a), 0) /
        alunosAtivos.length
      : 120;

  // Aulas válidas do mês (realizadas, falta cobrada ou agendadas)
  const aulasDoMes = aulas
    .filter((a) => {
      if (getCompetenciaFromIso(a.dataHoraInicio) !== competenciaMes) {
        return false;
      }
      return (
        a.status === "realizada" ||
        a.status === "falta_cobrada" ||
        a.status === "agendada"
      );
    })
    .sort(
      (a, b) =>
        new Date(a.dataHoraInicio).getTime() -
        new Date(b.dataHoraInicio).getTime()
    );

  // Agrupa aulas por dia para somar deslocamentos reais para chegar em cada local
  const aulasPorDia = new Map<string, Aula[]>();
  for (const aula of aulasDoMes) {
    const key = isoToDateKey(aula.dataHoraInicio);
    const list = aulasPorDia.get(key) ?? [];
    list.push(aula);
    aulasPorDia.set(key, list);
  }

  const kmPorLocal = new Map<string, number>();
  const minTransitoPorLocal = new Map<string, number>();
  const custoDeslPorLocal = new Map<string, number>();

  for (const [, diaAulas] of Array.from(aulasPorDia.entries())) {
    for (let i = 1; i < diaAulas.length; i++) {
      const anteriorLocal = locaisMap.get(diaAulas[i - 1].localId);
      const destinoLocal = locaisMap.get(diaAulas[i].localId);
      if (anteriorLocal && destinoLocal && anteriorLocal.id !== destinoLocal.id) {
        const desl = calcularDeslocamento(
          anteriorLocal,
          destinoLocal,
          config ?? undefined
        );
        kmPorLocal.set(
          destinoLocal.id,
          (kmPorLocal.get(destinoLocal.id) ?? 0) + desl.distanciaKm
        );
        minTransitoPorLocal.set(
          destinoLocal.id,
          (minTransitoPorLocal.get(destinoLocal.id) ?? 0) + desl.tempoMinutos
        );
        custoDeslPorLocal.set(
          destinoLocal.id,
          (custoDeslPorLocal.get(destinoLocal.id) ?? 0) + desl.custoEstimado
        );
      }
    }
  }

  const pagsDoMes = pagamentos.filter(
    (p) => p.competenciaMes === competenciaMes
  );

  return locais.map((local) => {
    const alunosDoLocal = alunosAtivos.filter(
      (a) => a.localPadraoId === local.id
    );
    const aulasLocal = aulasDoMes.filter((a) => a.localId === local.id);

    // Receita Bruta: soma dos pagamentos do mês dos alunos deste local (ou fallback pelas aulas)
    const receitaPorPagamentos = pagsDoMes
      .filter((p) => {
        const aluno = alunosMap.get(p.alunoId);
        return aluno?.localPadraoId === local.id;
      })
      .reduce((acc, p) => acc + p.valor, 0);

    const receitaPorAulas = aulasLocal.reduce((acc, aula) => {
      const aluno = alunosMap.get(aula.alunoId);
      if (!aluno) return acc;
      return acc + calcularValorHoraAluno(aluno);
    }, 0);

    const receitaBruta =
      receitaPorPagamentos > 0 ? receitaPorPagamentos : receitaPorAulas;

    // Taxa da Academia
    let taxaAcademia = 0;
    if (local.tipoTaxa === "fixa_mensal") {
      taxaAcademia = local.valorTaxa;
    } else if (local.tipoTaxa === "por_aluno") {
      taxaAcademia = local.valorTaxa * alunosDoLocal.length;
    } else if (local.tipoTaxa === "por_aula") {
      taxaAcademia = local.valorTaxa * aulasLocal.length;
    }

    const kmDeslocamento =
      Math.round((kmPorLocal.get(local.id) ?? 0) * 10) / 10;
    const minutosTransito = minTransitoPorLocal.get(local.id) ?? 0;
    const custoDeslocamento =
      Math.round((custoDeslPorLocal.get(local.id) ?? 0) * 100) / 100;

    // Horas de aula: usa aulas registradas no mês; se houver receita mensal mas poucas aulas na semana atual, considera mínimo de aulas reais
    const horasAula =
      aulasLocal.reduce((acc, a) => acc + a.duracaoMinutos, 0) / 60;
    const horasTransito = minutosTransito / 60;
    const tempoTotalHoras = horasAula + horasTransito;

    const lucroLiquido = receitaBruta - taxaAcademia - custoDeslocamento;
    const horaLiquidaReal =
      tempoTotalHoras > 0 ? lucroLiquido / tempoTotalHoras : 0;

    const percentualTransito =
      tempoTotalHoras > 0 ? horasTransito / tempoTotalHoras : 0;

    let diagnostico: DiagnosticoRentabilidade = "na_media";
    if (
      tempoTotalHoras > 0 &&
      (horaLiquidaReal < valorHoraMedioPersonal * 0.65 ||
        percentualTransito > 0.25)
    ) {
      diagnostico = "alerta";
    } else if (
      tempoTotalHoras > 0 &&
      horaLiquidaReal >= valorHoraMedioPersonal * 0.85 &&
      percentualTransito <= 0.15
    ) {
      diagnostico = "compensa_muito";
    }

    // Simulação Inteligente: +1 aluno (4 aulas/mês) no mesmo bloco (0 min extra de deslocamento)
    const valorHoraLocal =
      alunosDoLocal.length > 0
        ? alunosDoLocal.reduce((acc, a) => acc + calcularValorHoraAluno(a), 0) /
          alunosDoLocal.length
        : valorHoraMedioPersonal;

    const receitaExtra = valorHoraLocal * 4;
    const taxaExtra =
      local.tipoTaxa === "por_aluno"
        ? local.valorTaxa
        : local.tipoTaxa === "por_aula"
          ? local.valorTaxa * 4
          : 0;
    const horaLiquidaSimulada =
      (lucroLiquido + receitaExtra - taxaExtra) / (tempoTotalHoras + 4);

    return {
      local,
      alunosAtivosNoLocal: alunosDoLocal.length,
      aulasNoMes: aulasLocal.length,
      receitaBruta,
      taxaAcademia,
      custoDeslocamento,
      kmDeslocamento,
      horasAula,
      horasTransito,
      minutosTransito,
      tempoTotalHoras,
      lucroLiquido,
      horaLiquidaReal,
      percentualTransito,
      diagnostico,
      horaLiquidaSimulada,
    };
  });
}

export interface ResumoFinanceiroMes {
  faturamentoBruto: number;
  recebido: number;
  aReceber: number; // estritamente não vencidos (dataVencimento >= hoje)
  emAtraso: number; // estritamente vencidos (dataVencimento < hoje)
  totalTaxasAcademias: number;
  totalCustoDeslocamento: number;
  saldoLiquidoEstimado: number; // recebido - deslocamento
  lucroLiquidoEstimado: number;
}

export function calcularResumoFinanceiroMes(params: {
  competenciaMes: string;
  pagamentos: Pagamento[];
  rentabilidadeLocais: RentabilidadeLocal[];
}): ResumoFinanceiroMes {
  const { competenciaMes, pagamentos, rentabilidadeLocais } = params;
  const hojeKey = toDateKey(new Date());
  const pagsMes = pagamentos.filter(
    (p) => p.competenciaMes === competenciaMes
  );

  const faturamentoBruto = pagsMes.reduce((acc, p) => acc + p.valor, 0);
  const recebido = pagsMes
    .filter((p) => p.status === "pago")
    .reduce((acc, p) => acc + p.valor, 0);
  const aReceber = pagsMes
    .filter((p) => p.status !== "pago" && p.dataVencimento >= hojeKey)
    .reduce((acc, p) => acc + p.valor, 0);
  const emAtraso = pagsMes
    .filter((p) => p.status !== "pago" && p.dataVencimento < hojeKey)
    .reduce((acc, p) => acc + p.valor, 0);

  const totalTaxasAcademias = rentabilidadeLocais.reduce(
    (acc, r) => acc + r.taxaAcademia,
    0
  );
  const totalCustoDeslocamento = rentabilidadeLocais.reduce(
    (acc, r) => acc + r.custoDeslocamento,
    0
  );

  const saldoLiquidoEstimado = recebido - totalCustoDeslocamento;
  const lucroLiquidoEstimado =
    faturamentoBruto - totalTaxasAcademias - totalCustoDeslocamento;

  return {
    faturamentoBruto,
    recebido,
    aReceber,
    emAtraso,
    totalTaxasAcademias,
    totalCustoDeslocamento,
    saldoLiquidoEstimado,
    lucroLiquidoEstimado,
  };
}
