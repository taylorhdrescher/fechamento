import { NextResponse, type NextRequest } from "next/server";

/**
 * Porteiro da área logada: sem o cookie de sessão, vai direto para o login.
 * É só uma checagem rápida; quem decide de verdade é a API, que responde
 * 401 para qualquer pedido sem sessão válida.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("fch_sessao")) {
    return NextResponse.redirect(new URL("/entrar", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app", "/app/:path*"] };
