"use client";

import { useState } from "react";
import { Botao, Campo, Cartao, estiloInput } from "@/components/ui";
import { useAviso } from "@/components/toast";
import { put } from "@/lib/api";
import type { Profissional } from "@/lib/tipos";
import { Cabecalho } from "../casca";
import { useProf } from "../contexto";

const MODELO_PADRAO =
  "Olá, {nome}! Passando para lembrar do pagamento de {valor} ({descricao}), com vencimento em {vencimento}. Você pode pagar por Pix neste link: {link}. Obrigado(a)!";

export default function Ajustes() {
  const { prof, atualizar } = useProf();
  const avisar = useAviso();
  const [salvando, setSalvando] = useState(false);
  const [cobraFalta, setCobraFalta] = useState(prof.cobra_falta);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const t = (n: string) => String(f.get(n) ?? "").trim();
    setSalvando(true);
    try {
      const novo = await put<Profissional>("/api/auth/eu", {
        nome: t("nome"),
        profissao: t("profissao"),
        registro: t("registro"),
        chave_pix: t("chave_pix"),
        cidade: t("cidade"),
        antecedencia_cancelamento_horas: Number(t("antecedencia")),
        cobra_falta: cobraFalta,
        prazo_pagamento_dias: Number(t("prazo")),
        lembrete_dias_antes: Number(t("dias_antes")),
        mensagem_lembrete: t("mensagem") === MODELO_PADRAO ? "" : t("mensagem"),
      });
      atualizar(novo);
      avisar("Ajustes salvos");
    } catch (err) {
      avisar(err instanceof Error ? err.message : "Erro", "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <Cabecalho titulo="Ajustes" subtitulo="Suas regras: faltas, prazos e o tom dos lembretes." />
      <form className="grid grid-cols-1 gap-5 lg:grid-cols-2" onSubmit={salvar}>
        <Cartao className="grid content-start gap-4">
          <h2 className="font-display text-2xl">Você</h2>
          <Campo rotulo="Nome">{(i) => <input id={i} name="nome" defaultValue={prof.nome} required minLength={2} className={estiloInput} />}</Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Profissão">{(i) => <input id={i} name="profissao" defaultValue={prof.profissao} className={estiloInput} />}</Campo>
            <Campo rotulo="Registro">{(i) => <input id={i} name="registro" defaultValue={prof.registro} placeholder="CRP 06/123456" className={estiloInput} />}</Campo>
          </div>
          <div className="grid grid-cols-[1.4fr_1fr] gap-3">
            <Campo rotulo="Chave Pix" dica="Vai no código Pix das cobranças.">
              {(i) => <input id={i} name="chave_pix" defaultValue={prof.chave_pix} className={estiloInput} />}
            </Campo>
            <Campo rotulo="Cidade">{(i) => <input id={i} name="cidade" defaultValue={prof.cidade} className={estiloInput} />}</Campo>
          </div>
        </Cartao>

        <Cartao className="grid content-start gap-4">
          <h2 className="font-display text-2xl">Política de faltas</h2>
          <Campo rotulo="Antecedência mínima para desmarcar" dica="Desmarcou com menos tempo que isso? Conta como falta.">
            {(i) => (
              <select id={i} name="antecedencia" defaultValue={prof.antecedencia_cancelamento_horas} className={estiloInput}>
                {[0, 6, 12, 24, 48, 72].map((h) => (
                  <option key={h} value={h}>
                    {h === 0 ? "Sem antecedência mínima" : `${h} horas`}
                  </option>
                ))}
              </select>
            )}
          </Campo>
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-paper px-4 py-3">
            <span>
              <span className="block text-sm font-medium">Cobrar faltas</span>
              <span className="block text-xs text-muted">Você ainda pode abonar uma falta específica.</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={cobraFalta}
              onClick={() => setCobraFalta((v) => !v)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${cobraFalta ? "bg-paid" : "bg-ink/20"}`}
            >
              <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${cobraFalta ? "left-6" : "left-1"}`} />
            </button>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Prazo para pagar" dica="Dias após a sessão.">
              {(i) => <input id={i} name="prazo" type="number" min={0} max={30} defaultValue={prof.prazo_pagamento_dias} className={estiloInput} />}
            </Campo>
            <Campo rotulo="Lembrar antes" dica="Dias antes do vencimento.">
              {(i) => <input id={i} name="dias_antes" type="number" min={0} max={10} defaultValue={prof.lembrete_dias_antes} className={estiloInput} />}
            </Campo>
          </div>
        </Cartao>

        <Cartao className="grid grid-cols-1 gap-4 lg:col-span-2">
          <h2 className="font-display text-2xl">Texto do lembrete</h2>
          <Campo rotulo="Mensagem" dica="Use {nome}, {valor}, {descricao}, {vencimento}, {link} e {profissional}. Cobrança respeitosa: sem ameaça nem exposição (CDC, art. 42).">
            {(i) => <textarea id={i} name="mensagem" rows={4} maxLength={600} defaultValue={prof.mensagem_lembrete || MODELO_PADRAO} className={`${estiloInput} h-auto py-3 leading-relaxed`} />}
          </Campo>
          <Botao carregando={salvando} className="justify-self-start">
            Salvar ajustes
          </Botao>
        </Cartao>
      </form>
    </div>
  );
}
