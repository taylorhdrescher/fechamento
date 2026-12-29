"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Icone } from "@/components/icones";
import { Avatar, Botao, Campo, Erro, Esqueleto, Gaveta, Selo, estiloInput } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { del, post, put } from "@/lib/api";
import { brl, dataLonga, hora, isoDia, isoLocal, semana } from "@/lib/formato";
import type { Paciente, Sessao } from "@/lib/tipos";
import { useApi } from "@/lib/use-api";
import { Cabecalho } from "../casca";
import { useProf } from "../contexto";

function segundaDe(d: Date) {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7));
  return r;
}

const somarDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export default function PaginaAgenda() {
  return (
    <Suspense fallback={<Esqueleto className="h-96" />}>
      <Agenda />
    </Suspense>
  );
}

function Agenda() {
  const parametros = useSearchParams();
  const router = useRouter();
  const [inicioSemana, setInicioSemana] = useState(() => segundaDe(new Date()));
  const [diaCelular, setDiaCelular] = useState(() => (new Date().getDay() + 6) % 7);
  const [aberta, setAberta] = useState<Sessao | null>(null);
  const [nova, setNova] = useState<string | null>(parametros.get("nova") ? isoDia(new Date()) : null);

  const de = isoDia(inicioSemana);
  const ate = isoDia(somarDias(inicioSemana, 6));
  const { dados, erro, recarregar } = useApi<Sessao[]>(`/api/sessoes?de=${de}&ate=${ate}`);
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => somarDias(inicioSemana, i)), [inicioSemana]);
  const hoje = isoDia(new Date());

  const porDia = useMemo(() => {
    const mapa: Record<string, Sessao[]> = {};
    for (const s of dados ?? []) (mapa[s.inicio.slice(0, 10)] ??= []).push(s);
    return mapa;
  }, [dados]);

  const fecharNova = () => {
    setNova(null);
    if (parametros.get("nova")) router.replace("/app/agenda");
  };

  const titulo = `${dias[0].toLocaleDateString("pt-BR", { day: "numeric", month: "short" })} – ${dias[6].toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}`;

  return (
    <div>
      <Cabecalho
        titulo="Agenda"
        subtitulo="Marque presença e faltas: a cobrança acompanha sozinha."
        acao={
          <Botao onClick={() => setNova(isoDia(dias[diaCelular]))}>
            <Icone nome="mais" className="size-4" /> Nova sessão
          </Botao>
        }
      />

      <div className="mb-5 flex items-center gap-2">
        <Botao variante="secundario" tamanho="sm" aria-label="Semana anterior" onClick={() => setInicioSemana((d) => somarDias(d, -7))}>
          <Icone nome="voltar" className="size-4" />
        </Botao>
        <Botao variante="secundario" tamanho="sm" aria-label="Próxima semana" onClick={() => setInicioSemana((d) => somarDias(d, 7))}>
          <Icone nome="voltar" className="size-4 rotate-180" />
        </Botao>
        <p className="ml-2 font-medium">{titulo}</p>
        <button className="ml-auto text-sm font-medium text-paid hover:underline" onClick={() => setInicioSemana(segundaDe(new Date()))}>
          Hoje
        </button>
      </div>

      {erro && <Erro texto={erro} aoTentar={recarregar} />}

      {/* Celular: escolhe o dia */}
      <div className="mb-4 grid grid-cols-7 gap-1 md:hidden">
        {dias.map((d, i) => {
          const chave = isoDia(d);
          const qtd = porDia[chave]?.length ?? 0;
          return (
            <button
              key={chave}
              onClick={() => setDiaCelular(i)}
              className={`relative flex flex-col items-center rounded-2xl py-2 ${i === diaCelular ? "bg-ink text-paper" : chave === hoje ? "bg-lime" : "bg-card"}`}
            >
              <span className="text-[11px] uppercase opacity-70">{semana(chave)}</span>
              <span className="num text-lg">{d.getDate()}</span>
              {qtd > 0 && <span className={`mt-0.5 size-1.5 rounded-full ${i === diaCelular ? "bg-lime" : "bg-paid"}`} />}
            </button>
          );
        })}
      </div>

      {!dados ? (
        <Esqueleto className="h-96" />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {dias.map((d, i) => {
            const chave = isoDia(d);
            const sessoes = porDia[chave] ?? [];
            return (
              <div key={chave} className={`${i === diaCelular ? "block" : "hidden"} md:block`}>
                <div className={`mb-2 hidden items-baseline gap-1.5 rounded-xl px-2 py-1 md:flex ${chave === hoje ? "bg-lime" : ""}`}>
                  <span className="text-xs font-semibold uppercase text-muted">{semana(chave)}</span>
                  <span className="num text-lg">{d.getDate()}</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {sessoes.map((s) => (
                    <motion.button
                      layout
                      key={s.id}
                      onClick={() => setAberta(s)}
                      whileHover={{ y: -2 }}
                      className={`rounded-2xl border p-3 text-left transition ${corSessao(s)}`}
                    >
                      <p className="num text-sm font-semibold">{hora(s.inicio)}</p>
                      <p className="mt-0.5 truncate text-sm">{s.paciente_nome}</p>
                      {s.status !== "agendada" && (
                        <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide opacity-70">
                          {s.abonada ? "abonada" : s.status}
                        </p>
                      )}
                    </motion.button>
                  ))}
                  <button
                    onClick={() => setNova(chave)}
                    className="rounded-2xl border border-dashed border-line py-3 text-xs text-muted transition hover:border-ink/30 hover:text-ink"
                  >
                    + sessão
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DetalheSessao sessao={aberta} aoFechar={() => setAberta(null)} aoMudar={recarregar} />
      <NovaSessao dia={nova} aoFechar={fecharNova} aoCriar={recarregar} />
    </div>
  );
}

function corSessao(s: Sessao) {
  if (s.status === "realizada") return "border-paid/20 bg-paid-soft text-ink";
  if (s.status === "falta" && !s.abonada) return "border-late/20 bg-late-soft text-ink";
  if (s.status === "cancelada" || s.abonada) return "border-line bg-paper-2/60 text-muted line-through decoration-ink/20";
  return "border-line bg-card hover:border-ink/25";
}

function DetalheSessao({ sessao, aoFechar, aoMudar }: { sessao: Sessao | null; aoFechar: () => void; aoMudar: () => void }) {
  const avisar = useAviso();
  const { prof } = useProf();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [remarcando, setRemarcando] = useState(false);

  async function executar(chave: string, acao: () => Promise<unknown>, texto: string) {
    setOcupado(chave);
    try {
      await acao();
      avisar(texto);
      aoMudar();
      aoFechar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Erro", "erro");
    } finally {
      setOcupado(null);
      setRemarcando(false);
    }
  }

  const s = sessao;
  const acao = (nome: string, texto: string) => executar(nome, () => post(`/api/sessoes/${s!.id}/acao`, { acao: nome }), texto);

  return (
    <Gaveta aberta={!!s} aoFechar={aoFechar} titulo={s?.paciente_nome ?? ""}>
      {s && (
        <div className="grid grid-cols-1 gap-5">
          <div className="flex items-center gap-3">
            <Avatar nome={s.paciente_nome} />
            <div>
              <p className="font-medium">{dataLonga(s.inicio)}</p>
              <p className="num text-sm text-muted">
                {hora(s.inicio)} · {s.duracao_min} min
              </p>
            </div>
            <div className="ml-auto">
              <Selo status={s.abonada ? "abonada" : s.status} />
            </div>
          </div>

          {s.cobranca_id && (
            <p className="rounded-2xl bg-paper-2 px-4 py-3 text-sm">
              Cobrança gerada · <Selo status={s.cobranca_status ?? "pendente"} />
            </p>
          )}

          {s.status === "agendada" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Botao carregando={ocupado === "realizada"} onClick={() => acao("realizada", "Sessão registrada")}>
                <Icone nome="check" className="size-4" /> Realizada
              </Botao>
              <Botao variante="secundario" carregando={ocupado === "falta"} onClick={() => acao("falta", "Falta registrada")}>
                Paciente faltou
              </Botao>
              <Botao variante="secundario" carregando={ocupado === "cancelar"} onClick={() => acao("cancelar", "Sessão desmarcada")}>
                Paciente desmarcou
              </Botao>
              <Botao variante="fantasma" onClick={() => setRemarcando((r) => !r)}>
                Remarcar
              </Botao>
            </div>
          )}

          {s.status === "agendada" && (
            <p className="text-xs text-muted">
              Desmarcar com menos de {prof.antecedencia_cancelamento_horas}h de antecedência {prof.cobra_falta ? "conta como falta e é cobrado" : "fica registrado como falta"}, conforme sua política.
            </p>
          )}

          <AnimatePresence>
            {remarcando && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex gap-2 overflow-hidden"
                onSubmit={(e) => {
                  e.preventDefault();
                  const novo = String(new FormData(e.currentTarget).get("inicio") ?? "");
                  if (novo) executar("remarcar", () => put(`/api/sessoes/${s.id}`, { inicio: `${novo}:00` }), "Sessão remarcada");
                }}
              >
                <input name="inicio" type="datetime-local" required className={estiloInput} defaultValue={s.inicio.slice(0, 16)} aria-label="Novo horário" />
                <Botao carregando={ocupado === "remarcar"}>Salvar</Botao>
              </motion.form>
            )}
          </AnimatePresence>

          {s.status === "falta" && (
            <Botao variante="secundario" carregando={ocupado === "abono"} onClick={() => acao(s.abonada ? "desabonar" : "abonar", s.abonada ? "Abono desfeito" : "Falta abonada: cobrança cancelada")}>
              {s.abonada ? "Desfazer abono" : "Abonar esta falta (não cobrar)"}
            </Botao>
          )}

          {s.status !== "agendada" && s.cobranca_status !== "paga" && (
            <Botao variante="fantasma" carregando={ocupado === "reabrir"} onClick={() => acao("reabrir", "Sessão reaberta")}>
              Desfazer: voltar para agendada
            </Botao>
          )}

          {s.status === "agendada" && (
            <button className="justify-self-start text-sm text-late hover:underline" onClick={() => executar("apagar", () => del(`/api/sessoes/${s.id}`), "Horário apagado")}>
              Apagar horário (agendado por engano)
            </button>
          )}
        </div>
      )}
    </Gaveta>
  );
}

function NovaSessao({ dia, aoFechar, aoCriar }: { dia: string | null; aoFechar: () => void; aoCriar: () => void }) {
  const avisar = useAviso();
  const { dados: pacientes } = useApi<Paciente[]>(dia ? "/api/pacientes" : null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSalvando(true);
    try {
      const [h, m] = String(f.get("hora")).split(":").map(Number);
      const [a, me, d] = String(f.get("dia")).split("-").map(Number);
      const criadas = await post<Sessao[]>("/api/sessoes", {
        paciente_id: Number(f.get("paciente")),
        inicio: isoLocal(new Date(a, me - 1, d, h, m)),
        duracao_min: Number(f.get("duracao")),
        repetir_semanas: Number(f.get("repetir")),
      });
      avisar(criadas.length > 1 ? `${criadas.length} sessões agendadas` : "Sessão agendada");
      aoCriar();
      aoFechar();
    } catch (err) {
      avisar(err instanceof Error ? err.message : "Erro", "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Gaveta aberta={!!dia} aoFechar={aoFechar} titulo="Nova sessão">
      {pacientes && pacientes.length === 0 ? (
        <p className="text-sm text-muted">Cadastre um paciente primeiro, em Pacientes.</p>
      ) : (
        <form className="grid grid-cols-1 gap-4" onSubmit={salvar}>
          <Campo rotulo="Paciente">
            {(id) => (
              <select id={id} name="paciente" required className={estiloInput}>
                {(pacientes ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} {p.valor_sessao_centavos ? `· ${brl(p.valor_sessao_centavos)}` : ""}
                  </option>
                ))}
              </select>
            )}
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Dia">{(id) => <input id={id} name="dia" type="date" required defaultValue={dia ?? ""} className={estiloInput} />}</Campo>
            <Campo rotulo="Horário">{(id) => <input id={id} name="hora" type="time" required defaultValue="14:00" step={900} className={estiloInput} />}</Campo>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Duração">
              {(id) => (
                <select id={id} name="duracao" defaultValue="50" className={estiloInput}>
                  {[30, 40, 45, 50, 60, 90].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              )}
            </Campo>
            <Campo rotulo="Repetir">
              {(id) => (
                <select id={id} name="repetir" defaultValue="1" className={estiloInput}>
                  <option value="1">Só esta</option>
                  <option value="4">4 semanas</option>
                  <option value="8">8 semanas</option>
                  <option value="12">12 semanas</option>
                </select>
              )}
            </Campo>
          </div>
          <Botao carregando={salvando} className="mt-2">
            Agendar
          </Botao>
        </form>
      )}
    </Gaveta>
  );
}
