"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function Modal({ open, onClose, title, subtitle, children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className="modal-backdrop fixed inset-0 bg-forest/35 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <div data-modal-scroll-container className="relative z-10 w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-surface p-6 shadow-2xl animate-slide-up max-h-[88vh] overflow-y-auto">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-canvas sm:hidden" />

        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="modal-title"
              className="text-lg font-semibold tracking-tight text-ink-primary"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-sm text-ink-secondary">{subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-canvas text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
