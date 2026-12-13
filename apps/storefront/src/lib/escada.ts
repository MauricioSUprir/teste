/**
 * Escada de preços da Be2Beauty (Mauricio, 13/12/2026).
 *
 * Todo produto parte da tabela padrão (custo × 1,9). Conforme o VALOR DO PEDIDO
 * cresce, o pedido inteiro — de todas as marcas — ganha 5%, 10%, 15% e no
 * máximo 20% de desconto (Essencial → Bronze → Prata → Ouro → Diamante).
 * No Pix entra mais 3% por cima. O site nunca precisa saber o custo.
 * O valor que define a faixa é o subtotal na tabela padrão, para o pedido não
 * "cair" de faixa por causa do próprio desconto.
 */
import { LOJA } from "@/lib/loja";

export interface Faixa {
  nome: string;
  /** subtotal mínimo do pedido na tabela padrão (centavos) */
  minimoCentavos: number;
  /** desconto sobre a tabela padrão (0,05 = 5%) */
  desconto: number;
}

export const ESCADA_ATIVA = LOJA.id === "be2beauty";

/** markup da tabela padrão (vitrine) */
export const MARKUP_BASE = 1.9;

// 13/12/2026 (Mauricio): desconto máximo de 20%, em degraus de 5% pelo valor do pedido
export const FAIXAS: Faixa[] = [
  { nome: "Tabela Essencial", minimoCentavos: 0, desconto: 0 },
  { nome: "Tabela Bronze", minimoCentavos: 1_000_00, desconto: 0.05 },
  { nome: "Tabela Prata", minimoCentavos: 3_000_00, desconto: 0.1 },
  { nome: "Tabela Ouro", minimoCentavos: 5_000_00, desconto: 0.15 },
  { nome: "Tabela Diamante", minimoCentavos: 10_000_00, desconto: 0.2 },
];

export const fatorDa = (f: Faixa) => 1 - f.desconto;

export const descontoPct = (f: Faixa) => Math.round(f.desconto * 100);

export const precoNaFaixa = (centavosPadrao: number, f: Faixa) => Math.round(centavosPadrao * fatorDa(f));

export function faixaDe(subtotalPadraoCentavos: number): Faixa {
  let atual = FAIXAS[0];
  for (const f of FAIXAS) if (subtotalPadraoCentavos >= f.minimoCentavos) atual = f;
  return atual;
}

export function proximaFaixa(subtotalPadraoCentavos: number): Faixa | null {
  return FAIXAS.find((f) => f.minimoCentavos > subtotalPadraoCentavos) ?? null;
}
