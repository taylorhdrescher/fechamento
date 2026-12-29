"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useState } from "react";
import { Icone, type NomeIcone } from "@/components/icones";
import { Marca } from "@/components/marca";
import { Avatar, Esqueleto } from "@/components/ui";
import { post } from "@/lib/api";
import type { Profissional } from "@/lib/tipos";
import { useApi } from "@/lib/use-api";
import { ProfContexto } from "./contexto";

const ITENS: { href: string; rotulo: string; icone: NomeIcone; celular?: boolean }[] = [
  { href: "/app", rotulo: "Painel", icone: "painel", celular: true },
  { href: "/app/agenda", rotulo: "Agenda", icone: "agenda", celular: true },
  { href: "/app/pacientes", rotulo: "Pacientes", icone: "pacientes", celular: true },
  { href: "/app/cobrancas", rotulo: "Cobranças", icone: "cobrancas", celular: true },
  { href: "/app/fechamento", rotulo: "Fechamento", icone: "fechamento", celular: true },
  { href: "/app/mensagens", rotulo: "Lembretes", icone: "mensagens" },
  { href: "/app/ajustes", rotulo: "Ajustes", icone: "ajustes" },
];

export function Casca({ children }: { children: React.ReactNode }) {
  const caminho = usePathname();
  const router = useRouter();
  const { dados: prof, setDados } = useApi<Profissional>("/api/auth/eu");
  const [saindo, setSaindo] = useState(false);
  const ativo = (href: string) => (href === "/app" ? caminho === "/app" : caminho.startsWith(href));

  async function sair(destino = "/entrar") {
    setSaindo(true);
    await post("/api/auth/sair").catch(() => {});
    router.replace(destino);
  }

  if (!prof) {
    return (
      <div className="mx-auto grid max-w-6xl gap-4 p-6 md:grid-cols-[220px_1fr]">
        <Esqueleto className="hidden h-[80vh] md:block" />
        <div className="grid grid-cols-1 gap-4">
          <Esqueleto className="h-16" />
          <Esqueleto className="h-64" />
        </div>
      </div>
    );
  }

  return (
    <ProfContexto.Provider value={{ prof, atualizar: setDados }}>
      <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr]">
        <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line px-4 py-6 md:flex">
          <Link href="/app" className="px-3">
            <Marca />
          </Link>
          <nav className="mt-10 flex flex-col gap-1" aria-label="Seções">
            {ITENS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] transition ${
                  ativo(item.href) ? "text-ink" : "text-muted hover:text-ink"
                }`}
                aria-current={ativo(item.href) ? "page" : undefined}
              >
                {ativo(item.href) && (
                  <motion.span layoutId="nav-ativo" className="absolute inset-0 rounded-2xl bg-card shadow-sm ring-1 ring-line" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                )}
                <span className="relative">
                  <Icone nome={item.icone} />
                </span>
                <span className="relative font-medium">{item.rotulo}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex items-center gap-3 rounded-2xl px-3 py-2">
            <Avatar nome={prof.nome} tamanho={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{prof.nome}</p>
              <p className="truncate text-xs text-muted">{prof.profissao}</p>
            </div>
            <button onClick={() => sair()} disabled={saindo} className="rounded-full p-2 text-muted hover:bg-ink/5 hover:text-ink" aria-label="Sair" title="Sair">
              <Icone nome="sair" />
            </button>
          </div>
        </aside>

        <div className="min-w-0 pb-24 md:pb-0">
          {prof.demo && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-ink px-4 py-2 text-center text-xs text-paper/80">
              <span>
                <b className="text-lime">Modo demonstração</b> · dados fictícios, pagamentos simulados. A conta some em 2 dias.
              </span>
              <button onClick={() => sair("/entrar?criar=1")} className="font-semibold text-paper underline underline-offset-2">
                Criar minha conta
              </button>
            </div>
          )}
          <header className="flex items-center justify-between px-5 pt-5 md:hidden">
            <Link href="/app">
              <Marca />
            </Link>
            <Link href="/app/ajustes" aria-label="Ajustes">
              <Avatar nome={prof.nome} tamanho={36} />
            </Link>
          </header>
          <main className="mx-auto w-full max-w-6xl px-5 py-6 md:px-10 md:py-10">{children}</main>
        </div>

        <nav className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-5 rounded-[22px] border border-line bg-card/90 p-1.5 shadow-xl backdrop-blur-md md:hidden" aria-label="Seções">
          {ITENS.filter((i) => i.celular).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium ${ativo(item.href) ? "text-ink" : "text-muted"}`}
              aria-current={ativo(item.href) ? "page" : undefined}
            >
              {ativo(item.href) && <motion.span layoutId="nav-celular" className="absolute inset-0 rounded-2xl bg-lime" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              <span className="relative">
                <Icone nome={item.icone} />
              </span>
              <span className="relative">{item.rotulo}</span>
            </Link>
          ))}
        </nav>
      </div>
    </ProfContexto.Provider>
  );
}

export function Cabecalho({ titulo, subtitulo, acao }: { titulo: string; subtitulo?: string; acao?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[44px] leading-[0.95] tracking-tight md:text-[56px]">{titulo}</h1>
        {subtitulo && <p className="mt-2 text-[15px] text-muted">{subtitulo}</p>}
      </div>
      {acao}
    </div>
  );
}
