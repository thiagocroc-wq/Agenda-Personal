import React from "react";
import { getInitials } from "@/lib/format";

interface AlunoAvatarProps {
  nome: string;
  fotoUrl?: string;
  size?: "sm" | "md" | "lg";
}

const PASTEL_TONES = [
  "bg-mint-soft text-emerald-brand",
  "bg-sand-warm text-amber-brand",
  "bg-[#E8EFF5] text-[#2F5D7C]",
  "bg-[#EFEBF5] text-[#5B4982]",
  "bg-[#F4ECEB] text-[#8A4F47]",
];

function getToneIndex(nome: string): number {
  let hash = 0;
  for (let i = 0; i < nome.length; i++) {
    hash = (hash * 31 + nome.charCodeAt(i)) % PASTEL_TONES.length;
  }
  return Math.abs(hash) % PASTEL_TONES.length;
}

const sizeClasses = {
  sm: "h-10 w-10 text-xs",
  md: "h-12 w-12 text-sm",
  lg: "h-16 w-16 text-lg",
};

export function AlunoAvatar({ nome, fotoUrl, size = "md" }: AlunoAvatarProps) {
  if (fotoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={fotoUrl}
        alt={nome}
        className={[
          "shrink-0 rounded-full object-cover ring-2 ring-canvas",
          sizeClasses[size],
        ].join(" ")}
      />
    );
  }

  return (
    <div
      className={[
        "flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight",
        sizeClasses[size],
        PASTEL_TONES[getToneIndex(nome)],
      ].join(" ")}
    >
      {getInitials(nome)}
    </div>
  );
}
