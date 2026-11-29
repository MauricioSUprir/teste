/**
 * Pixel da Meta (anúncios no Instagram e Facebook) — só carrega depois do
 * aceite de "Marketing" no aviso de cookies (LGPD, docs/08). Sem esse aceite,
 * nada da Meta é baixado nem enviado.
 *
 * O ID entra por loja (abaixo) ou por NEXT_PUBLIC_META_PIXEL_ID no build. O ID
 * do Pixel é público (aparece no HTML de qualquer site que usa a Meta), por
 * isso pode ficar no código, como os IDs do Google em lib/google.ts — assim a
 * publicação diária do robô do catálogo sai com ele. Sem ID, nada carrega.
 *
 * Eventos (padrão da Meta, para otimizar campanhas de conversão):
 *   página vista ........... PageView (a cada troca de página)
 *   produto_visto .......... ViewContent
 *   adicionou_a_sacola ..... AddToCart
 *   checkout_iniciado ...... InitiateCheckout
 *   pedido_feito ........... Purchase (eventID = nº do pedido, para a API de
 *                            Conversões não contar em dobro quando entrar)
 *   busca .................. Search
 *   cadastro_profissional .. Lead (cadastro de CNPJ)
 *   whatsapp_clicado ....... Contact
 */
import type { Consentimento } from "./rastreio";
import { LOJA_ID } from "./loja";

/** ID do Pixel de cada loja (Gerenciador de Eventos da Meta) */
const POR_LOJA: Partial<Record<string, string>> = {
  // be2beauty: "" — preencher com o ID do Pixel da Be2Beauty
};

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || POR_LOJA[LOJA_ID] || "";

interface Fbq {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
}
type JanelaMeta = Window & { fbq?: Fbq; _fbq?: Fbq };

let carregado = false;

export const metaConfigurado = () => Boolean(PIXEL_ID);

/** ID deste build (para o painel do admin mostrar o que está ligado) */
export const META_PIXEL_ID = PIXEL_ID;

/** mesmo carregador oficial da Meta, sem script solto no HTML */
function instalar(): Fbq {
  const w = window as JanelaMeta;
  if (w.fbq) return w.fbq;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  w.fbq = fbq;
  if (!w._fbq) w._fbq = fbq;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  return fbq;
}

/** aplica a escolha de cookies: carrega o Pixel no 1º aceite de marketing e acompanha mudanças */
export function aplicarConsentimentoMeta(c: Consentimento | null) {
  if (!metaConfigurado() || typeof window === "undefined") return;
  const w = window as JanelaMeta;
  if (!carregado) {
    if (!c?.marketing) return; // sem permissão de marketing: nada da Meta
    carregado = true;
    const fbq = instalar();
    fbq("consent", "grant");
    fbq("init", PIXEL_ID);
    fbq("track", "PageView");
    return;
  }
  w.fbq?.("consent", c?.marketing ? "grant" : "revoke");
}

/** página nova (o site troca de página sem recarregar) */
export function paginaVistaMeta() {
  if (!carregado) return;
  (window as JanelaMeta).fbq?.("track", "PageView");
}

const reais = (centavos: unknown) => (typeof centavos === "number" ? centavos / 100 : undefined);

function paraMeta(evento: string, p: Record<string, unknown>): [string, Record<string, unknown>, string?] | null {
  switch (evento) {
    case "produto_visto":
      return [
        "ViewContent",
        { content_ids: [p.sku ?? p.produto], content_name: p.titulo, content_type: "product", value: reais(p.preco_centavos), currency: "BRL" },
      ];
    case "adicionou_a_sacola": {
      const unit = reais(p.preco_centavos);
      const qtd = typeof p.quantidade === "number" ? p.quantidade : 1;
      return [
        "AddToCart",
        { content_ids: [p.sku ?? p.produto], content_type: "product", value: unit !== undefined ? unit * qtd : undefined, currency: "BRL" },
      ];
    }
    case "checkout_iniciado":
      return ["InitiateCheckout", { value: reais(p.subtotal_centavos), currency: "BRL", num_items: p.itens }];
    case "pedido_feito":
      return [
        "Purchase",
        { value: reais(p.total_centavos), currency: "BRL", content_type: "product" },
        p.pedido ? String(p.pedido) : undefined,
      ];
    case "busca":
      return ["Search", { search_string: p.termo }];
    case "cadastro_profissional":
      return ["Lead", { content_name: "cadastro_cnpj", status: p.status }];
    case "whatsapp_clicado":
      return ["Contact", { content_name: "whatsapp", pagina: p.pagina }];
    default:
      return null;
  }
}

/** manda o evento à Meta (só com aceite de marketing) */
export function enviarAMeta(evento: string, props: Record<string, unknown>, consentimento: Consentimento) {
  if (!carregado) aplicarConsentimentoMeta(consentimento);
  if (!carregado) return;
  const m = paraMeta(evento, props);
  if (!m) return;
  const [nome, params, eventID] = m;
  const fbq = (window as JanelaMeta).fbq;
  if (!fbq) return;
  if (eventID) fbq("track", nome, params, { eventID });
  else fbq("track", nome, params);
}
