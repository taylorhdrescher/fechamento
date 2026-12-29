"use client";

import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useId, useRef } from "react";
import { brl, iniciais } from "@/lib/formato";

// --- Botão -----------------------------------------------------------------

type BotaoProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: "primario" | "secundario" | "fantasma" | "perigo" | "limao";
  tamanho?: "sm" | "md";
  carregando?: boolean;
};

export function Botao({ variante = "primario", tamanho = "md", carregando, className = "", children, disabled, ...resto }: BotaoProps) {
  const estilos = {
    primario: "bg-ink text-paper hover:bg-ink-2",
    secundario: "border border-line bg-card text-ink hover:border-ink/30",
    fantasma: "text-ink-2 hover:bg-ink/5",
    perigo: "bg-late text-white hover:brightness-110",
    limao: "bg-lime text-ink hover:brightness-95",
  }[variante];
  const tamanhos = tamanho === "sm" ? "h-9 px-3 text-sm" : "h-11 px-5 text-sm";
  return (
    <button
      {...resto}
      disabled={disabled || carregando}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 ${estilos} ${tamanhos} ${className}`}
    >
      {carregando && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

// --- Campos ----------------------------------------------------------------

export function Campo({
  rotulo,
  dica,
  children,
}: {
  rotulo: string;
  dica?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-2">
        {rotulo}
      </label>
      {children(id)}
      {dica && <p className="text-xs text-muted">{dica}</p>}
    </div>
  );
}

export const estiloInput =
  "h-11 w-full rounded-xl border border-line bg-card px-3.5 text-[15px] text-ink outline-none transition placeholder:text-muted/70 focus:border-paid focus:ring-4 focus:ring-paid/10";

// --- Modal / gaveta ----------------------------------------------------------

export function Gaveta({
  aberta,
  aoFechar,
  titulo,
  children,
  largura = "max-w-lg",
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  children: React.ReactNode;
  largura?: string;
}) {
  const painel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberta) return;
    const anterior = document.activeElement as HTMLElement | null;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    setTimeout(() => painel.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus(), 60);
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
      anterior?.focus();
    };
  }, [aberta, aoFechar]);

  return (
    <AnimatePresence>
      {aberta && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={titulo}>
          <motion.div
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={aoFechar}
          />
          <motion.div
            ref={painel}
            className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-paper p-6 shadow-2xl md:rounded-[28px] ${largura}`}
            initial={{ y: 60, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="font-display text-3xl leading-none">{titulo}</h2>
              <button onClick={aoFechar} aria-label="Fechar" className="-mr-2 -mt-1 rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

// --- Selos de status -----------------------------------------------------------

const SELOS: Record<string, { texto: string; cor: string }> = {
  paga: { texto: "Paga", cor: "bg-paid-soft text-paid" },
  pendente: { texto: "Pendente", cor: "bg-pending-soft text-pending" },
  atrasada: { texto: "Atrasada", cor: "bg-late-soft text-late" },
  cancelada: { texto: "Cancelada", cor: "bg-ink/5 text-muted" },
  agendada: { texto: "Agendada", cor: "bg-ink/5 text-ink-2" },
  realizada: { texto: "Realizada", cor: "bg-paid-soft text-paid" },
  falta: { texto: "Falta", cor: "bg-late-soft text-late" },
  abonada: { texto: "Falta abonada", cor: "bg-ink/5 text-muted" },
  em_dia: { texto: "Em dia", cor: "bg-paid-soft text-paid" },
  atrasado: { texto: "Atrasado", cor: "bg-late-soft text-late" },
};

export function Selo({ status }: { status: string }) {
  const s = SELOS[status] ?? { texto: status, cor: "bg-ink/5 text-ink-2" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cor}`}>{s.texto}</span>;
}

// --- Avatar (cor estável a partir do nome) ---------------------------------------

const CORES = ["#d7f36a", "#c6e6d8", "#f6d5c8", "#e3dcf7", "#f8ead0", "#cfe4f5", "#f3d1e4"];

export function Avatar({ nome, tamanho = 40 }: { nome: string; tamanho?: number }) {
  const cor = CORES[[...nome].reduce((s, c) => s + c.charCodeAt(0), 0) % CORES.length];
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-ink"
      style={{ width: tamanho, height: tamanho, background: cor, fontSize: tamanho * 0.36 }}
    >
      {iniciais(nome)}
    </span>
  );
}

// --- Número que "conta" até o valor ------------------------------------------------

export function Dinheiro({ centavos, className = "" }: { centavos: number; className?: string }) {
  const valor = useMotionValue(0);
  const texto = useTransform(valor, (v) => brl(Math.round(v)));
  useEffect(() => {
    const controle = animate(valor, centavos, { duration: 1.1, ease: [0.22, 1, 0.36, 1] });
    return () => controle.stop();
  }, [centavos, valor]);
  return (
    <motion.span className={`num ${className}`} aria-label={brl(centavos)}>
      {texto}
    </motion.span>
  );
}

// --- Estados ---------------------------------------------------------------------

export function Esqueleto({ className = "h-24" }: { className?: string }) {
  return <div className={`shimmer rounded-3xl ${className}`} />;
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto: string; acao?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line px-6 py-14 text-center">
      <p className="font-display text-2xl">{titulo}</p>
      <p className="max-w-sm text-sm text-muted">{texto}</p>
      {acao}
    </div>
  );
}

export function Erro({ texto, aoTentar }: { texto: string; aoTentar?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-late-soft px-4 py-3 text-sm text-late">
      <span>{texto}</span>
      {aoTentar && (
        <button className="font-semibold underline" onClick={aoTentar}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Cartao({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <section className={`rounded-[28px] border border-line bg-card p-5 md:p-6 ${className}`}>{children}</section>;
}
