import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { copy } from "@/lib/copy";
import { LOJA } from "@/lib/loja";
import { obterDestaque } from "@/lib/catalogo/destaques";
import { PaginaEntrada } from "@/components/b2b/PaginaEntrada";

const t = copy.entrada;

export const metadata: Metadata = {
  title: t.saloes.metaTitulo,
  description: t.saloes.texto,
};

/** Página de entrada dos anúncios para salão e studio (só na Be2Beauty). */
export default function ParaSaloes() {
  if (LOJA.id !== "be2beauty") notFound();
  const litro = obterDestaque("linhas-de-litro");
  return (
    <PaginaEntrada
      textos={t.saloes}
      vantagens={[t.vantagem.entrega, t.vantagem.boleto, t.vantagem.nota, t.vantagem.minimo]}
      vitrine={litro?.produtos ?? []}
      linkVitrine="/destaques/linhas-de-litro"
    />
  );
}
