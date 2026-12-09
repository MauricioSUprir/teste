/**
 * A história inteira (v0.34.0): os capítulos em ordem, com a frase do fim de
 * cada um; os contatos, com os assuntos de cada capítulo nas conversas; e as
 * missões de todos os capítulos.
 */
import type { Beat, Option } from "./dialogue";
import { CHAPTER_1, CONTACTS as CH1_CONTACTS, MISSIONS as CH1_MISSIONS, PROLOGUE } from "./chapter1";
import { CHAPTER_2, CH2_MISSIONS, CH2_TOPICS, HIDEOUT } from "./chapter2";
import { CHAPTER_3, CH3_MISSIONS, CH3_TOPICS, DEDE_CONTACT } from "./chapter3";
import type { ContactDef, MissionDef } from "./missions";

export { CHAPTER_1, CHAPTER_2, CHAPTER_3, HIDEOUT, PROLOGUE };

/** Capítulos em ordem e o que a faixa diz quando cada um termina. */
export const CHAPTERS: ReadonlyArray<{ title: string; end: string }> = [
  { title: CHAPTER_1, end: "Começa o capítulo 2, Cais Velho: o Vando e o Cação têm serviço no porto." },
  { title: CHAPTER_2, end: "Começa o capítulo 3, Centro Antigo: a Dona Zélia sabe onde dorme o dinheiro do Vando." },
  { title: CHAPTER_3, end: "A história continua no capítulo 4, A serra e o aeroporto, que ainda está sendo escrito." },
];

export const MISSIONS: readonly MissionDef[] = [...CH1_MISSIONS, ...CH2_MISSIONS, ...CH3_MISSIONS];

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

const topics = (id: string): readonly Option[] => [...(CH2_TOPICS[id] ?? []), ...(CH3_TOPICS[id] ?? [])];

export const CONTACTS: readonly ContactDef[] = [...CH1_CONTACTS, DEDE_CONTACT].map((c) => ({ ...c, talk: withTopics(c.talk, topics(c.id)) }));
