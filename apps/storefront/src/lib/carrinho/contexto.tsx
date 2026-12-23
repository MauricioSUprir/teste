"use client";

/**
 * Estado do carrinho — persistido em localStorage na demo.
 * Na integração real, o carrinho vive no Medusa e este contexto vira
 * um espelho otimista da API.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { obterProduto } from "@/lib/catalogo/consultas";
import type { Produto, Variante } from "@/lib/catalogo/tipos";
import { buscarCupom, calcularDesconto, conferirRegrasCupom, type Cupom } from "@/lib/cupons";
import { registrar } from "@/lib/rastreio";
import { ESCADA_ATIVA, faixaDe, fatorDa, proximaFaixa, type Faixa } from "@/lib/escada";

export interface ItemCarrinho {
  produtoSlug: string;
  sku: string;
  quantidade: number;
}

export interface ItemDetalhado extends ItemCarrinho {
  produto: Produto;
  variante: Variante;
}

interface CarrinhoContexto {
  itens: ItemDetalhado[];
  subtotalCentavos: number;
  /** desconto do cupom aplicado (cupom entra depois do desconto de produto, antes do Pix) */
  descontoCentavos: number;
  cupomAplicado: string | null;
  /** escada de preços (Be2Beauty): faixa do pedido, próxima faixa e subtotal na tabela padrão */
  faixa: Faixa | null;
  proxima: Faixa | null;
  subtotalPadraoCentavos: number;
  totalItens: number;
  aberto: boolean;
  abrir: () => void;
  fechar: () => void;
  /** `abrirSacola: false` só põe na sacola, sem abrir a gaveta (a loja 3D mostra na cesta) */
  adicionar: (produtoSlug: string, sku: string, quantidade?: number, abrirSacola?: boolean) => void;
  /**
   * Garante o item na sacola com pelo menos esta quantidade (sacola trazida do
   * Beauty Shopping): abrir o mesmo link duas vezes não dobra a compra.
   */
  levar: (produtoSlug: string, sku: string, quantidade: number) => void;
  /** a sacola salva neste navegador já foi lida (antes disso, mudanças se perderiam) */
  pronto: boolean;
  remover: (sku: string) => void;
  alterarQuantidade: (sku: string, quantidade: number) => void;
  aplicarCupom: (codigo: string) => Promise<{ ok: boolean; erro?: string }>;
  removerCupom: () => void;
  limpar: () => void;
}

const Contexto = createContext<CarrinhoContexto | null>(null);
const CHAVE_STORAGE = "beautynow:carrinho:v1";
const CHAVE_CUPOM = "beautynow:cupom:v1";

