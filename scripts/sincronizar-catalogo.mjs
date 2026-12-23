#!/usr/bin/env node
/**
 * Sincroniza o catálogo do Hub Suprir → apps/storefront/src/lib/catalogo/dados-hub.json
 *
 * Uso:
 *   HUB_API_KEY=sk_live_... node scripts/sincronizar-catalogo.mjs
 *
 * A chave NUNCA vai para o repositório: fica só na variável de ambiente do
 * build. As fotos usam as URLs públicas do Hub (nada é baixado).
 * Depois de rodar, refaça o build do storefront para publicar.
 */
import { writeFileSync, mkdirSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { aplicarCorrecoes, ehProvador, lerCorrecoes } from "./correcoes-catalogo.mjs";
import { categorizar } from "./categorias-catalogo.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SAIDA = join(RAIZ, "apps/storefront/src/lib/catalogo/dados-hub.json");
const BRUTO = join(RAIZ, "scripts/.cache/catalogo-bruto.json"); // gitignored — para depurar mapeamento

const URL_BASE = process.env.HUB_API_URL ?? "https://comercial.thebeautyhub.app/api/loja";
const CHAVE = process.env.HUB_API_KEY;
// modo offline: node scripts/sincronizar-catalogo.mjs caminho/catalogo-hub.json
// (arquivo gerado pelo endpoint /exportar-catalogo do apps/servidor)
const ARQUIVO_EXPORT = process.argv[2];
if (!CHAVE && !ARQUIVO_EXPORT) {
  console.error(
    "Defina HUB_API_KEY no ambiente (a chave não fica em código)\n" +
      "ou passe o arquivo exportado: node scripts/sincronizar-catalogo.mjs catalogo-hub.json"
  );
  process.exit(1);
}

async function api(caminho) {
  const resposta = await fetch(`${URL_BASE}${caminho}`, {
    headers: { "X-API-Key": CHAVE },
  });
  if (!resposta.ok) {
    throw new Error(`${caminho} → HTTP ${resposta.status}: ${(await resposta.text()).slice(0, 300)}`);
  }
  return resposta.json();
}

/** primeiro valor definido entre vários nomes de campo possíveis */
const campo = (obj, ...nomes) => {
  for (const n of nomes) {
    const v = n.split(".").reduce((acc, parte) => (acc == null ? acc : acc[parte]), obj);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};

const slugificar = (texto) =>
  String(texto)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "item";

/** preço em reais (number|string "12,90") → centavos int; já-em-centavos int grande passa direto */
function centavos(v) {
  if (v === undefined) return undefined;
  if (typeof v === "string") v = Number(v.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(v)) return undefined;
  // heurística: valores inteiros ≥ 1000 sem casa decimal provavelmente já são centavos
  if (Number.isInteger(v) && v >= 1000 && v % 1 !== 0.0) return v;
  return Math.round(v * 100);
}

function listaImagens(bruto) {
  const v = campo(bruto, "imagens", "fotos", "images", "galeria");
  if (Array.isArray(v)) {
    return v.map((i) => (typeof i === "string" ? i : campo(i, "url", "src", "imagem"))).filter(Boolean);
  }
  const unica = campo(bruto, "imagem", "imagem_url", "foto", "image", "url_imagem", "thumbnail");
  return unica ? [unica] : [];
}

const paletaFallback = ["#7C3AED", "#0EA5A4", "#E8467C", "#2B4C7E", "#DC2626", "#B8730C", "#0891B2"];

function mapearProduto(bruto, detalhe, slugsUsados) {
  const titulo = campo(bruto, "nome", "titulo", "descricao_curta", "name") ?? "Produto";
  const sku = String(campo(bruto, "sku", "codigo", "id") ?? slugificar(titulo));
  let slug = slugificar(`${campo(bruto, "marca.nome", "marca") ?? ""} ${titulo}`);
  while (slugsUsados.has(slug)) slug = `${slug}-${sku.toLowerCase()}`;
  slugsUsados.add(slug);

  // 14 itens vêm sem marca do Hub — o nome revela a marca real (auditoria 20/08)
  const marcaDoNome = /melu/i.test(String(titulo))
    ? "Melu"
    : /soffie/i.test(String(titulo))
      ? "Soffie"
      : "Outros";
  const marcaNome = String(campo(bruto, "marca.nome", "marca", "brand") ?? marcaDoNome);
  const categoriaNome = String(
    campo(bruto, "categoria.nome", "categoria", "category") ?? categorizar(String(titulo), marcaNome)
  );
  const precoPor = centavos(campo(bruto, "preco", "preco_venda", "valor", "price")) ?? 0;
  const precoDe = centavos(campo(bruto, "preco_de", "preco_cheio", "preco_original"));
  const estoque = Number(campo(bruto, "estoque", "quantidade", "stock", "disponivel") ?? 0);
  const d = detalhe ?? bruto;

  return {
    slug,
    titulo: String(titulo),
    marca: slugificar(marcaNome),
    linha: campo(bruto, "linha") ? String(campo(bruto, "linha")) : undefined,
    categorias: [slugificar(categoriaNome)],
    descricao: String(campo(d, "descricao", "descricao_completa", "description") ?? ""),
    beneficios: [],
    modoDeUso: (() => {
      const v = campo(d, "modo_de_uso", "como_usar");
      return v ? [String(v)] : [];
    })(),
    composicao: String(campo(d, "composicao", "ingredientes") ?? ""),
    especificacoes: (() => {
      const e = {};
      const volume = campo(bruto, "volume", "conteudo", "tamanho");
      const ean = campo(bruto, "ean", "codigo_barras", "gtin");
      if (volume) e["Volume"] = String(volume);
      if (ean) e["EAN"] = String(ean);
      e["SKU"] = sku;
      return e;
    })(),
    atributos: {},
    variantes: [
      {
        sku,
        tituloVariacao: String(campo(bruto, "volume", "conteudo", "variacao") ?? "Único"),
        precoDe: precoDe && precoDe > precoPor ? precoDe : null,
        precoPor,
        // preço do site B2B (custo × 1,9 da empresa do estoque, calculado no Hub em 14/12/2026)
        precoB2b: centavos(campo(bruto, "preco_b2b")) ?? null,
        // OUTLET (23/12/2026, Mauricio): itens de giro a custo × 1,4 até 31/01/2027 — riscando o preço padrão
        precoOutlet: centavos(campo(bruto, "preco_outlet")) ?? null,
        // sem preço no Hub (Ruby Rose, 18/10) não se vende: entra como
        // indisponível ("Avise-me") em vez de R$ 0,00 com botão de comprar
        estoque: precoPor > 0 && Number.isFinite(estoque) ? estoque : 0,
        pesoG: Number(campo(bruto, "peso_g", "peso") ?? 300),
        // tamanho real no "Ver no seu espaço" (realidade aumentada da página do produto)
        medidasCm: medidasDoHub(bruto),
        ...conteudoDoNome(String(titulo)),
      },
    ],
    avaliacoes: [],
    imagens: listaImagens(bruto).concat(detalhe ? listaImagens(detalhe).filter((u) => !listaImagens(bruto).includes(u)) : []),
    _marcaNome: marcaNome,
    _categoriaNome: categoriaNome,
  };
}

/** medidas da embalagem no Hub ([altura, largura, profundidade] em cm); sem as três, nada */
function medidasDoHub(bruto) {
  const m = campo(bruto, "dimensoes_cm", "dimensoes");
  const cm = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 && n < 200 ? Math.round(n * 10) / 10 : null;
  };
  const a = cm(m?.altura);
  const l = cm(m?.largura);
  const p = cm(m?.profundidade);
  return a && l && p ? [a, l, p] : undefined;
}

/** conteúdo pelo nome do Hub: "SHAMPOO 500 ML" → { conteudo: 500, conteudoUn: "ml" }; kit não entra (vários frascos) */
function conteudoDoNome(nome) {
  if (/\bkit\b|\+|\bcombo\b/i.test(nome)) return {};
  const achados = [...nome.matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|lt|litros?|l|kg|grs|gr|g)(?![a-z])/gi)];
  if (!achados.length) return {};
  const [, numero, unidade] = achados[achados.length - 1];
  const valor = Number(numero.replace(",", "."));
  const u = unidade.toLowerCase();
  const total = ["l", "lt", "litro", "litros", "kg"].includes(u) ? valor * 1000 : valor;
  if (!(total >= 1 && total <= 5000)) return {};
  return { conteudo: Math.round(total), conteudoUn: ["kg", "g", "gr", "grs"].includes(u) ? "g" : "ml" };
}

