/**
 * Pixel da Meta (Facebook/Instagram Ads) — só carrega depois do aceite da
 * categoria "Marketing" no aviso de cookies (LGPD, docs/08). Sem aceite,
 * nada da Meta é baixado nem enviado.
 *
 * O ID do pixel é público (aparece no HTML de qualquer site que usa a Meta)
 * e fica aqui para todo build sair com ele — inclusive a publicação diária do
 * robô do catálogo. NEXT_PUBLIC_META_PIXEL_ID, se houver, vale por cima.
 *
 * Eventos padrão da Meta enviados a partir da jornada (lib/rastreio):
 *   PageView, ViewContent, AddToCart, InitiateCheckout, Purchase, Search e,
 *   na Be2Beauty, CompleteRegistration + Lead no cadastro de CNPJ — é o
 *   evento que as campanhas B2B otimizam.
 */
import type { Consentimento } from "./rastreio";
import { LOJA_ID } from "./loja";

const POR_LOJA: Partial<Record<string, string>> = {
  be2beauty: "980521844498877", // pixel "Be2Beauty_B2B_Lais" (conta de anúncios Be2Beauty)
};

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || POR_LOJA[LOJA_ID] || "";

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };
type JanelaMeta = Window & { fbq?: Fbq; _fbq?: Fbq };

let carregado = false;

export const metaConfigurado = () => Boolean(PIXEL_ID);
export const META_PIXEL_ID = PIXEL_ID;

function instalar() {
  const w = window as JanelaMeta;
  if (w.fbq) return;
  const fbq: Fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue!.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  w.fbq = fbq;
  w._fbq = fbq;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
}

/** aplica a escolha de cookies: carrega o pixel no 1º aceite de Marketing; revoga se desmarcar */
export function aplicarConsentimentoMeta(c: Consentimento | null) {
  if (!metaConfigurado() || typeof window === "undefined") return;
  const w = window as JanelaMeta;
  if (!c?.marketing) {
    if (carregado) w.fbq?.("consent", "revoke");
    return;
  }
  if (!carregado) {
    carregado = true;
    instalar();
    w.fbq!("consent", "grant");
    w.fbq!("init", PIXEL_ID);
    w.fbq!("track", "PageView");
    return;
  }
  w.fbq?.("consent", "grant");
}

/** PageView a cada troca de página (o site navega sem recarregar) */
export function paginaVistaMeta() {
  if (!carregado || typeof window === "undefined") return;
  (window as JanelaMeta).fbq?.("track", "PageView");
}

const reais = (centavos: unknown) => (typeof centavos === "number" ? centavos / 100 : undefined);

function paraMeta(evento: string, p: Record<string, unknown>): [string, Record<string, unknown>][] {
  switch (evento) {
    case "produto_visto":
      return [["ViewContent", { content_ids: [p.sku ?? p.produto], content_name: p.titulo, content_type: "product", value: reais(p.preco_centavos), currency: "BRL" }]];
    case "adicionou_a_sacola": {
      const unit = reais(p.preco_centavos);
      const qtd = typeof p.quantidade === "number" ? p.quantidade : 1;
      return [["AddToCart", { content_ids: [p.sku ?? p.produto], content_type: "product", value: unit !== undefined ? unit * qtd : undefined, currency: "BRL" }]];
    }
    case "busca":
      return [["Search", { search_string: p.termo }]];
    case "checkout_iniciado":
      return [["InitiateCheckout", { value: reais(p.subtotal_centavos), currency: "BRL" }]];
    case "pedido_feito":
      return [["Purchase", { value: reais(p.total_centavos), currency: "BRL", content_type: "product" }]];
    case "cadastro_b2b":
      return [
        ["CompleteRegistration", { content_name: "cadastro_cnpj", status: p.status }],
        ["Lead", { content_name: "cadastro_cnpj" }],
      ];
    default:
      return [];
  }
}

/** envia o evento da jornada para a Meta (só com aceite de Marketing) */
export function enviarAMeta(evento: string, props: Record<string, unknown>, c: Consentimento | null) {
  if (!metaConfigurado() || typeof window === "undefined" || !c?.marketing) return;
  if (!carregado) aplicarConsentimentoMeta(c);
  const w = window as JanelaMeta;
  for (const [nome, dados] of paraMeta(evento, props)) w.fbq?.("track", nome, dados);
}
