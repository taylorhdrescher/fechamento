"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

const PASSOS = [
  {
    titulo: "A sessão acontece",
    texto: "Um toque marca presença ou falta. Desmarcou em cima da hora? A sua política decide se é cobrado.",
    tela: (
      <div className="grid grid-cols-1 gap-2">
        {[
          ["14:00", "Marina Albuquerque", "Realizada", "bg-paid-soft text-paid"],
          ["15:00", "Bruno Esteves", "Falta", "bg-late-soft text-late"],
          ["16:00", "Camila Rezende", "Agendada", "bg-ink/5 text-ink-2"],
        ].map(([h, n, s, c]) => (
          <div key={n} className="flex items-center gap-3 rounded-2xl bg-card p-3 text-sm">
            <span className="num w-12 font-semibold">{h}</span>
            <span className="flex-1 truncate">{n}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c}`}>{s}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    titulo: "A cobrança sai sozinha",
    texto: "Por sessão, pacote ou mensalidade. Cada cobrança tem Pix com QR, link do paciente e lembretes educados.",
    tela: (
      <div className="rounded-2xl bg-card p-4 text-sm">
        <p className="text-muted">Lembrete · no dia</p>
        <p className="mt-2 rounded-xl bg-paper p-3 leading-relaxed">
          Olá, Marina! Passando para lembrar do pagamento de <b>R$ 180,00</b> (sessão de 12/03), com vencimento hoje. Pix no link: fechamento.app/p/…
        </p>
        <div className="mt-3 flex gap-2">
          <span className="rounded-full bg-lime px-3 py-1 text-xs font-semibold">Enviar no WhatsApp</span>
          <span className="rounded-full bg-paid-soft px-3 py-1 text-xs font-semibold text-paid">Pix confirmado ✓</span>
        </div>
      </div>
    ),
  },
  {
    titulo: "O mês fecha",
    texto: "Tudo que entrou, com CPF e valor prontos para copiar no Receita Saúde, e o prazo do Carnê-Leão na tela.",
    tela: (
      <div className="rounded-2xl bg-card p-4 text-sm">
        {[
          ["Marina A.", "***.***.*47-25", "R$ 720,00", true],
          ["Rafael N.", "***.***.*70-04", "R$ 640,00", true],
          ["Juliana T.", "***.***.*90-61", "R$ 640,00", false],
        ].map(([n, cpf, v, ok]) => (
          <div key={String(n)} className="flex items-center gap-2 border-b border-line py-2 last:border-0">
            <span className={`grid size-5 place-items-center rounded-md border-2 text-[10px] ${ok ? "border-paid bg-paid text-white" : "border-ink/25"}`}>{ok ? "✓" : ""}</span>
            <span className="flex-1">{n}</span>
            <span className="num hidden text-xs text-muted sm:inline">{cpf}</span>
            <span className="num">{v}</span>
          </div>
        ))}
        <p className="mt-3 text-xs text-muted">Carnê-Leão vence em 30/04 · 2 de 3 recibos emitidos</p>
      </div>
    ),
  },
];

export function ComoFunciona() {
  const [ativo, setAtivo] = useState(0);
  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[1fr_1.1fr] md:items-center">
      <ol className="grid grid-cols-1 gap-2">
        {PASSOS.map((p, i) => (
          <li key={p.titulo}>
            <button
              onClick={() => setAtivo(i)}
              onMouseEnter={() => setAtivo(i)}
              className={`relative w-full rounded-3xl p-5 text-left transition ${ativo === i ? "" : "opacity-60 hover:opacity-100"}`}
            >
              {ativo === i && <motion.span layoutId="passo" className="absolute inset-0 rounded-3xl border border-line bg-card shadow-sm" />}
              <span className="relative flex items-baseline gap-3">
                <span className="num text-sm text-muted">0{i + 1}</span>
                <span>
                  <span className="block font-display text-3xl">{p.titulo}</span>
                  <span className="mt-1 block text-[15px] text-ink-2">{p.texto}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="relative min-h-[260px] rounded-[32px] bg-paper-2 p-5 md:p-8">
        <AnimatePresence mode="wait">
          <motion.div key={ativo} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}>
            {PASSOS[ativo].tela}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
