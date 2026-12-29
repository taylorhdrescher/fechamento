"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Icone } from "@/components/icones";
import { Marca } from "@/components/marca";
import { Botao, Esqueleto, Selo } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { ApiError, api, post } from "@/lib/api";
import { brl, dataCurta, dataLonga, hora } from "@/lib/formato";
import type { Portal as TipoPortal, PortalCobranca } from "@/lib/tipos";

export function Portal({ token }: { token: string }) {
  const [dados, setDados] = useState<TipoPortal | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setDados(await api<TipoPortal>(`/api/portal/${encodeURIComponent(token)}`));
    } catch (e) {
      setErro(e instanceof ApiError && e.status === 404 ? "Este link não é válido ou foi desativado. Peça um novo ao seu profissional." : "Não foi possível carregar. Tente de novo.");
    }
  }, [token]);

  useEffect(() => {
    const primeira = setTimeout(carregar, 0);
    // Confere a cada 8s (com a aba visível) se algum pagamento caiu.
    const id = setInterval(() => {
      if (document.visibilityState === "visible") carregar();
    }, 8000);
    return () => {
      clearTimeout(primeira);
      clearInterval(id);
    };
  }, [carregar]);

  return (
    <div className="mx-auto min-h-dvh max-w-lg px-5 pb-16 pt-6">
      <div className="flex items-center justify-between">
        <Marca className="scale-90 origin-left" />
        <span className="text-xs text-muted">área do paciente</span>
      </div>

      {erro ? (
        <p className="mt-16 rounded-3xl bg-card p-6 text-center">{erro}</p>
      ) : !dados ? (
        <div className="mt-10 grid gap-4">
          <Esqueleto className="h-24" />
          <Esqueleto className="h-64" />
        </div>
      ) : (
        <Conteudo dados={dados} token={token} aoMudar={carregar} />
      )}
    </div>
  );
}

