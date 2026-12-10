"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, CheckCircle2, CloudOff } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { Button, Card } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!isSupabaseConfigured || !supabase) {
      setError(
        "Supabase ainda não configurado. Adicione as chaves no arquivo .env.local ou use o app em modo offline local."
      );
      return;
    }

    if (!email.trim() || password.length < 6) {
      setError("Informe um e-mail válido e senha com pelo menos 6 caracteres.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError("E-mail ou senha inválidos. Verifique e tente novamente.");
          return;
        }
        router.replace("/");
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { nome_personal: nome.trim() || "Personal" },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          router.replace("/");
        } else {
          setInfo(
            "Conta criada! Verifique sua caixa de entrada para confirmar o e-mail e fazer login."
          );
          setMode("login");
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center px-6 py-10">
      <div className="mb-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-forest text-lg font-bold text-mint-soft shadow-hero">
          RF
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink-primary">
          Rota Fit
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Agenda inteligente, rotas e finanças para personal trainers.
        </p>
      </div>

      <Card variant="default" padding="lg" className="space-y-5">
        {/* Alternador Entrar / Criar conta gratuita */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-canvas p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setInfo(null);
            }}
            className={[
              "rounded-xl py-2.5 text-xs font-semibold transition-colors",
              mode === "login"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
              setInfo(null);
            }}
            className={[
              "rounded-xl py-2.5 text-xs font-semibold transition-colors",
              mode === "signup"
                ? "bg-forest text-white shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            ].join(" ")}
          >
            Criar conta gratuita
          </button>
        </div>

        {!isSupabaseConfigured && (
          <div className="flex items-start gap-2 rounded-2xl bg-sand-warm px-3.5 py-3 text-xs text-amber-dark">
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-brand" />
            <div>
              <p className="font-semibold">Modo offline local ativo</p>
              <p className="mt-0.5 leading-relaxed">
                Configure <code>.env.local</code> com as chaves do Supabase para
                ativar o login na nuvem.
              </p>
              <button
                type="button"
                onClick={() => router.replace("/")}
                className="mt-2 font-semibold text-forest underline"
              >
                Continuar no modo offline
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-sand-warm px-3.5 py-2.5 text-xs font-medium text-amber-dark">
            {error}
          </div>
        )}

        {info && (
          <div className="flex items-start gap-2 rounded-xl bg-mint-soft px-3.5 py-2.5 text-xs font-medium text-forest">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "signup" && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary">
                Seu nome
              </label>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Thiago Personal"
                className="w-full rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              E-mail
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
                className="w-full rounded-xl bg-canvas py-2.5 pl-10 pr-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary">
              Senha
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl bg-canvas py-2.5 pl-10 pr-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-emerald-brand/35"
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={loading}
            leftIcon={<ArrowRight className="h-4 w-4" />}
            className="mt-2 bg-emerald-brand hover:bg-emerald-hover"
          >
            {loading
              ? "Aguarde..."
              : mode === "login"
                ? "Entrar no Rota Fit"
                : "Criar conta gratuita"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
