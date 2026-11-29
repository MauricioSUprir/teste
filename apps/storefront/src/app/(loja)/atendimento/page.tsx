import type { Metadata } from "next";
import { BuscaFaq } from "@/components/atendimento/BuscaFaq";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { MapaERotas } from "@/components/atendimento/MapaERotas";
import { LOJA } from "@/lib/loja";
import { NEGOCIO, linkWhatsapp } from "@/lib/negocio";

export const metadata: Metadata = {
  title: "Central de atendimento",
  description: `Perguntas frequentes, trocas, rastreio e contato da ${LOJA.nome}. ${NEGOCIO.promessaResposta}`,
};

/** As respostas mudam conforme a loja: varejo fala de Pix e troca, a loja
 *  profissional aberta (Be2Beauty) fala de cadastro de CNPJ, e a de preço
 *  fechado (Bradeco) fala de tabela liberada. */
const faq: Array<{ pergunta: string; resposta: string }> = LOJA.b2b && !LOJA.precoFechado
  ? [
      {
        pergunta: "Quem pode comprar aqui?",
        resposta: `Qualquer pessoa. A ${LOJA.nome} é pensada para quem trabalha com beleza, mas a compra é aberta a todos, com ou sem CNPJ. Quem tem CNPJ pode fazer o cadastro profissional e receber condições exclusivas.`,
      },
      {
        pergunta: "Como funciona o cadastro profissional?",
        resposta: `Informe o CNPJ do seu salão, studio, clínica ou loja na página de cadastro. Com o CNPJ ativo na Receita Federal, o cadastro vale na hora; nos outros casos a nossa equipe confere em horário comercial (${NEGOCIO.horario}). ${NEGOCIO.promessaResposta}`,
      },
      {
        pergunta: "Os produtos são originais e com nota fiscal?",
        resposta:
          "Sim. Trabalhamos como distribuidores autorizados das marcas do catálogo: todo produto vem direto do fabricante e toda venda sai com nota fiscal.",
      },
      {
        pergunta: "Quais formas de pagamento vocês aceitam?",
        resposta:
          "Pix (com 5% de desconto), cartão de crédito em até 6x sem juros e boleto à vista. O pedido mínimo é de R$ 99. Cupom de desconto entra no carrinho.",
      },
      {
        pergunta: "Qual o prazo de entrega?",
        resposta: NEGOCIO.entregaExpressaRio
          ? `No Rio de Janeiro, pedido com pagamento aprovado até ${NEGOCIO.entregaExpressaRio.corte} em dia útil chega em até ${NEGOCIO.entregaExpressaRio.prazo}, por motoboy. No Pix a aprovação é na hora. Para as outras regiões, o prazo aparece no checkout e conta a partir do despacho.`
          : "Pedidos com pagamento aprovado até 15h (dias úteis) são despachados no mesmo dia. O prazo aparece no checkout e conta a partir do despacho.",
      },
      {
        pergunta: "Posso trocar ou devolver um produto?",
        resposta:
          "Sim. Você tem 7 dias corridos após o recebimento para desistir da compra (CDC, art. 49), com reembolso integral. Produtos com defeito têm prazo de 30 dias. Fale com a gente pelo WhatsApp para iniciar a troca.",
      },
      {
        pergunta: "Como acompanho meu pedido?",
        resposta:
          "Pelo link de rastreio enviado por e-mail, ou na área Minha conta. Qualquer dúvida, fale com a gente pelos contatos abaixo.",
      },
    ]
  : LOJA.b2b
  ? [
      {
        pergunta: "Quem pode comprar aqui?",
        resposta: `A ${LOJA.nome} vende para empresas: basta ter CNPJ ativo. Informe o CNPJ na página de cadastro — a gente confere na Receita Federal na hora e, estando ativo, os preços e a compra liberam na mesma hora.`,
      },
      {
        pergunta: "Quanto tempo leva para liberar meu cadastro?",
        resposta: `Com CNPJ ativo na Receita Federal, a liberação é na hora, sem esperar ninguém aprovar. Se o CNPJ estiver com outra situação (baixado, suspenso, inapto), o cadastro vai para conferência da nossa equipe em horário comercial (${NEGOCIO.horario}). ${NEGOCIO.promessaResposta}`,
      },
      {
        pergunta: "Os produtos são originais e com nota fiscal?",
        resposta:
          "Sim. Trabalhamos como distribuidores autorizados das marcas do catálogo: todo produto vem direto do fabricante e toda venda sai com nota fiscal.",
      },
      {
        pergunta: "Quais formas de pagamento vocês aceitam?",
        resposta:
          "Pix (com 5% de desconto), cartão de crédito em até 6x sem juros e boleto à vista. Condições especiais de volume são combinadas com a nossa equipe.",
      },
      {
        pergunta: "Como acompanho meu pedido?",
        resposta:
          "Pelo link de rastreio enviado por e-mail, ou na área Minha conta. Qualquer dúvida, fale com a gente pelos contatos abaixo.",
      },
    ]
  : [
      {
        pergunta: "Os produtos são originais?",
        resposta: `Sim. A ${LOJA.nome} trabalha como distribuidora autorizada das marcas do catálogo: todo produto vem direto do fabricante, com nota fiscal.`,
      },
      {
        pergunta: "Qual o prazo de envio?",
        resposta:
          "Pedidos com pagamento aprovado até 15h (dias úteis) são despachados no mesmo dia. Após o envio, você recebe o código de rastreio por e-mail e WhatsApp.",
      },
      {
        pergunta: "Posso trocar ou devolver um produto?",
        resposta:
          "Sim. Você tem 7 dias corridos após o recebimento para desistir da compra (CDC, art. 49), com reembolso integral. Produtos com defeito têm prazo de 30 dias. Fale com a gente pelo WhatsApp para iniciar a troca.",
      },
      {
        pergunta: "Quais formas de pagamento vocês aceitam?",
        resposta:
          "Pix (com 5% de desconto), cartão de crédito em até 6x sem juros e boleto à vista. O pedido mínimo é de R$ 99.",
      },
      {
        pergunta: "Como acompanho meu pedido?",
        resposta: `Pelo link de rastreio enviado por e-mail e WhatsApp, ou na área Minha conta. Qualquer dúvida, nossa equipe responde em horário comercial (${NEGOCIO.horario}).`,
      },
    ];

