import Link from "next/link";
import { copy } from "@/lib/copy";
import { marcas, produtosPorMarca } from "@/lib/catalogo/consultas";
import type { Produto } from "@/lib/catalogo/tipos";
import { NEGOCIO, linkWhatsapp } from "@/lib/negocio";
import { CardProduto } from "@/components/produto/CardProduto";

const t = copy.entrada;

type Vantagem = { titulo: string; texto: string };

/** marcas profissionais que aparecem na faixa de marcas (mesma ordem da home) */
const MARCAS_PRO = ["theoric", "d-vence", "k-pro", "senscience", "joico", "widi-care", "jacques-janine", "evoly"];

/** produto que dá vitrine: tem foto e tem estoque */
const vitrinavel = (p: Produto) => (p.imagens?.length ?? 0) > 0 && p.variantes.some((v) => v.estoque > 0);

/**
 * Página de entrada dos anúncios da Be2Beauty — uma por público (salão e
 * lojista). Abre com a promessa (entrega em até 24h, boleto a prazo para CNPJ
 * com crédito aprovado), dois botões (cadastro de CNPJ e WhatsApp), as
 * vantagens e uma vitrine curta. Os cliques no WhatsApp e o cadastro viram
 * conversão (lib/meta.ts, lib/google.ts).
 */
export function PaginaEntrada({
  textos,
  vantagens,
  vitrine,
  linkVitrine,
}: {
  textos: (typeof t)["saloes"] | (typeof t)["lojistas"];
  vantagens: Vantagem[];
  vitrine: Produto[];
  linkVitrine: string;
}) {
  const produtos = vitrine.filter(vitrinavel).slice(0, 8);
  const marcasPro = marcas
    .filter((m) => MARCAS_PRO.includes(m.slug) && produtosPorMarca(m.slug).length > 0)
    .sort((a, b) => MARCAS_PRO.indexOf(a.slug) - MARCAS_PRO.indexOf(b.slug));
  const whatsapp = NEGOCIO.whatsapp ? linkWhatsapp(NEGOCIO.whatsapp, textos.mensagemWhatsapp) : null;

  return (
    <div className="container-bn py-8">
      <section className="max-w-[760px]">
        <h1 className="font-titulo text-[clamp(1.875rem,4.5vw,2.75rem)] font-semibold leading-tight text-tinta">
          {textos.titulo}
        </h1>
        <p className="mt-3 max-w-[62ch] text-[1rem] text-grafite">{textos.texto}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/profissional"
            className="inline-flex h-12 items-center rounded-[40px] bg-roxo px-6 text-[0.9375rem] font-semibold text-white hover:bg-roxo-escuro"
          >
            {textos.ctaCadastro}
          </Link>
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center rounded-[40px] border border-roxo px-6 text-[0.9375rem] font-semibold text-roxo hover:bg-roxo-claro"
            >
              {textos.ctaWhatsapp}
            </a>
          )}
        </div>
      </section>

      <section aria-labelledby="vantagens" className="mt-10">
        <h2 id="vantagens" className="sr-only">
          {t.vantagensTitulo}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {vantagens.map((v) => (
            <li key={v.titulo} className="rounded-[8px] border border-linha bg-white p-4">
              <p className="text-[0.9375rem] font-bold text-tinta">{v.titulo}</p>
              <p className="mt-1 text-[0.875rem] leading-snug text-grafite">{v.texto}</p>
            </li>
          ))}
        </ul>
      </section>

      {produtos.length > 0 && (
        <section aria-labelledby="vitrine" className="mt-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="vitrine" className="font-titulo text-[clamp(1.375rem,3vw,1.875rem)] font-normal text-tinta">
              {textos.vitrineTitulo}
            </h2>
            <Link href={linkVitrine} className="text-[0.875rem] font-medium text-violeta hover:underline">
              {t.verTudo} →
            </Link>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {produtos.map((p) => (
              <li key={p.slug}>
                <CardProduto produto={p} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {marcasPro.length > 0 && (
        <section aria-labelledby="marcas" className="mt-10">
          <h2 id="marcas" className="font-titulo text-[clamp(1.375rem,3vw,1.875rem)] font-normal text-tinta">
            {t.marcasTitulo}
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {marcasPro.map((m) => (
              <li key={m.slug}>
                <Link
                  href={`/marca/${m.slug}`}
                  className="inline-flex h-10 items-center rounded-[40px] border border-linha px-4 text-[0.875rem] font-medium text-tinta hover:border-roxo"
                >
                  {m.nome}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
