# Fechamento

**O financeiro do consultório de quem atende sozinho.** Sessões e faltas, cobrança por Pix com lembretes e o fechamento do mês para o Receita Saúde, num lugar só.

![Página inicial](docs/inicio.jpg)

> Projeto de portfólio com começo de SaaS. Os pagamentos são simulados, mas fazem o mesmo caminho de um provedor real (Pix válido + webhook assinado).

## O problema

Psicólogos, fonoaudiólogos, fisioterapeutas e outros profissionais que atendem como **pessoa física** vivem três dores ao mesmo tempo:

1. **Cobrar é constrangedor.** Sessões custam em geral entre R$ 100 e R$ 250, e o "oi, viu o Pix?" vira retrabalho toda semana ([Super Rádio Tupi](https://www.tupi.fm/?p=2277481)).
2. **Faltas custam dinheiro.** Sem política escrita e aplicada, a sessão desmarcada em cima da hora simplesmente some.
3. **O fim do mês tem obrigação nova.** Desde 2025 (IN RFB 2.240/2024) cada atendimento precisa de recibo no **Receita Saúde**, com CPF e valor, e o Carnê-Leão vence no último dia útil do mês seguinte ([Contabilizei](https://www.contabilizei.com.br/contabilidade-online/receita-saude/)).

Ao mesmo tempo, o **Pix Automático** existe desde junho de 2025, mas só cerca de 14 mil empresas recebiam por ele em agosto de 2026: integrar a API é o que trava o pequeno ([VTEX/Finsiders](https://www.vtex.com/pt-br/noticias/pix-automatico-adyen-pede-ajustes-ao-bc)). Os apps de "cobrar mensalidade de aluno" já são muitos; o que faltava era juntar **sessão → cobrança → fechamento** para a área da saúde.

## O que o app faz

| | |
| --- | --- |
| **Agenda com política de faltas** | Sessões semanais em um clique. Desmarcou com menos de X horas? Vira falta cobrável (ou você abona). |
| **Três jeitos de cobrar** | Por sessão, pacote pago adiantado (cobra o próximo quando sobra 1 sessão) ou mensalidade. |
| **Pix em cada cobrança** | BR Code válido (padrão EMV do Banco Central, com CRC16) e QR Code. A baixa vem por webhook assinado. |
| **Régua de lembretes** | Antes, no dia e 3 dias depois do vencimento, uma vez só, com o texto que você escolher. |
| **Fechamento do mês** | Pagamentos do mês com CPF e valor prontos para copiar no Receita Saúde, prazo do Carnê-Leão, planilha CSV. |
| **Link do paciente** | Sem app e sem senha: próximas sessões, o que está em aberto, o Pix e o histórico. Dá para desmarcar, e a política aparece antes de confirmar. |
| **Demo** | Botão "Ver a demo" cria uma conta com 6 meses de dados fictícios (apagada em 2 dias). |

| Painel | Fechamento | Portal do paciente |
| --- | --- | --- |
| ![Painel](docs/painel.jpg) | ![Fechamento](docs/fechamento.jpg) | ![Portal no celular](docs/portal-celular.jpg) |

## Como é feito

```
navegador ──► Next.js (web/) ──/api/*──► FastAPI (api/) ──► PostgreSQL
                                             ▲
                     provedor de Pix ────────┘  POST /api/webhooks/pix (HMAC)
```

- **API:** Python 3.13, FastAPI, SQLAlchemy 2, Pydantic, Argon2, `cryptography` (Fernet), `segno` (QR Code).
- **Site:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Motion.
- **Banco:** PostgreSQL em produção e no CI; SQLite para rodar no computador sem instalar nada.

### Organização da API

```
api/app/
  regras.py      regras de negócio puras (faltas, pacotes, lembretes, prazos, CPF): sem banco, 100% testáveis
  pix.py         BR Code + CRC16, QR Code, assinatura do webhook e o provedor (interface + simulado)
  servicos.py    junta regras e banco: gerar cobranças, confirmar pagamento, rotina diária
  routers/       rotas HTTP (auth, pacientes, sessões, cobranças, painel/fechamento, portal, demo)
  models.py      tabelas · schemas.py validação de entrada/saída · deps.py login e multi-tenant
```

### Segurança e privacidade

- **Multi-tenant:** toda consulta filtra pelo profissional logado; registro de outra conta responde 404 (testado).
- **Login:** senha com Argon2id; sessão guardada no servidor (o cookie leva só um token aleatório, `HttpOnly` + `SameSite=Lax`); limite de tentativas.
- **CSRF:** ações que mudam dados só são aceitas da origem do próprio site.
- **Dados pessoais (LGPD):** CPF criptografado no banco e mascarado nas listas; nada de prontuário; apagar o paciente apaga o histórico.
- **Webhook:** assinatura HMAC-SHA256 com carimbo de tempo (bloqueia aviso falso e reenvio antigo) e **idempotência**: o mesmo aviso nunca conta duas vezes.
- **Link do paciente:** token aleatório guardado como hash, trocável a qualquer momento, sem `Referer` e fora do Google.
- **Planilha:** proteção contra injeção de fórmula no CSV.

## Rodando no seu computador

Precisa de [uv](https://docs.astral.sh/uv/) e Node.js 24.

```powershell
cd api
uv sync
uv run uvicorn app.main:app --port 8000 --reload
```

Em outro terminal:

```powershell
cd web
npm install
npm run dev
```

Abra http://localhost:3000 e clique em **Ver a demo por dentro**. A documentação interativa da API fica em http://localhost:8000/docs.

## Testes

```powershell
cd api
uv run pytest
```

São 45 testes, entre eles: isolamento entre contas, CPF criptografado, cancelamento em cima da hora virando falta, pacote que cobra o próximo na hora certa, webhook duplicado e com assinatura falsa, lembretes sem repetição, prazo do Carnê-Leão e CRC do Pix. O CI roda os testes da API contra **PostgreSQL** e o lint, a checagem de tipos e o build do site.

## Limites (de propósito)

- **Pagamentos simulados.** O código Pix é válido, mas o dinheiro não vai para lugar nenhum. Para produção entraria um adaptador de intermediador (Asaas, Efí...) implementando a mesma interface de `pix.py`.
- **Receita Saúde não tem API pública:** o app organiza os dados; a emissão é feita pelo profissional no app da Receita.
- **Lembretes ficam numa caixa de saída** com envio pelo WhatsApp em um toque; o envio automático (API oficial do WhatsApp, e-mail) é o próximo passo.
- **Pix Automático exige CNPJ do recebedor;** por isso o MVP usa Pix de cobrança comum, que serve para quem atende no CPF.

## Licença

MIT
