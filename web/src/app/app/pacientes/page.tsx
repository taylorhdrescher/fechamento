"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Icone } from "@/components/icones";
import { Avatar, Botao, Campo, Erro, Esqueleto, Gaveta, Selo, Vazio, estiloInput } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { api, del, post, put } from "@/lib/api";
import { MODELOS, brl, centavosParaTexto, dataCurta, hora, linkWhatsApp, paraCentavos } from "@/lib/formato";
import type { Cobranca, Modelo, Paciente } from "@/lib/tipos";
import { useApi } from "@/lib/use-api";
import { Cabecalho } from "../casca";

const FILTROS = [
  { chave: "todos", rotulo: "Todos" },
  { chave: "atrasado", rotulo: "Atrasados" },
  { chave: "pendente", rotulo: "Com pendência" },
  { chave: "em_dia", rotulo: "Em dia" },
] as const;

export default function Pacientes() {
  const { dados, erro, recarregar } = useApi<Paciente[]>("/api/pacientes");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["chave"]>("todos");
  const [aberto, setAberto] = useState<Paciente | null>(null);
  const [editando, setEditando] = useState<Paciente | "novo" | null>(null);

  const lista = (dados ?? []).filter(
    (p) => (filtro === "todos" || p.situacao === filtro) && p.nome.toLowerCase().includes(busca.trim().toLowerCase()),
  );

  return (
    <div>
      <Cabecalho
        titulo="Pacientes"
        subtitulo="Como cada um paga e quem está em dia."
        acao={
          <Botao onClick={() => setEditando("novo")}>
            <Icone nome="mais" className="size-4" /> Novo paciente
          </Botao>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <input
          type="search"
          placeholder="Buscar pelo nome"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className={`${estiloInput} max-w-xs`}
          aria-label="Buscar paciente"
        />
        <div className="flex flex-wrap gap-1 rounded-full bg-paper-2 p-1">
          {FILTROS.map((f) => (
            <button
              key={f.chave}
              onClick={() => setFiltro(f.chave)}
              className={`relative rounded-full px-3.5 py-1.5 text-sm font-medium ${filtro === f.chave ? "text-ink" : "text-muted"}`}
            >
              {filtro === f.chave && <motion.span layoutId="filtro-pac" className="absolute inset-0 rounded-full bg-card shadow-sm" />}
              <span className="relative">{f.rotulo}</span>
            </button>
          ))}
        </div>
      </div>

      {erro && <Erro texto={erro} aoTentar={recarregar} />}
      {!dados ? (
        <Esqueleto className="h-80" />
      ) : dados.length === 0 ? (
        <Vazio
          titulo="Nenhum paciente ainda"
          texto="Cadastre o primeiro paciente e escolha como ele paga: por sessão, pacote ou mensalidade."
          acao={<Botao onClick={() => setEditando("novo")}>Cadastrar paciente</Botao>}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2">
          {lista.map((p, i) => (
            <motion.li key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.03, 0.3) }}>
              <button
                onClick={() => setAberto(p)}
                className="flex w-full items-center gap-4 rounded-3xl border border-line bg-card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <Avatar nome={p.nome} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.nome}</p>
                  <p className="truncate text-sm text-muted">
                    {MODELOS[p.modelo]} · {p.modelo === "mensal" ? `${brl(p.valor_mensal_centavos)}/mês` : `${brl(p.valor_sessao_centavos)}/sessão`}
                    {p.saldo_pacote !== null && ` · saldo ${p.saldo_pacote} sess.`}
                  </p>
                </div>
                <div className="hidden text-right sm:block">
                  {p.em_aberto_centavos > 0 && <p className="num text-sm">{brl(p.em_aberto_centavos)}</p>}
                  {p.proxima_sessao && (
                    <p className="text-xs text-muted">
                      próxima {dataCurta(p.proxima_sessao)} {hora(p.proxima_sessao)}
                    </p>
                  )}
                </div>
                <Selo status={p.situacao} />
              </button>
            </motion.li>
          ))}
          {lista.length === 0 && <p className="py-8 text-center text-sm text-muted">Ninguém com esse filtro.</p>}
        </ul>
      )}

      <DetalhePaciente
        paciente={aberto}
        aoFechar={() => setAberto(null)}
        aoEditar={(p) => {
          setAberto(null);
          setEditando(p);
        }}
        aoMudar={recarregar}
      />
      <FormPaciente
        paciente={editando}
        aoFechar={() => setEditando(null)}
        aoSalvar={() => {
          setEditando(null);
          recarregar();
        }}
      />
    </div>
  );
}

