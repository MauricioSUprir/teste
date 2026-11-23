import type { MetadataRoute } from "next";

export const dynamic = "force-static";
import { categorias, marcas, necessidades, produtos } from "@/lib/catalogo/consultas";
import { LOJA_ID } from "@/lib/loja";

// cada loja tem o próprio endereço (Pulse e Bradeco ainda em subpasta, até os
// domínios próprios chegarem)
const BASE =
  LOJA_ID === "be2beauty"
    ? "https://www.be2beauty.com.br"
    : LOJA_ID === "pulse"
      ? "https://www.beautynowstore.com.br/pulse"
      : LOJA_ID === "bradeco"
        ? "https://www.beautynowstore.com.br/bradeco"
        : "https://www.beautynowstore.com.br";

export default function sitemap(): MetadataRoute.Sitemap {
  // no site estático (GitHub Pages) toda URL termina em "/": o sitemap usa a mesma
  // forma do link canônico, sem redirecionamento 301 no meio
  const barra = process.env.STATIC_EXPORT === "1";
  const lista: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: "daily", priority: 1 },
    ...categorias.map((c) => ({
      url: `${BASE}/categoria/${c.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.9,
    })),
    ...produtos.map((p) => ({
      url: `${BASE}/produto/${p.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...marcas.map((m) => ({
      url: `${BASE}/marca/${m.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...necessidades.map((n) => ({
      url: `${BASE}/necessidade/${n.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    { url: `${BASE}/atendimento`, changeFrequency: "monthly", priority: 0.4 },
  ];
  return barra ? lista.map((u) => ({ ...u, url: u.url.endsWith("/") ? u.url : `${u.url}/` })) : lista;
}
