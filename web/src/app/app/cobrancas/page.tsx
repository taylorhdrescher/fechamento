"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Icone } from "@/components/icones";
import { Avatar, Botao, Campo, Erro, Esqueleto, Gaveta, Selo, Vazio, estiloInput } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { api, post } from "@/lib/api";
import { brl, dataCurta, isoDia, linkWhatsApp, paraCentavos } from "@/lib/formato";
import type { Cobranca, Paciente } from "@/lib/tipos";
import { useApi } from "@/lib/use-api";
import { Cabecalho } from "../casca";

const ABAS = [
  { chave: "pendentes", rotulo: "Em aberto" },
  { chave: "atrasadas", rotulo: "Atrasadas" },
  { chave: "pagas", rotulo: "Pagas" },
  { chave: "todas", rotulo: "Todas" },
] as const;

export default function PaginaCobrancas() {
  return (
    <Suspense fallback={<Esqueleto className="h-96" />}>
      <Cobrancas />
    </Suspense>
  );
}

function Cobrancas() {
  const parametros = useSearchParams();
  const router = useRouter();
  const aba = (ABAS.find((a) => a.chave === parametros.get("situacao"))?.chave ?? "pendentes") as (typeof ABAS)[number]["chave"];
  const { dados, erro, recarregar } = useApi<Cobranca[]>(`/api/cobrancas?situacao=${aba}`);
  const [aberta, setAberta] = useState<Cobranca | null>(null);
  const [nova, setNova] = useState(false);
  const total = (dados ?? []).reduce((s, c) => s + c.valor_centavos, 0);

  return (
    <div>
      <Cabecalho
        titulo="Cobranças"
        subtitulo="Cada cobrança tem seu Pix. Quando o paciente paga, ela baixa sozinha."
        acao={
          <Botao variante="secundario" onClick={() => setNova(true)}>
            <Icone nome="mais" className="size-4" /> Cobrança avulsa
          </Botao>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-full bg-paper-2 p-1" role="tablist">
          {ABAS.map((a) => (
            <button
              key={a.chave}
              role="tab"
              aria-selected={aba === a.chave}
              onClick={() => router.replace(`/app/cobrancas?situacao=${a.chave}`)}
              className={`relative rounded-full px-4 py-1.5 text-sm font-medium ${aba === a.chave ? "text-ink" : "text-muted"}`}
            >
              {aba === a.chave && <motion.span layoutId="aba-cob" className="absolute inset-0 rounded-full bg-card shadow-sm" />}
              <span className="relative">{a.rotulo}</span>
            </button>
          ))}
        </div>
        {dados && (
          <p className="text-sm text-muted">
            {dados.length} cobrança(s) · <span className="num text-ink">{brl(total)}</span>
          </p>
        )}
      </div>

      {erro && <Erro texto={erro} aoTentar={recarregar} />}
      {!dados ? (
        <Esqueleto className="h-80" />
      ) : dados.length === 0 ? (
        <Vazio
          titulo={aba === "atrasadas" ? "Ninguém atrasado" : "Nada por aqui"}
          texto="As cobranças aparecem quando você marca sessões como realizadas, cadastra pacotes ou mensalidades."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2">
          {dados.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => setAberta(c)}
                className="flex w-full items-center gap-4 rounded-3xl border border-line bg-card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <Avatar nome={c.paciente_nome} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.paciente_nome}</p>
                  <p className="truncate text-sm text-muted">{c.descricao}</p>
                </div>
                <div className="text-right">
                  <p className="num font-medium">{brl(c.valor_centavos)}</p>
                  <p className="text-xs text-muted">{c.status === "paga" && c.pago_em ? `pago ${dataCurta(c.pago_em)}` : `vence ${dataCurta(c.vencimento)}`}</p>
                </div>
                <span className="hidden sm:block">
                  <Selo status={c.atrasada ? "atrasada" : c.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <DetalheCobranca cobranca={aberta} aoFechar={() => setAberta(null)} aoMudar={recarregar} />
      <NovaCobranca aberta={nova} aoFechar={() => setNova(false)} aoCriar={recarregar} />
    </div>
  );
}

function DetalheCobranca({ cobranca, aoFechar, aoMudar }: { cobranca: Cobranca | null; aoFechar: () => void; aoMudar: () => void }) {
  const avisar = useAviso();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [paga, setPaga] = useState<number | null>(null);
  const c = cobranca;

  async function executar(chave: string, caminho: string, texto: string) {
    if (!c) return;
    setOcupado(chave);
    try {
      await post(caminho);
      if (chave === "simular" || chave === "manual") {
        setPaga(c.id);
        setTimeout(() => {
          aoFechar();
          setPaga(null);
        }, 1500);
      } else aoFechar();
      avisar(texto);
      aoMudar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Erro", "erro");
    } finally {
      setOcupado(null);
    }
  }

  async function lembrar() {
    if (!c) return;
    const p = await api<Paciente>(`/api/pacientes/${c.paciente_id}`);
    const { link } = await api<{ link: string }>(`/api/pacientes/${c.paciente_id}/link`);
    const texto = `Olá, ${p.nome.split(" ")[0]}! Passando para lembrar do pagamento de ${brl(c.valor_centavos)} (${c.descricao}), com vencimento em ${dataCurta(c.vencimento)}. Você pode pagar por Pix aqui: ${link}`;
    window.open(linkWhatsApp(p.telefone, texto), "_blank", "noopener");
  }

  return (
    <Gaveta aberta={!!c} aoFechar={aoFechar} titulo={c ? brl(c.valor_centavos) : ""}>
      {c && (
        <div className="grid grid-cols-1 gap-5">
          <div className="flex items-center gap-3">
            <Avatar nome={c.paciente_nome} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{c.paciente_nome}</p>
              <p className="text-sm text-muted">
                {c.descricao} · vence {dataCurta(c.vencimento)}
              </p>
            </div>
            <Selo status={c.atrasada ? "atrasada" : c.status} />
          </div>

          {c.status === "pendente" && (
            <div className="relative grid gap-4 rounded-[24px] bg-card p-5 sm:grid-cols-[180px_1fr] sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG gerado pela própria API */}
              <img src={`/api/cobrancas/${c.id}/qr.svg`} alt="QR Code do Pix" className="mx-auto size-44 rounded-xl" />
              <div className="min-w-0">
                <p className="text-sm font-medium">Pix copia e cola</p>
                <p className="num mt-1 line-clamp-3 break-all text-xs text-muted">{c.pix_copia_e_cola}</p>
                <Botao
                  variante="secundario"
                  tamanho="sm"
                  className="mt-3"
                  onClick={async () => {
                    await navigator.clipboard.writeText(c.pix_copia_e_cola);
                    avisar("Código Pix copiado");
                  }}
                >
                  <Icone nome="copiar" className="size-4" /> Copiar código
                </Botao>
              </div>
              <AnimatePresence>
                {paga === c.id && (
                  <motion.div className="absolute inset-0 grid place-items-center rounded-[24px] bg-card/85 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <motion.span
                      initial={{ scale: 2.4, rotate: -24, opacity: 0 }}
                      animate={{ scale: 1, rotate: -12, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 18 }}
                      className="rounded-xl border-4 border-paid px-6 py-2 font-display text-5xl uppercase tracking-wider text-paid"
                    >
                      Pago
                    </motion.span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {c.status === "pendente" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Botao variante="limao" carregando={ocupado === "simular"} onClick={() => executar("simular", `/api/cobrancas/${c.id}/simular-pagamento`, "Pagamento confirmado pelo webhook")}>
                <Icone nome="pix" className="size-4" /> Simular pagamento Pix
              </Botao>
              <Botao variante="secundario" onClick={lembrar}>
                <Icone nome="whatsapp" className="size-4" /> Lembrar no WhatsApp
              </Botao>
              <Botao variante="fantasma" carregando={ocupado === "manual"} onClick={() => executar("manual", `/api/cobrancas/${c.id}/pago-manual`, "Marcada como paga")}>
                Recebi por fora
              </Botao>
              <Botao variante="fantasma" className="text-late" carregando={ocupado === "cancelar"} onClick={() => executar("cancelar", `/api/cobrancas/${c.id}/cancelar`, "Cobrança cancelada")}>
                Cancelar cobrança
              </Botao>
            </div>
          )}

          {c.status === "pendente" && (
            <p className="text-xs text-muted">
              Ambiente de demonstração: o Pix é um BR Code válido, mas o pagamento é simulado. A confirmação passa pelo mesmo caminho de um provedor real (webhook assinado).
            </p>
          )}

          {c.status === "paga" && (
            <p className="rounded-2xl bg-paid-soft px-4 py-3 text-sm text-paid">
              Pago em {c.pago_em ? dataCurta(c.pago_em) : "-"} · {brl(c.valor_pago_centavos ?? c.valor_centavos)}
              {c.recibo_emitido ? " · recibo emitido" : " · recibo pendente no fechamento"}
            </p>
          )}
        </div>
      )}
    </Gaveta>
  );
}

function NovaCobranca({ aberta, aoFechar, aoCriar }: { aberta: boolean; aoFechar: () => void; aoCriar: () => void }) {
  const avisar = useAviso();
  const { dados: pacientes } = useApi<Paciente[]>(aberta ? "/api/pacientes" : null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const valor = paraCentavos(String(f.get("valor")));
    if (!valor) return avisar("Informe um valor", "erro");
    setSalvando(true);
    try {
      await post("/api/cobrancas", {
        paciente_id: Number(f.get("paciente")),
        descricao: String(f.get("descricao")),
        valor_centavos: valor,
        vencimento: String(f.get("vencimento")),
      });
      avisar("Cobrança criada com Pix");
      aoCriar();
      aoFechar();
    } catch (err) {
      avisar(err instanceof Error ? err.message : "Erro", "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Gaveta aberta={aberta} aoFechar={aoFechar} titulo="Cobrança avulsa">
      <form className="grid grid-cols-1 gap-4" onSubmit={salvar}>
        <Campo rotulo="Paciente">
          {(id) => (
            <select id={id} name="paciente" required className={estiloInput}>
              {(pacientes ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          )}
        </Campo>
        <Campo rotulo="Descrição">{(id) => <input id={id} name="descricao" required minLength={2} placeholder="Avaliação inicial, relatório..." className={estiloInput} />}</Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Valor (R$)">{(id) => <input id={id} name="valor" inputMode="decimal" required placeholder="250,00" className={estiloInput} />}</Campo>
          <Campo rotulo="Vencimento">{(id) => <input id={id} name="vencimento" type="date" required defaultValue={isoDia(new Date())} className={estiloInput} />}</Campo>
        </div>
        <Botao carregando={salvando} className="mt-2">
          Criar cobrança
        </Botao>
      </form>
    </Gaveta>
  );
}
