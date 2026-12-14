"use client";

/**
 * Linhas (coleções) da marca na página da marca — 14/12/2026, pedido do Mauricio:
 * ao escolher uma marca, ver quais linhas ela tem e filtrar por elas.
 * A linha vem do Hub (ecom.produto_linha). Sem linhas, mostra só a grade.
 */
import { useMemo, useState } from "react";
import type { Produto } from "@/lib/catalogo/tipos";
import { copy } from "@/lib/copy";
import { GradeFiltrada } from "./GradeFiltrada";

export function LinhasDaMarca({ produtos, marca }: { produtos: Produto[]; marca: string }) {
  const [linha, setLinha] = useState<string | null>(null);
  const linhas = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of produtos) if (p.linha) m.set(p.linha, (m.get(p.linha) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
  }, [produtos]);
  const visiveis = linha ? produtos.filter((p) => p.linha === linha) : produtos;

  return (
    <>
      {linhas.length > 1 && (
        <nav aria-label={copy.linhasMarca.linhasTitulo} className="mb-5 rounded-[8px] bg-[#f4f2fa] p-3 md:p-4">
          <p className="text-[0.8125rem] font-semibold uppercase tracking-wide text-roxo">{copy.linhasMarca.linhasTitulo}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            <li>
              <button
                type="button"
                onClick={() => setLinha(null)}
                aria-pressed={linha === null}
                className={`rounded-[40px] border px-3 py-1.5 text-[0.875rem] transition-colors ${
                  linha === null ? "border-roxo bg-roxo text-white" : "border-roxo/25 bg-white text-tinta hover:border-roxo"
                }`}
              >
                {copy.linhasMarca.todasLinhas} <span className="num opacity-70">({produtos.length})</span>
              </button>
            </li>
            {linhas.map(([nome, n]) => (
              <li key={nome}>
                <button
                  type="button"
                  onClick={() => setLinha(linha === nome ? null : nome)}
                  aria-pressed={linha === nome}
                  className={`rounded-[40px] border px-3 py-1.5 text-[0.875rem] transition-colors ${
                    linha === nome ? "border-roxo bg-roxo text-white" : "border-roxo/25 bg-white text-tinta hover:border-roxo"
                  }`}
                >
                  {nome} <span className="num opacity-70">({n})</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <GradeFiltrada key={linha ?? "todas"} produtos={visiveis} marca={linha ? undefined : marca} />
    </>
  );
}
