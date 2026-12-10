"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CloudOff, CloudUpload, CheckCircle2, X } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  dismissLocalDataImport,
  hasLocalDataToImport,
  importLocalDataToSupabase,
} from "@/services/database";
import { Button } from "@/components/ui";

interface AuthGateProps {
  children: React.ReactNode;
}

function isPublicRoute(pathname: string): boolean {
  return pathname.startsWith("/login") || pathname.startsWith("/aluno/");
}

export function AuthGate({ children }: AuthGateProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [checking, setChecking] = useState(isSupabaseConfigured);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showImportCard, setShowImportCard] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const publicRoute = isPublicRoute(pathname);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setChecking(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const loggedIn = Boolean(data.session);
      setIsAuthenticated(loggedIn);
      setChecking(false);

      if (!loggedIn && !publicRoute) {
        router.replace("/login");
      } else if (loggedIn && !publicRoute && hasLocalDataToImport()) {
        setShowImportCard(true);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const loggedIn = Boolean(session);
        setIsAuthenticated(loggedIn);
        if (!loggedIn && !isPublicRoute(pathname)) {
          router.replace("/login");
        } else if (loggedIn && !isPublicRoute(pathname) && hasLocalDataToImport()) {
          setShowImportCard(true);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [pathname, publicRoute, router]);

  async function handleImportLocal() {
    setImporting(true);
    try {
      const resumo = await importLocalDataToSupabase();
      setShowImportCard(false);
      setImportSuccess(
        `Importados: ${resumo.locais} locais, ${resumo.alunos} alunos, ${resumo.aulas} aulas e ${resumo.pagamentos} pagamentos.`
      );
      setTimeout(() => setImportSuccess(null), 4500);
    } finally {
      setImporting(false);
    }
  }

  function handleDismissImport() {
    dismissLocalDataImport();
    setShowImportCard(false);
  }

  if (checking && !publicRoute) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-emerald-brand border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <>
      {/* Banner discreto quando Supabase ainda não está configurado */}
      {!isSupabaseConfigured && !publicRoute && (
        <div className="bg-sand-warm/80 border-b border-sand-border/70 px-4 py-2 text-[11px] font-medium text-amber-dark flex items-center justify-center gap-1.5 text-center">
          <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-brand" />
          <span>
            Modo offline local (configure o Supabase para sincronizar na nuvem)
          </span>
        </div>
      )}

      {/* Card de Importação de Dados Locais no primeiro login na nuvem */}
      {isAuthenticated && showImportCard && !publicRoute && (
        <div className="px-5 pt-4">
          <div className="rounded-2xl bg-mint-soft border border-mint-border p-4 space-y-3 shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <CloudUpload className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
                <p className="text-xs font-medium text-forest leading-relaxed">
                  Encontramos dados salvos neste aparelho. Deseja importar para
                  sua conta na nuvem?
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismissImport}
                aria-label="Dispensar"
                className="text-ink-muted hover:text-forest"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <Button
                variant="primary"
                size="sm"
                fullWidth
                disabled={importing}
                onClick={handleImportLocal}
                className="bg-emerald-brand hover:bg-emerald-hover"
              >
                {importing ? "Importando..." : "Importar dados agora"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDismissImport}
              >
                Agora não
              </Button>
            </div>
          </div>
        </div>
      )}

      {importSuccess && (
        <div className="px-5 pt-4">
          <div className="flex items-center gap-2 rounded-2xl bg-forest px-4 py-3 text-xs font-semibold text-white shadow-card">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-mint-soft" />
            <span>{importSuccess}</span>
          </div>
        </div>
      )}

      {children}
    </>
  );
}
