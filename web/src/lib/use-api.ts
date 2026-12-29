"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "./api";

type Estado<T> = { caminho: string | null; dados: T | null; erro: string | null };

/**
 * Busca dados da API e guarda em estado. `recarregar()` busca de novo
 * (depois de salvar algo). Se a sessão expirou, manda para o login.
 *
 * Guardamos junto o caminho de onde os dados vieram: se o caminho mudar
 * (ex.: outra semana na agenda), os dados antigos deixam de valer e a tela
 * mostra "carregando" até a nova resposta chegar.
 */
export function useApi<T>(caminho: string | null) {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado<T>>({ caminho: null, dados: null, erro: null });

  const recarregar = useCallback(async () => {
    if (!caminho) return;
    try {
      const dados = await api<T>(caminho);
      setEstado({ caminho, dados, erro: null });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        router.replace("/entrar");
        return;
      }
      setEstado((s) => ({ ...s, caminho, erro: e instanceof Error ? e.message : "Erro ao carregar." }));
    }
  }, [caminho, router]);

  useEffect(() => {
    // A atualização de estado acontece depois da resposta (assíncrona).
    void recarregar();
  }, [recarregar]);

  const atual = estado.caminho === caminho;
  const setDados = useCallback((dados: T) => setEstado({ caminho, dados, erro: null }), [caminho]);

  return {
    dados: atual ? estado.dados : null,
    erro: atual ? estado.erro : null,
    carregando: !atual,
    recarregar,
    setDados,
  };
}
