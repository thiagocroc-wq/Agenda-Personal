"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Aluno,
  Aula,
  ConfiguracoesPersonal,
  Local,
  Pagamento,
} from "@/types";
import {
  DB_UPDATED_EVENT,
  getAlunos,
  getAulas,
  getConfiguracoes,
  getLocais,
  getPagamentos,
} from "@/services/database";
import { getCompetenciaAtual } from "@/lib/format";
import { AlunoDetailModal } from "./AlunoDetailModal";
import { AlunoFormModal } from "./AlunoFormModal";
import { CobrancaModal } from "@/components/financeiro/CobrancaModal";
import { SugestoesReposicaoModal } from "@/components/agenda/SugestoesReposicaoModal";

interface AlunoProfileContextValue {
  openAlunoProfile: (alunoId: string) => void;
}

const AlunoProfileContext = createContext<AlunoProfileContextValue>({
  openAlunoProfile: () => {},
});

export function useAlunoProfile() {
  return useContext(AlunoProfileContext);
}

export function AlunoProfileProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [selectedAlunoId, setSelectedAlunoId] = useState<string | null>(null);
  const [editingAluno, setEditingAluno] = useState<Aluno | null>(null);
  const [cobrancaTarget, setCobrancaTarget] = useState<{
    pagamento: Pagamento;
    aluno: Aluno;
  } | null>(null);
  const [reposicaoAluno, setReposicaoAluno] = useState<Aluno | null>(null);
  const [globalToast, setGlobalToast] = useState<string | null>(null);

  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [locais, setLocais] = useState<Local[]>([]);
  const [aulas, setAulas] = useState<Aula[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [config, setConfig] = useState<ConfiguracoesPersonal | null>(null);

  const loadData = useCallback(async () => {
    const [alunosData, locaisData, aulasData, pagsData, configData] =
      await Promise.all([
        getAlunos(),
        getLocais(),
        getAulas(),
        getPagamentos(getCompetenciaAtual()),
        getConfiguracoes(),
      ]);
    setAlunos(alunosData);
    setLocais(locaisData);
    setAulas(aulasData);
    setPagamentos(pagsData);
    setConfig(configData);
  }, []);

  useEffect(() => {
    if (!selectedAlunoId && !editingAluno && !cobrancaTarget) return;
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener(DB_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(DB_UPDATED_EVENT, handleUpdate);
  }, [selectedAlunoId, editingAluno, cobrancaTarget, loadData]);

  const openAlunoProfile = useCallback((alunoId: string) => {
    setSelectedAlunoId(alunoId);
  }, []);

  const locaisMap = useMemo(
    () => new Map(locais.map((l) => [l.id, l])),
    [locais]
  );

  const selectedAluno = useMemo(
    () => alunos.find((a) => a.id === selectedAlunoId) ?? null,
    [alunos, selectedAlunoId]
  );

  const pagamentoAtual = useMemo(() => {
    if (!selectedAluno) return null;
    return pagamentos.find((p) => p.alunoId === selectedAluno.id) ?? null;
  }, [pagamentos, selectedAluno]);

  const aulasDoAluno = useMemo(() => {
    if (!selectedAluno) return [];
    return aulas.filter((a) => a.alunoId === selectedAluno.id);
  }, [aulas, selectedAluno]);

  return (
    <AlunoProfileContext.Provider value={{ openAlunoProfile }}>
      {children}

      <AlunoDetailModal
        open={Boolean(selectedAluno)}
        onClose={() => setSelectedAlunoId(null)}
        aluno={selectedAluno}
        local={
          selectedAluno
            ? locaisMap.get(selectedAluno.localPadraoId)
            : undefined
        }
        locaisMap={locaisMap}
        aulasAluno={aulasDoAluno}
        todasAulas={aulas}
        todosAlunos={alunos}
        config={config}
        pagamentoAtual={pagamentoAtual}
        onEdit={(aluno) => {
          setSelectedAlunoId(null);
          setEditingAluno(aluno);
        }}
        onOpenCobranca={(pagamento, aluno) => {
          setSelectedAlunoId(null);
          setCobrancaTarget({ pagamento, aluno });
        }}
        onOpenReposicao={(aluno) => {
          setSelectedAlunoId(null);
          setReposicaoAluno(aluno);
        }}
      />

      <SugestoesReposicaoModal
        open={Boolean(reposicaoAluno)}
        onClose={() => setReposicaoAluno(null)}
        aluno={reposicaoAluno}
        localId={reposicaoAluno?.localPadraoId}
        onReposicaoConfirmada={(msg) => {
          setGlobalToast(msg);
          setTimeout(() => setGlobalToast(null), 3500);
        }}
      />

      {globalToast && (
        <div className="fixed top-4 left-1/2 z-50 w-[90%] max-w-sm -translate-x-1/2 rounded-2xl bg-forest px-4 py-3 text-center text-xs font-semibold text-white shadow-hero animate-slide-up">
          {globalToast}
        </div>
      )}

      <AlunoFormModal
        open={Boolean(editingAluno)}
        onClose={() => setEditingAluno(null)}
        aluno={editingAluno}
        locais={locais}
      />

      <CobrancaModal
        open={Boolean(cobrancaTarget)}
        onClose={() => setCobrancaTarget(null)}
        pagamento={cobrancaTarget?.pagamento ?? null}
        aluno={cobrancaTarget?.aluno}
        config={config}
      />
    </AlunoProfileContext.Provider>
  );
}
