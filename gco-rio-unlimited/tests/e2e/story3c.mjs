// Capítulo 3, parte 3 (CI: um job próprio): o assalto ao Banco Maré Alta na
// marra, de dia. Ver tests/e2e/story3.mjs.
process.env.GCO_PARTE = "marra";
await import("./story3.mjs");
