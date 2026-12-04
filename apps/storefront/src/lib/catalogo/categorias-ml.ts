/**
 * O Hub manda algumas categorias com o código do Mercado Livre
 * ("mlb-tweezers", "mlb-lipsticks"...). Elas não são categoria da loja:
 * cada uma vira a categoria certa e some do menu, da home e do sitemap.
 * Sem import de propósito, para rodar direto no Node.
 */
const DESTINO_ML: Record<string, string> = {
  "mlb-perfumes": "perfumaria",
  "mlb-hair-treatments": "cabelos",
  "mlb-nail-polish": "unhas",
};

export const ehCategoriaML = (slug: string): boolean => slug.startsWith("mlb-");

/** troca as categorias do Mercado Livre pela da loja (o resto do ML é maquiagem) e tira repetidas */
export function normalizarCategorias(slugs: string[]): string[] {
  const saida = slugs.map((s) => (ehCategoriaML(s) ? (DESTINO_ML[s] ?? "maquiagem") : s));
  return [...new Set(saida)];
}
