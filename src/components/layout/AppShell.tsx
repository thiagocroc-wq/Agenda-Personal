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

  useEffect(() => {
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
        <div className="min-h-screen bg-[#E5ECE8] sm:py-0">
          <div className="relative mx-auto min-h-screen w-full max-w-md bg-canvas shadow-xl flex flex-col">
            <AuthGate>
              <main className={hideNav ? "flex-1" : "flex-1 pb-24"}>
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
