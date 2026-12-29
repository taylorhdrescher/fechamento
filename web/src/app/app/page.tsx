"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Icone } from "@/components/icones";
import { Avatar, Botao, Cartao, Dinheiro, Erro, Esqueleto } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { post } from "@/lib/api";
import { brl, brlCurto, dataCurta, dataLonga, hora, nomeMes, semana } from "@/lib/formato";
import type { Painel as TipoPainel, Sessao } from "@/lib/tipos";
import { useApi } from "@/lib/use-api";
import { useProf } from "./contexto";

export default function Painel() {
  const { prof } = useProf();
  const { dados, erro, recarregar } = useApi<TipoPainel>("/api/painel");

  if (erro) return <Erro texto={erro} aoTentar={recarregar} />;
  if (!dados) {
    return (
      <div className="grid grid-cols-1 gap-4">
        <Esqueleto className="h-14 w-72" />
        <Esqueleto className="h-56" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Esqueleto className="h-36" />
          <Esqueleto className="h-36" />
          <Esqueleto className="h-36" />
        </div>
      </div>
    );
  }

  const primeiroNome = prof.nome.replace(/^(Dra?\.?\s+)/i, "").split(" ")[0];
  const progresso = dados.previsto_mes ? Math.min(1, dados.recebido_mes / dados.previsto_mes) : 0;
  const fa = dados.fechamento_anterior;

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{dataLonga(dados.hoje)}</p>
          <h1 className="font-display text-[44px] leading-[0.95] tracking-tight md:text-[56px]">
            Olá, <em>{primeiroNome}</em>.
          </h1>
        </div>
        <Link href="/app/agenda?nova=1">
          <Botao>
            <Icone nome="mais" className="size-4" /> Agendar sessão
          </Botao>
        </Link>
      </div>

      {/* Destaque do mês */}
      <section className="relative overflow-hidden rounded-[32px] bg-ink p-6 text-paper md:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-lime/20 blur-3xl" />
        <div className="relative grid gap-8 md:grid-cols-[1.2fr_1fr] md:items-end">
          <div>
            <p className="text-sm text-paper/60">Recebido em {nomeMes(dados.hoje.slice(0, 7))}</p>
            <Dinheiro centavos={dados.recebido_mes} className="mt-1 block text-5xl font-medium md:text-6xl" />
            <div className="mt-6">
              <div className="flex justify-between text-xs text-paper/60">
                <span>{Math.round(progresso * 100)}% do previsto</span>
                <span className="num">previsto {brl(dados.previsto_mes)}</span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-paper/10">
                <motion.div
                  className="h-full rounded-full bg-lime"
                  initial={{ width: 0 }}
                  animate={{ width: `${progresso * 100}%` }}
                  transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </div>
          </div>
          <Barras meses={dados.receita_meses} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link href="/app/cobrancas?situacao=pendentes" className="group">
          <Cartao className="h-full transition group-hover:-translate-y-0.5 group-hover:shadow-md">
            <p className="text-sm text-muted">A receber</p>
            <Dinheiro centavos={dados.a_receber} className="mt-1 block text-3xl" />
            <p className="mt-3 text-xs text-muted">cobranças em aberto</p>
          </Cartao>
        </Link>
        <Link href="/app/cobrancas?situacao=atrasadas" className="group">
          <Cartao className={`h-full transition group-hover:-translate-y-0.5 group-hover:shadow-md ${dados.atrasado ? "border-late/30" : ""}`}>
            <p className="text-sm text-muted">Atrasado</p>
            <Dinheiro centavos={dados.atrasado} className={`mt-1 block text-3xl ${dados.atrasado ? "text-late" : ""}`} />
            <p className="mt-3 text-xs text-muted">
              {dados.pacientes_atrasados ? `${dados.pacientes_atrasados} paciente(s) com atraso` : "ninguém atrasado"}
            </p>
          </Cartao>
        </Link>
        <Cartao>
          <p className="text-sm text-muted">Sessões no mês</p>
          <p className="num mt-1 text-3xl">{dados.sessoes_realizadas_mes}</p>
          <p className="mt-3 text-xs text-muted">
            {dados.faltas_mes} falta(s) · {dados.taxa_faltas}% de faltas
          </p>
        </Cartao>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="grid content-start gap-5">
          <SemRegistro sessoes={dados.sem_registro} aoMudar={recarregar} />
          <Cartao>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl">Próximas sessões</h2>
              <Link href="/app/agenda" className="text-sm font-medium text-paid hover:underline">
                Ver agenda
              </Link>
            </div>
            {dados.proximas.length === 0 ? (
              <p className="text-sm text-muted">Nada agendado. Que tal marcar a semana?</p>
            ) : (
              <ul className="divide-y divide-line">
                {dados.proximas.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-3">
                    <div className="w-14 text-center">
                      <p className="text-xs uppercase text-muted">{semana(s.inicio)}</p>
                      <p className="num text-lg">{hora(s.inicio)}</p>
                    </div>
                    <Avatar nome={s.paciente_nome} tamanho={34} />
                    <p className="flex-1 truncate font-medium">{s.paciente_nome}</p>
                    <span className="num text-sm text-muted">{dataCurta(s.inicio)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>

        <div className="grid content-start gap-5">
          <Link href={`/app/fechamento?mes=${fa.mes}`} className="group">
            <section className="receipt relative px-6 pb-8 pt-8 transition group-hover:-translate-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Fechamento · {nomeMes(fa.mes)}</p>
              {fa.recibos_pendentes > 0 ? (
                <>
                  <p className="mt-3 font-display text-3xl leading-tight">
                    {fa.recibos_pendentes} recibo{fa.recibos_pendentes > 1 ? "s" : ""} para emitir no Receita Saúde
                  </p>
                  <p className="mt-2 text-sm text-muted">
                    Carnê-Leão vence em <b className="text-ink">{dataCurta(fa.prazo_carne_leao)}</b>
                    {fa.dias_para_prazo >= 0 ? ` (${fa.dias_para_prazo} dias)` : " (vencido)"}.
                  </p>
                </>
              ) : (
                <p className="mt-3 font-display text-3xl leading-tight">Tudo emitido. Mês fechado. ✓</p>
              )}
              <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-paid">
                Abrir fechamento <Icone nome="seta" className="size-4" />
              </span>
            </section>
          </Link>
          <Cartao className="bg-lime/40">
            <div className="flex items-start gap-3">
              <span className="rounded-full bg-ink p-2 text-lime">
                <Icone nome="raio" className="size-4" />
              </span>
              <div>
                <p className="font-semibold">{dados.pacientes_ativos} pacientes ativos</p>
                <p className="mt-1 text-sm text-ink-2">
                  Os lembretes saem sozinhos antes e no dia do vencimento. Veja em{" "}
                  <Link className="font-semibold underline" href="/app/mensagens">
                    Lembretes
                  </Link>
                  .
                </p>
              </div>
            </div>
          </Cartao>
        </div>
      </div>
    </div>
  );
}

function Barras({ meses }: { meses: TipoPainel["receita_meses"] }) {
  const maximo = Math.max(1, ...meses.map((m) => m.recebido));
  const [foco, setFoco] = useState<number | null>(null);
  const atual = foco ?? meses.length - 1;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-xs text-paper/60">
        <span>últimos 6 meses</span>
        <span className="num text-paper">
          {nomeMes(meses[atual].mes, true)} · {brlCurto(meses[atual].recebido)}
        </span>
      </div>
      <div className="flex h-32 items-end gap-2" onMouseLeave={() => setFoco(null)}>
        {meses.map((m, i) => (
          <button
            key={m.mes}
            className="group flex h-full flex-1 flex-col justify-end"
            onMouseEnter={() => setFoco(i)}
            onFocus={() => setFoco(i)}
            aria-label={`${nomeMes(m.mes)}: ${brl(m.recebido)}`}
          >
            <motion.div
              className={`w-full rounded-t-lg ${i === atual ? "bg-lime" : "bg-paper/20 group-hover:bg-paper/40"}`}
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(3, (m.recebido / maximo) * 100)}%` }}
              transition={{ duration: 0.9, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
            />
            <span className="mt-1.5 text-center text-[11px] text-paper/50">{nomeMes(m.mes, true)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function SemRegistro({ sessoes, aoMudar }: { sessoes: Sessao[]; aoMudar: () => void }) {
  const avisar = useAviso();
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [feitas, setFeitas] = useState<number[]>([]);
  const visiveis = sessoes.filter((s) => !feitas.includes(s.id));
  if (visiveis.length === 0) return null;

  async function marcar(s: Sessao, acao: "realizada" | "falta") {
    setOcupado(s.id);
    try {
      await post(`/api/sessoes/${s.id}/acao`, { acao });
      setFeitas((f) => [...f, s.id]);
      avisar(acao === "realizada" ? `Sessão de ${s.paciente_nome.split(" ")[0]} registrada` : "Falta registrada");
      aoMudar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Erro", "erro");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <Cartao className="border-pending/30 bg-pending-soft/40">
      <h2 className="font-display text-2xl">Como foram estas sessões?</h2>
      <p className="mt-1 text-sm text-muted">Marque para gerar a cobrança certa.</p>
      <ul className="mt-4 grid gap-2">
        <AnimatePresence initial={false}>
          {visiveis.slice(0, 5).map((s) => (
            <motion.li
              key={s.id}
              layout
              exit={{ opacity: 0, x: 40, height: 0, marginTop: 0 }}
              className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-3"
            >
              <Avatar nome={s.paciente_nome} tamanho={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.paciente_nome}</p>
                <p className="num text-xs text-muted">
                  {dataCurta(s.inicio)} · {hora(s.inicio)}
                </p>
              </div>
              <div className="flex gap-2">
                <Botao tamanho="sm" variante="secundario" disabled={ocupado === s.id} onClick={() => marcar(s, "falta")}>
                  Faltou
                </Botao>
                <Botao tamanho="sm" carregando={ocupado === s.id} onClick={() => marcar(s, "realizada")}>
                  <Icone nome="check" className="size-4" /> Realizada
                </Botao>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </Cartao>
  );
}
