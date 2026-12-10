"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { BottomNav } from "./BottomNav";
import { AuthGate } from "./AuthGate";
import { PwaRegister } from "./PwaRegister";
import { AlunoProfileProvider } from "@/components/alunos/AlunoProfileProvider";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const hideNav =
    pathname.startsWith("/login") || pathname.startsWith("/aluno/");

  return (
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
  );
}
