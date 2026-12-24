"use client";

/**
 * /profissional/?marca=<slug> (24/12/2026): quem chega pelo anúncio ou pela
 * página de uma marca vê o título com a marca ("Preços de distribuidor Nouê")
 * e o botão de WhatsApp já cita a marca. Sem ?marca= fica o título padrão.
 * A leitura do parâmetro é no navegador (site estático) — por isso o
 * <Suspense> na página, com o título padrão enquanto carrega.
 */
import { useSearchParams } from "next/navigation";
import { copy } from "@/lib/copy";
import { NEGOCIO, linkWhatsapp } from "@/lib/negocio";

const t = copy.b2b.landing;

function useMarca(nomes: Record<string, string>): string | null {
  const slug = (useSearchParams().get("marca") ?? "").trim().toLowerCase();
  return slug && nomes[slug] ? nomes[slug] : null;
}

export function TituloPadrao() {
  return (
    <>
      <h1 className="font-titulo text-[clamp(1.5rem,5vw,2.25rem)] font-semibold leading-tight">{t.titulo}</h1>
      <p className="mt-1 text-[0.9375rem] text-grafite">{t.subtitulo}</p>
    </>
  );
}

export function TituloLanding({ nomes }: { nomes: Record<string, string> }) {
  const marca = useMarca(nomes);
  if (!marca) return <TituloPadrao />;
  return (
    <>
      <h1 className="font-titulo text-[clamp(1.5rem,5vw,2.25rem)] font-semibold leading-tight">{t.tituloMarca(marca)}</h1>
      <p className="mt-1 text-[0.9375rem] text-grafite">{t.subtituloMarca}</p>
    </>
  );
}

export function LinkWhatsappLanding({ nomes, className, children }: { nomes: Record<string, string>; className: string; children: React.ReactNode }) {
  const marca = useMarca(nomes);
  if (!NEGOCIO.whatsapp) return null;
  const href = linkWhatsapp(NEGOCIO.whatsapp, marca ? t.whatsappMensagemMarca(marca) : t.whatsappMensagem);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