/** prefixo das fotos do Hub — repetido em milhares de URLs se ficar por extenso */
const BASE_IMAGEM = "https://comercial.thebeautyhub.app/api/ecom/imagem/";

/**
 * Enxuga o catálogo ANTES de gravar. Este arquivo é importado pelo site e vai
 * inteiro para o navegador de quem visita, então cada byte aqui é byte no 4G
 * do cliente. Duas gorduras óbvias:
 *
 * - toda foto repetia os 50 caracteres do endereço do Hub; fica só o número;
 * - `visual` (a cor do desenho de frasco usado quando não há foto) era o mesmo
 *   objeto idêntico em todos os produtos; sai daqui e o site preenche na
 *   leitura.
 *
 * lib/catalogo/consultas.ts desfaz isso ao ler. Os dois lados andam juntos.
 */
function compactar(saida) {
  const encurtar = (u) => (u.startsWith(BASE_IMAGEM) ? u.slice(BASE_IMAGEM.length) : u);
  for (const p of saida.produtos) {
    if (p.imagens?.length) p.imagens = p.imagens.map(encurtar);
    delete p.visual;
  }
  for (const m of saida.marcas) {
    if (m.imagem) m.imagem = encurtar(m.imagem);
  }
  return { ...saida, baseImagem: BASE_IMAGEM };
}

