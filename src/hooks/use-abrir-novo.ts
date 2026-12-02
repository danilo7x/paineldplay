import { useEffect } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";

/**
 * Abre o formulário de criação da tela quando a URL chega com `?novo=1`
 * (botão + do celular e atalhos do ícone do app) e limpa o parâmetro,
 * para não reabrir ao voltar ou recarregar.
 */
export function useAbrirNovo(abrir: () => void) {
  const { novo } = useSearch({ strict: false }) as { novo?: unknown };
  const navigate = useNavigate();
  useEffect(() => {
    if (!novo) return;
    abrir();
    navigate({
      to: ".",
      search: ((s: Record<string, unknown>) => ({ ...s, novo: undefined })) as never,
      replace: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [novo]);
}