function DetalhePaciente({
  paciente: p,
  aoFechar,
  aoEditar,
  aoMudar,
}: {
  paciente: Paciente | null;
  aoFechar: () => void;
  aoEditar: (p: Paciente) => void;
  aoMudar: () => void;
}) {
  const avisar = useAviso();
  const { dados: cobrancas } = useApi<Cobranca[]>(p ? `/api/cobrancas?paciente_id=${p.id}` : null);
  const [cpf, setCpf] = useState<{ id: number; valor: string } | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  async function copiarLink() {
    if (!p) return;
    const { link } = await api<{ link: string }>(`/api/pacientes/${p.id}/link`);
    await navigator.clipboard.writeText(link);
    avisar("Link do paciente copiado");
  }

  async function enviarWhatsApp() {
    if (!p) return;
    const { link } = await api<{ link: string }>(`/api/pacientes/${p.id}/link`);
    window.open(linkWhatsApp(p.telefone, `Olá, ${p.nome.split(" ")[0]}! Este é o seu link para ver sessões e pagamentos: ${link}`), "_blank", "noopener");
  }

  async function trocarLink() {
    if (!p) return;
    await post(`/api/pacientes/${p.id}/link`);
    avisar("Link novo gerado. O antigo parou de funcionar.");
  }

  async function verCpf() {
    if (!p) return;
    const { cpf } = await api<{ cpf: string }>(`/api/pacientes/${p.id}/cpf`);
    setCpf({ id: p.id, valor: cpf });
  }

  async function apagar() {
    if (!p) return;
    await del(`/api/pacientes/${p.id}`);
    avisar("Paciente e histórico apagados");
    setConfirmando(false);
    aoFechar();
    aoMudar();
  }

  return (
    <Gaveta aberta={!!p} aoFechar={aoFechar} titulo={p?.nome ?? ""}>
      {p && (
        <div className="grid grid-cols-1 gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <Selo status={p.situacao} />
            <span className="text-sm text-muted">
              {MODELOS[p.modelo]} · {p.modelo === "mensal" ? `${brl(p.valor_mensal_centavos)} todo dia ${p.dia_vencimento}` : `${brl(p.valor_sessao_centavos)} por sessão`}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl bg-card p-3">
              <dt className="text-muted">Em aberto</dt>
              <dd className="num mt-0.5 text-lg">{brl(p.em_aberto_centavos)}</dd>
            </div>
            <div className="rounded-2xl bg-card p-3">
              <dt className="text-muted">{p.saldo_pacote !== null ? "Saldo do pacote" : "Atrasado"}</dt>
              <dd className={`num mt-0.5 text-lg ${p.atrasado_centavos && p.saldo_pacote === null ? "text-late" : ""}`}>
                {p.saldo_pacote !== null ? `${p.saldo_pacote} sessões` : brl(p.atrasado_centavos)}
              </dd>
            </div>
            <div className="col-span-2 rounded-2xl bg-card p-3">
              <dt className="text-muted">CPF (para o recibo)</dt>
              <dd className="mt-0.5 flex items-center justify-between">
                <span className="num">{cpf?.id === p.id ? cpf.valor : p.tem_cpf ? p.cpf_mascarado : "não informado"}</span>
                {p.tem_cpf && cpf?.id !== p.id && (
                  <button onClick={verCpf} className="inline-flex items-center gap-1 text-xs font-semibold text-paid">
                    <Icone nome="olho" className="size-4" /> mostrar
                  </button>
                )}
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Botao variante="limao" onClick={copiarLink}>
              <Icone nome="link" className="size-4" /> Copiar link do paciente
            </Botao>
            <Botao variante="secundario" onClick={enviarWhatsApp} disabled={!p.telefone}>
              <Icone nome="whatsapp" className="size-4" /> Enviar no WhatsApp
            </Botao>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink-2">Últimas cobranças</h3>
            {!cobrancas ? (
              <Esqueleto className="h-20" />
            ) : cobrancas.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma cobrança ainda.</p>
            ) : (
              <ul className="divide-y divide-line rounded-2xl bg-card px-3">
                {cobrancas.slice(0, 6).map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-2.5 text-sm">
                    <span className="flex-1 truncate">{c.descricao}</span>
                    <span className="num">{brl(c.valor_centavos)}</span>
                    <Selo status={c.atrasada ? "atrasada" : c.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <Botao variante="secundario" tamanho="sm" onClick={() => aoEditar(p)}>
              Editar dados
            </Botao>
            <button onClick={trocarLink} className="text-sm text-muted hover:text-ink">
              Gerar link novo
            </button>
            {confirmando ? (
              <span className="flex items-center gap-2 text-sm">
                Apagar tudo?
                <Botao variante="perigo" tamanho="sm" onClick={apagar}>
                  Sim, apagar
                </Botao>
                <Botao variante="fantasma" tamanho="sm" onClick={() => setConfirmando(false)}>
                  Não
                </Botao>
              </span>
            ) : (
              <button onClick={() => setConfirmando(true)} className="inline-flex items-center gap-1 text-sm text-late hover:underline">
                <Icone nome="lixo" className="size-4" /> Apagar
              </button>
            )}
          </div>
        </div>
      )}
    </Gaveta>
  );
}

function FormPaciente({ paciente, aoFechar, aoSalvar }: { paciente: Paciente | "novo" | null; aoFechar: () => void; aoSalvar: () => void }) {
  const avisar = useAviso();
  const editando = paciente && paciente !== "novo" ? paciente : null;
  const [modelo, setModelo] = useState<Modelo>(editando?.modelo ?? "por_sessao");
  const [salvando, setSalvando] = useState(false);
  const [chave, setChave] = useState(0);

  // Ao abrir para outro paciente, reinicia o formulário.
  const id = editando?.id ?? (paciente === "novo" ? -1 : 0);
  const [ultimoId, setUltimoId] = useState(id);
  if (id !== ultimoId) {
    setUltimoId(id);
    setModelo(editando?.modelo ?? "por_sessao");
    setChave((k) => k + 1);
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const texto = (n: string) => String(f.get(n) ?? "").trim();
    const dados = {
      nome: texto("nome"),
      email: texto("email"),
      telefone: texto("telefone"),
      cpf: texto("cpf"),
      modelo,
      valor_sessao_centavos: paraCentavos(texto("valor_sessao")) ?? 0,
      valor_mensal_centavos: paraCentavos(texto("valor_mensal")) ?? 0,
      dia_vencimento: Number(texto("dia_vencimento") || 10),
      sessoes_por_pacote: Number(texto("sessoes_por_pacote") || 4),
    };
    setSalvando(true);
    try {
      if (editando) await put(`/api/pacientes/${editando.id}`, { ...dados, ativo: true });
      else await post("/api/pacientes", dados);
      avisar(editando ? "Dados atualizados" : "Paciente cadastrado");
      aoSalvar();
    } catch (err) {
      avisar(err instanceof Error ? err.message : "Erro", "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Gaveta aberta={!!paciente} aoFechar={aoFechar} titulo={editando ? "Editar paciente" : "Novo paciente"}>
      <form key={chave} className="grid grid-cols-1 gap-4" onSubmit={salvar}>
        <Campo rotulo="Nome completo">{(i) => <input id={i} name="nome" required minLength={2} defaultValue={editando?.nome} className={estiloInput} autoComplete="off" />}</Campo>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Campo rotulo="WhatsApp">{(i) => <input id={i} name="telefone" inputMode="tel" placeholder="(11) 99999-0000" defaultValue={editando?.telefone} className={estiloInput} />}</Campo>
          <Campo rotulo="E-mail">{(i) => <input id={i} name="email" type="email" defaultValue={editando?.email} className={estiloInput} />}</Campo>
        </div>
        <Campo rotulo="CPF" dica={editando?.tem_cpf ? "Deixe em branco para manter o atual." : "Necessário para o recibo do Receita Saúde. Guardado criptografado."}>
          {(i) => <input id={i} name="cpf" inputMode="numeric" placeholder={editando?.tem_cpf ? editando.cpf_mascarado : "000.000.000-00"} className={estiloInput} />}
        </Campo>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink-2">Como paga</legend>
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-paper-2 p-1">
            {(Object.keys(MODELOS) as Modelo[]).map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setModelo(m)}
                className={`relative rounded-xl py-2 text-sm font-medium ${modelo === m ? "text-ink" : "text-muted"}`}
                aria-pressed={modelo === m}
              >
                {modelo === m && <motion.span layoutId="modelo" className="absolute inset-0 rounded-xl bg-card shadow-sm" />}
                <span className="relative">{MODELOS[m]}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">
            {modelo === "por_sessao" && "Cada sessão realizada (ou falta cobrável) vira uma cobrança."}
            {modelo === "pacote" && "Cobra o pacote adiantado. Quando sobra 1 sessão, já cobra o próximo."}
            {modelo === "mensal" && "Uma mensalidade fixa, gerada alguns dias antes do vencimento."}
          </p>
        </fieldset>

        {modelo !== "mensal" ? (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Valor da sessão (R$)">
              {(i) => <input id={i} name="valor_sessao" inputMode="decimal" required placeholder="180,00" defaultValue={centavosParaTexto(editando?.valor_sessao_centavos ?? 0)} className={estiloInput} />}
            </Campo>
            {modelo === "pacote" && (
              <Campo rotulo="Sessões por pacote">
                {(i) => <input id={i} name="sessoes_por_pacote" type="number" min={1} max={50} defaultValue={editando?.sessoes_por_pacote ?? 4} className={estiloInput} />}
              </Campo>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Mensalidade (R$)">
              {(i) => <input id={i} name="valor_mensal" inputMode="decimal" required placeholder="640,00" defaultValue={centavosParaTexto(editando?.valor_mensal_centavos ?? 0)} className={estiloInput} />}
            </Campo>
            <Campo rotulo="Dia do vencimento">
              {(i) => <input id={i} name="dia_vencimento" type="number" min={1} max={31} defaultValue={editando?.dia_vencimento ?? 10} className={estiloInput} />}
            </Campo>
          </div>
        )}

        <Botao carregando={salvando} className="mt-2">
          {editando ? "Salvar" : "Cadastrar"}
        </Botao>
      </form>
    </Gaveta>
  );
}
