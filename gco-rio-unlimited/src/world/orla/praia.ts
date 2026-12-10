/**
 * Medidas da praia (v0.23.0, "praia maior"). Antes a areia ia de z = 0 (o
 * calçadão) até a beira em z = -58 e de x = -420 a 420; agora a beira está
 * 30 m mais longe (z = -88) e a areia vai de -520 a 520, até as pedras das
 * pontas (a leste, logo antes da Pedra do Farol).
 *
 * Tudo o que fica na beira (linha d'água, vai e vem, areia molhada, ondas
 * que diminuem perto da praia, pessoas na água, nado) andou junto os mesmos
 * 30 m mar adentro: `SHORE_SHIFT` é esse deslocamento. Sem dependências, para
 * o mundo, o desenho e a interface usarem o mesmo número.
 */
export const PRAIA = {
  /** z da beira da areia (onde a areia termina embaixo d'água rasa). */
  edge: -88,
  /** Meia largura da areia (|x| até aqui). */
  half: 520,
} as const;

/** Quanto a beira andou mar adentro desde a praia antiga (beira em -58). */
export const SHORE_SHIFT = PRAIA.edge + 58;

/** z onde a água parada (-0,42 m) encontra a areia (antes -51,9). */
export const SHORE_LINE_Z = -51.9 + SHORE_SHIFT;
