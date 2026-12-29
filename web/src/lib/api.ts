/**
 * Chamadas à API feitas pelo navegador. Sempre para o próprio site
 * (/api/...): o Next.js repassa para a API Python.
 *
 * Proteção CSRF: o cookie de login é SameSite=Lax e a API só aceita
 * mudanças vindas da origem do nosso site (cabeçalho Origin).
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function mensagemDeErro(corpo: unknown): string | null {
  if (!corpo || typeof corpo !== "object" || !("detail" in corpo)) return null;
  const detail = (corpo as { detail: unknown }).detail;
  if (typeof detail === "string") return detail;
  // Erro de validação do FastAPI: lista de { loc, msg }.
  if (Array.isArray(detail) && detail[0]?.msg) {
    const campo = detail[0].loc?.at(-1);
    const msg = String(detail[0].msg).replace(/^Value error, /, "");
    return campo && typeof campo === "string" ? `${NOMES_CAMPOS[campo] ?? campo}: ${msg}` : msg;
  }
  return null;
}

const NOMES_CAMPOS: Record<string, string> = {
  nome: "Nome",
  email: "E-mail",
  senha: "Senha",
  cpf: "CPF",
  telefone: "Telefone",
  valor_centavos: "Valor",
  descricao: "Descrição",
};

export async function api<T>(caminho: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...resto } = init;
  const headers = new Headers(resto.headers);
  headers.set("Accept", "application/json");
  if (json !== undefined) headers.set("Content-Type", "application/json");

  let resposta: Response;
  try {
    resposta = await fetch(caminho, {
      ...resto,
      headers,
      body: json !== undefined ? JSON.stringify(json) : resto.body,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, "Sem conexão. Confira sua internet.");
  }

  if (!resposta.ok) {
    let msg = resposta.status === 401 ? "Faça login para continuar." : "Algo deu errado. Tente de novo.";
    if (resposta.status >= 500) msg = "O servidor está fora do ar. Tente em instantes.";
    try {
      msg = mensagemDeErro(await resposta.json()) ?? msg;
    } catch {
      // resposta sem JSON
    }
    throw new ApiError(resposta.status, msg);
  }
  if (resposta.status === 204) return undefined as T;
  return (await resposta.json()) as T;
}

export const post = <T>(caminho: string, json: unknown = {}) => api<T>(caminho, { method: "POST", json });
export const put = <T>(caminho: string, json: unknown) => api<T>(caminho, { method: "PUT", json });
export const del = (caminho: string) => api<void>(caminho, { method: "DELETE" });
