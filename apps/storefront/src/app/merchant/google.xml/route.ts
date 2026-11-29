/**
 * Feed de produtos do Google Merchant Center (Google Shopping), gerado no
 * build de cada loja: /merchant/google.xml.
 *
 * No Merchant Center: Produtos → Feeds → adicionar "Busca programada" com
 * este endereço (atualização diária). Preço e estoque são os do catálogo
 * publicado (o robô diário republica o site com o Hub).
 * Be2Beauty (preço só para CNPJ aprovado) sai sem produtos: não dá para
 * anunciar preço que o site não mostra.
 */
import { feedProdutosXml } from "@/lib/feed-produtos";

export const dynamic = "force-static";

export function GET() {
  return new Response(feedProdutosXml(false), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
