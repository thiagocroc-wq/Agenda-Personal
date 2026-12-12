"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, MapPin, Users, RefreshCw } from "lucide-react";
import { Aluno, Local, Pagamento } from "@/types";
import {
  DB_UPDATED_EVENT,
  getAlunos,
  getLocais,
  getPagamentos,
} from "@/services/database";
import {
  formatCurrency,
  formatPlanoResumo,
  getCompetenciaAtual,
  toDateKey,
} from "@/lib/format";
import {
  calcularDiasAtraso,
  calcularDiasRestantes,
} from "@/services/finance";
import { Badge, Card } from "@/components/ui";
import { LocaisModal } from "@/components/locais/LocaisModal";
import { AlunoAvatar } from "./AlunoAvatar";
import { AlunoFormModal } from "./AlunoFormModal";
import { useAlunoProfile } from "./AlunoProfileProvider";

type FiltroAluno = "todos" | "ativos" | "reposicao" | "inativos" | "estorno";

const FILTROS: { id: FiltroAluno; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "ativos", label: "Ativos" },
  { id: "reposicao", label: "Com reposição" },
  { id: "inativos", label: "Inativos" },
];

export function AlunosView() {
  const { openAlunoProfile } = useAlunoProfile();
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [loading, setLoading] = useState(true);

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroAluno>("todos");

  const [locaisModalOpen, setLocaisModalOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const loadData = useCallback(async () => {
    const [alunosData, locaisData, pagamentosData] = await Promise.all([
      getAlunos(),
      getLocais(),
      getPagamentos(getCompetenciaAtual()),
    ]);
    setAlunos(alunosData);
    setLocais(locaisData);
    setPagamentos(pagamentosData);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener(DB_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(DB_UPDATED_EVENT, handleUpdate);
  }, [loadData]);

  const hojeKey = toDateKey(new Date());

  const locaisMap = useMemo(
    () => new Map(locais.map((l) => [l.id, l])),
    [locais]
  );

  const pagamentoByAluno = useMemo(
    () => new Map(pagamentos.map((p) => [p.alunoId, p])),
    [pagamentos]
  );

  const alunosComCreditoPendente = alunos.filter(
    (aluno) =>
      (aluno.creditoDevolucaoValor ?? 0) > 0 &&
      !aluno.creditoDevolucaoDevolvidoEm
  );
  const filtrosVisiveis =
    alunosComCreditoPendente.length > 0
      ? [...FILTROS, { id: "estorno" as const, label: `Crédito a devolver (${alunosComCreditoPendente.length})` }]
      : FILTROS;

  useEffect(() => {
    if (filtro === "estorno" && alunosComCreditoPendente.length === 0) {
      setFiltro("todos");
    }
  }, [filtro, alunosComCreditoPendente.length]);

  const alunosFiltrados = useMemo(() => {
    const query = busca.trim().toLowerCase();

    return alunos
      .filter((aluno) => {
        if (filtro === "ativos" && aluno.status !== "ativo") return false;
        if (filtro === "inativos" && aluno.status !== "inativo") return false;
        if (filtro === "reposicao" && aluno.creditosReposicao <= 0) return false;
        if (
          filtro === "estorno" &&
          !((aluno.creditoDevolucaoValor ?? 0) > 0 && !aluno.creditoDevolucaoDevolvidoEm)
        ) return false;

        if (query) {
          const localNome =
            locaisMap.get(aluno.localPadraoId)?.nome.toLowerCase() ?? "";
          const matchNome = aluno.nome.toLowerCase().includes(query);
          const matchLocal = localNome.includes(query);
          return matchNome || matchLocal;
        }
        return true;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [alunos, busca, filtro, locaisMap]);

  function openCreateAluno() {
    setFormOpen(true);
  }

  return (
    <div className="px-5 pt-6 pb-20 space-y-5">
      {/* Header */}
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-brand">
            Base de clientes
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-ink-primary">
            Alunos
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary tabular-nums">
            {alunos.filter((a) => a.status === "ativo").length} ativos ·{" "}
            {locais.length} locais
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLocaisModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-surface px-3.5 py-2.5 text-xs font-semibold text-forest shadow-card hover:bg-mint-soft hover:text-emerald-brand transition-colors"
        >
          <MapPin className="h-4 w-4 text-emerald-brand" />
          Locais
        </button>
      </header>

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar aluno ou academia"
          className="w-full rounded-2xl bg-surface py-3 pl-10 pr-4 text-sm text-ink-primary placeholder:text-ink-muted shadow-card focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
        />
      </div>

      {/* Filtros rápidos em pílula */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {filtrosVisiveis.map((item) => {
          const active = filtro === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setFiltro(item.id)}
              className={[
                "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "bg-forest text-white shadow-sm"
                  : "bg-surface text-ink-secondary shadow-card hover:bg-mint-soft/70",
              ].join(" ")}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Lista de alunos */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-20 rounded-2xl bg-surface/70 animate-pulse shadow-card"
            />
          ))}
        </div>
      ) : alunosFiltrados.length === 0 ? (
        <Card variant="default" padding="lg" className="text-center py-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-mint-soft text-emerald-brand">
            <Users className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-ink-primary">
            Nenhum aluno encontrado
          </h3>
          <p className="mt-1 text-xs text-ink-secondary max-w-[230px] mx-auto">
            Ajuste os filtros ou cadastre um novo aluno no botão abaixo.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {alunosFiltrados.map((aluno) => {
            const local = locaisMap.get(aluno.localPadraoId);
            const pag = pagamentoByAluno.get(aluno.id);
            const planoResumo = formatPlanoResumo(
              aluno.tipoPlano,
              aluno.valorPlano,
              aluno.aulasNoPacote
            );

            const isPago = !pag || pag.status === "pago";
            const isEmAtraso =
              aluno.status !== "inativo" &&
              Boolean(pag) &&
              pag!.status !== "pago" &&
              pag!.dataVencimento < hojeKey;
            const isAVencer =
              aluno.status !== "inativo" &&
              Boolean(pag) &&
              pag!.status !== "pago" &&
              pag!.dataVencimento >= hojeKey;

            const diasAtraso = isEmAtraso
              ? calcularDiasAtraso(pag!.dataVencimento)
              : 0;
            const diasRestantes = isAVencer
              ? calcularDiasRestantes(pag!.dataVencimento)
              : -1;

            const subtituloVencimento = isEmAtraso
              ? `Atrasado há ${diasAtraso} ${diasAtraso === 1 ? "dia" : "dias"}`
              : isAVencer
                ? diasRestantes <= 0
                  ? "Vence hoje"
                  : diasRestantes === 1
                    ? "Vence amanhã"
                    : diasRestantes <= 3
                      ? `Vence em ${diasRestantes} dias`
                      : `Vence dia ${pag!.dataVencimento.split("-").slice(1).reverse().join("/")}`
                : null;

            return (
              <Card
                key={aluno.id}
                variant="default"
                padding="sm"
                interactive
                onClick={() => openAlunoProfile(aluno.id)}
                className={aluno.status === "inativo" ? "opacity-70" : ""}
              >
                <div className="flex items-center gap-3">
                  <AlunoAvatar
                    nome={aluno.nome}
                    fotoUrl={aluno.fotoUrl}
                    size="md"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-ink-primary">
                      {aluno.nome}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-ink-secondary">
                      {local?.nome ?? "Sem local"} •{" "}
                      <span className="tabular-nums font-medium">
                        {planoResumo}
                      </span>
                    </p>
                    {subtituloVencimento && (
                      <p
                        className={[
                          "mt-0.5 truncate text-[11px] font-semibold tabular-nums",
                          isEmAtraso ? "text-[#DC2626]" : "text-[#D98A2B]",
                        ].join(" ")}
                      >
                        {subtituloVencimento}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {aluno.status === "inativo" ? (
                      <Badge variant="neutral">Inativo</Badge>
                    ) : isEmAtraso ? (
                      <span className="inline-flex items-center rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#DC2626]">
                        Em atraso
                      </span>
                    ) : isAVencer ? (
                      <span className="inline-flex items-center rounded-full bg-[#FDF3E3] px-2.5 py-0.5 text-[11px] font-bold text-[#D98A2B]">
                        A vencer
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-[#E8F3EE] px-2.5 py-0.5 text-[11px] font-bold text-[#1C6B51]">
                        {pag && isPago ? "Pago" : "Em dia"}
                      </span>
                    )}
                    {aluno.creditosReposicao > 0 && (
                      <Badge
                        variant="warning"
                        icon={<RefreshCw className="h-2.5 w-2.5" />}
                      >
                        {aluno.creditosReposicao}{" "}
                        {aluno.creditosReposicao === 1
                          ? "reposição"
                          : "reposições"}
                      </Badge>
                    )}
                    {(aluno.creditoDevolucaoValor ?? 0) > 0 &&
                      !aluno.creditoDevolucaoDevolvidoEm && (
                        <Badge variant="warning">
                          Devolver {formatCurrency(aluno.creditoDevolucaoValor ?? 0)}
                        </Badge>
                      )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Botão primário fixo + Novo aluno em Esmeralda (#1C6B51) */}
      <div className="pointer-events-none fixed bottom-20 left-1/2 z-30 flex w-full max-w-md -translate-x-1/2 justify-end px-5">
        <button
          type="button"
          onClick={openCreateAluno}
          className="pointer-events-auto inline-flex h-12 items-center gap-2 rounded-full bg-emerald-brand px-5 text-sm font-semibold text-white shadow-hero transition-all hover:bg-emerald-hover active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Novo aluno
        </button>
      </div>

      {/* Modais */}
      <LocaisModal
        open={locaisModalOpen}
        onClose={() => setLocaisModalOpen(false)}
      />

      <AlunoFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        aluno={null}
        locais={locais}
      />
    </div>
  );
}
