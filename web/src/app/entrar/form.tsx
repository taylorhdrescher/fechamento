"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icone } from "@/components/icones";
import { Marca } from "@/components/marca";
import { Botao, Campo, estiloInput } from "@/components/ui";
import { post } from "@/lib/api";

export function FormEntrar() {
  const router = useRouter();
  const parametros = useSearchParams();
  const [modo, setModo] = useState<"entrar" | "criar">(parametros.get("criar") ? "criar" : "entrar");
  const demoIniciada = useRef(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState<"form" | "demo" | null>(null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setErro(null);
    setCarregando("form");
    try {
      await post(modo === "entrar" ? "/api/auth/entrar" : "/api/auth/cadastro", f);
      router.replace("/app");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro");
      setCarregando(null);
    }
  }

  async function demo() {
    setErro(null);
    setCarregando("demo");
    try {
      await post("/api/demo");
      router.replace("/app");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro");
      setCarregando(null);
    }
  }

  // Link "Ver a demo" da página inicial: já entra direto.
  useEffect(() => {
    if (parametros.get("demo") && !demoIniciada.current) {
      demoIniciada.current = true;
      demo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 md:px-12">
        <Link href="/">
          <Marca />
        </Link>
        <div className="mx-auto my-auto w-full max-w-sm py-12">
          <h1 className="font-display text-5xl leading-none">{modo === "entrar" ? "Bem-vindo de volta." : "Crie sua conta."}</h1>
          <p className="mt-3 text-muted">{modo === "entrar" ? "Entre para ver suas sessões e cobranças." : "Leva um minuto. Sem cartão de crédito."}</p>

          <form className="mt-8 grid gap-4" onSubmit={enviar}>
            <AnimatePresence initial={false}>
              {modo === "criar" && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="grid grid-cols-1 gap-4 overflow-hidden">
                  <Campo rotulo="Seu nome">{(id) => <input id={id} name="nome" required minLength={2} autoComplete="name" className={estiloInput} />}</Campo>
                  <Campo rotulo="Profissão">
                    {(id) => (
                      <select id={id} name="profissao" className={estiloInput}>
                        {["Psicólogo(a)", "Fonoaudiólogo(a)", "Fisioterapeuta", "Terapeuta ocupacional", "Nutricionista", "Outra"].map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    )}
                  </Campo>
                </motion.div>
              )}
            </AnimatePresence>
            <Campo rotulo="E-mail">{(id) => <input id={id} name="email" type="email" required autoComplete="email" className={estiloInput} />}</Campo>
            <Campo rotulo="Senha" dica={modo === "criar" ? "Mínimo de 8 caracteres." : undefined}>
              {(id) => <input id={id} name="senha" type="password" required minLength={modo === "criar" ? 8 : 1} autoComplete={modo === "criar" ? "new-password" : "current-password"} className={estiloInput} />}
            </Campo>
            {erro && (
              <p role="alert" className="rounded-xl bg-late-soft px-3 py-2 text-sm text-late">
                {erro}
              </p>
            )}
            <Botao carregando={carregando === "form"} disabled={!!carregando}>
              {modo === "entrar" ? "Entrar" : "Criar conta"}
            </Botao>
          </form>

          <p className="mt-5 text-center text-sm text-muted">
            {modo === "entrar" ? "Ainda não tem conta? " : "Já tem conta? "}
            <button className="font-semibold text-ink underline" onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}>
              {modo === "entrar" ? "Criar agora" : "Entrar"}
            </button>
          </p>

          <div className="my-6 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" /> ou <span className="h-px flex-1 bg-line" />
          </div>
          <Botao variante="limao" className="w-full" carregando={carregando === "demo"} disabled={!!carregando} onClick={demo}>
            <Icone nome="raio" className="size-4" /> Experimentar com dados de exemplo
          </Botao>
        </div>
      </div>

      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="grid-paper absolute inset-0 opacity-20 invert" />
        <div className="absolute -left-20 top-1/3 size-96 rounded-full bg-lime/25 blur-3xl" />
        <div className="relative flex h-full flex-col justify-end p-14 text-paper">
          <p className="font-display text-5xl leading-[1.05]">
            “Parei de mandar
            <br />
            <em className="text-lime">‘oi, viu o Pix?’</em>
            <br />
            toda semana.”
          </p>
          <p className="mt-6 max-w-md text-paper/60">Sessões, faltas, cobrança e o fechamento do mês para o Receita Saúde, sem planilha.</p>
        </div>
      </div>
    </div>
  );
}
