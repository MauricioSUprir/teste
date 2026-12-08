/** Página do kit: os produtos que vêm dentro, com link para cada um e quanto se economiza. */
import Link from "next/link";
import { copy } from "@/lib/copy";
import { obterProduto } from "@/lib/catalogo/consultas";
import type { Produto } from "@/lib/catalogo/tipos";
import { formatarPreco } from "@/lib/preco";
import { ImagemProduto } from "./ImagemProduto";

export function ItensDoKit({ produto }: { produto: Produto }) {
  if (!produto.kit) return null;
  const v = produto.variantes[0];
  const economia = v?.precoDe ? v.precoDe - v.precoPor : 0;
  return (
    <section aria-labelledby="itens-kit-titulo" className="mb-8 rounded-[8px] border border-linha p-5">
      <h2 id="itens-kit-titulo" className="font-titulo text-[1.375rem] font-semibold">
        {copy.kits.itensTitulo}
      </h2>
      <ul className="mt-4 divide-y divide-linha">
        {produto.kit.itens.map((c) => {
          const componente = obterProduto(c.slug);
          return (
            <li key={c.sku} className="flex items-center gap-4 py-3">
              {componente && (
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[6px] bg-superficie">
                  <ImagemProduto produto={componente} alt={c.titulo} className="h-full w-full object-contain" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/produto/${c.slug}`} className="font-medium text-tinta hover:underline">
                  <span className="num">{c.quantidade} ×</span> {c.titulo}
                </Link>
                <p className="num text-[0.875rem] text-grafite">{formatarPreco(c.precoCentavos)}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {economia > 0 && (
        <p className="mt-3 font-semibold text-sucesso">{copy.kits.economia(formatarPreco(economia))}</p>
      )}
    </section>
  );
}
