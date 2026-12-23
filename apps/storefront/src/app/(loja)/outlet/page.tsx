import { Suspense } from "react";
import type { Metadata } from "next";
import { produtosOutlet } from "@/lib/catalogo/consultas";
import { GradeFiltrada } from "@/components/catalogo/GradeFiltrada";
import { Breadcrumb } from "@/components/layout/Breadcrumb";

export const metadata: Metadata = {
  title: "Outlet",
  description: "Seleção de produtos com preço de giro de distribuidor, por tempo limitado.",
};

/** OUTLET Be2Beauty (Mauricio, 23/12/2026): itens de giro a custo × 1,4 até 31/01/2027. */
export default function PaginaOutlet() {
  const lista = produtosOutlet();
  return (
    <div className="container-bn py-6">
      <Breadcrumb itens={[{ rotulo: "Outlet" }]} />
      <h1 className="font-titulo mt-2 text-[clamp(1.625rem,3.5vw,2.25rem)] font-semibold">Outlet</h1>
      <p className="mt-1 max-w-[70ch] text-[0.9375rem] text-grafite">
        Preço de giro de distribuidor em uma seleção das nossas marcas — válido até 31/01/2027 ou enquanto durar o
        estoque. O preço do Outlet já é o preço final (não soma com a escada de descontos).
      </p>
      <div className="mt-6">
        {lista.length === 0 ? (
          <p className="text-[0.9375rem] text-grafite">Nenhum item no Outlet no momento.</p>
        ) : (
          <Suspense>
            <GradeFiltrada produtos={lista} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
