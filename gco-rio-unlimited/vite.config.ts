import { defineConfig } from "vite";

// base relativa: o build funciona em qualquer subpasta de hospedagem.
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        // separa o motor do código do jogo para melhorar o cache entre versões
        manualChunks(id: string) {
          if (id.includes("@babylonjs/havok")) return "havok";
          if (id.includes("@babylonjs")) return "babylon";
          return undefined;
        },
      },
    },
  },
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node" },
} as never);
