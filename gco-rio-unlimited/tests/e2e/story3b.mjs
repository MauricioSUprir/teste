// Capítulo 3, parte 2 (CI: um job próprio): o assalto ao Banco Maré Alta em
// silêncio, de madrugada. Ver tests/e2e/story3.mjs.
process.env.GCO_PARTE = "silencioso";
await import("./story3.mjs");
