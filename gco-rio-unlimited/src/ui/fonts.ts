/**
 * Fontes do jogo (as mesmas do ui.css): Big Shoulders Display nos títulos e
 * Barlow na leitura. Para desenhar em canvas (minimapa, mapa grande).
 */
export const FONT_TEXT = `Barlow, "Segoe UI", system-ui, sans-serif`;
export const FONT_DISPLAY = `"Big Shoulders Display", "Arial Narrow", Impact, sans-serif`;

/**
 * O navegador só baixa uma fonte quando algum texto da página a usa; o canvas
 * não conta. Pede todas logo no começo para o minimapa e o mapa já saírem com
 * elas. Resolve quando chegam (ou na hora, se o navegador não souber esperar).
 */
export function preloadFonts(): Promise<void> {
  const fonts = typeof document !== "undefined" ? document.fonts : undefined;
  if (!fonts?.load) return Promise.resolve();
  const faces = [500, 600, 700, 800].map((w) => `${w} 16px Barlow`).concat([800, 900].map((w) => `${w} 16px "Big Shoulders Display"`));
  return Promise.all(faces.map((f) => fonts.load(f).catch(() => []))).then(() => undefined);
}
