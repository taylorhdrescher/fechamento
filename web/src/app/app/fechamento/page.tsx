"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Icone } from "@/components/icones";
import { Botao, Cartao, Erro, Esqueleto, Vazio } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { post } from "@/lib/api";
import { brl, dataCurta, mesAtual, nomeMes, somarMes } from "@/lib/formato";
import type { Fechamento as TipoFechamento, ItemFechamento } from "@/lib/tipos";
import { useApi } from "@/lib/use-api";
import { Cabecalho } from "../casca";

export default function PaginaFechamento() {
  return (
    <Suspense fallback={<Esqueleto className="h-96" />}>
      <Fechamento />
    </Suspense>
  );
}

function Fechamento() {
  const parametros = useSearchParams();
  const router = useRouter();
  const avisar = useAviso();
  const mes = /^\d{4}-\d{2}$/.test(parametros.get("mes") ?? "") ? parametros.get("mes")! : mesAtual(-1);
  const { dados, erro, recarregar, setDados } = useApi<TipoFechamento>(`/api/fechamento?mes=${mes}`);
  const [ocupado, setOcupado] = useState(false);

  const irPara = (m: string) => router.replace(`/app/fechamento?mes=${m}`);

  async function marcar(ids: number[], emitido: boolean) {
    if (!dados) return;
    // Atualiza na tela na hora (otimista) e confirma com a API.
    const anterior = dados;
    const itens = dados.itens.map((i) => (ids.includes(i.cobranca_id) && (i.cpf_valido || !emitido) ? { ...i, recibo_emitido: emitido } : i));
    const pendentes = itens.filter((i) => !i.recibo_emitido);
    setDados({ ...dados, itens, recibos_pendentes: pendentes.length, valor_sem_recibo: pendentes.reduce((s, i) => s + i.valor_centavos, 0) });
    setOcupado(true);
    try {
      await post("/api/fechamento/recibos", { cobranca_ids: ids, emitido });
      if (emitido && pendentes.length === 0) avisar("Mês fechado! Todos os recibos emitidos.");
    } catch (e) {
      setDados(anterior);
      avisar(e instanceof Error ? e.message : "Erro", "erro");
    } finally {
      setOcupado(false);
    }
  }

  const ehFuturo = mes > mesAtual();
  const progresso = dados && dados.quantidade ? (dados.quantidade - dados.recibos_pendentes) / dados.quantidade : 0;

  return (
    <div>
      <Cabecalho titulo="Fechamento" subtitulo="O que entrou no mês e os recibos do Receita Saúde que faltam emitir." />

      <div className="mb-6 flex items-center gap-2">
        <Botao variante="secundario" tamanho="sm" aria-label="Mês anterior" onClick={() => irPara(somarMes(mes, -1))}>
          <Icone nome="voltar" className="size-4" />
        </Botao>
        <p className="min-w-44 text-center font-display text-2xl">{nomeMes(mes)}</p>
        <Botao variante="secundario" tamanho="sm" aria-label="Próximo mês" disabled={ehFuturo} onClick={() => irPara(somarMes(mes, 1))}>
          <Icone nome="voltar" className="size-4 rotate-180" />
        </Botao>
        {dados && dados.quantidade > 0 && (
          <a href={`/api/fechamento.csv?mes=${mes}`} className="ml-auto">
            <Botao variante="secundario" tamanho="sm" tabIndex={-1}>
              <Icone nome="download" className="size-4" /> Planilha
            </Botao>
          </a>
        )}
      </div>

      {erro && <Erro texto={erro} aoTentar={recarregar} />}
      {!dados ? (
        <Esqueleto className="h-96" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
          {/* Recibo-resumo */}
          <motion.section key={mes} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="receipt relative px-6 pb-10 pt-9 lg:sticky lg:top-8">
            <p className="text-center text-xs font-semibold uppercase tracking-[0.25em] text-muted">Resumo do mês</p>
            <p className="mt-1 text-center font-display text-2xl">{nomeMes(mes)}</p>
            <div className="my-5 border-t border-dashed border-ink/20" />
            <Linha rotulo="Pagamentos" valor={String(dados.quantidade)} />
            <Linha rotulo="Total recebido" valor={brl(dados.total_recebido)} forte />
            <Linha rotulo="Sem recibo" valor={brl(dados.valor_sem_recibo)} />
            <Linha rotulo="Recibos a emitir" valor={String(dados.recibos_pendentes)} />
            <div className="my-5 border-t border-dashed border-ink/20" />
            <p className="text-sm text-muted">Carnê-Leão vence</p>
            <p className="font-display text-3xl">{dataCurta(dados.prazo_carne_leao)}</p>
            <p className={`text-sm ${dados.dias_para_prazo < 7 && dados.recibos_pendentes ? "font-semibold text-late" : "text-muted"}`}>
              {dados.dias_para_prazo >= 0 ? `faltam ${dados.dias_para_prazo} dias` : "prazo encerrado"}
            </p>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-paper-2">
              <motion.div className="h-full rounded-full bg-paid" animate={{ width: `${progresso * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
            </div>
            <p className="mt-1.5 text-xs text-muted">{Math.round(progresso * 100)}% dos recibos emitidos</p>
            <AnimatePresence>
              {dados.quantidade > 0 && dados.recibos_pendentes === 0 && (
                <motion.div
                  initial={{ scale: 2, rotate: -30, opacity: 0 }}
                  animate={{ scale: 1, rotate: -10, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 16 }}
                  className="pointer-events-none absolute right-5 top-24 rounded-lg border-[3px] border-paid px-3 py-1 font-display text-3xl uppercase text-paid/90"
                >
                  Fechado
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>

          <div className="grid grid-cols-1 gap-5">
            {dados.sem_cpf > 0 && (
              <p className="rounded-2xl bg-pending-soft px-4 py-3 text-sm text-pending">
                {dados.sem_cpf} pagamento(s) de paciente sem CPF válido. Complete em{" "}
                <Link href="/app/pacientes" className="font-semibold underline">
                  Pacientes
                </Link>{" "}
                para emitir o recibo.
              </p>
            )}

            {dados.quantidade === 0 ? (
              <Vazio titulo="Nenhum pagamento neste mês" texto="Os pagamentos confirmados aparecem aqui, prontos para virar recibo." />
            ) : (
              <Cartao className="p-0 md:p-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                  <h2 className="font-display text-2xl">Recibos</h2>
                  {dados.itens.some((i) => !i.recibo_emitido && i.cpf_valido) && (
                    <Botao tamanho="sm" variante="secundario" disabled={ocupado} onClick={() => marcar(dados.itens.filter((i) => !i.recibo_emitido && i.cpf_valido).map((i) => i.cobranca_id), true)}>
                      <Icone nome="check" className="size-4" /> Marcar todos como emitidos
                    </Botao>
                  )}
                </div>
                <ul className="divide-y divide-line">
                  {dados.itens.map((item) => (
                    <ItemRecibo key={item.cobranca_id} item={item} aoMarcar={(v) => marcar([item.cobranca_id], v)} />
                  ))}
                </ul>
              </Cartao>
            )}

            <Cartao className="bg-paper-2/60">
              <h2 className="font-display text-2xl">Como emitir no Receita Saúde</h2>
              <ol className="mt-3 grid gap-2 text-sm text-ink-2">
                <li>
                  <b>1.</b> Abra o app <b>Receita Federal</b> (ou o Carnê-Leão Web) com sua conta gov.br prata ou ouro.
                </li>
                <li>
                  <b>2.</b> Em <b>Receita Saúde</b>, toque em emitir recibo e use os botões de copiar ao lado de cada pagamento.
                </li>
                <li>
                  <b>3.</b> Volte aqui e marque como emitido. Recibo com erro só pode ser cancelado em até 10 dias.
                </li>
              </ol>
              <p className="mt-3 text-xs text-muted">
                Regra da IN RFB 2.240/2024 para quem atende como pessoa física. O Fechamento organiza os dados; a emissão é feita por você no app da Receita.
              </p>
            </Cartao>
          </div>
        </div>
      )}
    </div>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className={`flex items-end py-1 ${forte ? "text-lg font-semibold" : "text-sm"}`}>
      <span>{rotulo}</span>
      <span className="leader" />
      <span className="num">{valor}</span>
    </div>
  );
}

function ItemRecibo({ item, aoMarcar }: { item: ItemFechamento; aoMarcar: (emitido: boolean) => void }) {
  const avisar = useAviso();
  const copiar = async (texto: string, nome: string) => {
    await navigator.clipboard.writeText(texto);
    avisar(`${nome} copiado`);
  };
  const valorTexto = (item.valor_centavos / 100).toFixed(2).replace(".", ",");

  return (
    <motion.li layout className={`flex flex-wrap items-center gap-3 px-5 py-4 transition ${item.recibo_emitido ? "bg-paid-soft/30" : ""}`}>
      <button
        onClick={() => aoMarcar(!item.recibo_emitido)}
        disabled={!item.cpf_valido && !item.recibo_emitido}
        title={!item.cpf_valido && !item.recibo_emitido ? "Cadastre o CPF do paciente para emitir o recibo" : undefined}
        aria-pressed={item.recibo_emitido}
        aria-label={item.recibo_emitido ? "Desmarcar recibo emitido" : "Marcar recibo emitido"}
        className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 transition ${
          item.recibo_emitido ? "border-paid bg-paid text-white" : "border-ink/25 hover:border-paid disabled:cursor-not-allowed disabled:opacity-40"
        }`}
      >
        <AnimatePresence>
          {item.recibo_emitido && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
              <Icone nome="check" className="size-4" />
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate font-semibold ${item.recibo_emitido ? "text-muted line-through decoration-ink/20" : ""}`}>{item.paciente}</p>
        <p className="truncate text-xs text-muted">
          {dataCurta(item.pago_em)} · {item.descricao}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {item.cpf_valido ? (
          <Copiavel rotulo={item.cpf} aoCopiar={() => copiar(item.cpf.replace(/\D/g, ""), "CPF")} />
        ) : (
          <span className="rounded-full bg-pending-soft px-2.5 py-1 text-xs font-semibold text-pending">sem CPF</span>
        )}
        <Copiavel rotulo={brl(item.valor_centavos)} aoCopiar={() => copiar(valorTexto, "Valor")} />
      </div>
    </motion.li>
  );
}

function Copiavel({ rotulo, aoCopiar }: { rotulo: string; aoCopiar: () => void }) {
  return (
    <button onClick={aoCopiar} className="group num inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1 text-xs transition hover:border-paid hover:text-paid" title="Copiar">
      {rotulo}
      <Icone nome="copiar" className="size-3.5 opacity-50 group-hover:opacity-100" />
    </button>
  );
}