function Conteudo({ dados, token, aoMudar }: { dados: TipoPortal; token: string; aoMudar: () => void }) {
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const pagar = dados.em_aberto.find((c) => c.id === escolhida) ?? dados.em_aberto[0] ?? null;
  const setPagar = (c: PortalCobranca) => setEscolhida(c.id);
  return (
    <>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-10">
        <h1 className="font-display text-5xl leading-none">Olá, {dados.paciente}.</h1>
        <p className="mt-2 text-muted">
          Atendimento com {dados.profissional}
          {dados.registro ? ` · ${dados.registro}` : ""}
        </p>
      </motion.div>

      <section className={`mt-8 rounded-[28px] p-6 ${dados.total_em_aberto ? "bg-ink text-paper" : "bg-paid-soft"}`}>
        <p className={`text-sm ${dados.total_em_aberto ? "text-paper/60" : "text-paid"}`}>{dados.total_em_aberto ? "Em aberto" : "Tudo pago"}</p>
        <p className="num mt-1 text-4xl">{brl(dados.total_em_aberto)}</p>
        {dados.em_aberto.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {dados.em_aberto.map((c) => (
              <button
                key={c.id}
                onClick={() => setPagar(c)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${pagar?.id === c.id ? "bg-lime text-ink" : "bg-paper/10 text-paper"}`}
              >
                {c.descricao} · {brl(c.valor_centavos)}
              </button>
            ))}
          </div>
        )}
      </section>

      <AnimatePresence mode="wait">{pagar && <Pagamento key={pagar.id} cobranca={pagar} token={token} />}</AnimatePresence>

      <h2 className="mt-10 font-display text-3xl">Próximas sessões</h2>
      {dados.sessoes.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nenhuma sessão marcada.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {dados.sessoes.map((s) => (
            <SessaoPortal key={s.id} sessao={s} token={token} dados={dados} aoMudar={aoMudar} />
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">
        Política: desmarque com pelo menos {dados.antecedencia_cancelamento_horas}h de antecedência
        {dados.cobra_falta ? "; depois disso, a sessão é cobrada como falta." : "."}
      </p>

      {dados.pagas.length > 0 && (
        <>
          <h2 className="mt-10 font-display text-3xl">Pagamentos</h2>
          <ul className="mt-3 divide-y divide-line rounded-3xl bg-card px-4">
            {dados.pagas.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-3 text-sm">
                <span className="flex-1">{c.descricao}</span>
                <span className="text-xs text-muted">{c.pago_em ? dataCurta(c.pago_em) : ""}</span>
                <span className="num">{brl(c.valor_centavos)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Pagamento({ cobranca: c, token }: { cobranca: PortalCobranca; token: string }) {
  const avisar = useAviso();
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="receipt mt-4 px-6 pb-9 pt-8 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Pagar com Pix</p>
      <p className="mt-2 font-medium">{c.descricao}</p>
      <p className="num text-3xl">{brl(c.valor_centavos)}</p>
      <p className={`text-sm ${c.atrasada ? "font-semibold text-late" : "text-muted"}`}>
        {c.atrasada ? "venceu em " : "vence em "}
        {dataCurta(c.vencimento)}
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG gerado pela API */}
      <img src={`/api/portal/${encodeURIComponent(token)}/cobrancas/${c.id}/qr.svg`} alt="QR Code do Pix" className="mx-auto mt-5 size-52 rounded-xl" />
      <Botao
        className="mt-5 w-full"
        onClick={async () => {
          await navigator.clipboard.writeText(c.pix_copia_e_cola);
          avisar("Código copiado. Cole no app do seu banco.");
        }}
      >
        <Icone nome="copiar" className="size-4" /> Copiar Pix copia e cola
      </Botao>
      <p className="mt-3 text-xs text-muted">Depois de pagar, esta página atualiza sozinha quando o banco confirmar.</p>
    </motion.section>
  );
}

function SessaoPortal({
  sessao: s,
  token,
  dados,
  aoMudar,
}: {
  sessao: TipoPortal["sessoes"][number];
  token: string;
  dados: TipoPortal;
  aoMudar: () => void;
}) {
  const avisar = useAviso();
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function desmarcar() {
    setOcupado(true);
    try {
      const r = await post<{ status: string }>(`/api/portal/${encodeURIComponent(token)}/sessoes/${s.id}/cancelar`);
      avisar(r.status === "falta" ? "Sessão desmarcada (conta como falta)" : "Sessão desmarcada");
      aoMudar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Erro", "erro");
    } finally {
      setOcupado(false);
      setConfirmando(false);
    }
  }

  return (
    <li className="rounded-3xl border border-line bg-card p-4">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <p className="font-medium">{dataLonga(s.inicio)}</p>
          <p className="num text-sm text-muted">
            {hora(s.inicio)} · {s.duracao_min} min
          </p>
        </div>
        {!confirmando && (
          <button className="text-sm font-medium text-muted hover:text-late" onClick={() => setConfirmando(true)}>
            Desmarcar
          </button>
        )}
        {confirmando && <Selo status="agendada" />}
      </div>
      <AnimatePresence>
        {confirmando && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <p className={`mt-3 rounded-2xl px-3 py-2 text-sm ${s.cancelar_vira_falta ? "bg-late-soft text-late" : "bg-paper text-ink-2"}`}>
              {s.cancelar_vira_falta
                ? `Faltam menos de ${dados.antecedencia_cancelamento_horas}h: pela política combinada, a sessão será cobrada como falta.`
                : "Tudo certo: com essa antecedência, não há cobrança."}
            </p>
            <div className="mt-3 flex gap-2">
              <Botao tamanho="sm" variante={s.cancelar_vira_falta ? "perigo" : "primario"} carregando={ocupado} onClick={desmarcar}>
                Confirmar
              </Botao>
              <Botao tamanho="sm" variante="fantasma" onClick={() => setConfirmando(false)}>
                Manter sessão
              </Botao>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