async function coletarOnline() {
  console.log(`Sincronizando de ${URL_BASE} …`);

  // 1. paginação completa da lista
  const brutos = [];
  let pagina = 1;
  for (;;) {
    const lote = await api(`/produtos?pagina=${pagina}&por_pagina=100`);
    const itens = Array.isArray(lote) ? lote : (lote.produtos ?? lote.dados ?? lote.data ?? lote.items ?? []);
    if (!itens.length) break;
    brutos.push(...itens);
    console.log(`  página ${pagina}: +${itens.length} (total ${brutos.length})`);
    const totalPaginas = campo(lote, "total_paginas", "totalPages", "meta.total_paginas", "meta.last_page");
    if (totalPaginas && pagina >= Number(totalPaginas)) break;
    if (itens.length < 100) break;
    pagina++;
  }

  // 2. ficha completa (descrição) com concorrência limitada
  console.log("Buscando fichas completas…");
  const detalhes = new Map();
  const skus = brutos.map((b) => campo(b, "sku", "codigo", "id")).filter(Boolean);
  let feitos = 0;
  const CONCORRENCIA = 8;
  for (let i = 0; i < skus.length; i += CONCORRENCIA) {
    await Promise.all(
      skus.slice(i, i + CONCORRENCIA).map(async (sku) => {
        try {
          detalhes.set(String(sku), await api(`/produtos/${encodeURIComponent(sku)}`));
        } catch {
          // ficha indisponível — segue com os dados da listagem
        }
      })
    );
    feitos = Math.min(i + CONCORRENCIA, skus.length);
    if (feitos % 200 < CONCORRENCIA) console.log(`  fichas: ${feitos}/${skus.length}`);
  }
  return { brutos, detalhes };
}

function coletarDeArquivo(caminho) {
  console.log(`Lendo export do servidor: ${caminho}`);
  const dados = JSON.parse(readFileSync(caminho, "utf8"));
  const brutos = dados.brutos ?? [];
  const detalhes = new Map(dados.detalhes ?? []);
  console.log(`  ${brutos.length} produtos, ${detalhes.size} fichas no arquivo`);
  return { brutos, detalhes };
}

