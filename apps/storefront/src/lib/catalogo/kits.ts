/**
 * Combos (kits virtuais), definidos em kits.json.
 *
 * Um kit junta produtos que já estão no catálogo: não tem SKU no Hub nem no
 * Bling. Na loja ele é um produto como os outros (página, card, busca,
 * sacola), com:
 *  - preço = soma dos avulsos da loja − descontoPct (centavos, arredondado);
 *    "de" = a soma dos avulsos;
 *  - estoque = quantos kits fecham com o componente que acabar primeiro.
 * No pedido o kit volta a ser os produtos de dentro (expandirKit), com o
 * desconto dividido proporcionalmente, então Hub, Bling (nota item a item),
 * Mercado Pago e comissão de afiliado continuam vendo só SKUs reais.
 *
 * Só import de tipo, para o teste rodar direto no Node.
 */
import type { CategoriaSlug, ComponenteKit, Produto, Variante } from "./tipos";

export type { ComponenteKit };

export interface ItemKitDef {
  sku: string;
  quantidade: number;
}

export interface KitDef {
  slug: string;
  titulo: string;
  descricao: string;
  itens: ItemKitDef[];
  /** desconto do kit sobre a soma dos avulsos; sem ele vale o padrão */
  descontoPct?: number;
  /** foto própria do kit (caminho em public/), antes das fotos dos produtos */
  imagem?: string;
}

export interface ConfigKits {
  ativo: boolean;
  /** lojas (LOJA.id) que mostram os kits */
  lojas: string[];
  descontoPadraoPct: number;
  kits: KitDef[];
}

export const CATEGORIA_KITS: CategoriaSlug = "kits";
export const skuDoKit = (slug: string) => `KIT-${slug.toUpperCase()}`;

/** kits de uma coleção que fecham com os produtos da loja (componente faltando ou sem preço: o kit não entra) */
export function montarKits(
  config: ConfigKits,
  produtos: Produto[],
  lojaId: string,
  caminhoImagem: (caminho: string) => string = (c) => c
): Produto[] {
  if (!config.ativo || !config.lojas.includes(lojaId)) return [];
  const porSku = new Map<string, { produto: Produto; variante: Variante }>();
  for (const produto of produtos) {
    for (const variante of produto.variantes) porSku.set(String(variante.sku), { produto, variante });
  }
  const kits: Produto[] = [];
  for (const def of config.kits) {
    const partes = def.itens.map((i) => ({ ...i, achado: porSku.get(String(i.sku)) }));
    if (!partes.length || partes.some((p) => !p.achado || p.achado.variante.precoPor <= 0 || p.quantidade < 1)) continue;
    const itens: ComponenteKit[] = partes.map((p) => ({
      slug: p.achado!.produto.slug,
      sku: String(p.sku),
      titulo: p.achado!.produto.titulo,
      quantidade: p.quantidade,
      precoCentavos: p.achado!.variante.precoPor,
    }));
    const soma = itens.reduce((t, c) => t + c.precoCentavos * c.quantidade, 0);
    const pct = def.descontoPct ?? config.descontoPadraoPct;
    const preco = Math.round(soma * (1 - pct / 100));
    const estoque = Math.min(...partes.map((p) => Math.floor(Math.max(0, p.achado!.variante.estoque) / p.quantidade)));
    const pesoG = partes.reduce((t, p) => t + (p.achado!.variante.pesoG || 0) * p.quantidade, 0);
    const medidas = partes.map((p) => p.achado!.variante.medidasCm);
    // lado a lado: a altura e a profundidade do maior, as larguras somadas
    const medidasCm: [number, number, number] | undefined = medidas.every(Boolean)
      ? [
          Math.max(...medidas.map((m) => m![0])),
          partes.reduce((t, p, i) => t + medidas[i]![1] * p.quantidade, 0),
          Math.max(...medidas.map((m) => m![2])),
        ]
      : undefined;
    const primeiro = partes[0].achado!.produto;
    const fotos = [...new Set(partes.map((p) => p.achado!.produto.imagens?.[0]).filter((u): u is string => !!u))];
    kits.push({
      slug: `kit-${def.slug}`,
      titulo: def.titulo,
      marca: primeiro.marca,
      categorias: [CATEGORIA_KITS, ...new Set(partes.flatMap((p) => p.achado!.produto.categorias))],
      descricao: def.descricao,
      // a lista dos itens aparece no bloco "O que vem no kit" (ItensDoKit)
      beneficios: [],
      modoDeUso: [],
      composicao: "",
      especificacoes: {},
      atributos: {},
      variantes: [
        {
          sku: skuDoKit(def.slug),
          tituloVariacao: "Kit",
          precoDe: soma > preco ? soma : null,
          precoPor: preco,
          estoque,
          pesoG,
          ...(medidasCm ? { medidasCm } : {}),
        },
      ],
      avaliacoes: [],
      imagens: def.imagem ? [caminhoImagem(def.imagem), ...fotos] : fotos,
      visual: primeiro.visual,
      kit: { itens },
    });
  }
  return kits;
}

