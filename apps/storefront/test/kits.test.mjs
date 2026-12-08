// node --experimental-strip-types --no-warnings --test test/kits.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { estoqueDoKit, expandirKit, montarKits, skuDoKit } from "../src/lib/catalogo/kits.ts";

const produto = (slug, sku, precoPor, estoque, extra = {}) => ({
  slug,
  titulo: `Produto ${slug}`,
  marca: "rituaria",
  categorias: ["beleza"],
  descricao: "",
  beneficios: [],
  modoDeUso: [],
  composicao: "",
  especificacoes: {},
  atributos: {},
  variantes: [{ sku, tituloVariacao: "Único", precoDe: null, precoPor, estoque, pesoG: 100, medidasCm: [10, 5, 5] }],
  avaliacoes: [],
  imagens: [`https://hub/${sku}.jpg`],
  visual: { corA: "#000", corB: "#fff", forma: "pote" },
  ...extra,
});
const catalogo = [produto("mag", "RIT437", 4619, 12), produto("nac", "RIT436", 4350, 12), produto("pico", "RIT435", 3790, 9)];
const config = (kits, extra = {}) => ({ ativo: true, lojas: ["beautynow"], descontoPadraoPct: 15, kits, ...extra });
const trio = { slug: "trio", titulo: "Trio (Mag + NAC + Pico)", descricao: "três", itens: [{ sku: "RIT437", quantidade: 1 }, { sku: "RIT436", quantidade: 1 }, { sku: "RIT435", quantidade: 1 }] };

test("preço do kit = soma dos avulsos − 15%, com o 'de' na soma", () => {
  const [kit] = montarKits(config([trio]), catalogo, "beautynow");
  const v = kit.variantes[0];
  assert.equal(kit.slug, "kit-trio");
  assert.equal(v.sku, skuDoKit("trio"));
  assert.equal(v.precoDe, 4619 + 4350 + 3790);
  assert.equal(v.precoPor, Math.round(12759 * 0.85));
  assert.equal(v.pesoG, 300);
  assert.deepEqual(v.medidasCm, [10, 15, 5]);
  assert.equal(kit.categorias[0], "kits");
  assert.equal(kit.kit.itens.length, 3);
});

test("estoque do kit é o do componente que acaba primeiro", () => {
  const dois = { slug: "dois-mag", titulo: "2 Mag", descricao: "", itens: [{ sku: "RIT437", quantidade: 2 }] };
  const [kitTrio, kitDois] = montarKits(config([trio, dois]), catalogo, "beautynow");
  assert.equal(kitTrio.variantes[0].estoque, 9);
  assert.equal(kitDois.variantes[0].estoque, 6);
  assert.equal(estoqueDoKit(kitDois.kit.itens, () => 5), 2);
  assert.equal(estoqueDoKit(kitTrio.kit.itens, (sku) => (sku === "RIT435" ? undefined : 3)), undefined);
});

test("kit com componente fora do catálogo, sem preço, desligado ou de outra loja não aparece", () => {
  const fora = { ...trio, slug: "fora", itens: [{ sku: "NAO-EXISTE", quantidade: 1 }] };
  const semPreco = [produto("mag", "RIT437", 0, 12)];
  assert.equal(montarKits(config([fora]), catalogo, "beautynow").length, 0);
  assert.equal(montarKits(config([trio]), semPreco, "beautynow").length, 0);
  assert.equal(montarKits(config([trio], { ativo: false }), catalogo, "beautynow").length, 0);
  assert.equal(montarKits(config([trio]), catalogo, "be2beauty").length, 0);
});

test("no pedido o kit vira os produtos de dentro e a soma bate centavo a centavo", () => {
  const casos = [
    [trio, 1],
    [trio, 3],
    [{ slug: "tres-mag", titulo: "3 Mag", descricao: "", itens: [{ sku: "RIT437", quantidade: 3 }] }, 2],
    [{ slug: "mix", titulo: "Mix", descricao: "", itens: [{ sku: "RIT437", quantidade: 2 }, { sku: "RIT435", quantidade: 2 }] }, 1],
  ];
  for (const [def, qtd] of casos) {
    for (const pct of [15, 7, 33]) {
      const [kit] = montarKits(config([def], { descontoPadraoPct: pct }), catalogo, "beautynow");
      const v = kit.variantes[0];
      const linhas = expandirKit({ sku: v.sku, titulo: kit.titulo, quantidade: qtd, precoCentavos: v.precoPor }, kit.kit.itens);
      const total = linhas.reduce((t, l) => t + l.precoCentavos * l.quantidade, 0);
      assert.equal(total, v.precoPor * qtd, `${def.slug} ${pct}%`);
      for (const l of linhas) {
        assert.ok(!l.sku.startsWith("KIT-"), "só SKUs reais vão para o pedido");
        assert.ok(Number.isInteger(l.precoCentavos) && l.precoCentavos > 0);
        assert.ok(l.titulo.startsWith(kit.titulo.replace(/\s*\([^)]*\)\s*$/, "") + " · "));
        assert.ok(l.titulo.length <= 120);
      }
      // cada componente sai na quantidade certa
      for (const c of kit.kit.itens) {
        const qtdSku = linhas.filter((l) => l.sku === c.sku).reduce((t, l) => t + l.quantidade, 0);
        assert.equal(qtdSku, c.quantidade * qtd);
      }
    }
  }
});

test("o desconto é dividido na proporção do avulso", () => {
  const [kit] = montarKits(config([trio]), catalogo, "beautynow");
  const linhas = expandirKit({ sku: "x", titulo: "Trio", quantidade: 1, precoCentavos: kit.variantes[0].precoPor }, kit.kit.itens);
  const mag = linhas.find((l) => l.sku === "RIT437").precoCentavos;
  assert.ok(Math.abs(mag - 4619 * 0.85) <= 1);
});
