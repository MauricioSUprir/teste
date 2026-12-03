"use client";

/**
 * Faixa fixa no topo das páginas de marca da Be2Beauty (/marca/<slug>/) —
 * destino dos anúncios de Reels das marcas (02/12/2026). Reforça que a loja é
 * só para CNPJ e leva ao cadastro (/profissional). Vai DENTRO do <header>
 * sticky, então fica fixa junto com ele. Some quando o CNPJ do navegador já
 * está aprovado (preço liberado).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LOJA_ID } from "@/lib/loja";
import { copy } from "@/lib/copy";
import { useB2B } from "@/lib/b2b/contexto";

export function FaixaCnpjMarca() {
  const caminho = usePathname() || "";
  const { liberado } = useB2B();
  if (LOJA_ID !== "be2beauty" || liberado || !caminho.startsWith("/marca/")) return null;
  return (
    <Link
      href="/profissional"
      className="block bg-roxo px-4 py-2 text-center text-[0.8125rem] font-medium leading-snug text-white hover:bg-roxo-escuro sm:text-[0.875rem]"
    >
      <strong className="font-semibold">{copy.faixaCnpjMarca.destaque}</strong>
      <span aria-hidden="true"> · </span>
      <span className="underline underline-offset-2">{copy.faixaCnpjMarca.convite}</span>
    </Link>
  );
}
