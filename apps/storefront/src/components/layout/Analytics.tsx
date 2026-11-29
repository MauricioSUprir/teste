"use client";

/**
 * Google Analytics 4 / Google Tag Manager (lib/google.ts) e Pixel da Meta
 * (lib/meta.ts): nada carrega antes da escolha no aviso de cookies; quando a
 * pessoa muda a escolha, o consentimento acompanha.
 */
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { aplicarConsentimentoGoogle, googleConfigurado } from "@/lib/google";
import { aplicarConsentimentoMeta, metaConfigurado, paginaVistaMeta } from "@/lib/meta";
import { EVENTO_CONSENTIMENTO, lerConsentimento } from "@/lib/rastreio";
import { contar } from "@/lib/contador";

export function Analytics() {
  const caminho = usePathname();
  const primeiraPagina = useRef(true);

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

  // contador anônimo do hub: toda página, inclusive a primeira (independe de cookies)
  useEffect(() => {
    contar("pagina");
  }, [caminho]);

  // a 1ª página já sai quando o pixel carrega; as trocas seguintes contam aqui
  useEffect(() => {
    if (primeiraPagina.current) {
      primeiraPagina.current = false;
      return;
    }
    paginaVistaMeta();
  }, [caminho]);

  return null;
}
