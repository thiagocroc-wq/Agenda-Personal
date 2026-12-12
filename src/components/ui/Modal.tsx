"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: "center" | "sheet";
  hideHeader?: boolean;
  children: React.ReactNode;
}

export function Modal({ open, onClose, title, subtitle, variant = "center", hideHeader = false, children }: ModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open) return;

    const resetModalScroll = () => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
        scrollRef.current.scrollLeft = 0;
      }
    };

    resetModalScroll();
    const raf1 = window.requestAnimationFrame(resetModalScroll);
    const timer = window.setTimeout(resetModalScroll, 40);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
    };
  }, [open, title]);

  useEffect(() => {
    if (!open) return;

    const scrollY = window.scrollY;
    const prevBodyStyle = {
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
    };

    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.position = prevBodyStyle.position;
      document.body.style.top = prevBodyStyle.top;
      document.body.style.left = prevBodyStyle.left;
      document.body.style.right = prevBodyStyle.right;
      document.body.style.width = prevBodyStyle.width;
      document.body.style.overflow = prevBodyStyle.overflow;
      window.scrollTo(0, scrollY);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={[`fixed inset-0 z-50 flex justify-center overflow-hidden `, variant === "sheet" ? "items-end p-0 sm:items-center sm:p-5" : "items-start p-3 pt-5 sm:items-center sm:p-5", ``].join(" ")}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className="modal-backdrop fixed inset-0 bg-forest/35 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <div
        ref={scrollRef}
        data-modal-scroll-container
        className={[`relative z-10 w-full max-w-md bg-surface p-5 sm:p-6 shadow-2xl animate-slide-up overflow-y-auto overscroll-contain `, variant === "sheet" ? "rounded-t-3xl rounded-b-none sm:rounded-3xl max-h-[82dvh] pb-[max(1.25rem,env(safe-area-inset-bottom))]" : "rounded-3xl max-h-[86dvh]", ``].join(" ")}
      >
        {!hideHeader && (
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
        )}

        {children}
      </div>
    </div>
  );
}
