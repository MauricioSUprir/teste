import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Selo de versão de cada arquivo de public/ (hash do conteúdo). O código usa
 * em assetUrl() e o index.html recebe nos ícones; quando um arquivo muda, o
 * endereço muda, e o cache longo do site nunca entrega versão velha.
 */
function publicAssetVersions(dir = "public"): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, e.name);
      if (e.isDirectory()) walk(full);
      else out[relative(dir, full).split("\\").join("/")] = createHash("sha256").update(readFileSync(full)).digest("hex").slice(0, 10);
    }
  };
  walk(dir);
  return out;
}

const ASSET_VERSIONS = publicAssetVersions();

function stampHtmlAssets(): Plugin {
  return {
    name: "gco-stamp-html-assets",
    transformIndexHtml: (html) =>
      html.replace(/(href|src)="\.\/((?:marca|textures|intro)\/[^"?]+)"/g, (m, attr: string, file: string) =>
        ASSET_VERSIONS[file] ? `${attr}="./${file}?v=${ASSET_VERSIONS[file]}"` : m,
      ),
  };
}

// base relativa: o build funciona em qualquer subpasta de hospedagem.
export default defineConfig({
  base: "./",
  define: { __ASSET_VERSIONS__: JSON.stringify(ASSET_VERSIONS) },
  plugins: [stampHtmlAssets()],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        // Separa o motor do código do jogo (melhor cache entre versões), mas
        // deixa de fora o que é importado sob demanda (WebGPU, shaders da
        // atmosfera): esses viram arquivos próprios, baixados só quando usados.
        manualChunks(id: string, meta: { getModuleInfo: (id: string) => { dynamicImporters: readonly string[]; importers: readonly string[] } | null }) {
          if (id.includes("@babylonjs/havok")) return "havok";
          if (!id.includes("@babylonjs")) return undefined;
          // shaders GLSL (WebGL2) vão junto do motor: evita dezenas de downloads
          // pequenos em sequência durante o carregamento
          if (id.includes("/Shaders/") || id.includes("/ShadersInclude/")) return "babylon";
          const info = meta.getModuleInfo(id);
          if (info && info.importers.length === 0 && info.dynamicImporters.length > 0) return undefined;
          return "babylon";
        },
      },
    },
  },
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node" },
} as never);
