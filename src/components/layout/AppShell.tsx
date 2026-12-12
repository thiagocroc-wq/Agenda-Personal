"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BottomNav } from "./BottomNav";
import { AuthGate } from "./AuthGate";
import { PwaRegister } from "./PwaRegister";
import { AlunoProfileProvider } from "@/components/alunos/AlunoProfileProvider";
import { InAppNotificationProvider } from "@/components/InAppNotificationBanner";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const hideNav =
    pathname.startsWith("/login") || pathname.startsWith("/aluno/");
  const appArea = pathname.startsWith("/encaixe")
    ? "encaixe"
    : pathname.startsWith("/alunos") || pathname.startsWith("/aluno/")
      ? "alunos"
      : "agenda";

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0 });
    }
    if (pathname !== "/" || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab === "financeiro") router.replace("/financeiro");
    else if (tab === "encaixe") router.replace("/encaixe");
    else if (tab === "alunos") router.replace("/alunos");
  }, [pathname, router]);

  return (
    <InAppNotificationProvider>
      <AlunoProfileProvider>
        <PwaRegister />
        <div className="min-h-screen bg-shell sm:py-0">
          <div
            data-app-area={appArea}
            className="relative mx-auto flex min-h-screen w-full max-w-md flex-col bg-canvas shadow-xl"
          >
            <AuthGate>
              <main
                className={
                  hideNav
                    ? "flex-1"
                    : "flex-1 pb-[calc(7rem+env(safe-area-inset-bottom))]"
                }
              >
                {children}
              </main>
            </AuthGate>
            {!hideNav && <BottomNav />}
          </div>
        </div>
      </AlunoProfileProvider>
    </InAppNotificationProvider>
  );
}
