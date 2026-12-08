#!/usr/bin/env node
/**
 * Monta a foto de cada combo (apps/storefront/src/lib/catalogo/kits.json):
 * as fotos principais dos produtos de dentro, lado a lado sobre fundo branco
 * (um pote por unidade, até 4). Grava apps/storefront/public/kits/<slug>.webp
 * e preenche o campo "imagem" do kit.
 *
 *   node scripts/fotos-dos-kits.mjs
 *
 * Rodar de novo quando entrar kit novo. Usa o sharp que vem com o Next.js.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ARQ_KITS = join(RAIZ, "apps/storefront/src/lib/catalogo/kits.json");
const catalogo = JSON.parse(readFileSync(join(RAIZ, "apps/storefront/src/lib/catalogo/dados-hub.json"), "utf8"));
const config = JSON.parse(readFileSync(ARQ_KITS, "utf8"));
const SAIDA = join(RAIZ, "apps/storefront/public/kits");
mkdirSync(SAIDA, { recursive: true });

const LADO = 1000;
const fotoDoSku = new Map();
for (const p of catalogo.produtos) {
  const foto = p.imagens?.[0];
  if (!foto) continue;
  const url = /^\d+$/.test(foto) ? `${catalogo.baseImagem}${foto}` : foto;
  for (const v of p.variantes) fotoDoSku.set(String(v.sku), url);
}

const cache = new Map();
async function baixar(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      (async () => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        // tira a borda branca para os potes ficarem do mesmo tamanho na montagem
        return sharp(Buffer.from(await r.arrayBuffer())).flatten({ background: "#ffffff" }).trim({ threshold: 12 }).png().toBuffer();
      })()
    );
  }
  return cache.get(url);
}

for (const kit of config.kits) {
  const urls = kit.itens.flatMap((i) => Array(i.quantidade).fill(fotoDoSku.get(String(i.sku))));
  if (urls.some((u) => !u)) {
    console.log(`sem foto: ${kit.slug}`);
    continue;
  }
  const mostrar = urls.slice(0, 4);
  const n = mostrar.length;
  const espaco = 16;
  try {
    // todos na mesma altura; se a fileira passar da largura, encolhe tudo junto
    const alturaAlvo = n === 1 ? 760 : 640;
    const brutas = await Promise.all(
      mostrar.map(async (u) => sharp(await baixar(u)).resize({ height: alturaAlvo }).png().toBuffer({ resolveWithObject: true }))
    );
    const larguraFileira = brutas.reduce((t, p) => t + p.info.width, 0) + espaco * (n - 1);
    const escala = Math.min(1, (LADO - 60) / larguraFileira);
    const pecas = await Promise.all(
      brutas.map(async (p) =>
        escala < 1
          ? sharp(p.data).resize({ width: Math.max(1, Math.floor(p.info.width * escala)) }).png().toBuffer({ resolveWithObject: true })
          : p
      )
    );
    const altura = Math.max(...pecas.map((p) => p.info.height));
    // todos apoiados na mesma linha de base, centralizados na foto
    const base = Math.round((LADO + altura) / 2);
    const total = pecas.reduce((t, p) => t + p.info.width, 0) + Math.round(espaco * escala) * (n - 1);
    let x = Math.round((LADO - total) / 2);
    const camadas = pecas.map((p) => {
      const camada = { input: p.data, left: x, top: base - p.info.height };
      x += p.info.width + Math.round(espaco * escala);
      return camada;
    });
    await sharp({ create: { width: LADO, height: LADO, channels: 3, background: "#ffffff" } })
      .composite(camadas)
      .webp({ quality: 82 })
      .toFile(join(SAIDA, `${kit.slug}.webp`));
    kit.imagem = `/kits/${kit.slug}.webp`;
    console.log(`ok ${kit.slug} (${n} potes)`);
  } catch (erro) {
    console.log(`falhou ${kit.slug}: ${erro.message}`);
  }
}
writeFileSync(ARQ_KITS, JSON.stringify(config, null, 2) + "\n");
