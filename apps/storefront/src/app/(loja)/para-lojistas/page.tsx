import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { copy } from "@/lib/copy";
import { LOJA } from "@/lib/loja";
import { maisVendidos, produtos } from "@/lib/catalogo/consultas";
import { PaginaEntrada } from "@/components/b2b/PaginaEntrada";

const t = copy.entrada;

export const metadata: Metadata = {
  title: t.lojistas.metaTitulo,
  description: t.lojistas.texto,
};

/** Página de entrada dos anúncios para farmácia, perfumaria e loja (só na Be2Beauty). */
export default function ParaLojistas() {
  if (LOJA.id !== "be2beauty") notFound();
  const vendidos = maisVendidos();
  return (
    <PaginaEntrada
      textos={t.lojistas}
      vantagens={[t.vantagem.boleto, t.vantagem.entrega, t.vantagem.nota, t.vantagem.mix]}
      vitrine={vendidos.length >= 4 ? vendidos : produtos}
      linkVitrine="/busca?q=mais+vendidos"
    />
  );
}
