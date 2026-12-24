"use client";

import { EscadaResumo } from "@/components/b2b/EscadaPreco";
import { ESCADA_ATIVA } from "@/lib/escada";

/**
 * Cadastro profissional da Be2Beauty — formulário de CNPJ e painel de
 * situação. Aprovação acontece no painel do admin; aqui o profissional
 * acompanha e, quando aprovado, os preços liberam neste navegador.
 */
import { useState } from "react";
import { copy } from "@/lib/copy";
import { useB2B } from "@/lib/b2b/contexto";
import { cadastrarB2B } from "@/lib/servidor";
import { gravarConsentimento, lerConsentimento, registrar as registrarEvento } from "@/lib/rastreio";
import { metaConfigurado } from "@/lib/meta";
import { LOJA } from "@/lib/loja";
import { CheckAnimado, celebrar } from "@/components/efeitos/Vidro";

/** validação oficial de CNPJ (mesma regra do servidor) */
function cnpjValido(cnpj: string): boolean {
  const d = cnpj.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (tamanho: number) => {
    const pesos =
      tamanho === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

function formatarCnpj(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/**
 * Be2Beauty (landing dos anúncios, 02/12/2026): formulário curto — CNPJ e
 * WhatsApp. O servidor só exige o CNPJ válido e pega a razão social na
 * Receita; nome e e-mail ficam opcionais. Bradeco segue com o formulário cheio.
 */
const FORM_CURTO = LOJA.id === "be2beauty";

const classeCampo =
  "h-12 w-full rounded-[4px] border border-linha bg-white px-3 text-[0.9375rem] outline-none focus:border-violeta";

export function CadastroProfissional() {
  const { status, cnpj, registrar, verificar, limpar } = useB2B();
  const [form, setForm] = useState({ cnpj: "", razao: "", nome: "", email: "", whatsapp: "" });
  const [enviando, setEnviando] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  // aceite opcional de marketing (LGPD): desmarcado por padrão; marcado, vale
  // como o aceite de "Marketing" do aviso de cookies e libera o pixel da Meta
  const [aceitaOfertas, setAceitaOfertas] = useState(false);
  // "cadastro_b2b_aberto": 1x por visita, quando a pessoa entra no campo do CNPJ (24/12/2026)
  const [abriu, setAbriu] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const digitos = form.cnpj.replace(/\D/g, "");
    if (!cnpjValido(digitos)) {
      setErro(copy.b2b.cnpjInvalido);
      return;
    }
    setEnviando(true);
    const resultado = await cadastrarB2B({ ...form, cnpj: digitos });
    setEnviando(false);
    if (!resultado.ok) {
      setErro(resultado.erro ?? copy.b2b.falha);
      return;
    }
    registrar(digitos, resultado.status ?? "pendente");
    // o aceite entra ANTES do evento: assim o CompleteRegistration/Lead já sai
    // para a Meta. Sem o aceite, nada vai para a Meta (só o contador anônimo).
    if (aceitaOfertas) gravarConsentimento(lerConsentimento()?.desempenho ?? false, true);
    // 24/12/2026: Lead/CompleteRegistration (via "cadastro_b2b") SÓ quando o servidor
    // confirma cadastro NOVO; CNPJ que já existia não conta como lead para a Meta.
    // Servidor antigo (sem o campo "novo") segue contando, como antes.
    if (resultado.novo !== false) registrarEvento("cadastro_b2b", { status: resultado.status ?? "pendente" });
    setEnviado(true);
    celebrar(resultado.status === "aprovado" ? "liberado" : "cadastro");
  }

  // já tem CNPJ neste navegador → painel de situação
  if (cnpj) {
    return (
      <div className="rounded-[8px] border border-linha bg-superficie p-6">
        <h2 className="font-titulo text-[1.25rem] font-semibold text-tinta">
          {copy.b2b.statusTitulo}
        </h2>
        {enviado && (
          <p role="status" className="mt-2 flex items-center gap-2 text-[0.9375rem] font-medium text-sucesso">
            <CheckAnimado />
            {status === "aprovado" ? copy.b2b.enviadoLiberado : copy.b2b.enviadoOk}
          </p>
        )}
        <p className="num mt-3 text-[0.9375rem] text-grafite">CNPJ {formatarCnpj(cnpj)}</p>
        <p className="mt-2 text-[1.0625rem] font-semibold text-tinta" aria-live="polite">
          {status === "aprovado"
            ? copy.b2b.statusAprovado
            : status === "recusado"
              ? copy.b2b.statusRecusado
              : copy.b2b.statusPendente}
        </p>
        {status === "aprovado" && ESCADA_ATIVA && (
          <div className="mt-4">
            <EscadaResumo titulo={copy.escada.cadastroTitulo} texto={copy.escada.cadastroTexto} cta={copy.escada.cadastroCta} />
          </div>
        )}
        {status !== "aprovado" && (
          <p className="mt-1 text-[0.875rem] text-grafite">
            {status === "recusado" ? copy.b2b.recusado : copy.b2b.aguardandoAprovacao}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          {status !== "aprovado" && (
            <button
              type="button"
              disabled={verificando}
              onClick={async () => {
                setVerificando(true);
                await verificar();
                setVerificando(false);
              }}
              className="h-11 rounded-[40px] bg-roxo px-5 text-[0.875rem] font-semibold text-white hover:bg-roxo-escuro disabled:opacity-60"
            >
              {verificando ? "Verificando…" : copy.b2b.verificarNovamente}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              limpar();
              setEnviado(false);
            }}
            className="h-11 rounded-[40px] border border-linha px-5 text-[0.875rem] font-medium text-grafite hover:border-roxo"
          >
            {copy.b2b.trocarCnpj}
          </button>
        </div>
      </div>
    );
  }

  const campoCnpj = (
    <label className="block sm:col-span-2">
      <span className="text-[0.875rem] font-medium text-tinta">{copy.b2b.cnpj}</span>
      <input
        type="text"
        inputMode="numeric"
        required
        autoComplete="off"
        placeholder="00.000.000/0000-00"
        value={form.cnpj}
        onChange={(e) => setForm({ ...form, cnpj: formatarCnpj(e.target.value) })}
        onFocus={() => {
          if (abriu) return;
          setAbriu(true);
          registrarEvento("cadastro_b2b_aberto");
        }}
        className={`${classeCampo} num mt-1`}
      />
    </label>
  );
  const campoWhatsapp = (
    <label className={FORM_CURTO ? "block sm:col-span-2" : "block"}>
      <span className="text-[0.875rem] font-medium text-tinta">{copy.b2b.whatsapp}</span>
      <input
        type="tel"
        required
        autoComplete="tel"
        inputMode="tel"
        placeholder="(21) 99999-9999"
        value={form.whatsapp}
        onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
        className={`${classeCampo} num mt-1`}
      />
      {FORM_CURTO && <span className="mt-1 block text-[0.75rem] text-cinza">{copy.b2b.whatsappAjuda}</span>}
    </label>
  );
  const campoNome = (obrigatorio: boolean) => (
    <label className="block">
      <span className="text-[0.875rem] font-medium text-tinta">{copy.b2b.nomeResponsavel}</span>
      <input
        type="text"
        required={obrigatorio}
        autoComplete="name"
        value={form.nome}
        onChange={(e) => setForm({ ...form, nome: e.target.value })}
        className={`${classeCampo} mt-1`}
      />
    </label>
  );
  const campoEmail = (obrigatorio: boolean) => (
    <label className="block sm:col-span-2">
      <span className="text-[0.875rem] font-medium text-tinta">{copy.b2b.email}</span>
      <input
        type="email"
        required={obrigatorio}
        autoComplete="email"
        inputMode="email"
        placeholder="voce@empresa.com.br"
        value={form.email}
        onChange={(e) => setForm({ ...form, email: e.target.value })}
        className={`${classeCampo} mt-1`}
      />
    </label>
  );

  return (
    <form id="cadastro" onSubmit={enviar} className="scroll-mt-24 rounded-[8px] border border-linha p-4 sm:p-6">
      {FORM_CURTO ? (
        <div className="grid gap-4">
          {campoCnpj}
          {campoWhatsapp}
          <details className="text-[0.875rem]">
            <summary className="cursor-pointer font-medium text-violeta underline">{copy.b2b.maisDados}</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {campoNome(false)}
              {campoEmail(false)}
            </div>
          </details>
          {metaConfigurado() && (
            <label className="flex items-start gap-2.5 text-[0.8125rem] leading-snug text-grafite">
              <input
                type="checkbox"
                checked={aceitaOfertas}
                onChange={(e) => setAceitaOfertas(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-roxo)]"
              />
              <span>
                {copy.b2b.aceiteOfertas}.{" "}
                <span className="text-cinza">{copy.b2b.aceiteOfertasAjuda}</span>
              </span>
            </label>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {campoCnpj}
          <label className="block sm:col-span-2">
            <span className="text-[0.875rem] font-medium text-tinta">{copy.b2b.razaoSocial}</span>
            <input
              type="text"
              required
              value={form.razao}
              onChange={(e) => setForm({ ...form, razao: e.target.value })}
              className={`${classeCampo} mt-1`}
            />
          </label>
          {campoNome(true)}
          {campoWhatsapp}
          {campoEmail(true)}
        </div>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-[0.875rem] font-medium text-erro">
          {erro}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="mt-5 h-12 w-full rounded-[40px] bg-roxo text-[1rem] font-semibold text-white hover:bg-roxo-escuro disabled:opacity-60 sm:w-auto sm:px-8"
      >
        {enviando ? copy.b2b.enviando : FORM_CURTO ? copy.b2b.enviarCurto : copy.b2b.enviar}
      </button>
      {enviando && (
        <p className="mt-2 text-[0.8125rem] text-cinza">{copy.conta.aguardeServidor}</p>
      )}
    </form>
  );
}
