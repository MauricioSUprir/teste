// Capítulo 4, parte 3 (CI: um job próprio): o voo final no Garça, nos
// finais "sumir" e "dividir". Ver tests/e2e/story4.mjs.
process.env.GCO_PARTE = "voo";
await import("./story4.mjs");
