"use client";

import { createContext, useContext } from "react";
import type { Profissional } from "@/lib/tipos";

export const ProfContexto = createContext<{ prof: Profissional; atualizar: (p: Profissional) => void } | null>(null);

export function useProf() {
  const ctx = useContext(ProfContexto);
  if (!ctx) throw new Error("useProf fora da área logada");
  return ctx;
}
