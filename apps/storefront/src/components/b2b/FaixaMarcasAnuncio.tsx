/**
 * Faixa do topo da landing /profissional (anúncios Meta B2B, 02/12/2026):
 * produtos REAIS do catálogo publicado das marcas do anúncio, com o preço de
 * distribuidor (preço do Hub ×1,0, o mesmo do feed da Meta). Nada de preço
 * inventado: só entra produto com foto, preço e estoque no catálogo do site.
 * Marca sem produto em estoque aparece só no atalho de marcas, sem preço.
 */
import Link from "next/link";
import { obterMarca, produtosPorMarca } from "@/lib/catalogo/consultas";
import type { Produto } from "@/lib/catalogo/tipos";
import { formatarPreco } from "@/lib/preco";
import { copy } from "@/lib/copy";
import { ImagemProduto } from "@/components/produto/ImagemProduto";

const t = copy.b2b.landing;

/** marcas em destaque nos anúncios B2B (Mauricio, 29/11) */
export const MARCAS_ANUNCIO = ["noue", "theoric", "sallve", "oceane", "hidratei"];
const POR_MARCA = 3;

const vendavel = (p: Produto) =>
  (p.imagens?.length ?? 0) > 0 && p.variantes.some((v) => v.estoque > 0 && v.precoPor > 0);

/** preço de distribuidor da variante em estoque mais barata */
const precoDistribuidor = (p: Produto) =>
  Math.min(...p.variantes.filter((v) => v.estoque > 0 && v.precoPor > 0).map((v) => v.precoPor));

function escolher(): Produto[] {
  const filas = MARCAS_ANUNCIO.map((slug) => {
    const vistos = new Set<string>();
    return produtosPorMarca(slug)
      .filter(vendavel)
      .sort((a, b) => Number(!!b.maisVendido) - Number(!!a.maisVendido))
      .filter((p) => {
        // a Océane tem o mesmo produto repetido por cor: um só por nome (antes do " - ")
        const chave = p.titulo.toLowerCase().split(" - ")[0].trim();
        if (vistos.has(chave)) return false;
        vistos.add(chave);
        return true;
      })
      .slice(0, POR_MARCA);
  });
  // intercala as marcas: 1º de cada, depois o 2º de cada...
  const lista: Produto[] = [];
  for (let i = 0; i < POR_MARCA; i++) for (const fila of filas) if (fila[i]) lista.push(fila[i]);
  return lista;
}

export function FaixaMarcasAnuncio() {
  const produtos = escolher();
  const marcas = MARCAS_ANUNCIO.map((slug) => obterMarca(slug)).filter((m) => m !== undefined);

  return (
    <section aria-labelledby="faixa-anuncio-titulo" className="mt-4">
      <h2 id="faixa-anuncio-titulo" className="sr-only">
        {t.faixaTitulo}
      </h2>
      <ul className="flex flex-wrap gap-1.5" aria-label={t.marcas}>
        {marcas.map((m) => (
          <li key={m.slug}>
            <Link
              href={`/marca/${m.slug}`}
              className="inline-block rounded-full border border-linha bg-white px-3 py-1 text-[0.75rem] font-semibold uppercase tracking-wide text-tinta hover:border-roxo"
            >
              {m.nome}
            </Link>
          </li>
        ))}
      </ul>
      {produtos.length > 0 && (
        <div className="-mx-4 mt-3 sm:mx-0">
        <ul className="flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:scroll-px-0 sm:px-0">
          {produtos.map((p, i) => (
            <li key={p.slug} className="w-[132px] shrink-0 snap-start sm:w-[150px]">
              <Link href={`/produto/${p.slug}`} className="block rounded-[8px] border border-linha bg-white p-2 hover:border-roxo">
                <ImagemProduto produto={p} alt={p.titulo} prioridade={i < 2} />
                <span className="mt-1.5 block text-[0.6875rem] font-bold uppercase leading-tight text-tinta">
                  {obterMarca(p.marca)?.nome ?? p.marca}
                </span>
                <span className="mt-0.5 line-clamp-2 block min-h-[2.2em] text-[0.75rem] leading-snug text-grafite">
                  {p.titulo}
                </span>
                <span className="mt-1 block text-[0.625rem] font-medium uppercase tracking-wide text-cinza">
                  {t.precoDistribuidor}
                </span>
                <span className="num block text-[0.9375rem] font-bold text-roxo">
                  {formatarPreco(precoDistribuidor(p))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        </div>
      )}
    </section>
  );
}
