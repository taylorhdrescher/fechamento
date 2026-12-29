"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useRef, useState } from "react";

type Aviso = { id: number; texto: string; tipo: "ok" | "erro" };
const Contexto = createContext<(texto: string, tipo?: Aviso["tipo"]) => void>(() => {});

/** Avisos rápidos no canto da tela ("Pagamento confirmado", "Erro..."). */
export function Toaster({ children }: { children: React.ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const proximo = useRef(1);
  const avisar = useCallback((texto: string, tipo: Aviso["tipo"] = "ok") => {
    const id = proximo.current++;
    setAvisos((a) => [...a.slice(-2), { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 3800);
  }, []);
  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6">
        <AnimatePresence>
          {avisos.map((a) => (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              className={`pointer-events-auto rounded-2xl px-4 py-3 text-sm font-medium shadow-lg ${
                a.tipo === "ok" ? "bg-ink text-paper" : "bg-late text-white"
              }`}
            >
              {a.texto}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Contexto.Provider>
  );
}

export const useAviso = () => useContext(Contexto);
