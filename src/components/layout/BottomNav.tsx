"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Sparkles, Wallet, Users } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Agenda", icon: CalendarDays },
  { href: "/encaixe", label: "Encaixe", icon: Sparkles },
  { href: "/financeiro", label: "Financeiro", icon: Wallet },
  { href: "/alunos", label: "Alunos", icon: Users },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegação principal"
      className="app-bottom-nav fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 bg-surface/95 backdrop-blur-md shadow-nav border-t border-canvas transition-all duration-200"
    >
      <div className="app-bottom-nav-inner grid grid-cols-4 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              data-active={isActive ? "true" : "false"}
              className="app-bottom-nav-link flex flex-col items-center justify-center gap-1 py-1 group"
            >
              <span
                className={[
                  "app-bottom-nav-pill flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200",
                  isActive
                    ? "bg-mint-soft text-emerald-brand"
                    : "text-ink-muted group-hover:text-ink-secondary",
                ].join(" ")}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.8} />
              </span>
              <span
                className={[
                  "app-bottom-nav-label text-[11px] leading-none tracking-tight transition-colors",
                  isActive
                    ? "font-semibold text-emerald-brand"
                    : "font-medium text-ink-muted",
                ].join(" ")}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
