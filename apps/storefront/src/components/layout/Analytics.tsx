"use client";

/**
 * Google Analytics 4 / Google Tag Manager (lib/google.ts) e Pixel da Meta
 * (lib/meta.ts): nada carrega antes da escolha no aviso de cookies; quando a
 * pessoa muda a escolha, o consentimento de cada um acompanha.
 *
 * Também marca duas conversões de atração que não têm tela própria: cada
 * troca de página (PageView da Meta) e cada clique para o WhatsApp.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { aplicarConsentimentoGoogle, googleConfigurado } from "@/lib/google";
import { aplicarConsentimentoMeta, metaConfigurado, paginaVistaMeta } from "@/lib/meta";
import { EVENTO_CONSENTIMENTO, lerConsentimento, registrar } from "@/lib/rastreio";

export function Analytics() {
  const caminho = usePathname();

  useEffect(() => {
    if (!googleConfigurado() && !metaConfigurado()) return;
    const aplicar = () => {
      const c = lerConsentimento();
      aplicarConsentimentoGoogle(c);
      aplicarConsentimentoMeta(c);
    };
    aplicar();
    window.addEventListener(EVENTO_CONSENTIMENTO, aplicar);
    return () => window.removeEventListener(EVENTO_CONSENTIMENTO, aplicar);
  }, []);

  // a 1ª página já sai no carregamento do Pixel; as seguintes, aqui
  useEffect(() => {
    paginaVistaMeta();
  }, [caminho]);

  // todo link para o WhatsApp (topo, rodapé, atendimento, páginas de entrada)
  useEffect(() => {
    const aoClicar = (e: MouseEvent) => {
      const alvo = e.target instanceof Element ? e.target.closest('a[href*="wa.me/"]') : null;
      if (alvo) registrar("whatsapp_clicado", { pagina: window.location.pathname });
    };
    document.addEventListener("click", aoClicar, { capture: true });
    return () => document.removeEventListener("click", aoClicar, { capture: true });
  }, []);

  return null;
}