/**
 * Produto que estava no catálogo anterior e não veio no feed de hoje continua
 * no site por até DIAS_AUSENTE dias, marcado com `ausenteDesde`, mas ESGOTADO
 * (estoque 0): desde 11/2026 a listagem do Hub só traz o que tem estoque, então
 * "sumiu do feed" quase sempre é "acabou". Assim a página do produto segue no
 * ar (link e Google não quebram, aparece "Avise-me") sem vender o que não há.
 * Voltou ao feed com estoque, volta à venda. Saiu do Hub de vez: some do site
 * depois do prazo. (15/10: uma coleta veio sem 5 produtos — por isso não se
 * apaga na hora.)
 */
const DIAS_AUSENTE = 30;
function manterAusentes(produtos, brutos) {
  if (!existsSync(SAIDA)) return produtos;
  let anterior;
  try {
    anterior = JSON.parse(readFileSync(SAIDA, "utf8"));
  } catch {
    return produtos;
  }
  const sku = (p) => String(p.variantes?.[0]?.sku ?? "");
  const noFeed = new Set(brutos.map((b) => String(campo(b, "sku", "codigo", "id"))));
  const skus = new Set(produtos.map(sku));
  const slugs = new Set(produtos.map((p) => p.slug));
  const ocultos = new Set((lerCorrecoes().ocultarProdutos ?? []).map((c) => String(c.sku)));
  const ausentes = (anterior.produtos ?? []).filter((p) => {
    const s = sku(p);
    return s && !noFeed.has(s) && !skus.has(s) && !slugs.has(p.slug) && !ocultos.has(s) && !ehProvador(p.titulo);
  });
  const nomeMarca = Object.fromEntries((anterior.marcas ?? []).map((m) => [m.slug, m.nome]));
  const nomeCategoria = Object.fromEntries((anterior.categorias ?? []).map((c) => [c.slug, c.nome]));
  const hoje = new Date().toISOString().slice(0, 10);
  const mantidos = [];
  for (const p of ausentes) {
    const desde = p.ausenteDesde ?? hoje;
    if ((Date.parse(hoje) - Date.parse(desde)) / 86_400_000 >= DIAS_AUSENTE) continue;
    mantidos.push({
      ...p,
      // fora do feed = sem estoque no Hub: fica no ar, mas esgotado
      variantes: (p.variantes ?? []).map((v) => ({ ...v, estoque: 0 })),
      ausenteDesde: desde,
      _marcaNome: nomeMarca[p.marca] ?? p.marca,
      _categoriaNome: nomeCategoria[p.categorias?.[0]] ?? "Beleza",
    });
  }
  if (ausentes.length) {
    console.log(
      `  fora do feed de hoje: ${ausentes.length}; mantidos esgotados por até ${DIAS_AUSENTE} dias: ` +
        `${mantidos.length}` +
        (mantidos.length ? ` (ex.: ${mantidos.slice(0, 15).map((p) => `${sku(p)} desde ${p.ausenteDesde}`).join(", ")})` : "")
    );
  }
  return [...produtos, ...mantidos];
}

