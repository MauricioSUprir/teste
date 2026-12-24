import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { marcas } from "@/lib/catalogo/consultas";
import { LinkWhatsappLanding, TituloLanding, TituloPadrao } from "@/components/b2b/LandingMarca";
import { copy } from "@/lib/copy";
import { LOJA } from "@/lib/loja";
import { NEGOCIO, linkWhatsapp } from "@/lib/negocio";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { CadastroProfissional } from "@/components/b2b/CadastroProfissional";
import { FaixaMarcasAnuncio } from "@/components/b2b/FaixaMarcasAnuncio";

export const metadata: Metadata = {
  title: copy.b2b.paginaTitulo,
  description: copy.b2b.paginaTexto,
};

const t = copy.b2b.landing;

/**
 * Cadastro profissional (CNPJ). Na Be2Beauty é a landing dos anúncios Meta B2B
 * (utm b2b_cnpj-*), montada para celular primeiro (02/12/2026): título do
 * anúncio → produtos reais com preço de distribuidor → os 3 argumentos →
 * cadastro curto (CNPJ + WhatsApp) → botão de WhatsApp.
 */
export default function PaginaProfissional() {
  if (LOJA.id !== "be2beauty") return <PaginaPadrao />;
  const whatsapp = NEGOCIO.whatsapp ? linkWhatsapp(NEGOCIO.whatsapp, t.whatsappMensagem) : null;
  // slug → nome, para o título com a marca (?marca=noue → "Preços de distribuidor Nouê")
  const nomes = Object.fromEntries(marcas.map((m) => [m.slug, m.nome]));
  return (
    <div className="container-bn max-w-[720px] py-4 sm:py-6">
      <Suspense fallback={<TituloPadrao />}>
        <TituloLanding nomes={nomes} />
      </Suspense>

      {/* 24/12/2026: formulário curto logo no topo (antes vinha depois da faixa de produtos) */}
      <div className="mt-3">
        <CadastroProfissional />
      </div>
      <p className="mt-2 text-[0.8125rem] text-grafite">{t.cadastroTexto}</p>

      <FaixaMarcasAnuncio />

      <ul className="mt-4 grid gap-2 sm:grid-cols-3">
        {t.argumentos.map((a) => (
          <li
            key={a}
            className="flex items-center gap-2 rounded-[8px] bg-superficie px-3 py-2.5 text-[0.9375rem] font-semibold text-tinta"
          >
            <span aria-hidden="true" className="text-sucesso">✓</span>
            {a}
          </li>
        ))}
      </ul>

      {whatsapp && (
        <div className="mt-5 flex flex-col items-start gap-2 rounded-[8px] border border-linha p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[0.9375rem] font-medium text-tinta">
            {t.whatsapp}
            {NEGOCIO.whatsappVisivel && <span className="num block text-[0.8125rem] font-normal text-grafite">{NEGOCIO.whatsappVisivel}</span>}
          </p>
          <Suspense fallback={null}>
            <LinkWhatsappLanding
              nomes={nomes}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[40px] bg-[#25D366] px-6 text-[1rem] font-semibold text-[#0b3d1f] hover:brightness-95 sm:w-auto"
            >
              {t.whatsappBotao}
            </LinkWhatsappLanding>
          </Suspense>
        </div>
      )}

      <p className="mt-6 text-[0.875rem] text-grafite">
        Quer divulgar e ganhar comissão por venda?{" "}
        <Link href="/afiliado" className="font-semibold text-roxo underline">
          Conheça o programa de afiliados
        </Link>
        .
      </p>
    </div>
  );
}

/** demais lojas B2B (Bradeco): a página de cadastro de sempre */
function PaginaPadrao() {
  return (
    <div className="container-bn max-w-[720px] py-6">
      <Breadcrumb itens={[{ rotulo: copy.b2b.paginaTitulo }]} />
      <h1 className="font-titulo mt-2 text-[clamp(1.625rem,3.5vw,2.25rem)] font-semibold">
        {copy.b2b.paginaTitulo}
      </h1>
      <p className="mt-1 max-w-[70ch] text-[0.9375rem] text-grafite">{copy.b2b.paginaTexto}</p>
      <div className="mt-6">
        <CadastroProfissional />
      </div>
      <p className="mt-6 text-[0.9375rem] text-grafite">
        Quer divulgar e ganhar comissão por venda?{" "}
        <Link href="/afiliado" className="font-semibold text-roxo underline">
          Conheça o programa de afiliados
        </Link>
        .
      </p>
    </div>
  );
}
