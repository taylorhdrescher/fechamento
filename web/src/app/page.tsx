import Link from "next/link";
import { ComoFunciona } from "@/components/como-funciona";
import { Icone, type NomeIcone } from "@/components/icones";
import { Marca } from "@/components/marca";
import { ReciboAnimado } from "@/components/recibo-animado";
import { Reveal } from "@/components/reveal";

const DORES = ["“oi, viu o Pix?”", "quem me deve?", "faltou sem avisar", "recibo do Receita Saúde", "Carnê-Leão", "pacote acabou e ninguém viu", "planilha no domingo à noite"];

const NUMEROS = [
  {
    valor: "14 mil",
    texto: "empresas recebiam por Pix Automático em ago/2026, num país com quase 18 milhões de MEIs. O recurso existe; integrar a API é que trava o pequeno.",
    fonte: "BC via VTEX/Finsiders",
    href: "https://www.vtex.com/pt-br/noticias/pix-automatico-adyen-pede-ajustes-ao-bc",
  },
  {
    valor: "1 em 4",
    texto: "pequenos negócios está inadimplente, segundo o Sebrae. Quem trabalha sozinho sente primeiro quando o paciente atrasa.",
    fonte: "Sebrae via Fenacon",
    href: "https://fenacon.org.br/noticias/um-a-cada-quatro-pequenos-negocios-esta-inadimplente/",
  },
  {
    valor: "2025",
    texto: "é o ano em que o Receita Saúde virou obrigatório para psicólogos, fonos, fisios e TOs que atendem como pessoa física, com multa para quem não emite.",
    fonte: "IN RFB 2.240/2024",
    href: "https://www.contabilizei.com.br/contabilidade-online/receita-saude/",
  },
  {
    valor: "R$ 100–250",
    texto: "é o valor típico de uma sessão. Cobrar é constrangedor e gera retrabalho, relatam psicólogos autônomos.",
    fonte: "Super Rádio Tupi",
    href: "https://www.tupi.fm/?p=2277481",
  },
];

const RECURSOS: { icone: NomeIcone; titulo: string; texto: string }[] = [
  { icone: "agenda", titulo: "Agenda com política de faltas", texto: "Sessões semanais em um clique. Desmarcou com menos de 24h? Vira falta cobrável, ou você abona." },
  { icone: "pix", titulo: "Pix em cada cobrança", texto: "BR Code válido, QR Code e confirmação por webhook assinado. Nada de conferir extrato." },
  { icone: "mensagens", titulo: "Régua de lembretes", texto: "Antes, no dia e depois do vencimento. Uma vez só, com o seu tom, prontos para o WhatsApp." },
  { icone: "fechamento", titulo: "Fechamento do mês", texto: "Recibos pendentes do Receita Saúde com CPF e valor para copiar, planilha e prazo do Carnê-Leão." },
  { icone: "link", titulo: "Link do paciente", texto: "Sem app e sem senha: próximas sessões, o que está em aberto, o Pix e o histórico de pagamentos." },
  { icone: "olho", titulo: "Privacidade de verdade", texto: "CPF criptografado, cada profissional isolado, nada de prontuário. Apagar paciente apaga tudo." },
];

