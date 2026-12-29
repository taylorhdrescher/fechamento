"use client";

import { useState } from "react";
import { Icone } from "@/components/icones";
import { Avatar, Botao, Cartao, Erro, Esqueleto, Vazio } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { post } from "@/lib/api";
import { linkWhatsApp } from "@/lib/formato";
import type { Mensagem } from "@/lib/tipos";
import { useApi } from "@/lib/use-api";
import { Cabecalho } from "../casca";

const TIPOS = { antes: "Antes do vencimento", no_dia: "No dia", atraso: "Atraso" } as const;
const CORES = { antes: "bg-ink/5 text-ink-2", no_dia: "bg-pending-soft text-pending", atraso: "bg-late-soft text-late" } as const;

export default function Mensagens() {
  const avisar = useAviso();
  const { dados, erro, recarregar } = useApi<Mensagem[]>("/api/mensagens");
  const [rodando, setRodando] = useState(false);

  async function rodar() {
    setRodando(true);
    try {
      const r = await post<{ mensalidades: number; lembretes: number }>("/api/rotina");
      avisar(r.lembretes || r.mensalidades ? `${r.lembretes} lembrete(s) e ${r.mensalidades} mensalidade(s) gerados` : "Tudo em dia: nada novo para enviar");
      recarregar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Erro", "erro");
    } finally {
      setRodando(false);
    }
  }

  return (
    <div>
      <Cabecalho
        titulo="Lembretes"
        subtitulo="A régua de cobrança roda sozinha: antes do vencimento, no dia e 3 dias depois."
        acao={
          <Botao variante="secundario" carregando={rodando} onClick={rodar}>
            <Icone nome="raio" className="size-4" /> Rodar agora
          </Botao>
        }
      />
      <Cartao className="mb-5 bg-lime/30">
        <p className="text-sm text-ink-2">
          Cada lembrete sai uma vez só por cobrança, com o link do paciente para pagar por Pix. Nesta versão, eles ficam nesta caixa de saída: o envio por
          WhatsApp abre a conversa pronta para você mandar. O texto pode ser mudado em <b>Ajustes</b>.
        </p>
      </Cartao>
      {erro && <Erro texto={erro} aoTentar={recarregar} />}
      {!dados ? (
        <Esqueleto className="h-80" />
      ) : dados.length === 0 ? (
        <Vazio titulo="Nenhum lembrete ainda" texto="Quando uma cobrança estiver perto do vencimento, o lembrete aparece aqui." />
      ) : (
        <ul className="grid grid-cols-1 gap-3">
          {dados.map((m) => (
            <li key={m.id} className="rounded-3xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar nome={m.paciente} tamanho={34} />
                <p className="font-semibold">{m.paciente}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${CORES[m.tipo]}`}>{TIPOS[m.tipo]}</span>
                <span className="ml-auto text-xs text-muted">{new Date(m.criada_em + "Z").toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
              </div>
              <p className="mt-3 rounded-2xl bg-paper px-4 py-3 text-sm leading-relaxed text-ink-2">{m.texto}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {m.telefone && (
                  <a href={linkWhatsApp(m.telefone, m.texto)} target="_blank" rel="noopener noreferrer">
                    <Botao tamanho="sm" variante="limao" tabIndex={-1}>
                      <Icone nome="whatsapp" className="size-4" /> Enviar no WhatsApp
                    </Botao>
                  </a>
                )}
                <Botao
                  tamanho="sm"
                  variante="fantasma"
                  onClick={async () => {
                    await navigator.clipboard.writeText(m.texto);
                    avisar("Texto copiado");
                  }}
                >
                  <Icone nome="copiar" className="size-4" /> Copiar texto
                </Botao>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
