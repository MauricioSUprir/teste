/**
 * Feed do catálogo da Meta (anúncios de coleção / catálogo): /merchant/meta.xml.
 * Mesmo arquivo do Google, mas inclui a Be2Beauty com o preço de distribuidor
 * (decisão do Mauricio, 29/11/2026). O id é o SKU da variante — o mesmo que o pixel
 * manda em content_ids (ViewContent/AddToCart), para o remarketing casar o produto.
 * No Gerenciador de Commerce: Catálogo → Fontes de dados → Busca programada (diária).
 */
import { feedProdutosXml } from "@/lib/feed-produtos";

export const dynamic = "force-static";

export function GET() {
  return new Response(feedProdutosXml(true), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