/** quantos kits fecham com o estoque dos componentes; undefined quando algum componente não tem número */
export function estoqueDoKit(itens: ComponenteKit[], estoqueDoSku: (sku: string) => number | undefined): number | undefined {
  let menor = Infinity;
  for (const c of itens) {
    const n = estoqueDoSku(c.sku);
    if (n === undefined) return undefined;
    menor = Math.min(menor, Math.floor(Math.max(0, n) / c.quantidade));
  }
  return menor === Infinity ? undefined : menor;
}

/** a descrição de item do Bling aceita até 120 caracteres */
const TITULO_MAX = 120;

export interface LinhaPedido {
  sku: string;
  titulo: string;
  quantidade: number;
  precoCentavos: number;
}

/**
 * Um kit no pedido vira os produtos de dentro. O preço do kit é dividido na
 * proporção do avulso de cada um; os centavos que sobram do arredondamento
 * vão um a um para as primeiras unidades, então a soma das linhas é sempre
 * exatamente o preço do kit × a quantidade de kits.
 */
export function expandirKit(linha: LinhaPedido, itens: ComponenteKit[]): LinhaPedido[] {
  const precoKit = linha.precoCentavos;
  const soma = itens.reduce((t, c) => t + c.precoCentavos * c.quantidade, 0);
  // uma entrada por unidade, com o preço da unidade arredondado para baixo
  const unidades: { c: ComponenteKit; preco: number }[] = [];
  for (const c of itens) {
    const fatia = soma > 0 ? (precoKit * c.precoCentavos * c.quantidade) / soma : precoKit / itens.length;
    const unitario = Math.floor(fatia / c.quantidade);
    for (let i = 0; i < c.quantidade; i++) unidades.push({ c, preco: unitario });
  }
  let resto = precoKit - unidades.reduce((t, u) => t + u.preco, 0);
  for (let i = 0; resto > 0; i = (i + 1) % unidades.length, resto--) unidades[i].preco++;
  // nome curto do kit (sem o parêntese) antes do produto: cabe na descrição do item do Bling
  const rotulo = linha.titulo.replace(/\s*\([^)]*\)\s*$/, "");
  // junta unidades iguais (mesmo SKU e preço) numa linha só
  const linhas: LinhaPedido[] = [];
  for (const u of unidades) {
    const ultima = linhas[linhas.length - 1];
    if (ultima && ultima.sku === u.c.sku && ultima.precoCentavos === u.preco) ultima.quantidade += linha.quantidade;
    else
      linhas.push({
        sku: u.c.sku,
        titulo: `${rotulo} · ${u.c.titulo}`.slice(0, TITULO_MAX),
        quantidade: linha.quantidade,
        precoCentavos: u.preco,
      });
  }
  return linhas;
}
