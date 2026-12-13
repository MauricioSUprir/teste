/**
 * Escada de preços da Be2Beauty (Mauricio, 13/12/2026).
 *
 * Todo produto parte da tabela padrão (custo × 1,9). Conforme o VALOR DO PEDIDO
 * cresce, o pedido inteiro — de todas as marcas — desce para tabelas melhores,
 * até a de e-commerce (custo × 1,4). No Pix entra mais 3% por cima.
 *
 * Como toda tabela do grupo é custo × markup (regra única), o desconto de cada
 * faixa é só a razão entre os markups (1,8/1,9, 1,7/1,9…): o site nunca precisa
 * saber o custo. O valor que define a faixa é o subtotal na tabela padrão, para
 * o pedido não "cair" de faixa por causa do próprio desconto.
 */
import { LOJA } from "@/lib/loja";

export interface Faixa {
  nome: string;
  /** subtotal mínimo do pedido na tabela padrão (centavos) */
  minimoCentavos: number;
  markup: number;
}

export const ESCADA_ATIVA = LOJA.id === "be2beauty";

export const MARKUP_BASE = 1.9;

export const FAIXAS: Faixa[] = [
  { nome: "Tabela Padrão", minimoCentavos: 0, markup: 1.9 },
  { nome: "Tabela Plus", minimoCentavos: 1_000_00, markup: 1.8 },
  { nome: "Tabela Varejo", minimoCentavos: 3_000_00, markup: 1.7 },
  { nome: "Tabela Varejo Especial", minimoCentavos: 5_000_00, markup: 1.5 },
  { nome: "Tabela E-commerce", minimoCentavos: 10_000_00, markup: 1.4 },
];

export const fatorDa = (f: Faixa) => f.markup / MARKUP_BASE;

/** % de desconto da faixa sobre a tabela padrão, arredondado para baixo (nunca promete mais do que dá) */
export const descontoPct = (f: Faixa) => Math.floor((1 - fatorDa(f)) * 100 + 1e-9);

export const precoNaFaixa = (centavosPadrao: number, f: Faixa) => Math.round(centavosPadrao * fatorDa(f));

export function faixaDe(subtotalPadraoCentavos: number): Faixa {
  let atual = FAIXAS[0];
  for (const f of FAIXAS) if (subtotalPadraoCentavos >= f.minimoCentavos) atual = f;
  return atual;
}

export function proximaFaixa(subtotalPadraoCentavos: number): Faixa | null {
  return FAIXAS.find((f) => f.minimoCentavos > subtotalPadraoCentavos) ?? null;
}