export default function PaginaAtendimento() {
  // marcação de perguntas frequentes: o Google pode exibir as respostas
  // direto no resultado de busca
  const jsonLdFaq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.pergunta,
      acceptedAnswer: { "@type": "Answer", text: item.resposta },
    })),
  };

  return (
    <div className="container-bn max-w-3xl py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdFaq) }}
      />
      <Breadcrumb itens={[{ rotulo: "Central de atendimento" }]} />
      <h1 className="font-titulo mt-2 text-[clamp(1.625rem,3.5vw,2.25rem)] font-semibold">
        Central de atendimento
      </h1>
      <p className="mt-2 text-[0.9375rem] text-grafite">
        Respostas rápidas para as dúvidas mais comuns. Não achou a sua? Fale com a gente.
      </p>
      {/* promessa de resposta — a pessoa sabe quanto tempo vai esperar */}
      <p className="mt-3 inline-flex items-center gap-2 rounded-[4px] bg-roxo-claro px-3 py-2 text-[0.875rem] font-medium text-roxo-escuro">
        {NEGOCIO.promessaResposta}
      </p>

      <section aria-label="Perguntas frequentes" className="mt-8">
        <BuscaFaq itens={faq} />
      </section>

      <section id="contato" className="mt-10 rounded-[8px] bg-superficie p-6">
        <h2 className="font-titulo text-[1.25rem] font-semibold">Fale com a gente</h2>
        <div className="mt-3 space-y-2 text-[0.9375rem] text-grafite">
          {NEGOCIO.whatsapp && NEGOCIO.whatsappVisivel ? (
            <p>
              Chame no WhatsApp{" "}
              <a
                href={linkWhatsapp(NEGOCIO.whatsapp, `Olá! Vim pelo site da ${LOJA.nome}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="num font-semibold text-roxo underline"
              >
                {NEGOCIO.whatsappVisivel}
              </a>{" "}
              ou escreva para{" "}
              <a href={`mailto:${NEGOCIO.email}`} className="text-roxo underline">
                {NEGOCIO.email}
              </a>
              . Tem gente atendendo {NEGOCIO.horario.toLowerCase()}.
            </p>
          ) : (
            <p>
              Escreva para{" "}
              <a href={`mailto:${NEGOCIO.email}`} className="text-roxo underline">
                {NEGOCIO.email}
              </a>
              . Tem gente atendendo {NEGOCIO.horario.toLowerCase()}.
            </p>
          )}
          <p>{NEGOCIO.regiao}</p>
        </div>
      </section>

      <MapaERotas />
    </div>
  );
}
