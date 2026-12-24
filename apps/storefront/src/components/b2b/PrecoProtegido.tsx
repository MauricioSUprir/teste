"use client";

/**
 * Gate de preço da Be2Beauty — mostra o conteúdo (preço/compra) só quando o
 * CNPJ do navegador está aprovado. No lugar do preço aparece o convite para
 * o cadastro profissional. No BeautyNow `liberado` é sempre true e o gate
 * é transparente.
 *
 * `comLink=false` para uso DENTRO de um <Link> (ex.: CardProduto) — HTML não
 * permite link dentro de link, então ali o convite é só texto e o clique do
 * card leva à PDP, onde o botão com link aparece.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { copy } from "@/lib/copy";
import { useB2B } from "@/lib/b2b/contexto";

export function PrecoProtegido({
  children,
  comLink = true,
  compacto = false,
  oculto = false,
  marca,
}: {
  children: React.ReactNode;
  comLink?: boolean;
  compacto?: boolean;
  /** travado, não mostra nada (ex.: botão de compra do card — o convite já aparece no preço) */
  oculto?: boolean;
  /** slug da marca do produto: o convite leva ao cadastro já com a marca (24/12/2026) */
  marca?: string;
}) {
  const { liberado, status } = useB2B();
  const router = useRouter();
  const destino = urlCadastro(marca);
  if (liberado) return <>{children}</>;
  if (oculto) return null;

  const texto =
    status === "pendente"
      ? copy.b2b.aguardandoAprovacao
      : status === "recusado"
        ? copy.b2b.recusado
        : copy.b2b.liberarPrecos;

  if (!comLink) {
    // 24/12/2026: dentro do card (que já é um <a>) o convite não pode ser outro
    // link no HTML; vira um "botão" que intercepta o clique e leva ao cadastro
    // com a marca, em vez de abrir a página do produto (96% saíam sem achar o cadastro).
    const ir = (e: React.SyntheticEvent) => {
      e.preventDefault();
      e.stopPropagation();
      router.push(destino);
    };
    return (
      <span
        role="link"
        tabIndex={0}
        data-destino={destino}
        onClick={ir}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") ir(e);
        }}
        className={`flex cursor-pointer items-center gap-1.5 font-semibold text-roxo underline decoration-roxo/40 underline-offset-2 hover:text-roxo-escuro ${
          compacto ? "text-[0.8125rem]" : "text-[0.9375rem]"
        }`}
      >
        <span aria-hidden="true">🔒</span> {texto} <span aria-hidden="true">→</span>
      </span>
    );
  }

  return (
    <div className="rounded-[8px] bg-roxo-claro p-4">
      <p className="flex items-center gap-2 text-[0.9375rem] font-semibold text-roxo-escuro">
        <span aria-hidden="true">🔒</span> {copy.b2b.precoFechado}
      </p>
      <p className="mt-1 text-[0.875rem] text-grafite">{texto}</p>
      {status !== "pendente" && (
        <>
          <Link
            href={destino}
            className="mt-3 inline-flex h-11 items-center rounded-[40px] bg-roxo px-5 text-[0.875rem] font-semibold text-white hover:bg-roxo-escuro"
          >
            {copy.b2b.paginaTitulo} →
          </Link>
          <a
            href={copy.b2b.semCnpjUrl}
            className="mt-2 block text-[0.8125rem] text-grafite underline hover:text-roxo"
          >
            {copy.b2b.semCnpj}
          </a>
        </>
      )}
      {status === "pendente" && (
        <Link
          href={destino}
          className="mt-3 inline-flex h-11 items-center rounded-[40px] border border-roxo px-5 text-[0.875rem] font-semibold text-roxo hover:bg-white"
        >
          {copy.b2b.statusTitulo} →
        </Link>
      )}
    </div>
  );
}

/** página de cadastro, com a marca quando houver (/profissional/?marca=noue) */
export function urlCadastro(marca?: string): string {
  return marca ? `/profissional/?marca=${encodeURIComponent(marca)}` : "/profissional/";
}
