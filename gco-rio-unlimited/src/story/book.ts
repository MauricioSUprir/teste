/**
 * A história inteira (v0.35.0): os capítulos em ordem, com a frase do fim de
 * cada um; os contatos, com os assuntos de cada capítulo nas conversas; e as
 * missões de todos os capítulos.
 */
import type { Beat, Option } from "./dialogue";
import { CHAPTER_1, CONTACTS as CH1_CONTACTS, MISSIONS as CH1_MISSIONS, PROLOGUE } from "./chapter1";
import { CHAPTER_2, CH2_MISSIONS, CH2_TOPICS, HIDEOUT } from "./chapter2";
import { CHAPTER_3, CH3_MISSIONS, CH3_TOPICS, DEDE_CONTACT } from "./chapter3";
import { CHAPTER_4, CH4_MISSIONS, CH4_TOPICS, LIA_CONTACT, VANDO_GONE } from "./chapter4";
import type { ContactDef, MissionDef } from "./missions";

export { CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4, HIDEOUT, PROLOGUE };

/** Capítulos em ordem e o que a faixa diz quando cada um termina. */
export const CHAPTERS: ReadonlyArray<{ title: string; end: string }> = [
  { title: CHAPTER_1, end: "Começa o capítulo 2, Cais Velho: o Vando e o Cação têm serviço no porto." },
  { title: CHAPTER_2, end: "Começa o capítulo 3, Centro Antigo: a Dona Zélia sabe onde dorme o dinheiro do Vando." },
  { title: CHAPTER_3, end: "Começa o capítulo 4, A serra e o aeroporto: o Dedé conhece uma piloto." },
  { title: CHAPTER_4, end: "Fim da história. A cidade continua aberta: dá para jogar livre, refazer as missões e conversar com quem ficou." },
];

export const MISSIONS: readonly MissionDef[] = [...CH1_MISSIONS, ...CH2_MISSIONS, ...CH3_MISSIONS, ...CH4_MISSIONS];

/**
 * Põe assuntos novos numa conversa de assuntos (a escolha com `loop`), antes
 * da opção que encerra.
 */
export function withTopics(talk: readonly Beat[], extra: readonly Option[]): readonly Beat[] {
  if (!extra.length) return talk;
  return talk.map((b) => {
    if (!("choose" in b) || !b.loop) return b;
    const end = b.choose.findIndex((o) => o.end);
    const at = end < 0 ? b.choose.length : end;
    return { ...b, choose: [...b.choose.slice(0, at), ...extra, ...b.choose.slice(at)] };
  });
}

const topics = (id: string): readonly Option[] => [...(CH2_TOPICS[id] ?? []), ...(CH3_TOPICS[id] ?? []), ...(CH4_TOPICS[id] ?? [])];

/** Quem vai embora de vez no fim da história (o Vando, se o protagonista fica no lugar dele). */
const GONE: Readonly<Record<string, ContactDef["gone"]>> = { vando: VANDO_GONE };

export const CONTACTS: readonly ContactDef[] = [...CH1_CONTACTS, DEDE_CONTACT, LIA_CONTACT].map((c) => {
  const gone = c.gone ?? GONE[c.id];
  return { ...c, talk: withTopics(c.talk, topics(c.id)), ...(gone ? { gone } : {}) };
});
