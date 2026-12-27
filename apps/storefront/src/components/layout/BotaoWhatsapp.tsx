import { LOJA } from "@/lib/loja";
import { NEGOCIO, linkWhatsapp } from "@/lib/negocio";

/**
 * Botão flutuante de WhatsApp (Mauricio 27/12/2026): sempre visível nas
 * páginas da loja Be2Beauty. Leva ao mesmo número dos anúncios da Meta, com a
 * mensagem pronta "Vim pelo site", para o lead cair na IA comercial e no CRM.
 * No celular fica acima das barras fixas de compra/cadastro.
 */
export function BotaoWhatsapp() {
  if (LOJA.id !== "be2beauty" || !NEGOCIO.whatsapp) return null;
  const href = linkWhatsapp(NEGOCIO.whatsapp, `Olá! Vim pelo site da ${LOJA.nome}.`);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Fale com a gente no WhatsApp"
      title="Fale com a gente no WhatsApp"
      className="fixed bottom-28 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_6px_20px_rgba(0,0,0,0.25)] transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] md:bottom-6 md:right-6"
    >
      <svg viewBox="0 0 32 32" width="30" height="30" fill="currentColor" aria-hidden="true">
        <path d="M16.04 3C9.4 3 4 8.38 4 15c0 2.12.56 4.18 1.62 6L4 29l8.2-1.6A12.07 12.07 0 0 0 16.04 27C22.66 27 28 21.62 28 15S22.66 3 16.04 3Zm0 21.8c-1.86 0-3.68-.5-5.27-1.45l-.38-.22-4.87.95.98-4.73-.25-.4A9.7 9.7 0 0 1 6.3 15c0-5.38 4.37-9.76 9.74-9.76S25.7 9.62 25.7 15s-4.3 9.8-9.66 9.8Zm5.34-7.32c-.29-.15-1.73-.85-2-.95-.27-.1-.46-.15-.66.15-.2.29-.76.94-.93 1.13-.17.2-.34.22-.63.07-.29-.15-1.23-.45-2.34-1.44-.86-.77-1.45-1.72-1.62-2.01-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.51-.07-.15-.66-1.58-.9-2.17-.24-.57-.48-.49-.66-.5h-.56c-.2 0-.51.07-.78.37-.27.29-1.02 1-1.02 2.43s1.05 2.82 1.2 3.01c.15.2 2.06 3.14 4.99 4.4.7.3 1.24.48 1.67.62.7.22 1.34.19 1.84.12.56-.08 1.73-.71 1.97-1.39.24-.68.24-1.27.17-1.39-.07-.12-.27-.2-.56-.34Z" />
      </svg>
    </a>
  );
}
