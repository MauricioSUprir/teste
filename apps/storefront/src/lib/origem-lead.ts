/**
 * Origem do lead (CRM de leads do hub, Mauricio 23/12/2026).
 * Guarda na PRIMEIRA visita com parâmetros de campanha (first touch, 90 dias) os UTMs, gclid e fbclid,
 * e manda junto no cadastro B2B. Só fica no navegador do visitante até o cadastro.
 */
const CHAVE = "bn:origem-lead";
const CAMPOS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid"] as const;
const VALIDADE_MS = 90 * 24 * 60 * 60 * 1000;

export type OrigemLead = Partial<Record<(typeof CAMPOS)[number], string>> & {
  landing?: string;
  referrer?: string;
  capturadoEm?: string;
};

export function capturarOrigemLead(): void {
  try {
    const u = new URL(window.location.href);
    const achados: OrigemLead = {};
    for (const c of CAMPOS) {
      const v = u.searchParams.get(c);
      if (v) achados[c] = v.slice(0, 200);
    }
    if (!Object.keys(achados).length) return;
    const atual = lerOrigemLead();
    if (atual && atual.capturadoEm && Date.now() - Date.parse(atual.capturadoEm) < VALIDADE_MS) return; // first touch
    achados.landing = (u.pathname + u.search).slice(0, 300);
    if (document.referrer) achados.referrer = document.referrer.slice(0, 300);
    achados.capturadoEm = new Date().toISOString();
    localStorage.setItem(CHAVE, JSON.stringify(achados));
  } catch {
    /* navegador sem storage: segue sem origem */
  }
}

export function lerOrigemLead(): OrigemLead | null {
  try {
    const s = localStorage.getItem(CHAVE);
    return s ? (JSON.parse(s) as OrigemLead) : null;
  } catch {
    return null;
  }
}