async function principal() {
  const { brutos, detalhes } = ARQUIVO_EXPORT
    ? coletarDeArquivo(ARQUIVO_EXPORT)
    : await coletarOnline();

  // 3. mapeamento
  const slugsUsados = new Set();
  let produtos = brutos
    .map((b) => mapearProduto(b, detalhes.get(String(campo(b, "sku", "codigo", "id"))), slugsUsados))
    // itens sem marca identificável ficam fora da loja (pedido do Mauricio, 21/08)
    .filter((p) => p.marca !== "outros");

  // fotos cadastradas errado no Hub (revisão visual 21/08): melhor o cartão
  // estilizado do que a foto de OUTRO produto — corrigir na origem e remover
  // o SKU de scripts/fotos-ocultas.json para a foto voltar
  try {
    const ocultas = new Set(
      JSON.parse(readFileSync(join(RAIZ, "scripts/fotos-ocultas.json"), "utf8")).map((f) => f.sku)
    );
    let escondidas = 0;
    for (const p of produtos) {
      if (ocultas.has(p.variantes[0]?.sku)) {
        p.imagens = undefined;
        escondidas += 1;
      }
    }
    console.log(`  fotos escondidas por cadastro errado no Hub: ${escondidas}`);
  } catch {
    /* sem lista de fotos ocultas */
  }

  produtos = manterAusentes(produtos, brutos);

  // correções da revisão do catálogo (scripts/correcoes-catalogo.json +
  // regras: provadores fora, duplicados unificados, nome limpo)
  const nomesMarca = Object.fromEntries(produtos.map((p) => [p.marca, p._marcaNome]));
  const nomesCategoria = Object.fromEntries(produtos.map((p) => [p.categorias[0], p._categoriaNome]));
  const corrigido = aplicarCorrecoes(produtos, undefined, { nomesMarca, nomesCategoria });
  produtos = corrigido.produtos;
  const r = corrigido.relatorio;
  console.log(
    `  correções: ${r.provadores} provadores fora, ${r.duplicados.length} duplicados unificados, ` +
      `${r.ocultados} itens ocultos, ${r.fotosRemovidas} fotos removidas, ${r.marcas} marcas e ` +
      `${r.categorias} categorias corrigidas, ${r.titulos} nomes limpos`
  );

  // marcas e categorias derivadas dos produtos
  const marcasMapa = new Map();
  const categoriasMapa = new Map();
  for (const p of produtos) {
    if (!marcasMapa.has(p.marca)) {
      marcasMapa.set(p.marca, {
        slug: p.marca,
        nome: p._marcaNome,
        cor: paletaFallback[marcasMapa.size % paletaFallback.length],
        descricao: `Produtos ${p._marcaNome} com garantia de originalidade BeautyNow.`,
      });
    }
    // foto real da marca: primeira foto de produto dela no catálogo
    const marcaAtual = marcasMapa.get(p.marca);
    if (!marcaAtual.imagem && p.imagens?.[0]) marcaAtual.imagem = p.imagens[0];
    // logo oficial versionado em public/logos-marcas/{slug}.{ext}; a versão
    // padronizada (mesma cor e tamanho — scripts/padronizar-logos.mjs) tem
    // preferência
    if (!marcaAtual.logo) {
      const dirLogos = join(RAIZ, "apps/storefront/public/logos-marcas");
      if (existsSync(join(dirLogos, "padrao", `${p.marca}.png`))) {
        marcaAtual.logo = `/logos-marcas/padrao/${p.marca}.png`;
      } else if (existsSync(dirLogos)) {
        const arquivo = readdirSync(dirLogos).find((f) => f.startsWith(`${p.marca}.`));
        if (arquivo) marcaAtual.logo = `/logos-marcas/${arquivo}`;
      }
    }
    const catSlug = p.categorias[0];
    if (!categoriasMapa.has(catSlug)) {
      categoriasMapa.set(catSlug, {
        slug: catSlug,
        nome: p._categoriaNome,
        descricao: `Seleção de ${p._categoriaNome.toLowerCase()} com curadoria BeautyNow.`,
      });
    }
    delete p._marcaNome;
    delete p._categoriaNome;
  }

  mkdirSync(dirname(BRUTO), { recursive: true });
  writeFileSync(BRUTO, JSON.stringify({ brutos, detalhes: [...detalhes.entries()] }, null, 1));

  const saida = compactar({
    origem: URL_BASE,
    atualizadoEm: new Date().toISOString(),
    categorias: [...categoriasMapa.values()],
    marcas: [...marcasMapa.values()],
    produtos,
  });
  writeFileSync(SAIDA, JSON.stringify(saida));
  console.log(
    `OK: ${produtos.length} produtos, ${marcasMapa.size} marcas, ${categoriasMapa.size} categorias → dados-hub.json`
  );
  console.log("Agora rode o build do storefront para publicar o catálogo real.");
}

principal().catch((erro) => {
  console.error("Falha na sincronização:", erro.message);
  process.exit(1);
});