export function CarrinhoProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemCarrinho[]>([]);
  // o cupom inteiro (não só o código): a conferência é no servidor, e o
  // desconto precisa ser recalculado a cada mudança do carrinho sem esperar rede
  const [cupom, setCupom] = useState<Cupom | null>(null);
  const cupomAplicado = cupom?.codigo ?? null;
  const [aberto, setAberto] = useState(false);
  const [hidratado, setHidratado] = useState(false);

  useEffect(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_STORAGE);
      if (salvo) setItens(JSON.parse(salvo) as ItemCarrinho[]);
      const salvoCupom = localStorage.getItem(CHAVE_CUPOM);
      if (salvoCupom) {
        // versão antiga guardava só o código; a nova guarda o cupom inteiro
        const codigo = salvoCupom.startsWith("{") ? (JSON.parse(salvoCupom) as Cupom).codigo : salvoCupom;
        if (salvoCupom.startsWith("{")) setCupom(JSON.parse(salvoCupom) as Cupom);
        // reconfere no servidor: o admin pode ter desativado ou mudado o cupom
        void buscarCupom(codigo).then((r) => {
          if (r.ok && r.cupom) setCupom(r.cupom);
          else if (!r.erro?.startsWith("Não consegui")) setCupom(null);
        });
      }
    } catch {
      // storage indisponível (modo privado) — segue com carrinho em memória
    }
    setHidratado(true);
  }, []);

  useEffect(() => {
    if (!hidratado) return;
    try {
      localStorage.setItem(CHAVE_STORAGE, JSON.stringify(itens));
      if (cupom) localStorage.setItem(CHAVE_CUPOM, JSON.stringify(cupom));
      else localStorage.removeItem(CHAVE_CUPOM);
    } catch {
      // sem persistência — aceitável
    }
  }, [itens, cupom, hidratado]);

  const adicionar = useCallback((produtoSlug: string, sku: string, quantidade = 1, abrirSacola = true) => {
    const v = obterProduto(produtoSlug)?.variantes.find((x) => x.sku === sku);
    registrar("adicionou_a_sacola", { produto: produtoSlug, sku, quantidade, preco_centavos: v?.precoPor ?? null });
    setItens((atual) => {
      const existente = atual.find((i) => i.sku === sku);
      if (existente) {
        return atual.map((i) =>
          i.sku === sku ? { ...i, quantidade: i.quantidade + quantidade } : i
        );
      }
      return [...atual, { produtoSlug, sku, quantidade }];
    });
    if (abrirSacola) setAberto(true);
  }, []);

  const levar = useCallback((produtoSlug: string, sku: string, quantidade: number) => {
    if (quantidade < 1) return;
    setItens((atual) => {
      const existente = atual.find((i) => i.sku === sku);
      if (existente) {
        return atual.map((i) => (i.sku === sku ? { ...i, quantidade: Math.max(i.quantidade, quantidade) } : i));
      }
      return [...atual, { produtoSlug, sku, quantidade }];
    });
  }, []);

  const remover = useCallback((sku: string) => {
    registrar("removeu_da_sacola", { sku });
    setItens((atual) => atual.filter((i) => i.sku !== sku));
  }, []);

  const alterarQuantidade = useCallback((sku: string, quantidade: number) => {
    if (quantidade < 1) return;
    setItens((atual) => atual.map((i) => (i.sku === sku ? { ...i, quantidade } : i)));
  }, []);

  const limpar = useCallback(() => {
    setItens([]);
    setCupom(null);
  }, []);
  const abrir = useCallback(() => setAberto(true), []);
  const fechar = useCallback(() => setAberto(false), []);

  const valor = useMemo<CarrinhoContexto>(() => {
    const brutos: ItemDetalhado[] = [];
    for (const item of itens) {
      const produto = obterProduto(item.produtoSlug);
      const variante = produto?.variantes.find((v) => v.sku === item.sku);
      if (produto && variante) brutos.push({ ...item, produto, variante });
    }
    // escada de preços: a faixa sai do subtotal na tabela padrão e vale para o
    // pedido inteiro. O item segue com o preço da faixa (é o que vai para o
    // checkout e para o Hub) e guarda o preço padrão em precoDe, riscado na tela.
    const subtotalPadraoCentavos = brutos.reduce((acc, i) => acc + i.variante.precoPor * i.quantidade, 0);
    const faixa = ESCADA_ATIVA ? faixaDe(subtotalPadraoCentavos) : null;
    const proxima = ESCADA_ATIVA ? proximaFaixa(subtotalPadraoCentavos) : null;
    const fator = faixa ? fatorDa(faixa) : 1;
    const detalhados: ItemDetalhado[] =
      fator < 1
        ? brutos.map((i) => i.variante.outlet ? i : ({
            ...i,
            variante: {
              ...i.variante,
              precoPor: Math.round(i.variante.precoPor * fator),
              precoDe: Math.max(i.variante.precoDe ?? 0, i.variante.precoPor),
            },
          }))
        // OUTLET (23/12/2026): item de giro já está no preço final — a escada não desconta de novo
        : brutos;
    const subtotalCentavos = detalhados.reduce(
      (acc, i) => acc + i.variante.precoPor * i.quantidade,
      0
    );
    const totalItens = detalhados.reduce((acc, i) => acc + i.quantidade, 0);

    // revalida o cupom salvo a cada mudança do carrinho — se deixou de valer
    // (mínimo não atingido, cupom desativado), o desconto zera sem apagar o código
    let descontoCentavos = 0;
    if (cupom && hidratado && conferirRegrasCupom(cupom, subtotalCentavos).ok) {
      descontoCentavos = calcularDesconto(cupom, subtotalCentavos);
    }

    const aplicarCupom = async (codigo: string) => {
      const resultado = await buscarCupom(codigo);
      if (!resultado.ok || !resultado.cupom) return { ok: false, erro: resultado.erro };
      const regras = conferirRegrasCupom(resultado.cupom, subtotalCentavos);
      if (!regras.ok) return regras;
      setCupom(resultado.cupom);
      return { ok: true };
    };

    return {
      itens: detalhados,
      subtotalCentavos,
      descontoCentavos,
      cupomAplicado,
      faixa,
      proxima,
      subtotalPadraoCentavos,
      totalItens,
      aberto,
      abrir,
      fechar,
      adicionar,
      levar,
      pronto: hidratado,
      remover,
      alterarQuantidade,
      aplicarCupom,
      removerCupom: () => setCupom(null),
      limpar,
    };
  }, [itens, cupom, cupomAplicado, hidratado, aberto, abrir, fechar, adicionar, levar, remover, alterarQuantidade, limpar]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCarrinho(): CarrinhoContexto {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useCarrinho precisa estar dentro de <CarrinhoProvider>");
  return ctx;
}
