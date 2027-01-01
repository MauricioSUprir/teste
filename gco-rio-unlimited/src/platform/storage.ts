/**
 * Armazenamento local com tolerância a falhas (modo privado, cota cheia,
 * WebViews restritas). No Electron/Capacitor será trocado por arquivo.
 */
const PREFIX = "gco.";

export const storage = {
  load<T>(key: string): T | null {
    try {
      const raw = globalThis.localStorage?.getItem(PREFIX + key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
  save(key: string, value: unknown): boolean {
    try {
      globalThis.localStorage?.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
};
