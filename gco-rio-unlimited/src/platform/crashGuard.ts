/**
 * Proteção contra a página que fecha sozinha. No iPhone, quando falta
 * memória, o Safari fecha a página e mostra "um problema ocorreu
 * repetidamente"; como a qualidade escolhida fica salva, ela fecharia de novo
 * toda vez que abrisse. Aqui o jogo marca a sessão como aberta enquanto está
 * na tela e como fechada quando a página sai (troca de aba ou de app, fechar).
 * Se ao abrir a última sessão ficou aberta, a página caiu: a qualidade baixa.
 */
import { QUALITY_LEVELS, type QualityLevel } from "../render/quality";
import type { PostFxMode, Settings } from "../core/settings";
import { storage } from "./storage";

const KEY = "sessao";

interface SessionMark {
  open: boolean;
  level: QualityLevel;
  postFx: PostFxMode;
}

/** O jogo está na tela com esta configuração. */
export function sessionOpen(level: QualityLevel, postFx: PostFxMode): void {
  storage.save(KEY, { open: true, level, postFx } satisfies SessionMark);
}

/** A página saiu da tela do jeito normal (troca de aba ou de app, fechar). */
export function sessionClosed(): void {
  const m = storage.load<SessionMark>(KEY);
  if (m && m.open) storage.save(KEY, { ...m, open: false });
}

/** Esquece a marca (abrir no modo seguro). */
export function sessionForget(): void {
  storage.save(KEY, null);
}

/** Configuração com que a página caiu da última vez (null se fechou normal). */
export function lastSessionCrashed(): { level: QualityLevel; postFx: PostFxMode } | null {
  const m = storage.load<SessionMark>(KEY);
  if (!m || m.open !== true || !QUALITY_LEVELS.includes(m.level)) return null;
  const postFx = m.postFx === "simples" || m.postFx === "desligado" ? m.postFx : "completo";
  return { level: m.level, postFx };
}

/**
 * O que mudar depois que a página caiu com a qualidade `crashed`: desce para
 * a automática do aparelho (ou um nível abaixo, se já estava nela ou abaixo).
 * No Baixo, desliga os efeitos de imagem. Null: não há mais o que baixar.
 */
export function downgradeAfterCrash(
  crashed: QualityLevel,
  postFx: PostFxMode,
  autoLevel: QualityLevel,
): Pick<Settings, "quality" | "postFx"> & { level: QualityLevel } | null {
  const i = QUALITY_LEVELS.indexOf(crashed);
  const auto = QUALITY_LEVELS.indexOf(autoLevel);
  if (i > 0) {
    const to = Math.min(i - 1, auto);
    const level = QUALITY_LEVELS[to]!;
    return { quality: to === auto ? "auto" : level, postFx, level };
  }
  if (postFx !== "desligado") return { quality: "low", postFx: postFx === "completo" ? "simples" : "desligado", level: "low" };
  return null;
}
