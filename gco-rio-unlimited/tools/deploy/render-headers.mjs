// Aplica as regras de cache de deploy/cache-headers.json no site do Render.
// Uso: RENDER_API_KEY=... node tools/deploy/render-headers.mjs [--dry-run]
// (Numa sessão em que a chave já é injetada pela rede, a variável pode faltar;
// atrás de um proxy, rode com NODE_USE_ENV_PROXY=1 para o fetch do Node usá-lo.)
//
// Só mexe em cabeçalhos que aparecem no arquivo: os de mesmo caminho e nome
// com valor diferente são trocados; os que faltam são criados.
import fs from "node:fs";

const SERVICE = process.env.RENDER_SERVICE_ID ?? "srv-dc88kc0m7kps73dfe2cg";
const API = `https://api.render.com/v1/services/${SERVICE}/headers`;
const dry = process.argv.includes("--dry-run");
const auth = { Authorization: `Bearer ${process.env.RENDER_API_KEY ?? "injetada-pela-rede"}`, Accept: "application/json" };

async function call(method, url, body) {
  const res = await fetch(url, { method, headers: { ...auth, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const wanted = JSON.parse(fs.readFileSync(new URL("../../deploy/cache-headers.json", import.meta.url), "utf8")).rules;
const current = (await call("GET", `${API}?limit=100`)).map((e) => e.header ?? e);
const key = (h) => `${h.path} ${h.name.toLowerCase()}`;

for (const w of wanted) {
  const same = current.filter((c) => key(c) === key(w));
  if (same.some((c) => c.value === w.value)) {
    console.log(`ok       ${w.path}  ${w.name}: ${w.value}`);
    continue;
  }
  for (const old of same) {
    console.log(`remover  ${old.path}  ${old.name}: ${old.value}`);
    if (!dry) await call("DELETE", `${API}/${old.id}`);
  }
  console.log(`criar    ${w.path}  ${w.name}: ${w.value}`);
  if (!dry) await call("POST", API, { path: w.path, name: w.name, value: w.value });
}
