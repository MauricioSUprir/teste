/**
 * Recarregar a página pedindo tudo de novo ao servidor. O parâmetro novo no
 * endereço passa por cima da página guardada no cache (o servidor do site
 * guarda a página por alguns minutos depois de cada atualização, e os arquivos
 * do jogo mudam de nome a cada versão).
 */
export function reloadFresh(): void {
  const u = new URL(location.href);
  u.searchParams.set("r", Date.now().toString(36));
  location.replace(u.toString());
}

const KEY = "gco.recarregou";

/**
 * Recarrega uma vez só: se já recarregou há menos de 1 minuto, não tenta de
 * novo (evita ficar recarregando sem parar) e devolve false.
 */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  reloadFresh();
  return true;
}
