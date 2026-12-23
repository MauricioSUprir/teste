/**
 * Contador próprio e ANÔNIMO de visitas e etapas do funil, para a tela
 * "Estatísticas do site" do hub (29/11/2026).
 *
 * Diferente do Google/Meta/PostHog, não depende do aviso de cookies porque não
 * identifica ninguém:
 *   - sem cookie e sem localStorage; só um marcador sorteado na aba
 *     (sessionStorage), que some quando a aba fecha;
 *   - não manda IP para o banco (o hub nem grava), e-mail, CPF, CNPJ, nome ou
 *     endereço; o caminho da página vai SEM a parte depois do "?";
 *   - manda só: loja, evento, página, origem da visita (utm ou domínio de quem
 *     indicou), produto (slug), termo buscado, valor do pedido e celular/computador.
 * Assim a contagem de visitas e cadastros fica completa, enquanto o Google só
 * enxerga quem aceitou cookies.
 */
import { LOJA_ID } from "./loja";
import { capturarOrigemLead } from "./origem-lead";

const ENDPOINT =
  process.env.NEXT_PUBLIC_CONTADOR_URL || "https://comercial.thebeautyhub.app/api/site-metrica/m";
const CHAVE_SESSAO = "bn:contador:s";
const CHAVE_ORIGEM = "bn:contador:o";

interface Origem { o?: string; m?: string; c?: string }

function sessao(): { id: string; nova: boolean } {
  try {
    const salvo = sessionStorage.getItem(CHAVE_SESSAO);
    if (salvo) return { id: salvo, nova: false };
    const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
    sessionStorage.setItem(CHAVE_SESSAO, id);
    return { id, nova: true };
  } catch {
    return { id: "", nova: false };
  }
}

/** origem da visita: lida uma vez, na página de entrada, e lembrada durante a aba */
function origem(): Origem {
  capturarOrigemLead();   // UTMs/gclid/fbclid p/ o CRM de leads (first touch, localStorage)
  try {
    const salvo = sessionStorage.getItem(CHAVE_ORIGEM);
    if (salvo) return JSON.parse(salvo) as Origem;
    const u = new URL(window.location.href);
    let o: Origem = {
      o: u.searchParams.get("utm_source") ?? undefined,
      m: u.searchParams.get("utm_medium") ?? undefined,
      c: u.searchParams.get("utm_campaign") ?? undefined,
    };
    if (!o.o) {
      if (u.searchParams.get("fbclid")) o = { o: "facebook", m: "pago?" };
      else if (u.searchParams.get("gclid")) o = { o: "google", m: "cpc" };
      else if (document.referrer) {
        const host = new URL(document.referrer).hostname.replace(/^www\./, "");
        if (host && host !== u.hostname.replace(/^www\./, "")) o = { o: host, m: "indicacao" };
      }
    }
    sessionStorage.setItem(CHAVE_ORIGEM, JSON.stringify(o));
    return o;
  } catch {
    return {};
  }
}

const EVENTOS = new Set([
  "pagina", "produto_visto", "busca", "adicionou_a_sacola", "removeu_da_sacola",
  "checkout_iniciado", "pedido_feito", "pagamento_aprovado", "cadastro_b2b", "cadastro_b2b_aberto",
]);

/** conta um evento (sem identificar a pessoa); ignora eventos fora da lista */
export function contar(evento: string, props: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || !EVENTOS.has(evento)) return;
  try {
    const s = sessao();
    const o = origem();
    const valor = props.total_centavos ?? props.preco_centavos;
    const dado = {
      l: LOJA_ID,
      e: evento,
      s: s.id,
      n: s.nova ? 1 : 0,
      p: window.location.pathname,
      ...o,
      pr: typeof props.produto === "string" ? props.produto : undefined,
      t: evento === "busca" && typeof props.termo === "string" ? props.termo.slice(0, 80) : undefined,
      v: evento === "pedido_feito" && typeof valor === "number" ? Math.round(valor) : undefined,
      st: typeof props.status === "string" ? props.status : undefined,
      mb: window.matchMedia?.("(max-width: 768px)").matches ? 1 : 0,
    };
    const corpo = JSON.stringify(dado);
    // text/plain: o navegador não faz "preflight", e o sendBeacon sobrevive à troca de página
    if (!navigator.sendBeacon?.(ENDPOINT, new Blob([corpo], { type: "text/plain" }))) {
      void fetch(ENDPOINT, { method: "POST", body: corpo, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => undefined);
    }
  } catch {
    // estatística nunca pode atrapalhar a navegação
  }
}
