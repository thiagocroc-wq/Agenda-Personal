"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  CheckCircle2,
  CloudOff,
  Sparkles,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { OnboardingSlides } from "@/components/onboarding/OnboardingSlides";

const ONBOARDING_STORAGE_KEY = "eu_personal_onboarding_seen_v1";

export default function LoginPage() {
  const router = useRouter();
  const [showSlides, setShowSlides] = useState(true);
  const [ready, setReady] = useState(false);

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
      setShowSlides(!seen);
    } catch {
      setShowSlides(true);
    } finally {
      setReady(true);
    }
  }, []);

  function handleFinishSlides() {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {
      // silencioso
    }
    setShowSlides(false);
  }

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

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0D10]">
        <div className="h-8 w-8 rounded-full border-2 border-white/80 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (showSlides) {
    return <OnboardingSlides onFinish={handleFinishSlides} />;
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#0B0D10] px-6 pt-12 pb-8 text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-white/[0.06] blur-3xl"
      />

      <div className="relative z-10 flex flex-1 flex-col justify-center">
        <div className="mb-8 text-center animate-slide-up">
          <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl ring-1 ring-white/20 shadow-[0_12px_36px_rgba(255,255,255,0.14)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192x192.png?v=4"
              alt="Eu! Personal!"
              className="h-full w-full object-cover"
            />
          </div>

          <h1 className="mt-5 font-display text-[28px] font-extrabold tracking-tight text-white">
            Eu! Personal!
          </h1>
          <p className="mt-1.5 text-sm text-white/60">
            Gestão de alto nível para personal trainers
          </p>
        </div>

        <div className="space-y-4 rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-md animate-slide-up">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/40 p-1 border border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
                setInfo(null);
              }}
              className={[
                "rounded-xl py-2.5 text-xs font-semibold transition-all duration-200",
                mode === "login"
                  ? "bg-white text-[#0B0D10] shadow-sm"
                  : "text-white/60 hover:text-white",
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
                "rounded-xl py-2.5 text-xs font-semibold transition-all duration-200",
                mode === "signup"
                  ? "bg-white text-[#0B0D10] shadow-sm"
                  : "text-white/60 hover:text-white",
              ].join(" ")}
            >
              Criar conta grátis
            </button>
          </div>

          {!isSupabaseConfigured && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/25 bg-amber-400/10 px-3.5 py-3 text-xs text-amber-200">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div>
                <p className="font-semibold text-white">
                  Modo offline local ativo
                </p>
                <p className="mt-0.5 leading-relaxed text-white/70">
                  Configure <code>.env.local</code> com as chaves do Supabase
                  para ativar o login na nuvem.
                </p>
                <button
                  type="button"
                  onClick={() => router.replace("/")}
                  className="mt-2 font-semibold text-white underline underline-offset-2"
                >
                  Continuar no modo offline
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-200">
              {error}
            </div>
          )}

          {info && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-white/70">
                  Seu nome
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Thiago Personal"
                    className="w-full rounded-2xl border border-white/12 bg-white/[0.05] py-3 pl-10 pr-3.5 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:bg-white/[0.08] focus:outline-none transition-colors"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-white/70">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="w-full rounded-2xl border border-white/12 bg-white/[0.05] py-3 pl-10 pr-3.5 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:bg-white/[0.08] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-white/70">Senha</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-2xl border border-white/12 bg-white/[0.05] py-3 pl-10 pr-3.5 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:bg-white/[0.08] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-[#0B0D10] shadow-[0_8px_24px_rgba(255,255,255,0.14)] transition-all duration-200 hover:bg-white/90 active:scale-[0.98] disabled:opacity-50"
            >
              <span>
                {loading
                  ? "Aguarde..."
                  : mode === "login"
                    ? "Entrar"
                    : "Criar conta grátis"}
              </span>
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError(null);
                setInfo(null);
              }}
              className="inline-flex h-11 w-full items-center justify-center rounded-full border border-white/15 bg-transparent px-5 text-xs font-semibold text-white/80 transition-all hover:border-white/30 hover:text-white active:scale-[0.98]"
            >
              {mode === "login"
                ? "Criar conta grátis"
                : "Já tenho conta · Entrar"}
            </button>
          </form>
        </div>
      </div>

      <div className="relative z-10 mt-6 text-center">
        <button
          type="button"
          onClick={() => setShowSlides(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-white/55 transition-colors hover:text-white"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Conhecer as funções do Eu! Personal!
        </button>
      </div>
    </div>
  );
}
