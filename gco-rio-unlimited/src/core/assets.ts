/**
 * Endereço de um arquivo de public/ com o selo da versão do conteúdo
 * (`?v=<hash>`). O selo é calculado no build (vite.config.ts): quando o arquivo
 * muda, o endereço muda, e o navegador baixa o novo. Assim o site pode mandar
 * o navegador guardar esses arquivos por muito tempo (deploy/cache-headers.json)
 * e a segunda visita abre sem baixar texturas e vídeo de novo.
 */
export function assetUrl(path: string): string {
  const clean = path.replace(/^\.?\//, "");
  const v = __ASSET_VERSIONS__[clean];
  return v ? `./${clean}?v=${v}` : `./${clean}`;
}
