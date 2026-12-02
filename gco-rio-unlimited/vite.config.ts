import { defineConfig } from "vite";

// base relativa: o build funciona em qualquer subpasta de hospedagem.
export default defineConfig({
  base: "./",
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
