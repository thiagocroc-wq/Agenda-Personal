"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CloudOff } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { clearUserLocalCache } from "@/services/database";
import { FirstTimeTourOverlay } from "@/components/onboarding/FirstTimeTourOverlay";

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
  const [activeUserId, setActiveUserId] = useState<string | null>(null);

  const publicRoute = isPublicRoute(pathname);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setChecking(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const uid = data.session?.user?.id ?? null;
      setActiveUserId(uid);
      setChecking(false);

      if (!uid && !publicRoute) {
        router.replace("/login");
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        const uid = session?.user?.id ?? null;
        if (event === "SIGNED_OUT") {
          clearUserLocalCache();
        }
        setActiveUserId(uid);
        if (!uid && !isPublicRoute(pathname)) {
          router.replace("/login");
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [pathname, publicRoute, router]);

  if (checking && !publicRoute) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-emerald-brand border-t-transparent animate-spin" />
      </div>
    );
  }

  const showTour =
    !publicRoute && (!isSupabaseConfigured || Boolean(activeUserId));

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

      {showTour && (
        <FirstTimeTourOverlay userKey={activeUserId ?? "local"} />
      )}

      {children}
    </>
  );
}
