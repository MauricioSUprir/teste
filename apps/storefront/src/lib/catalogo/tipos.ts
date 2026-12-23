/**
 * Tipos do catálogo — espelham docs/04-modelo-de-dados.md.
 * Hoje alimentados por dados de demonstração (src/lib/catalogo/dados.ts);
 * na integração real, a mesma interface é servida pelo Medusa v2 (réplica do Bling).
 */

/**
 * Slug de categoria. Com o catálogo do Hub Suprir importado, as categorias
 * são dinâmicas (vêm do sistema); os slugs do seed de demonstração seguem
 * válidos como fallback.
 */
export type CategoriaSlug = string;

export interface Categoria {
  slug: CategoriaSlug;
  nome: string;
  descricao: string;
}

export interface Marca {
  slug: string;
  nome: string;
  descricao: string;
  /** cor de identidade usada nos placeholders de imagem */
  cor: string;
  /** foto real que representa a marca (produto dela no Hub ou logo oficial) */
  imagem?: string;
  /** logo oficial da marca, versionado em public/logos-marcas */
  logo?: string;
}

export interface Necessidade {
  slug: string;
  nome: string;
}

/** Atributos facetados — subconjunto da taxonomia de docs/04 §2 */
export interface AtributosProduto {
  tipoCabelo?: string[];
  necessidade?: string[];
  tipoPele?: string[];
  ativo?: string[];
  semSulfato?: boolean;
  semSilicone?: boolean;
  vegano?: boolean;
  crueltyFree?: boolean;
  fps?: number;
}

export interface Variante {
  sku: string;
  tituloVariacao: string; // ex.: "300ml"
  /** preços SEMPRE em centavos — CLAUDE.md §4 */
  precoDe: number | null;
  precoPor: number;
  /** preço do site B2B (Be2Beauty): custo × 1,9 da empresa do estoque; ausente = usa precoPor */
  precoB2b?: number | null;
  /** OUTLET Be2Beauty (23/12/2026): preço de giro (custo × 1,4) — fora da escada de descontos */
  precoOutlet?: number | null;
  outlet?: boolean;
  estoque: number;
  pesoG: number;
  /** medidas da embalagem no Hub, em cm: [altura, largura, profundidade] ("Ver no seu espaço") */
  medidasCm?: [number, number, number];
  /** conteúdo da embalagem (ml ou g), lido do nome do produto no Hub */
  conteudo?: number;
  conteudoUn?: "ml" | "g";
}

export interface Avaliacao {
  nota: 1 | 2 | 3 | 4 | 5;
  titulo: string;
  texto: string;
  autor: string;
  data: string; // ISO
  compraVerificada: boolean;
}

/** um produto de dentro de um kit, com o preço avulso da loja (centavos, por unidade) */
export interface ComponenteKit {
  slug: string;
  sku: string;
  titulo: string;
  quantidade: number;
  precoCentavos: number;
}

export interface Produto {
  slug: string;
  titulo: string;
  marca: string; // slug da marca
  linha?: string;
  categorias: CategoriaSlug[];
  descricao: string;
  beneficios: string[];
  modoDeUso: string[];
  composicao: string;
  especificacoes: Record<string, string>;
  atributos: AtributosProduto;
  variantes: Variante[];
  avaliacoes: Avaliacao[];
  /** slugs de produtos para o bloco "compre junto" */
  compreJunto?: string[];
  maisVendido?: boolean;
  lancamento?: boolean;
  /** URLs públicas das fotos reais (catálogo do Hub Suprir) */
  imagens?: string[];
  /** produto criado manualmente no painel admin (vive no navegador) */
  local?: boolean;
  /** combo (lib/catalogo/kits.ts): os produtos de dentro; no pedido o kit vira esses itens */
  kit?: { itens: ComponenteKit[] };
  /** semente visual do placeholder — usada quando não há foto real */
  visual: { corA: string; corB: string; forma: "frasco" | "pote" | "tubo" | "spray" | "ampola" };
}
