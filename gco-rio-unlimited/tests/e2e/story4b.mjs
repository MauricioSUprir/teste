// Capítulo 4, parte 2 (CI: um job próprio): as missões 18 e 19, "Cerco" e
// "A serra" (a blitz do Brandão). Ver tests/e2e/story4.mjs.
process.env.GCO_PARTE = "serra";
await import("./story4.mjs");
