"use client";

/**
 * Faixa fixa no rodapé da página de marca da Be2Beauty (24/12/2026).
 *
 * A campanha de tráfego levava à /marca/<slug>/ e 96% saíam sem achar o
 * cadastro: o preço aparecia só como "🔒 Cadastre seu CNPJ" sem link. Aqui,
 * enquanto o CNPJ não está aprovado neste navegador, fica fixo embaixo
 * (principalmente no celular) o atalho para o cadastro com a marca e o botão
 * de WhatsApp com a mensagem citando a marca.
 */
import Link from "next/link";
import { copy } from "@/lib/copy";
import { LOJA } from "@/lib/loja";
import { NEGOCIO, linkWhatsapp } from "@/lib/negocio";
import { useB2B } from "@/lib/b2b/contexto";
import { urlCadastro } from "@/components/b2b/PrecoProtegido";

export function FaixaCadastroMarca({ slug, nome }: { slug: string; nome: string }) {
  const { liberado, status } = useB2B();
  if (LOJA.id !== "be2beauty" || liberado || status === "pendente") return null;
  const t = copy.b2b.faixaMarca;
  const whatsapp = NEGOCIO.whatsapp ? linkWhatsapp(NEGOCIO.whatsapp, t.whatsappMensagem(nome)) : null;
  return (
    <>
      {/* espaço para a faixa não cobrir o fim da página */}
      <div aria-hidden="true" className="h-28 sm:h-20" />
      <div
        data-faixa="cadastro-marca"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-linha bg-white/95 px-3 pb-3 pt-2 shadow-[0_-6px_20px_rgba(33,33,33,0.10)] backdrop-blur"
      >
        <div className="container-bn flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href={urlCadastro(slug)}
            className="flex min-h-12 flex-1 items-center justify-center rounded-[40px] bg-roxo px-4 text-center text-[0.9375rem] font-semibold leading-tight text-white hover:bg-roxo-escuro"
          >
            {t.cadastro} →
          </Link>
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center justify-center gap-2 rounded-[40px] bg-[#25D366] px-5 text-[0.9375rem] font-semibold text-[#0b3d1f] hover:brightness-95"
            >
              {t.whatsapp}
            </a>
          )}
        </div>
      </div>
    </>
  );
}
