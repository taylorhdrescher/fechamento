"use client";

import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useState } from "react";

/**
 * O recibo do hero: as sessões do mês vão "saindo da impressora", cada
 * Pix confirmado ganha um check, o total soma e o carimbo FECHADO cai no
 * final. Depois recomeça. Inclina levemente seguindo o mouse.
 */
const LINHAS = [
  { nome: "Marina A.", detalhe: "4 sessões", valor: 72000 },
  { nome: "Rafael N.", detalhe: "mensalidade", valor: 64000 },
  { nome: "Juliana T.", detalhe: "pacote 3", valor: 64000 },
  { nome: "Bruno E.", detalhe: "3 sessões + 1 falta", valor: 60000 },
  { nome: "Camila R.", detalhe: "4 sessões", valor: 80000 },
];

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function ReciboAnimado() {
  const [passo, setPasso] = useState(0);
  const total = LINHAS.length;

  useEffect(() => {
    const id = setTimeout(() => setPasso((p) => (p >= total + 3 ? 0 : p + 1)), passo === 0 ? 700 : passo >= total + 1 ? 1800 : 650);
    return () => clearTimeout(id);
  }, [passo, total]);

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotX = useSpring(useTransform(y, [-0.5, 0.5], [7, -7]), { stiffness: 140, damping: 18 });
  const rotY = useSpring(useTransform(x, [-0.5, 0.5], [-9, 9]), { stiffness: 140, damping: 18 });

  const visiveis = LINHAS.slice(0, Math.min(passo, total));
  const soma = visiveis.reduce((s, l) => s + l.valor, 0);
  const fechado = passo > total;

  return (
    <div
      className="relative mx-auto w-full max-w-[360px] [perspective:1200px]"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width - 0.5);
        y.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {/* fenda da "impressora" */}
      <div className="relative z-10 mx-auto h-4 w-[92%] rounded-full bg-ink shadow-[0_8px_20px_rgb(15_31_26/0.35)]" />
      <motion.div style={{ rotateX: rotX, rotateY: rotY }} className="relative -mt-2 origin-top">
        <div className="receipt relative px-6 pb-10 pt-8 shadow-[0_30px_60px_-20px_rgb(15_31_26/0.35)]">
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.3em] text-muted">Fechamento · março</p>
          <p className="mt-1 text-center font-display text-2xl">Dra. Ana Lima</p>
          <div className="my-4 border-t border-dashed border-ink/20" />
          <ul className="min-h-[210px]">
            <AnimatePresence>
              {visiveis.map((l, i) => (
                <motion.li
                  key={l.nome}
                  initial={{ opacity: 0, y: -14, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center gap-2 py-1.5 text-sm"
                >
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.25, type: "spring", stiffness: 500, damping: 16 }}
                    className="grid size-4 place-items-center rounded-full bg-paid text-[10px] text-white"
                  >
                    ✓
                  </motion.span>
                  <span className="font-medium">{l.nome}</span>
                  <span className="hidden text-xs text-muted sm:inline">{l.detalhe}</span>
                  <span className="leader" />
                  <span className="num">{brl(l.valor)}</span>
                  {i === 3 && <span className="sr-only">inclui uma falta cobrada</span>}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <div className="my-3 border-t border-dashed border-ink/20" />
          <div className="flex items-end justify-between">
            <span className="text-sm text-muted">Total recebido</span>
            <motion.span key={soma} initial={{ y: 6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} className="num text-2xl font-semibold">
              {brl(soma)}
            </motion.span>
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>Recibos Receita Saúde</span>
            <span className="num">
              {fechado ? total : 0}/{total}
            </span>
          </div>

          <AnimatePresence>
            {fechado && (
              <motion.div
                initial={{ scale: 2.6, rotate: -28, opacity: 0 }}
                animate={{ scale: 1, rotate: -12, opacity: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 480, damping: 17 }}
                className="pointer-events-none absolute right-6 top-[44%] rounded-xl border-4 border-paid bg-card/40 px-4 py-1 font-display text-4xl uppercase tracking-wider text-paid"
              >
                Fechado
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* notificação flutuante */}
      <AnimatePresence>
        {passo >= 2 && passo <= total && (
          <motion.div
            key={passo}
            initial={{ opacity: 0, x: 30, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -10 }}
            className="absolute -right-4 top-24 hidden items-center gap-2 rounded-2xl bg-ink px-3 py-2 text-xs text-paper shadow-xl sm:flex md:-right-16"
          >
            <span className="grid size-6 place-items-center rounded-full bg-lime text-ink">◆</span>
            <span>
              Pix recebido · <b className="num">{brl(LINHAS[passo - 1].valor)}</b>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