export default function Inicio() {
  return (
    <div className="overflow-x-clip">
      <header className="sticky top-0 z-40 border-b border-transparent bg-paper/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Marca />
          <nav className="flex items-center gap-1 text-sm">
            <a href="#como" className="hidden rounded-full px-3 py-2 text-ink-2 hover:bg-ink/5 sm:block">
              Como funciona
            </a>
            <a href="#numeros" className="hidden rounded-full px-3 py-2 text-ink-2 hover:bg-ink/5 sm:block">
              Pesquisa
            </a>
            <Link href="/entrar" className="rounded-full px-3 py-2 font-medium hover:bg-ink/5">
              Entrar
            </Link>
            <Link href="/entrar?criar=1" className="rounded-full bg-ink px-4 py-2 font-medium text-paper hover:bg-ink-2">
              Começar
            </Link>
          </nav>
        </div>
      </header>

      <section className="grid-paper relative">
        <div className="mx-auto grid max-w-6xl gap-14 px-5 pb-20 pt-14 md:grid-cols-[1.15fr_1fr] md:items-center md:pt-20">
          <div>
            <Reveal>
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-xs font-medium text-ink-2">
                <span className="size-1.5 rounded-full bg-paid" /> Para psicólogos e terapeutas autônomos
              </p>
            </Reveal>
            <Reveal delay={0.05}>
              <h1 className="mt-6 font-display text-[64px] leading-[0.9] tracking-tight md:text-[92px]">
                O fim do mês <em className="relative whitespace-nowrap">fecha sozinho.</em>
              </h1>
            </Reveal>
            <Reveal delay={0.12}>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-2">
                Você atende. O Fechamento registra as sessões e as faltas, cobra por Pix com lembretes educados e entrega o mês pronto para o Receita Saúde.
              </p>
            </Reveal>
            <Reveal delay={0.18}>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/entrar?demo=1" className="inline-flex h-12 items-center gap-2 rounded-full bg-lime px-6 font-semibold text-ink transition hover:brightness-95">
                  <Icone nome="raio" className="size-4" /> Ver a demo por dentro
                </Link>
                <Link href="/entrar?criar=1" className="inline-flex h-12 items-center gap-2 rounded-full border border-line bg-card px-6 font-medium transition hover:border-ink/30">
                  Criar conta grátis <Icone nome="seta" className="size-4" />
                </Link>
              </div>
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <ReciboAnimado />
          </Reveal>
        </div>
      </section>

      <div className="border-y border-line bg-ink py-4 text-paper">
        <div className="marquee flex w-max gap-10 whitespace-nowrap font-display text-2xl italic">
          {[...DORES, ...DORES].map((d, i) => (
            <span key={i} className="flex items-center gap-10">
              {d} <span className="text-lime not-italic">✦</span>
            </span>
          ))}
        </div>
      </div>

      <section id="numeros" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <Reveal>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-muted">A pesquisa por trás</p>
          <h2 className="mt-3 max-w-3xl font-display text-5xl leading-[1] md:text-6xl">
            O dinheiro já chega por Pix. <em>O trabalho de cobrar, não.</em>
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {NUMEROS.map((n, i) => (
            <Reveal key={n.valor} delay={i * 0.06}>
              <article className="flex h-full flex-col rounded-[28px] border border-line bg-card p-6">
                <p className="font-display text-6xl">{n.valor}</p>
                <p className="mt-3 flex-1 text-[15px] leading-relaxed text-ink-2">{n.texto}</p>
                <a href={n.href} target="_blank" rel="noopener noreferrer" className="mt-4 text-xs font-medium text-muted underline-offset-2 hover:text-ink hover:underline">
                  Fonte: {n.fonte} ↗
                </a>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="como" className="scroll-mt-20 bg-card py-24">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-muted">Como funciona</p>
            <h2 className="mt-3 font-display text-5xl md:text-6xl">Três momentos, zero planilha.</h2>
          </Reveal>
          <div className="mt-12">
            <ComoFunciona />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-24">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {RECURSOS.map((r, i) => (
            <Reveal key={r.titulo} delay={(i % 3) * 0.06}>
              <article className="group h-full rounded-[28px] border border-line bg-card p-6 transition hover:-translate-y-1 hover:shadow-lg">
                <span className="inline-grid size-11 place-items-center rounded-2xl bg-paper-2 transition group-hover:bg-lime">
                  <Icone nome={r.icone} />
                </span>
                <h3 className="mt-5 font-display text-2xl">{r.titulo}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{r.texto}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="px-5 pb-24">
        <Reveal>
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[40px] bg-ink px-8 py-16 text-center text-paper md:py-24">
            <div className="absolute -left-20 -top-20 size-80 rounded-full bg-lime/20 blur-3xl" />
            <div className="absolute -bottom-24 -right-10 size-80 rounded-full bg-paid/40 blur-3xl" />
            <h2 className="relative font-display text-5xl leading-[1] md:text-7xl">
              Atenda. <em className="text-lime">O resto fecha.</em>
            </h2>
            <p className="relative mx-auto mt-5 max-w-md text-paper/70">Entre na demonstração com pacientes e pagamentos de exemplo. Sem cadastro.</p>
            <Link href="/entrar?demo=1" className="relative mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-lime px-7 font-semibold text-ink hover:brightness-95">
              Abrir a demo <Icone nome="seta" className="size-4" />
            </Link>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-line px-5 py-10 text-sm text-muted">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-3 sm:flex-row">
          <Marca className="opacity-80" />
          <p>Projeto de portfólio. Pagamentos simulados; o recibo do Receita Saúde é emitido pelo profissional no app da Receita.</p>
        </div>
      </footer>
    </div>
  );
}
