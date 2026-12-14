"use client";

/**
 * Escada de preços da Be2Beauty (lib/escada.ts) na tela: barra de progresso
 * da faixa, simulador antes do checkout, quadro por produto e resumo da escada.
 * Tudo em centavos; a formatação fica só aqui na borda.
 */
import { useState } from "react";
import Link from "next/link";
import { copy } from "@/lib/copy";
import { DESCONTO_PIX_PCT, formatarPreco, precoPix } from "@/lib/preco";
import { FAIXAS, descontoPct, faixaDe, proximaFaixa, precoNaFaixa, type Faixa } from "@/lib/escada";

const t = copy.escada;
const TETO_SIMULADOR = 12_000_00;

/** degraus da escada (marcadores) com a faixa atual em destaque */
function Degraus({ atual }: { atual: Faixa }) {
  return (
    <ol className="mt-2 grid grid-cols-5 gap-1" aria-hidden="true">
      {FAIXAS.map((f) => {
        const ativo = f.minimoCentavos <= atual.minimoCentavos;
        return (
          <li key={f.nome} className="text-center">
            <span className={`block h-1.5 rounded-[40px] ${ativo ? "bg-roxo" : "bg-linha"}`} />
            <span className={`num mt-1 block text-[0.6875rem] leading-tight ${f === atual ? "font-bold text-roxo" : "text-grafite"}`}>
              {descontoPct(f) > 0 ? `−${descontoPct(f)}%` : "padrão"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** "Você está na Tabela X · faltam R$ Y para a Tabela Z" */
export function BarraEscada({ subtotalPadraoCentavos }: { subtotalPadraoCentavos: number }) {
  const atual = faixaDe(subtotalPadraoCentavos);
  const proxima = proximaFaixa(subtotalPadraoCentavos);
  const pct = proxima
    ? Math.min(100, ((subtotalPadraoCentavos - atual.minimoCentavos) / (proxima.minimoCentavos - atual.minimoCentavos)) * 100)
    : 100;
  return (
    <div className="rounded-[8px] bg-superficie p-3" aria-live="polite">
      <p className="text-[0.875rem] font-semibold text-tinta">{t.voceEsta(atual.nome, descontoPct(atual))}</p>
      <p className={`mt-0.5 text-[0.8125rem] ${proxima ? "text-grafite" : "font-medium text-sucesso"}`}>
        {proxima
          ? t.faltam(formatarPreco(proxima.minimoCentavos - subtotalPadraoCentavos), proxima.nome, descontoPct(proxima))
          : t.topo(atual.nome, descontoPct(atual))}
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-[40px] bg-linha"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={proxima ? t.faltam("", proxima.nome, descontoPct(proxima)) : atual.nome}
      >
        <div className="h-full rounded-[40px] bg-roxo transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <Degraus atual={atual} />
    </div>
  );
}

/**
 * Simulador: o cliente arrasta o valor do pedido e vê a tabela, quanto pagaria,
 * no Pix, a economia e quanto falta adicionar. Começa na próxima faixa.
 */
export function SimuladorEscada({ subtotalPadraoCentavos }: { subtotalPadraoCentavos: number }) {
  const inicial = proximaFaixa(subtotalPadraoCentavos)?.minimoCentavos ?? Math.max(subtotalPadraoCentavos, 1_000_00);
  const [valor, setValor] = useState(Math.min(TETO_SIMULADOR, inicial));
  const faixa = faixaDe(valor);
  const paga = precoNaFaixa(valor, faixa);
  const pix = precoPix(paga);
  const falta = valor - subtotalPadraoCentavos;
  return (
    <details className="group rounded-[8px] border border-roxo/25 bg-white p-3">
      <summary className="flex cursor-pointer list-none items-center justify-between text-[0.875rem] font-semibold text-roxo">
        {t.simularTitulo}
        <span className="transition-transform group-open:rotate-180" aria-hidden="true">⌄</span>
      </summary>
      <p className="mt-1 text-[0.75rem] text-grafite">{t.simularAjuda}</p>
      <label className="mt-3 block text-[0.75rem] text-grafite" htmlFor="simulador-escada">
        {t.simularPedido}: <strong className="num text-[0.9375rem] text-tinta">{formatarPreco(valor)}</strong>
      </label>
      <input
        id="simulador-escada"
        type="range"
        min={0}
        max={TETO_SIMULADOR}
        step={100_00}
        value={valor}
        onChange={(e) => setValor(Number(e.target.value))}
        className="mt-1 w-full accent-[var(--cor-roxo,#1f2a6b)]"
      />
      <Degraus atual={faixa} />
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[0.8125rem]">
        <dt className="text-grafite">{t.simularTabela}</dt>
        <dd className="text-right font-semibold text-tinta">
          {faixa.nome}
          {descontoPct(faixa) > 0 && <span className="num text-roxo"> (−{descontoPct(faixa)}%)</span>}
        </dd>
        <dt className="text-grafite">{t.simularPaga}</dt>
        <dd className="num text-right font-semibold text-tinta">{formatarPreco(paga)}</dd>
        <dt className="text-sucesso">{t.simularPix(DESCONTO_PIX_PCT)}</dt>
        <dd className="num text-right font-semibold text-sucesso">{formatarPreco(pix)}</dd>
        <dt className="text-grafite">{t.simularEconomia}</dt>
        <dd className="num text-right font-semibold text-roxo">{formatarPreco(valor - pix)}</dd>
      </dl>
      <p className="mt-2 text-[0.75rem] font-medium text-tinta">
        {falta > 0 ? t.simularAdicionar(formatarPreco(falta)) : t.simularJaTem}
      </p>
    </details>
  );
}

/** quadro da página do produto: preço desse item em cada tabela + Pix */
export function TabelaEscadaProduto({ precoPadraoCentavos }: { precoPadraoCentavos: number }) {
  return (
    <div className="mt-4 rounded-[8px] border border-roxo/20 bg-superficie p-3">
      <p className="text-[0.875rem] font-semibold text-tinta">{t.produtoTitulo}</p>
      <table className="mt-2 w-full text-[0.8125rem]">
        <tbody>
          {FAIXAS.map((f) => (
            <tr key={f.nome} className="border-t border-linha first:border-0">
              <td className="py-1 text-grafite">
                {f.minimoCentavos === 0 ? f.nome : `${f.nome} · ${t.acimaDe(formatarPreco(f.minimoCentavos))}`}
              </td>
              <td className="num py-1 text-right font-semibold text-tinta">
                {formatarPreco(precoNaFaixa(precoPadraoCentavos, f))}
                {descontoPct(f) > 0 && <span className="ml-1 text-[0.75rem] font-medium text-roxo">−{descontoPct(f)}%</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[0.75rem] text-grafite">
        {t.produtoNota} <span className="font-medium text-sucesso">{t.produtoPix(DESCONTO_PIX_PCT)}</span>
      </p>
    </div>
  );
}

/** resumo da escada (home e tela do cadastro aprovado) */
export function EscadaResumo({ titulo, texto, cta }: { titulo?: string; texto?: string; cta?: string }) {
  const maximo = descontoPct(FAIXAS[FAIXAS.length - 1]);
  return (
    <section className="rounded-[8px] border border-roxo/20 bg-gradient-to-r from-[#eef3fc] to-[#f5f1fb] p-4 md:p-5">
      <h2 className="text-[1.0625rem] font-bold text-tinta md:text-[1.125rem]">{titulo ?? t.titulo}</h2>
      <p className="mt-1 text-[0.875rem] text-grafite">{texto ?? t.subtitulo(maximo, DESCONTO_PIX_PCT)}</p>
      <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {FAIXAS.map((f, i) => (
          <li key={f.nome} className="rounded-[8px] bg-white/80 px-3 py-2 text-center shadow-sm">
            <span className="num block text-[1.125rem] font-black text-roxo">{descontoPct(f) > 0 ? `−${descontoPct(f)}%` : "Padrão"}</span>
            <span className="block text-[0.75rem] font-semibold text-tinta">{f.nome}</span>
            <span className="num block text-[0.6875rem] text-grafite">
              {i === 0 ? t.ate(formatarPreco(FAIXAS[1].minimoCentavos - 1)) : t.acimaDe(formatarPreco(f.minimoCentavos))}
            </span>
          </li>
        ))}
      </ol>
      {cta && (
        <Link
          href="/marcas"
          className="mt-4 inline-flex h-10 items-center rounded-[40px] bg-roxo px-5 text-[0.875rem] font-semibold text-white hover:bg-roxo-escuro"
        >
          {cta}
        </Link>
      )}
    </section>
  );
}
