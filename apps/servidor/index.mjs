/**
 * Servidor BeautyNow — a parte que o site estático não pode fazer sozinho:
 *
 *   1. POST /codigo            → gera o código de verificação e ENVIA POR E-MAIL
 *   2. POST /codigo/verificar  → confere o código digitado no site
 *   3. POST /pedidos           → repassa o pedido ao Hub Suprir com a X-API-Key
 *                                (a chave vive SÓ aqui, nunca no navegador)
 *
 * Configuração por variáveis de ambiente (ver .env.example na raiz):
 *   PORTA                porta HTTP (padrão 4000)
 *   ORIGENS_PERMITIDAS   origens liberadas no CORS, separadas por vírgula
 *   EMAIL_MODO           "gmail" (produção) ou "console" (teste: código no log)
 *   EMAIL_USUARIO        conta Gmail remetente (ex.: lojabeautynow@gmail.com)
 *   EMAIL_SENHA_APP      senha de app do Gmail (Conta Google → Segurança →
 *                        Verificação em 2 etapas → Senhas de app)
 *   HUB_API_URL          https://comercial.thebeautyhub.app/api/loja
 *   HUB_API_KEY          chave do Hub Suprir (grava pedido — só no servidor!)
 */
import express from "express";
import cors from "cors";
import { createTransport } from "nodemailer";
import crypto, { randomInt } from "node:crypto";
import { montarContasShopping } from "./contas-shopping.mjs";
import { emailDoCodigo } from "./email-codigo.mjs";

// Render/Heroku definem PORT; localmente usamos PORTA (padrão 4000)
const PORTA = Number(process.env.PORTA ?? process.env.PORT ?? 4000);
/**
 * O disco do Render é temporário: no boot, cada conjunto de dados tenta voltar
 * do backup versionado no GitHub. Se ALGUMA dessas restaurações falhar, o
 * servidor está com a memória incompleta — e o robô de backup precisa saber
 * disso para não gravar um arquivo vazio por cima de um backup bom.
 * Conjunto vazio com restauracaoOk = true é exclusão de verdade e pode ser
 * gravada; com false, o robô preserva o backup anterior.
 */
let restauracaoFalhou = false;
function marcarFalhaRestauracao(conjunto) {
  restauracaoFalhou = true;
  console.error(`[backup] não consegui restaurar ${conjunto} — o robô vai preservar o backup anterior.`);
}

// ===== Banco permanente (Supabase) =====
// O plano gratuito do Render desliga o servidor depois de uns minutos sem
// visita e, ao religar, o /tmp volta vazio — nos registros eram ~18 reinícios
// por dia. Banner subido pelo ADM, cadastro B2B, pedido: tudo sumia no próximo
// reinício. Agora cada gravação vai também para um banco de verdade, e no boot
// o servidor recupera de lá antes de tudo.
//
// O acesso é só por duas funções (salvar_dado e ler_dados_prefixo) que exigem
// BANCO_SEGREDO; a tabela em si fica fechada para a chave pública.
const BANCO_URL = (process.env.BANCO_URL ?? "").trim().replace(/\/$/, "");
const BANCO_CHAVE = (process.env.BANCO_CHAVE ?? "").trim();
const BANCO_SEGREDO = (process.env.BANCO_SEGREDO ?? "").trim();
const bancoLigado = Boolean(BANCO_URL && BANCO_CHAVE && BANCO_SEGREDO);
/** marca de exclusão: o banco não apaga linhas, grava isto no lugar */
const APAGADO = { __apagado: true };

async function chamarBanco(funcao, corpo) {
  const r = await fetch(`${BANCO_URL}/rest/v1/rpc/${funcao}`, {
    method: "POST",
    headers: {
      apikey: BANCO_CHAVE,
      Authorization: `Bearer ${BANCO_CHAVE}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_segredo: BANCO_SEGREDO, ...corpo }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text().catch(() => "")).slice(0, 120)}`);
  return r.status === 204 ? null : r.json();
}

/** grava uma chave no banco; valor APAGADO marca como removida */
async function gravarNoBanco(chave, valor) {
  if (!bancoLigado) return;
  try {
    await chamarBanco("salvar_dado", { p_chave: chave, p_valor: valor });
  } catch (erro) {
    console.error(`[banco] falha ao gravar ${chave}: ${erro.message}`);
  }
}

/**
 * Tudo o que está no banco, lido UMA vez no boot: chave → valor.
 * null = banco desligado ou fora do ar (aí vale o backup do GitHub, como antes).
 *
 * Os banners vêm SEM a imagem (só a versão): ler_dados_resumo tira o base64.
 * Antes o boot baixava ~16 MB de banners a cada religada do Render (~1.500 vezes
 * em um mês) e estourou o limite grátis de tráfego do Supabase em dez/2026,
 * derrubando a loja e o GIDEON. A imagem vem do backup do GitHub (ver banners).
 */
let bancoInicial = null;
if (bancoLigado) {
  try {
    let linhas;
    try {
      linhas = await chamarBanco("ler_dados_resumo", {});
    } catch (erro) {
      // banco antigo sem a função nova: lê do jeito antigo para não ficar sem dados
      if (!/HTTP 404/.test(erro.message)) throw erro;
      linhas = await chamarBanco("ler_dados_prefixo", { p_prefixo: "" });
    }
    bancoInicial = new Map(linhas.map((l) => [l.chave, l.valor]));
    console.log(`[banco] ${bancoInicial.size} chave(s) recuperada(s) no boot`);
  } catch (erro) {
    console.error(`[banco] não consegui ler no boot: ${erro.message}`);
  }
}

/** valor de uma chave lida no boot, ou undefined se não houver */
function doBanco(chave) {
  const v = bancoInicial?.get(chave);
  return v === undefined || v?.__apagado ? undefined : v;
}

/** [chave, valor] de todas as chaves lidas no boot que começam com o prefixo */
function doBancoComPrefixo(prefixo, comApagadas = false) {
  const lista = [];
  for (const [chave, valor] of bancoInicial ?? []) {
    if (chave.startsWith(prefixo) && (comApagadas ? valor?.__apagado : !valor?.__apagado)) lista.push([chave, valor]);
  }
  return lista;
}

/** e-mails de administrador que recebem a notificação de cada venda */
const EMAILS_NOTIFICACAO = (process.env.ADMIN_NOTIFICACAO_EMAILS ?? "lojabeautynow@gmail.com")
  .split(",")
  .map((e) => e.trim())
  .filter(Boolean);
const ORIGENS = (process.env.ORIGENS_PERMITIDAS ?? "https://mauriciosuprir.github.io,http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
const EMAIL_MODO = process.env.EMAIL_MODO ?? "console";
const HUB_API_URL = (process.env.HUB_API_URL ?? "https://comercial.thebeautyhub.app/api/loja").replace(/\/$/, "");
const HUB_API_KEY = process.env.HUB_API_KEY ?? "";
/** Access Token do Mercado Pago (teste ou produção) — liga o pagamento real */
const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN ?? "";
// cada cobrança já leva o endereço do webhook — sem depender de alguém
// cadastrá-lo no painel do Mercado Pago. O Render informa a URL pública.
const URL_PUBLICA = (process.env.URL_PUBLICA || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
const URL_WEBHOOK_MP = URL_PUBLICA.startsWith("https://") ? `${URL_PUBLICA}/pagamentos/webhook` : "";
const MP_API = "https://api.mercadopago.com";
/** URL pública do site, usada nos retornos do Checkout Pro */
const SITE_URL = (process.env.SITE_URL ?? "https://mauriciosuprir.github.io/teste").replace(/\/$/, "");
const SITE_URL_B2B = (process.env.SITE_URL_B2B ?? "https://www.be2beauty.com.br").replace(/\/$/, "");
// PULSE começa no endereço provisório do GitHub; quando o domínio próprio
// chegar, basta trocar SITE_URL_PULSE no Render
const SITE_URL_PULSE = (process.env.SITE_URL_PULSE ?? "https://mauriciosuprir.github.io/pulse").replace(/\/$/, "");
// BRADECO (distribuidora SP) também começa em subpasta até ter domínio próprio
const SITE_URL_BRADECO = (
  process.env.SITE_URL_BRADECO ?? "https://www.beautynowstore.com.br/bradeco"
).replace(/\/$/, "");

/** normaliza o identificador de loja vindo do site (padrão: beautynow) */
function lojaValida(v) {
  return v === "be2beauty" || v === "pulse" || v === "bradeco" ? v : "beautynow";
}

/** As lojas usam o mesmo servidor — o pedido diz de qual loja veio, pra
 * voltar pro site certo depois do pagamento e identificar a marca no extrato. */
function dadosDaLoja(lojaId) {
  const loja = lojaValida(lojaId);
  if (loja === "be2beauty") return { siteUrl: SITE_URL_B2B, statementDescriptor: "BE2BEAUTY" };
  if (loja === "pulse") return { siteUrl: SITE_URL_PULSE, statementDescriptor: "PULSE" };
  if (loja === "bradeco") return { siteUrl: SITE_URL_BRADECO, statementDescriptor: "BRADECO" };
  return { siteUrl: SITE_URL, statementDescriptor: "BEAUTYNOW" };
}

const VALIDADE_MS = 10 * 60_000;
const MAX_TENTATIVAS = 5;
const MAX_ENVIOS_POR_JANELA = 3;

const aplicacao = express();
// upload de logos precisa de corpo maior (imagem em base64) — antes do parser
// geral, senão o limite de 100kb derruba o envio primeiro
aplicacao.use("/enviar-logos", express.json({ limit: "8mb" }));
aplicacao.use("/enviar-banners", express.json({ limit: "10mb" }));
aplicacao.use(express.json({ limit: "100kb" }));
// API do painel externo (/api/v1): aceita qualquer origem — quem protege é o
// token, não o domínio. Precisa vir antes do CORS geral, que só libera as lojas.
aplicacao.use("/api/v1", cors({ origin: true, allowedHeaders: ["Authorization", "X-API-Key", "Content-Type"] }));
// contas do Beauty Shopping (shopping 3D): endereço próprio, fora das lojas
const ORIGENS_SHOPPING = (process.env.ORIGENS_SHOPPING ?? "https://shopping-da-beleza.onrender.com")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
aplicacao.use("/shopping", cors({ origin: ORIGENS_SHOPPING, methods: ["GET", "PUT", "POST"], allowedHeaders: ["Authorization", "Content-Type"], maxAge: 600 }));
aplicacao.use(cors({ origin: ORIGENS }));

// transporte de e-mail — timeouts explícitos: sem eles, uma conexão
// engasgada com o Gmail deixa o /codigo pendurado e o site sem resposta
const EMAIL_USUARIO = (process.env.EMAIL_USUARIO ?? "").trim();
const EMAIL_SENHA_APP = (process.env.EMAIL_SENHA_APP ?? "").replace(/\s+/g, "");
/** chave de API do Brevo (envio via HTTPS — funciona onde SMTP é bloqueado,
 * como no plano gratuito do Render) */
const BREVO_API_KEY = (process.env.BREVO_API_KEY ?? "").trim();
const transporte =
  EMAIL_MODO === "gmail"
    ? createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user: EMAIL_USUARIO, pass: EMAIL_SENHA_APP },
        connectionTimeout: 15_000,
        greetingTimeout: 10_000,
        socketTimeout: 30_000,
      })
    : null;

const brevoAtivo = EMAIL_MODO === "brevo" && BREVO_API_KEY.length > 0;
/** o site pergunta em /saude se o e-mail real está ligado */
const emailRealLigado = () => brevoAtivo || transporte !== null;

async function enviarViaBrevo({ para, assunto, texto, html, remetente = "BeautyNow" }) {
  const resposta = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": BREVO_API_KEY,
      "Content-Type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: remetente, email: EMAIL_USUARIO },
      to: [{ email: para }],
      subject: assunto,
      textContent: texto,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => "");
    throw new Error(`Brevo respondeu ${resposta.status}: ${corpo.slice(0, 200)}`);
  }
  // o id do Brevo deixa achar o e-mail no painel dele (Transacional → Logs)
  const dados = await resposta.json().catch(() => ({}));
  return { id: dados?.messageId ?? null };
}

/** e-mail mascarado para o log (dá para achar o envio sem expor o endereço inteiro) */
function mascararEmail(email) {
  const [nome, dominio] = String(email).split("@");
  return `${nome.slice(0, 2)}***@${dominio ?? "?"}`;
}

/** envia por qualquer modo ativo (brevo → gmail → console) */
async function enviarEmail({ para, assunto, texto, html, remetente = "BeautyNow" }) {
  if (brevoAtivo) return enviarViaBrevo({ para, assunto, texto, html, remetente });
  if (transporte) {
    return transporte.sendMail({
      from: `"${remetente}" <${EMAIL_USUARIO}>`,
      to: para,
      subject: assunto,
      text: texto,
      html,
    });
  }
  console.log(`[email-teste] para=${para} assunto="${assunto}"`);
}

// testa a autenticação no boot — o resultado aparece nos logs do Render
if (transporte) {
  transporte
    .verify()
    .then(() => console.log("[email] Gmail autenticado com sucesso — envio real ativo"))
    .catch((erro) =>
      console.error(
        `[email] FALHA na autenticação do Gmail (${erro.code ?? "?"}): ${erro.message} — confira EMAIL_USUARIO e EMAIL_SENHA_APP`
      )
    );
}
if (brevoAtivo) console.log("[email] modo Brevo ativo — envio via HTTPS");

async function enviarEmailCodigo(email, codigo, marca = "beautynow") {
  if (!emailRealLigado()) {
    // modo console (teste): o código sai no log do servidor
    console.log(`[email-teste] para=${email} codigo=${codigo}`);
    return;
  }
  // visual "vidro claro" com a logo nova de cada loja (email-codigo.mjs)
  const { assunto, texto, html, remetente } = emailDoCodigo(codigo, marca);
  const enviado = await enviarEmail({ para: email, assunto, texto, html, remetente });
  console.log(`[email] código enviado (${marca}) para ${mascararEmail(email)}${enviado?.id ? ` · brevo ${enviado.id}` : ""}`);
}

const formatarReais = (centavos) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Notificação de venda para o(s) admin(s) — logo BN no topo e tipografia
 * da marca (serifada nos títulos com fallback Georgia; corpo Arial/Inter,
 * como e-mail exige). Enviada a cada pedido concluído no site.
 */
async function notificarVenda(pedido) {
  const itens = Array.isArray(pedido.itens) ? pedido.itens : [];
  const linhasItens = itens
    .map(
      (i) => `
        <tr>
          <td style="padding:8px 0;border-bottom:1px solid #E4E6EA;color:#14161A">${i.quantidade}× ${i.titulo}</td>
          <td style="padding:8px 0;border-bottom:1px solid #E4E6EA;color:#14161A;text-align:right;white-space:nowrap">${formatarReais((i.precoCentavos ?? 0) * (i.quantidade ?? 1))}</td>
        </tr>`
    )
    .join("");
  const meio = pedido.meio === "pix" ? "Pix" : pedido.meio === "cartao" ? "Cartão" : "Boleto";
  const assunto = `🛍 Nova venda ${pedido.numero} — ${formatarReais(pedido.totalCentavos ?? 0)}`;
  const html = `
    <div style="background:#F7F8FA;padding:24px 12px;font-family:Inter,Arial,Helvetica,sans-serif">
      <div style="max-width:520px;margin:auto;background:#FFFFFF;border-radius:16px;padding:28px;border:1px solid #E4E6EA">
        <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:bold;letter-spacing:-0.5px">
          <span style="color:#4A2882">BN</span>
          <span style="font-family:Inter,Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:4px;color:#6847C8">&nbsp;BEAUTY&nbsp;NOW</span>
        </p>
        <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:24px;color:#14161A;margin:20px 0 4px">Você fez uma venda! 🎉</h1>
        <p style="color:#4A4F57;font-size:14px;margin:0 0 20px">
          Pedido <strong style="color:#4A2882">${pedido.numero}</strong> · ${new Date(pedido.data ?? Date.now()).toLocaleString("pt-BR")}
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">${linhasItens}</table>
        <table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:12px">
          <tr>
            <td style="color:#4A4F57;padding:4px 0">Cliente</td>
            <td style="text-align:right;color:#14161A">${pedido.clienteNome ?? "—"} · ${pedido.clienteEmail ?? ""}</td>
          </tr>
          <tr>
            <td style="color:#4A4F57;padding:4px 0">Pagamento</td>
            <td style="text-align:right;color:#14161A">${meio}</td>
          </tr>
          <tr>
            <td style="color:#4A4F57;padding:8px 0;font-size:16px"><strong>Total</strong></td>
            <td style="text-align:right;color:#4A2882;font-size:20px;font-weight:bold;padding:8px 0">${formatarReais(pedido.totalCentavos ?? 0)}</td>
          </tr>
        </table>
        <a href="https://mauriciosuprir.github.io/teste/admin"
           style="display:block;text-align:center;background:#4A2882;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;border-radius:999px;padding:14px;margin-top:20px">
          Abrir painel do administrador
        </a>
        <p style="color:#8A9099;font-size:11px;margin:16px 0 0;text-align:center">BeautyNow · notificação automática de venda</p>
      </div>
    </div>`;

  if (!emailRealLigado()) {
    console.log(`[email-teste] notificacao-venda para=${EMAILS_NOTIFICACAO.join(",")} pedido=${pedido.numero} total=${formatarReais(pedido.totalCentavos ?? 0)}`);
    return;
  }
  await Promise.all(
    EMAILS_NOTIFICACAO.map((destino) =>
      enviarEmail({
        para: destino,
        assunto,
        texto: `Nova venda ${pedido.numero} — total ${formatarReais(pedido.totalCentavos ?? 0)}`,
        html,
      })
    )
  );
}

// códigos pendentes em memória: email → {codigo, expiraEm, tentativas, envios[]}
const pendentes = new Map();

const emailValido = (e) => typeof e === "string" && /^\S+@\S+\.\S+$/.test(e) && e.length <= 254;

aplicacao.get("/saude", (_req, res) => {
  res.json({
    ok: true,
    emailModo: EMAIL_MODO,
    hubConfigurado: HUB_API_KEY.length > 0,
    mp: MP_ACCESS_TOKEN.length > 0,
    bling: Boolean(process.env.BLING_CLIENT_ID && process.env.BLING_CLIENT_SECRET),
  });
});

/**
 * Diagnóstico do e-mail em página legível — abre no navegador e mostra em
 * português se o Gmail autenticou. Não expõe a senha, só o motivo do erro.
 */
aplicacao.get("/saude/email", async (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const pagina = (cor, titulo, detalhe) =>
    `<div style="font-family:Arial;max-width:560px;margin:40px auto;padding:24px;border:2px solid ${cor};border-radius:14px">
       <p style="font-size:20px;font-weight:bold;margin:0 0 8px;color:${cor}">${titulo}</p>
       <p style="color:#333;font-size:15px;line-height:1.5;margin:0">${detalhe}</p>
     </div>`;
  // --- modo Brevo (envio via HTTPS — recomendado no Render gratuito) ---
  if (EMAIL_MODO === "brevo") {
    if (!BREVO_API_KEY) {
      return res.send(
        pagina(
          "#B91C1C",
          "❌ Falta a chave do Brevo",
          `EMAIL_MODO está como "brevo", mas a variável <b>BREVO_API_KEY</b> está vazia. Cole a chave (começa com xkeysib-) nas variáveis do Render e salve.`
        )
      );
    }
    try {
      const resposta = await fetch("https://api.brevo.com/v3/account", {
        headers: { "api-key": BREVO_API_KEY, accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!resposta.ok) throw new Error(`Brevo respondeu ${resposta.status}`);
      const conta = await resposta.json();
      return res.send(
        pagina(
          "#15803D",
          "✅ Brevo conectado — envio real funcionando",
          `Conta Brevo: <b>${conta.email ?? "?"}</b> · remetente: <b>${EMAIL_USUARIO}</b>.<br><br>Pode testar o login no site: o código chegará por e-mail.`
        )
      );
    } catch (erro) {
      return res.send(
        pagina(
          "#B91C1C",
          "❌ Falha no Brevo",
          `<b>Erro:</b> ${String(erro.message).slice(0, 300)}<br><br>Confira se a BREVO_API_KEY foi colada inteira (começa com xkeysib-). Se respondeu 401, gere outra chave em app.brevo.com/settings/keys/api.`
        )
      );
    }
  }

  // --- modo Gmail (SMTP — bloqueado no plano gratuito do Render) ---
  if (!transporte) {
    return res.send(
      pagina(
        "#B45309",
        "⚠️ Modo teste (console)",
        `EMAIL_MODO está como "${EMAIL_MODO}". Troque para "brevo" (com BREVO_API_KEY) ou "gmail" nas variáveis do Render para enviar e-mail de verdade.`
      )
    );
  }
  const resumoConfig = `Remetente: <b>${EMAIL_USUARIO || "(EMAIL_USUARIO vazio!)"}</b> · senha de app com <b>${EMAIL_SENHA_APP.length}</b> caracteres (o certo são 16).`;
  try {
    await transporte.verify();
    res.send(
      pagina(
        "#15803D",
        "✅ Gmail autenticado — envio real funcionando",
        `${resumoConfig}<br><br>Pode testar o login no site: o código chegará por e-mail.`
      )
    );
  } catch (erro) {
    const codigo = erro.code ?? erro.responseCode ?? "?";
    const dica =
      codigo === "EAUTH"
        ? "O Gmail recusou usuário/senha. A senha de app precisa ter sido criada LOGADO na conta do remetente acima (myaccount.google.com/apppasswords) e colada inteira no EMAIL_SENHA_APP."
        : `Não foi possível conectar ao Gmail — este é o bloqueio de SMTP do plano gratuito do Render. Solução: troque EMAIL_MODO para <b>brevo</b> e preencha BREVO_API_KEY (conta gratuita em brevo.com).`;
    res.send(
      pagina(
        "#B91C1C",
        `❌ Falha no Gmail (código ${codigo})`,
        `${resumoConfig}<br><br><b>Erro:</b> ${String(erro.message).slice(0, 300)}<br><br>${dica}`
      )
    );
  }
});

/**
 * Exporta o catálogo bruto do Hub Suprir como arquivo JSON para download.
 * A coleta demora mais que o limite de ~100s por requisição do Render, então
 * roda em SEGUNDO PLANO: o link mostra uma página de progresso que se atualiza
 * sozinha e, ao terminar, oferece o botão de baixar.
 * Uso no navegador: /exportar-catalogo?chave=SUA_EXPORT_CHAVE
 */
const EXPORT_CHAVE = (process.env.EXPORT_CHAVE ?? "").trim();

/**
 * Tokens de ADMINISTRAÇÃO para o painel de gestão (PAINEL_ADMIN_TOKENS,
 * separados por vírgula, 24+ caracteres). Valem em toda rota de admin, no
 * lugar da chave do painel do site, e também na API de leitura /api/v1.
 * Vão no cabeçalho "Authorization: Bearer …" (ou "X-API-Key"), nunca na URL.
 * Documentação: docs/api-painel.md
 */
const PAINEL_ADMIN_TOKENS = (process.env.PAINEL_ADMIN_TOKENS ?? "")
  .split(",")
  .map((t) => t.trim())
  .filter((t) => t.length >= 24);

function tokenDoCabecalho(req) {
  const cabecalho = String(req.get("authorization") ?? "");
  return cabecalho.toLowerCase().startsWith("bearer ")
    ? cabecalho.slice(7).trim()
    : String(req.get("x-api-key") ?? "").trim();
}

/** compara sem vazar pelo tempo de resposta quantos caracteres batem */
function tokenNaLista(token, lista) {
  if (!token) return false;
  const recebido = Buffer.from(token);
  return lista.some((t) => {
    const esperado = Buffer.from(t);
    return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
  });
}

/**
 * Backup criptografado. O robô de backup grava os dados num repositório
 * PÚBLICO do GitHub — pedidos com CPF e endereço, cadastros B2B, chaves Pix
 * de afiliados. Com BACKUP_CHAVE (32 bytes em base64) no Render, esses
 * conjuntos saem cifrados (AES-256-GCM) e só este servidor consegue ler de
 * volta. O vetor de inicialização é derivado do conteúdo (HMAC), então o
 * mesmo dado gera o mesmo arquivo e o robô não commita mudança fantasma.
 * Sem a variável, o comportamento é o antigo (texto aberto).
 */
const BACKUP_CHAVE = (() => {
  const k = Buffer.from((process.env.BACKUP_CHAVE ?? "").trim(), "base64");
  return k.length === 32 ? k : null;
})();

function cifrarBackup(dados, contagem) {
  if (!BACKUP_CHAVE) return dados;
  const { geradoEm, restauracaoOk, ...conteudo } = dados;
  const texto = Buffer.from(JSON.stringify(conteudo));
  const iv = crypto.createHmac("sha256", BACKUP_CHAVE).update(texto).digest().subarray(0, 12);
  const cifra = crypto.createCipheriv("aes-256-gcm", BACKUP_CHAVE, iv);
  const corpo = Buffer.concat([cifra.update(texto), cifra.final()]);
  return {
    geradoEm,
    restauracaoOk,
    contagem, // o robô usa para a trava de "vazio = dado perdido"
    cifrado: { iv: iv.toString("base64"), tag: cifra.getAuthTag().toString("base64"), dados: corpo.toString("base64") },
  };
}

/** devolve o conteúdo em claro de um backup (cifrado ou antigo, em texto aberto) */
function decifrarBackup(json) {
  if (!json?.cifrado) return json;
  if (!BACKUP_CHAVE) throw new Error("backup cifrado, mas BACKUP_CHAVE não está configurada");
  const decifra = crypto.createDecipheriv("aes-256-gcm", BACKUP_CHAVE, Buffer.from(json.cifrado.iv, "base64"));
  decifra.setAuthTag(Buffer.from(json.cifrado.tag, "base64"));
  const texto = Buffer.concat([decifra.update(Buffer.from(json.cifrado.dados, "base64")), decifra.final()]);
  return JSON.parse(texto.toString("utf8"));
}

// ===== Sessões do painel do administrador =====
// O painel do site entra com o código de 6 dígitos no e-mail; se o e-mail é de
// administrador, /codigo/verificar devolve também um token de sessão do painel
// (vale 7 dias). É ele que abre as rotas de admin — a chave antiga ficava
// escrita no código público do site, que qualquer visitante consegue ler.
// Quem é admin: hash SHA-256 do e-mail em minúsculas (o endereço não fica no
// código público). PAINEL_ADMIN_EMAILS_SHA256 no Render troca a lista.
const ADMINS_PAINEL = new Set(
  (
    process.env.PAINEL_ADMIN_EMAILS_SHA256 ??
    // lojabeautynow@gmail.com, Fabiana, Sandro, Mauricio, Gui (as mesmas do painel do site)
    "3d398f24c18a478378ca799120bd933dba302008dac7fce2e8e9239bd17b67c9,45e590fc9272ca2a68b2a266e38590a7b389ef2af62051dc8cdee52caee53698,8caaeefeb8310133359ce747b56079797de49ac37d09ca530a4750d98a830aa9,825c8cdefd2eb630af52c571974e4882c80c293964aee770b79e0103982a5623,634f50b8431565ccabd2b30ec3cc93169e45a8ca379f347c93ec33086340fc85"
  )
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^[0-9a-f]{64}$/.test(h))
);
const SESSAO_PAINEL_MS = 7 * 24 * 3600_000;
const ARQ_SESSOES_PAINEL = "/tmp/painel-sessoes.json";
const hashSha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const ehEmailAdmin = (email) => ADMINS_PAINEL.has(hashSha256(String(email).trim().toLowerCase()));
/** hash do token → { expira, quem (hash do e-mail) } */
const sessoesPainel = new Map();
try {
  const fs = await import("node:fs");
  const salvas = fs.existsSync(ARQ_SESSOES_PAINEL) ? JSON.parse(fs.readFileSync(ARQ_SESSOES_PAINEL, "utf8")) : (doBanco("painel-sessoes") ?? []);
  for (const [h, s] of salvas) if (s?.expira > Date.now()) sessoesPainel.set(h, s);
} catch {
  /* sem sessões: os admins entram de novo */
}
function salvarSessoesPainel() {
  for (const [h, s] of sessoesPainel) if (s.expira <= Date.now()) sessoesPainel.delete(h);
  const lista = [...sessoesPainel];
  import("node:fs")
    .then((fs) => fs.writeFileSync(ARQ_SESSOES_PAINEL, JSON.stringify(lista)))
    .catch(() => undefined);
  void gravarNoBanco("painel-sessoes", lista);
}
function abrirSessaoPainel(email) {
  const token = crypto.randomBytes(32).toString("base64url");
  sessoesPainel.set(hashSha256(token), { expira: Date.now() + SESSAO_PAINEL_MS, quem: hashSha256(email) });
  salvarSessoesPainel();
  return token;
}
function sessaoPainelValida(token) {
  if (!token || token.length > 100) return false;
  const s = sessoesPainel.get(hashSha256(token));
  return Boolean(s && s.expira > Date.now() && ADMINS_PAINEL.has(s.quem));
}

/**
 * rota de admin: sessão do painel ou token de administração (cabeçalho
 * Authorization), ou a chave de exportação (EXPORT_CHAVE, só no Render)
 */
function ehAdmin(req) {
  const token = tokenDoCabecalho(req);
  if (tokenNaLista(token, PAINEL_ADMIN_TOKENS) || sessaoPainelValida(token)) return true;
  const chave = String(req.body?.chave ?? req.query?.chave ?? "");
  return Boolean(EXPORT_CHAVE) && chave === EXPORT_CHAVE;
}

/**
 * Chave dos robôs do GitHub (catálogo, logos): só abre o que é do catálogo
 * — exportar do Hub, o estado da sincronização, as marcas — e nada de
 * cliente, pedido ou Bling. Pode ficar escrita nos robôs (ROBO_CHAVE no
 * Render); a de admin (EXPORT_CHAVE) não.
 */
const ROBO_CHAVE = (process.env.ROBO_CHAVE ?? "").trim();
function ehRobo(req) {
  if (ehAdmin(req)) return true;
  const chave = String(req.body?.chave ?? req.query?.chave ?? "");
  return Boolean(ROBO_CHAVE) && chave === ROBO_CHAVE;
}

/**
 * Exportação para o robô de backup: sai cifrada (o mesmo conteúdo que fica no
 * repositório público), então não precisa de chave. Sem BACKUP_CHAVE ela
 * sairia aberta: aí só para o admin.
 */
const podeExportarCifrado = (req) => Boolean(BACKUP_CHAVE) || ehAdmin(req);
const exportacao = { estado: "parado", progresso: "", json: null, erro: null };

// ---- Estoque ao vivo (Hub → site) ----
// O catálogo publicado guarda o estoque do dia em que foi gerado. Por cima
// dele o site aplica este retrato (GET /catalogo/estoque), que o servidor
// refaz sozinho a cada 2 h e a cada coleta pedida pelo robô ou pelo admin:
// o que acabou no Hub sai de venda sem esperar uma nova publicação.
const ESTOQUE_INTERVALO_MS = 2 * 3600_000;
/**
 * coleta mais nova que isto vale para o robô (ele pede "refazer" todo dia e só
 * espera 15 min; uma coleta leva ~13). Como o servidor coleta sozinho a cada
 * 2 h, o robô quase sempre já encontra uma pronta e não corre contra o relógio.
 */
const COLETA_FRESCA_MS = 3 * 3600_000;
/**
 * menos produtos que isto = a coleta veio pela metade: não vira estoque.
 * A listagem do Hub só traz o que tem estoque: em 04/12 eram 744 (+156 de
 * marcas extras), então a antiga trava de 900 congelava o estoque ao vivo.
 */
const MIN_PRODUTOS_COLETA = 500;
// volta do banco no boot (o /tmp some a cada publicação); vazio até a 1ª coleta
let estoqueAtual = (() => {
  const salvo = doBanco("estoque-atual");
  return salvo && typeof salvo.porSku === "object" && salvo.porSku ? salvo : { atualizadoEm: null, total: 0, porSku: {} };
})();
let coletaTerminadaEm = 0;

/** estoque por SKU a partir da coleta (mesmas regras do scripts/sincronizar-catalogo.mjs) */
function estoqueDaColeta(json) {
  const { brutos = [] } = JSON.parse(json);
  const primeiro = (obj, ...nomes) => {
    for (const n of nomes) {
      const v = obj?.[n];
      if (v !== undefined && v !== null && v !== "") return v;
    }
    return undefined;
  };
  const porSku = {};
  for (const b of brutos) {
    const sku = primeiro(b, "sku", "codigo", "id");
    if (sku === undefined) continue;
    const preco = Number(primeiro(b, "preco", "preco_venda", "valor", "price") ?? 0);
    const estoque = Number(primeiro(b, "estoque", "quantidade", "stock", "disponivel") ?? 0);
    // sem preço no Hub não se vende (mesma regra do catálogo)
    porSku[String(sku)] = preco > 0 && Number.isFinite(estoque) ? Math.max(0, Math.floor(estoque)) : 0;
  }
  return porSku;
}

/** coleta o catálogo do Hub em segundo plano; ao terminar, atualiza o estoque ao vivo */
function iniciarColeta(modo = "rapido") {
  if (exportacao.estado === "coletando") return false;
  exportacao.estado = "coletando";
  exportacao.progresso = `iniciando (modo ${modo})…`;
  exportacao.erro = null;
  exportacao.json = null;
  console.log(`[exportar-catalogo] coleta iniciada (${modo})`);
  coletarCatalogoHub(modo)
    .then((json) => {
      exportacao.json = json;
      exportacao.estado = "pronto";
      coletaTerminadaEm = Date.now();
      console.log("[exportar-catalogo] coleta concluída");
      try {
        const porSku = estoqueDaColeta(json);
        const total = Object.keys(porSku).length;
        if (total >= MIN_PRODUTOS_COLETA) {
          estoqueAtual = { atualizadoEm: new Date().toISOString(), total, porSku };
          gravarNoBanco("estoque-atual", estoqueAtual).catch(() => undefined);
          console.log(`[estoque] retrato novo: ${total} SKUs, ${Object.values(porSku).filter((n) => n > 0).length} com estoque`);
        } else {
          console.error(`[estoque] coleta pequena demais (${total}) — mantive o retrato anterior`);
        }
      } catch (erro) {
        console.error(`[estoque] não consegui ler a coleta: ${erro.message}`);
      }
    })
    .catch((erro) => {
      exportacao.estado = "erro";
      exportacao.erro = String(erro.message).slice(0, 300);
      console.error("[exportar-catalogo] falha:", erro.message);
    });
  return true;
}

async function coletarCatalogoHub(modo = "rapido") {
  // até 3 tentativas por chamada — o Hub às vezes demora/engasga.
  // Ficha avulsa (marcas extras) espera menos: uma que travar não pode
  // segurar a coleta inteira (era o que estourava o tempo do robô diário).
  const apiHub = async (caminho, { tentativas = 3, espera = 45_000 } = {}) => {
    let ultimoErro;
    for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
      try {
        const r = await fetch(`${HUB_API_URL}${caminho}`, {
          headers: { "X-API-Key": HUB_API_KEY },
          signal: AbortSignal.timeout(espera),
        });
        if (!r.ok) throw new Error(`${caminho} → HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
        return r.json();
      } catch (erro) {
        ultimoErro = erro;
        if (tentativa < tentativas) await new Promise((f) => setTimeout(f, 2000 * tentativa));
      }
    }
    throw ultimoErro;
  };
  const valor = (obj, ...nomes) => {
    for (const n of nomes) {
      const v = n.split(".").reduce((acc, p) => (acc == null ? acc : acc[p]), obj);
      if (v !== undefined && v !== null && v !== "") return v;
    }
    return undefined;
  };
  exportacao.progresso = "listando produtos…";
  const brutos = [];
  let pagina = 1;
  for (;;) {
    const lote = await apiHub(`/produtos?pagina=${pagina}&por_pagina=100`);
    const itens = Array.isArray(lote)
      ? lote
      : (lote.produtos ?? lote.dados ?? lote.data ?? lote.items ?? []);
    if (!itens.length) break;
    brutos.push(...itens);
    exportacao.progresso = `listando produtos… ${brutos.length}`;
    const totalPaginas = valor(lote, "total_paginas", "totalPages", "meta.total_paginas", "meta.last_page");
    if (totalPaginas && pagina >= Number(totalPaginas)) break;
    if (itens.length < 100) break;
    pagina++;
  }
  // marcas que ficam fora da listagem de e-commerce do Hub (Bradeco e grupo:
  // Sallve, Bioderma, Ruby Rose…): a listagem não traz, mas a ficha por SKU
  // sim — busca cada uma e junta. SKU que já veio pela listagem é ignorado,
  // então quando o Hub liberar a marca nada duplica. Ficha que falhar fica de
  // fora sem derrubar a coleta.
  try {
    const fs = await import("node:fs");
    const { skus: extras = [] } = JSON.parse(fs.readFileSync(new URL("./produtos-extras.json", import.meta.url), "utf8"));
    const jaVieram = new Set(brutos.map((b) => String(valor(b, "sku", "codigo", "id"))));
    const faltam = extras.map(String).filter((s) => !jaVieram.has(s));
    for (let i = 0; i < faltam.length; i += 16) {
      const lote = await Promise.all(
        faltam
          .slice(i, i + 16)
          .map((sku) => apiHub(`/produtos/${encodeURIComponent(sku)}`, { tentativas: 2, espera: 15_000 }).catch(() => null))
      );
      for (const p of lote) {
        if (!p || !valor(p, "sku", "codigo")) continue;
        // sem preço no Hub não se vende (Ruby Rose): sai sem estoque, e o
        // site mostra "Avise-me" em vez de R$ 0,00 com botão de comprar
        const temPreco = Number(valor(p, "preco", "preco_venda")) > 0;
        brutos.push(temPreco ? p : { ...p, estoque: 0, disponivel: false });
      }
      exportacao.progresso = `marcas extras: ${Math.min(i + 16, faltam.length)}/${faltam.length}`;
    }
  } catch (erro) {
    console.error(`[catalogo] marcas extras: ${erro.message}`);
  }
  const detalhes = [];
  if (modo === "completo") {
    const skus = brutos.map((b) => valor(b, "sku", "codigo", "id")).filter((s) => s !== undefined);
    const CONCORRENCIA = 8;
    for (let i = 0; i < skus.length; i += CONCORRENCIA) {
      await Promise.all(
        skus.slice(i, i + CONCORRENCIA).map(async (sku) => {
          try {
            detalhes.push([String(sku), await apiHub(`/produtos/${encodeURIComponent(sku)}`)]);
          } catch {
            // ficha indisponível — a listagem já traz o essencial
          }
        })
      );
      exportacao.progresso = `fichas completas: ${Math.min(i + CONCORRENCIA, skus.length)}/${skus.length}`;
    }
  }
  return JSON.stringify({
    exportadoEm: new Date().toISOString(),
    total: brutos.length,
    brutos,
    detalhes,
  });
}

const paginaExport = (titulo, corpo, atualizar = false) =>
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
   ${atualizar ? '<meta http-equiv="refresh" content="8">' : ""}
   <title>Exportar catálogo — BeautyNow</title></head>
   <body style="font-family:Arial;background:#F7F8FA;margin:0;padding:40px 16px">
   <div style="max-width:560px;margin:auto;background:#fff;border:1px solid #E4E6EA;border-radius:14px;padding:28px">
   <p style="font-size:20px;font-weight:bold;margin:0 0 10px;color:#4A2882">${titulo}</p>
   <div style="color:#333;font-size:15px;line-height:1.6">${corpo}</div></div></body></html>`;

/**
 * Modo RÁPIDO (padrão da rota /exportar-catalogo/rapido): baixa só a
 * listagem paginada — nome, preço, marca, foto e estoque vêm nela — em
 * segundos, bem abaixo do limite de requisição do Render. As fichas
 * completas (descrição longa) ficam para o modo completo.
 */
aplicacao.get("/exportar-catalogo/rapido", (req, res) => {
  res.redirect(`/exportar-catalogo?chave=${encodeURIComponent(String(req.query.chave ?? ""))}`);
});

/**
 * Baixa o logo oficial de cada marca (a partir do site oficial pesquisado)
 * e devolve um JSON com as imagens em base64 para versionar no repositório.
 * Fontes: Clearbit Logo (valida o domínio) e favicon em alta do Google.
 */
const LOGOS_DOMINIOS = {
  arvensis: ["arvensis.com.br"],
  batiste: ["batistehair.com", "batiste.com.br"],
  bioderma: ["bioderma.com.br", "bioderma.com"],
  "beleza-brasileira": ["belezabrasileira.com.br"],
  "bruna-tavares": ["lojabrunatavares.com.br", "brunatavares.com.br"],
  byem: ["byem.com.br"],
  "d-vence": ["dvence.com.br"],
  dentalclean: ["dentalclean.com.br"],
  evoly: ["evoly.com.br", "evolyprofissional.com.br"],
  hidratei: ["hidratei.com.br"],
  issue: ["issueprofessional.com"],
  "jacques-janine": ["jacquesjanine.com.br"],
  joico: ["joico.com", "joico.com.br"],
  "k-pro": ["kpro.com.br", "lojakpro.com.br"],
  latika: ["latika.com.br"],
  "mari-maria": ["marimariamakeup.com"],
  mawwal: ["mawwal.com.br"],
  melu: ["melubyrubyrose.com.br", "rubyrose.com.br"],
  nina: ["ninamakeup.com.br", "loja.ninamakeup.com.br"],
  noue: ["nouecosmeticos.com.br"],
  oceane: ["oceane.com.br"],
  rebeel: ["rebeel.com.br"],
  reyou: ["reyou.com.br"],
  sallve: ["sallve.com.br"],
  senscience: ["senscience.com"],
  soffie: ["soffie.com.br"],
  theoric: ["theoric.com.br", "theoricprofessional.com.br"],
  wahl: ["wahl.com.br", "wahlbrasil.com.br", "wahlusa.com", "wahl.com"],
  "widi-care": ["widicare.com.br"],
};

aplicacao.get("/exportar-logos", async (req, res) => {
  if (!ehRobo(req)) {
    return res.status(403).json({ erro: "Chave de exportação inválida." });
  }
  const CABECALHOS_NAVEGADOR = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
    Accept: "image/avif,image/webp,image/png,image/*,*/*;q=0.8",
  };
  const baixar = async (url) => {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(15_000),
      redirect: "follow",
      headers: CABECALHOS_NAVEGADOR,
    });
    if (!r.ok) return null;
    const tipo = r.headers.get("content-type") ?? "";
    if (!tipo.startsWith("image/")) return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length < 400) return null; // ícone vazio/degenerado
    return { mime: tipo.split(";")[0], base64: bytes.toString("base64"), bytes };
  };
  // lê a home do site e extrai o melhor ícone declarado no HTML
  const iconeDaHome = async (dominio) => {
    try {
      const r = await fetch(`https://${dominio}/`, {
        signal: AbortSignal.timeout(15_000),
        redirect: "follow",
        headers: { ...CABECALHOS_NAVEGADOR, Accept: "text/html" },
      });
      if (!r.ok) return null;
      const html = (await r.text()).slice(0, 200_000);
      const links = [...html.matchAll(/<link[^>]+rel=["']([^"']*icon[^"']*)["'][^>]*>/gi)].map(
        (m) => m[0]
      );
      // prioriza apple-touch-icon (180px) e ícones grandes
      links.sort((a, b) => {
        const nota = (t) =>
          (/apple-touch/i.test(t) ? 2 : 0) + (/sizes=["'](\d{3,})/i.test(t) ? 1 : 0);
        return nota(b) - nota(a);
      });
      for (const tag of links) {
        const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
        if (!href) continue;
        const url = href.startsWith("http")
          ? href
          : href.startsWith("//")
            ? `https:${href}`
            : `https://${dominio}${href.startsWith("/") ? "" : "/"}${href}`;
        const img = await baixar(url).catch(() => null);
        if (img) return img;
      }
      // fallback: apple-touch-icon em caminho padrão
      return (
        (await baixar(`https://${dominio}/apple-touch-icon.png`).catch(() => null)) ??
        (await baixar(`https://${dominio}/favicon.ico`).catch(() => null))
      );
    } catch {
      return null;
    }
  };
  // favicon "globo" padrão do Google (domínio inexistente) para descartar genéricos
  const padrao = await baixar(
    "https://www.google.com/s2/favicons?domain=dominio-inexistente-bn123.com.br&sz=128"
  ).catch(() => null);

  const logos = {};
  const falhas = [];
  // ?marcas=batiste,latika → busca só essas (recoleta pontual de logo ruim)
  const filtro = String(req.query.marcas ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const alvo = filtro.length
    ? Object.fromEntries(Object.entries(LOGOS_DOMINIOS).filter(([s]) => filtro.includes(s)))
    : LOGOS_DOMINIOS;
  for (const [slug, dominios] of Object.entries(alvo)) {
    let achado = null;
    for (const d of dominios) {
      achado =
        (await baixar(`https://logo.clearbit.com/${d}?size=512`).catch(() => null)) ??
        (await iconeDaHome(d)) ??
        (await (async () => {
          const f = await baixar(`https://www.google.com/s2/favicons?domain=${d}&sz=256`).catch(
            () => null
          );
          if (f && padrao && f.bytes.equals(padrao.bytes)) return null; // globo genérico
          return f;
        })());
      if (achado) {
        logos[slug] = { dominio: d, mime: achado.mime, base64: achado.base64 };
        break;
      }
    }
    if (!achado) falhas.push(slug);
    console.log(`[exportar-logos] ${slug}: ${achado ? "ok (" + logos[slug].dominio + ")" : "FALHOU"}`);
  }
  res.setHeader("Content-Disposition", 'attachment; filename="logos-marcas.json"');
  res.json({ geradoEm: new Date().toISOString(), total: Object.keys(logos).length, falhas, logos });
});

aplicacao.get("/exportar-catalogo", (req, res) => {
  if (!ehRobo(req)) {
    return res.status(403).send(paginaExport("Chave inválida", "Confira a EXPORT_CHAVE nas variáveis do Render e o parâmetro ?chave= do link."));
  }
  if (!HUB_API_KEY) {
    return res.status(400).send(paginaExport("Falta configurar", "A variável <b>HUB_API_KEY</b> não está preenchida no Render."));
  }
  // o link volta com a MESMA chave que chegou (a do robô não vira a de admin)
  const chaveLink = encodeURIComponent(String(req.query.chave ?? ""));
  // "refazer" com uma coleta de menos de 3 h: entrega a que já está pronta
  const fresca = exportacao.estado === "pronto" && Date.now() - coletaTerminadaEm < COLETA_FRESCA_MS;
  if (exportacao.estado === "pronto" && (!req.query.refazer || fresca)) {
    return res.send(
      paginaExport(
        "✅ Catálogo pronto!",
        `A coleta terminou. <br><br>
         <a href="/exportar-catalogo/baixar?chave=${chaveLink}"
            style="display:inline-block;background:#4A2882;color:#fff;text-decoration:none;font-weight:bold;border-radius:999px;padding:14px 28px">⬇ Baixar catalogo-hub.json</a>
         <br><br><small>Para coletar de novo do zero: <a href="/exportar-catalogo?chave=${chaveLink}&refazer=1">refazer exportação</a></small>`
      )
    );
  }
  if (exportacao.estado === "coletando") {
    return res.send(
      paginaExport(
        "⏳ Coletando o catálogo…",
        `O servidor está buscando os produtos no Hub Suprir.<br><br>
         <b>Progresso:</b> ${exportacao.progresso || "iniciando…"}<br><br>
         Esta página se atualiza sozinha a cada 8 segundos — deixa aberta.`,
        true
      )
    );
  }
  if (exportacao.estado === "erro" && !req.query.refazer) {
    return res.send(
      paginaExport(
        "❌ A coleta falhou",
        `<b>Erro:</b> ${exportacao.erro}<br><br>
         <a href="/exportar-catalogo?chave=${chaveLink}&refazer=1">Tentar de novo</a>`
      )
    );
  }
  // inicia a coleta em segundo plano e mostra a página de progresso.
  // modo padrão "rapido": só a listagem (nome, preço, marca, foto, estoque) —
  // termina em segundos; "completo" busca também as 1.222 fichas.
  const modo = String(req.query.modo ?? "") === "completo" ? "completo" : "rapido";
  iniciarColeta(modo);
  res.send(
    paginaExport(
      "⏳ Coleta iniciada!",
      "O servidor começou a buscar os produtos no Hub Suprir. Esta página se atualiza sozinha a cada 8 segundos — deixa aberta até aparecer o botão de download.",
      true
    )
  );
});

aplicacao.get("/exportar-catalogo/baixar", (req, res) => {
  if (!ehRobo(req)) {
    return res.status(403).send(paginaExport("Chave inválida", "Confira o link."));
  }
  if (exportacao.estado !== "pronto" || !exportacao.json) {
    return res.redirect(`/exportar-catalogo?chave=${encodeURIComponent(String(req.query.chave ?? ""))}`);
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="catalogo-hub.json"');
  res.send(exportacao.json);
});

// estoque ao vivo para o site (público: só SKU e quantidade, como a página do produto já mostra)
aplicacao.get("/catalogo/estoque", (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(estoqueAtual);
});

// refaz o retrato do estoque sozinho: 3 min depois de subir e a cada 2 h
if (HUB_API_KEY) {
  setTimeout(() => iniciarColeta("rapido"), 3 * 60_000);
  setInterval(() => iniciarColeta("rapido"), ESTOQUE_INTERVALO_MS);
}

/** gera o código de 6 dígitos e manda por e-mail; { ok } ou { status, erro } */
async function pedirCodigo(email, marca = "beautynow") {
  if (!emailValido(email)) return { status: 400, erro: "E-mail inválido." };

  const agora = Date.now();
  const registro = pendentes.get(email);
  const enviosRecentes = (registro?.envios ?? []).filter((t) => agora - t < VALIDADE_MS);
  if (enviosRecentes.length >= MAX_ENVIOS_POR_JANELA) {
    return { status: 429, erro: "Muitos envios. Aguarde alguns minutos e tente de novo." };
  }

  const codigo = String(randomInt(0, 1000000)).padStart(6, "0");
  pendentes.set(email, {
    codigo,
    expiraEm: agora + VALIDADE_MS,
    tentativas: 0,
    envios: [...enviosRecentes, agora],
  });

  try {
    await enviarEmailCodigo(email, codigo, marca);
    return { ok: true };
  } catch (erro) {
    console.error("falha no envio de e-mail:", erro.message);
    return { status: 502, erro: "Não foi possível enviar o e-mail agora. Tente novamente." };
  }
}

/** confere o código digitado; { ok } ou { status, erro } */
function conferirCodigo(email, codigo) {
  const registro = pendentes.get(email);

  if (!registro) return { status: 400, erro: "Nenhuma verificação em andamento. Faça login de novo." };
  if (Date.now() > registro.expiraEm) {
    pendentes.delete(email);
    return { status: 400, erro: "O código expirou. Faça login novamente." };
  }
  registro.tentativas += 1;
  if (registro.tentativas > MAX_TENTATIVAS) {
    pendentes.delete(email);
    return { status: 429, erro: "Muitas tentativas. Faça login novamente." };
  }
  if (codigo !== registro.codigo) {
    return { status: 400, erro: "Código incorreto. Confira os 6 dígitos." };
  }
  pendentes.delete(email);
  return { ok: true };
}

aplicacao.post("/codigo", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  // a loja que pediu escolhe a logo do e-mail (só BeautyNow ou Be2Beauty)
  const loja = req.body?.loja === "be2beauty" ? "be2beauty" : "beautynow";
  const r = await pedirCodigo(email, loja);
  if (r.erro) return res.status(r.status).json({ erro: r.erro });
  res.json({ ok: true });
});

aplicacao.post("/codigo/verificar", (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const r = conferirCodigo(email, String(req.body?.codigo ?? "").trim());
  if (r.erro) return res.status(r.status).json({ erro: r.erro });
  // e-mail de administrador: já leva a sessão do painel
  res.json(ehEmailAdmin(email) ? { ok: true, tokenAdmin: abrirSessaoPainel(email) } : { ok: true });
});

// o admin saiu do painel: a sessão deixa de valer
aplicacao.post("/painel/sair", (req, res) => {
  const token = tokenDoCabecalho(req);
  if (token && sessoesPainel.delete(hashSha256(token))) salvarSessoesPainel();
  res.json({ ok: true });
});

// ===== Histórico de pedidos (painel do admin) =====
// Cada pedido do site fica guardado aqui com TODOS os dados (itens, valor,
// endereço de entrega, contato) para o admin abrir no painel e ver o detalhe.
// O status vira "pago" quando o webhook do Mercado Pago confirma.
const ARQ_PEDIDOS_LOJA = "/tmp/pedidos-loja.json";
// o disco do Render é temporário: some a cada publicação. O robô de backup
// versiona este arquivo no GitHub de hora em hora e é dele que o histórico
// volta quando o servidor sobe de novo.
const PEDIDOS_BACKUP_URL =
  "https://raw.githubusercontent.com/MauricioSUprir/teste/claude/beauty-now-ecommerce-fbfxh2/pedidos-backup.json";
let pedidosLoja = [];
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_PEDIDOS_LOJA)) {
    pedidosLoja = JSON.parse(fs.readFileSync(ARQ_PEDIDOS_LOJA, "utf8"));
  } else if (doBanco("pedidos")) {
    pedidosLoja = doBanco("pedidos");
  } else {
    const r = await fetch(PEDIDOS_BACKUP_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) {
      const dados = decifrarBackup(await r.json());
      pedidosLoja = Array.isArray(dados) ? dados : (dados.pedidos ?? []);
      console.log(`[pedidos] histórico restaurado do backup: ${pedidosLoja.length} pedido(s)`);
    } else if (r?.status !== 404) {
      marcarFalhaRestauracao("pedidos");
    }
  }
} catch {
  pedidosLoja = [];
}

async function salvarPedidosLoja() {
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_PEDIDOS_LOJA, JSON.stringify(pedidosLoja));
  } catch {
    /* segue em memória */
  }
  await gravarNoBanco("pedidos", pedidosLoja);
}

function registrarPedidoLoja(pedido) {
  if (!pedido?.numero) return;
  const registro = {
    numero: String(pedido.numero),
    data: pedido.data ?? new Date().toISOString(),
    loja: lojaValida(pedido.loja),
    clienteNome: String(pedido.clienteNome ?? ""),
    clienteEmail: String(pedido.clienteEmail ?? ""),
    cpf: String(pedido.cpf ?? ""),
    telefone: String(pedido.telefone ?? ""),
    endereco: pedido.endereco ?? null,
    itens: Array.isArray(pedido.itens) ? pedido.itens : [],
    totalCentavos: Number(pedido.totalCentavos ?? 0),
    meio: String(pedido.meio ?? ""),
    freteNome: String(pedido.freteNome ?? ""),
    cupom: pedido.cupom ?? null,
    descontoCentavos: Number(pedido.descontoCentavos ?? 0),
    afiliado: pedido.afiliado ?? null,
    vendedorUsuario: pedido.vendedorUsuario ?? null,
    status: "aguardando_pagamento",
  };
  pedidosLoja = [registro, ...pedidosLoja.filter((p) => p.numero !== registro.numero)];
  if (pedidosLoja.length > 2000) pedidosLoja = pedidosLoja.slice(0, 2000);
  salvarPedidosLoja();
  emitirEventoPainel("pedido.criado", registro);
}

function atualizarStatusPedidoLoja(numero, status, extras = {}) {
  const p = pedidosLoja.find((x) => x.numero === String(numero));
  if (!p || p.status === status) return;
  p.status = status;
  Object.assign(p, extras);
  salvarPedidosLoja();
  console.log(`[pedidos] ${numero} → ${status}`);
  emitirEventoPainel(status === "pago" ? "pedido.pago" : "pedido.status", p);
}

// lista completa para o painel do admin (dados de entrega inclusos)
aplicacao.get("/pedidos/lista", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  if (Date.now() - ultimaConferencia > 60_000) {
    // espera até 8s: cobre o caso comum (poucos pendentes) sem travar o painel
    await Promise.race([
      conferirPagamentosPendentes().catch(() => undefined),
      new Promise((r) => setTimeout(r, 8_000)),
    ]);
  }
  res.json({ ok: true, total: pedidosLoja.length, pedidos: pedidosLoja.slice(0, 300) });
});

// situação de um pedido para a tela "Meus pedidos" do cliente. O navegador
// guarda o status da hora da compra, que fica velho quando o Pix é pago depois,
// no app do banco (BN-185545, 15/10: pago no servidor, "aguardando" na tela).
// Só responde com o e-mail do pedido junto: sem ele não dá para sair testando
// números. Devolve só o status, nenhum dado pessoal.
aplicacao.get("/pedidos/situacao/:numero", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const numero = String(req.params.numero ?? "").trim().toUpperCase();
  const email = String(req.query.email ?? "").trim().toLowerCase();
  const p = pedidosLoja.find((x) => x.numero === numero);
  if (!p || !email || String(p.clienteEmail ?? "").trim().toLowerCase() !== email) {
    return res.status(404).json({ ok: false });
  }
  if (p.status === "aguardando_pagamento" && Date.now() - ultimaConferencia > 60_000) {
    await Promise.race([
      conferirPagamentosPendentes().catch(() => undefined),
      new Promise((r) => setTimeout(r, 8_000)),
    ]);
  }
  res.json({ ok: true, status: p.status, pagoEm: p.pagoEm ?? null });
});

// backup para o robô do GitHub versionar (o histórico sobrevive à publicação)
aplicacao.get("/pedidos/exportar", (req, res) => {
  if (!podeExportarCifrado(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  res.json(
    cifrarBackup(
      { geradoEm: new Date().toISOString(), restauracaoOk: !restauracaoFalhou, pedidos: pedidosLoja },
      pedidosLoja.length
    )
  );
});

// admin marca pago (venda fora do MP) ou cancela
aplicacao.post("/pedidos/status", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const status = String(req.body?.status ?? "");
  if (!["pago", "cancelado", "aguardando_pagamento"].includes(status)) {
    return res.status(400).json({ erro: "Status inválido." });
  }
  atualizarStatusPedidoLoja(
    String(req.body?.numero ?? ""),
    status,
    status === "pago" ? { pagoEm: new Date().toISOString(), pagoManual: true } : {}
  );
  res.json({ ok: true });
});

aplicacao.post("/pedidos", async (req, res) => {
  const pedido = req.body ?? {};
  guardarPedidoRecente(pedido); // o webhook do MP usa isso para faturar no Bling
  anotarPedidoAfiliado(pedido); // se veio de link de afiliado, fica anotado até pagar
  if (!pedido.testeChave) registrarPedidoLoja(pedido); // histórico p/ o painel do admin

  // pedido de TESTE (só com a chave do admin): registra a atribuição de
  // afiliado mas NÃO vai ao Hub nem dispara aviso de venda
  if (pedido.testeChave && EXPORT_CHAVE && pedido.testeChave === EXPORT_CHAVE) {
    return res.json({ ok: true, teste: true });
  }

  // notificação de venda para o(s) admin(s) — independe do Hub.
  // Com Mercado Pago ativo, a notificação sai no webhook quando o pagamento
  // é APROVADO (evita avisar venda que nunca foi paga).
  if (!MP_ACCESS_TOKEN) {
    notificarVenda(pedido).catch((erro) =>
      console.error("falha ao notificar venda:", erro.message)
    );
  }

  if (!HUB_API_KEY) {
    // sem chave configurada, o pedido fica só no registro do site
    return res.json({ ok: true, hub: "nao-configurado" });
  }
  try {
    const resposta = await fetch(`${HUB_API_URL}/pedidos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": HUB_API_KEY },
      body: JSON.stringify(pedido),
    });
    const corpo = await resposta.text();
    res.status(resposta.status).type("application/json").send(corpo || "{}");
  } catch (erro) {
    console.error("falha ao gravar pedido no Hub:", erro.message);
    res.status(502).json({ erro: "O Hub não respondeu. O pedido ficou registrado no site." });
  }
});

// ===== Mercado Pago =====
// O dinheiro de cada venda cai direto na conta MP dona do Access Token.
// Pix: pagamento direto com QR na confirmação. Cartão/boleto: Checkout Pro
// (página segura do próprio Mercado Pago — nenhum dado de cartão passa aqui).

async function mp(caminho, opcoes = {}) {
  const resposta = await fetch(`${MP_API}${caminho}`, {
    ...opcoes,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
      ...(opcoes.headers ?? {}),
    },
  });
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    throw new Error(corpo.message ?? `Mercado Pago HTTP ${resposta.status}`);
  }
  return corpo;
}

aplicacao.post("/pagamentos/pix", async (req, res) => {
  if (!MP_ACCESS_TOKEN) return res.status(503).json({ erro: "Mercado Pago ainda não configurado." });
  const { pedido, cpf } = req.body ?? {};
  if (!pedido?.numero || !pedido?.totalCentavos || !pedido?.clienteEmail) {
    return res.status(400).json({ erro: "Pedido incompleto." });
  }
  try {
    const nomes = String(pedido.clienteNome ?? "").trim().split(/\s+/);
    const pagamento = await mp("/v1/payments", {
      method: "POST",
      headers: { "X-Idempotency-Key": `bn-pix-${pedido.numero}` },
      body: JSON.stringify({
        transaction_amount: Math.round(pedido.totalCentavos) / 100,
        description: `BeautyNow — pedido ${pedido.numero}`,
        payment_method_id: "pix",
        external_reference: pedido.numero,
        ...(URL_WEBHOOK_MP ? { notification_url: URL_WEBHOOK_MP } : {}),
        payer: {
          email: pedido.clienteEmail,
          first_name: nomes[0] ?? "Cliente",
          last_name: nomes.slice(1).join(" ") || "BeautyNow",
          ...(cpf ? { identification: { type: "CPF", number: String(cpf).replace(/\D/g, "") } } : {}),
        },
      }),
    });
    const dadosPix = pagamento.point_of_interaction?.transaction_data ?? {};
    res.json({
      ok: true,
      paymentId: pagamento.id,
      status: pagamento.status,
      copiaCola: dadosPix.qr_code ?? null,
      qrBase64: dadosPix.qr_code_base64 ?? null,
    });
  } catch (erro) {
    console.error("falha ao criar Pix:", erro.message);
    res.status(502).json({ erro: "Não foi possível gerar o Pix agora. Tente novamente." });
  }
});

aplicacao.post("/pagamentos/checkout-pro", async (req, res) => {
  if (!MP_ACCESS_TOKEN) return res.status(503).json({ erro: "Mercado Pago ainda não configurado." });
  const { pedido, meio, loja } = req.body ?? {};
  if (!pedido?.numero || !Array.isArray(pedido.itens)) {
    return res.status(400).json({ erro: "Pedido incompleto." });
  }
  const { siteUrl, statementDescriptor } = dadosDaLoja(loja);
  try {
    // itens do MP precisam somar o total real do pedido (frete e cupom incluídos)
    const produtosCentavos = pedido.itens.reduce(
      (soma, i) => soma + Math.round(i.precoCentavos) * (i.quantidade || 1),
      0
    );
    const totalCentavos = Math.round(pedido.totalCentavos ?? produtosCentavos);
    let itens = pedido.itens.map((i) => ({
      title: i.titulo,
      quantity: i.quantidade,
      currency_id: "BRL",
      unit_price: Math.round(i.precoCentavos) / 100,
    }));
    const diferenca = totalCentavos - produtosCentavos;
    if (diferenca > 0) {
      itens.push({
        title: pedido.freteNome ? `Frete — ${pedido.freteNome}` : "Frete",
        quantity: 1,
        currency_id: "BRL",
        unit_price: diferenca / 100,
      });
    } else if (diferenca < 0) {
      // desconto maior que o frete: o MP não aceita item negativo,
      // então a cobrança vira uma linha única com o total já com desconto
      itens = [
        {
          title: `Pedido ${pedido.numero} — ${statementDescriptor === "BE2BEAUTY" ? "Be2Beauty" : statementDescriptor === "PULSE" ? "PULSE" : statementDescriptor === "BRADECO" ? "Bradeco" : "BeautyNow"}`,
          quantity: 1,
          currency_id: "BRL",
          unit_price: totalCentavos / 100,
        },
      ];
    }
    const preferencia = await mp("/checkout/preferences", {
      method: "POST",
      body: JSON.stringify({
        external_reference: pedido.numero,
        items: itens,
        payer: { email: pedido.clienteEmail, name: pedido.clienteNome },
        payment_methods:
          meio === "boleto"
            ? { excluded_payment_types: [{ id: "credit_card" }, { id: "debit_card" }] }
            : { excluded_payment_types: [{ id: "ticket" }], installments: 6 },
        back_urls: {
          success: `${siteUrl}/checkout/confirmacao/`,
          pending: `${siteUrl}/checkout/confirmacao/`,
          failure: `${siteUrl}/checkout/`,
        },
        auto_return: "approved",
        statement_descriptor: statementDescriptor,
        ...(URL_WEBHOOK_MP ? { notification_url: URL_WEBHOOK_MP } : {}),
      }),
    });
    // sempre o init_point oficial. Em modo teste (token TEST-), o pagamento
    // deve ser feito logado com a CONTA DE TESTE de comprador do painel MP —
    // logado com conta real, o checkout de teste recusa ("sacola vazia" /
    // "não é possível pagar com esses dados")
    res.json({ ok: true, initPoint: preferencia.init_point });
  } catch (erro) {
    console.error("falha ao criar preferência:", erro.message);
    res.status(502).json({ erro: "Não foi possível iniciar o pagamento agora. Tente novamente." });
  }
});

aplicacao.get("/pagamentos/status/:id", async (req, res) => {
  if (!MP_ACCESS_TOKEN) return res.status(503).json({ erro: "Mercado Pago ainda não configurado." });
  try {
    const pagamento = await mp(`/v1/payments/${encodeURIComponent(req.params.id)}`);
    // a consulta foi feita direto no MP: se já aprovou, o pedido vira pago
    // mesmo que o webhook ainda não tenha chegado
    if (pagamento.status === "approved") {
      aplicarPagamentoAprovado(pagamento, "consulta").catch(() => undefined);
    }
    res.json({ ok: true, status: pagamento.status, pedido: pagamento.external_reference ?? null });
  } catch (erro) {
    console.error("falha ao consultar pagamento:", erro.message);
    res.status(502).json({ erro: "Não foi possível consultar o pagamento." });
  }
});

// webhook do Mercado Pago (configurar no painel MP apontando para /pagamentos/webhook)
aplicacao.post("/pagamentos/webhook", async (req, res) => {
  res.sendStatus(200); // responde rápido; processamento segue abaixo
  try {
    const id = req.body?.data?.id ?? req.query?.id ?? req.query?.["data.id"];
    if (!id || !MP_ACCESS_TOKEN) return;
    const pagamento = await mp(`/v1/payments/${id}`);
    console.log(`[mp-webhook] pedido=${pagamento.external_reference} status=${pagamento.status}`);
    if (pagamento.status === "approved") await aplicarPagamentoAprovado(pagamento, "webhook");
  } catch (erro) {
    console.error("falha no webhook MP:", erro.message);
  }
});

/**
 * Pagamento aprovado no Mercado Pago → pedido "pago" no painel, pedido no
 * Bling, comissão de afiliado e aviso de venda. Só roda UMA vez por pedido:
 * o MP repete o webhook, e a conferência automática (abaixo) e a tela de
 * confirmação do cliente também chegam aqui. Quem chama sempre consultou o
 * pagamento direto na API do MP — nunca confia em dado vindo do navegador.
 */
const pagamentosProcessados = new Set();
async function aplicarPagamentoAprovado(pagamento, origem) {
  const numero = pagamento.external_reference ? String(pagamento.external_reference) : null;
  const chave = numero ?? `mp-${pagamento.id}`;
  if (pagamentosProcessados.has(chave)) return;
  const registro = numero ? pedidosLoja.find((p) => p.numero === numero) : null;
  if (registro?.status === "pago") {
    pagamentosProcessados.add(chave);
    return;
  }
  pagamentosProcessados.add(chave);
  console.log(`[pagamentos] ${chave} aprovado (${origem}) → pago`);

  // histórico do painel: o pedido vira "pago"
  if (numero) atualizarStatusPedidoLoja(numero, "pago", { pagamentoId: pagamento.id, pagoEm: pagamento.date_approved ?? null });

  // fatura no Bling com os dados completos do pedido: a memória do /pedidos
  // ou, se o servidor reiniciou desde a compra, o histórico guardado
  const completo = (numero && pedidosRecentes.get(numero)) ?? registro;
  if (completo) {
    criarPedidoNoBling(completo).catch(() => undefined);
  } else if (numero) {
    console.warn(`[bling] pedido ${numero} aprovado mas sem dados completos`);
  }

  // venda veio de link de afiliado? credita a comissão (uma vez só)
  if (numero) {
    creditarVendaAfiliado(numero, Math.round((pagamento.transaction_amount ?? 0) * 100)).catch((erro) =>
      console.error(`[afiliados] falha ao creditar: ${erro.message}`)
    );
  }

  await notificarVenda({
    ...(completo ?? {}),
    numero: numero ?? String(pagamento.id),
    data: pagamento.date_approved ?? new Date().toISOString(),
    clienteNome:
      completo?.clienteNome ||
      [pagamento.payer?.first_name, pagamento.payer?.last_name].filter(Boolean).join(" "),
    clienteEmail: completo?.clienteEmail || pagamento.payer?.email || "",
    meio: pagamento.payment_method_id === "pix" ? "pix" : pagamento.payment_type_id === "ticket" ? "boleto" : "cartao",
    totalCentavos: Math.round((pagamento.transaction_amount ?? 0) * 100),
    itens: completo?.itens ?? [],
  }).catch((erro) => console.error("falha ao notificar venda:", erro.message));
}

/**
 * Conferência automática: o webhook pode não chegar (servidor dormindo,
 * notificação perdida, URL não cadastrada no painel do MP). Então os
 * pedidos "aguardando pagamento" dos últimos 30 dias são conferidos direto
 * no Mercado Pago: ao abrir o painel de pedidos, a cada 10 minutos e logo
 * depois que o servidor acorda.
 */
let ultimaConferencia = 0;
let conferenciaEmAndamento = null;

/**
 * Resumo do que o Mercado Pago tem de um pedido ainda não pago:
 * sem_tentativa — nenhum pagamento criado (cliente saiu do checkout)
 * pendente      — Pix/boleto ainda dentro do prazo, pode ser pago
 * expirado      — Pix venceu sem pagamento
 * recusado      — cartão recusado
 * cancelado     — pagamento cancelado/estornado no MP
 */
function resultadoMp(pagamentos) {
  if (!pagamentos.length) return "sem_tentativa";
  if (pagamentos.some((r) => ["pending", "in_process", "authorized", "in_mediation"].includes(r.status))) return "pendente";
  if (pagamentos.some((r) => r.status === "rejected")) return "recusado";
  if (pagamentos.some((r) => r.status === "cancelled" && r.status_detail === "expired")) return "expirado";
  return "cancelado";
}

function anotarConferenciaMp(pedido, resultado) {
  const antes = pedido.conferenciaMp?.resultado;
  pedido.conferenciaMp = { resultado, em: new Date().toISOString() };
  if (antes !== resultado) salvarPedidosLoja();
}
async function conferirPagamentosPendentes() {
  if (!MP_ACCESS_TOKEN) return 0;
  if (conferenciaEmAndamento) return conferenciaEmAndamento;
  conferenciaEmAndamento = (async () => {
    let aprovados = 0;
    const limite = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const pendentes = pedidosLoja
      .filter((p) => p.status === "aguardando_pagamento" && new Date(p.data).getTime() >= limite)
      .slice(0, 60);
    for (const p of pendentes) {
      try {
        const busca = await mp(
          `/v1/payments/search?external_reference=${encodeURIComponent(p.numero)}&sort=date_created&criteria=desc&limit=10`
        );
        const doPedido = (busca.results ?? []).filter((r) => String(r.external_reference) === p.numero);
        const aprovado = doPedido.find((r) => r.status === "approved");
        if (aprovado) {
          await aplicarPagamentoAprovado(aprovado, "conferencia");
          aprovados++;
        } else {
          // o que o Mercado Pago diz deste pedido, para o painel não mostrar
          // só "aguardando" quando o Pix já expirou ou o cartão nem foi pago
          anotarConferenciaMp(p, resultadoMp(doPedido));
        }
      } catch (erro) {
        console.error(`[pagamentos] falha ao conferir ${p.numero}: ${erro.message}`);
      }
    }
    ultimaConferencia = Date.now();
    reenviarPagosAoBling().catch(() => undefined);
    if (aprovados) console.log(`[pagamentos] conferência: ${aprovados} pedido(s) confirmados`);
    return aprovados;
  })().finally(() => {
    conferenciaEmAndamento = null;
  });
  return conferenciaEmAndamento;
}
setTimeout(() => conferirPagamentosPendentes().catch(() => undefined), 30_000);
setInterval(() => conferirPagamentosPendentes().catch(() => undefined), 10 * 60 * 1000);

// conferência manual do admin: o que o Mercado Pago diz sobre um pedido
// (para confirmar um pagamento com o número da transação na mão)
aplicacao.get("/pagamentos/pedido/:numero", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  if (!MP_ACCESS_TOKEN) return res.status(503).json({ erro: "Mercado Pago ainda não configurado." });
  try {
    const numero = String(req.params.numero);
    const busca = await mp(
      `/v1/payments/search?external_reference=${encodeURIComponent(numero)}&sort=date_created&criteria=desc&limit=20`
    );
    const pedido = pedidosLoja.find((p) => p.numero === numero) ?? null;
    res.json({
      ok: true,
      pedido: pedido && { numero: pedido.numero, status: pedido.status, totalCentavos: pedido.totalCentavos },
      pagamentos: (busca.results ?? []).map((r) => ({
        id: r.id,
        status: r.status,
        detalhe: r.status_detail,
        valor: r.transaction_amount,
        valorRecebido: r.transaction_details?.net_received_amount ?? null,
        meio: r.payment_method_id,
        criadoEm: r.date_created,
        aprovadoEm: r.date_approved,
        producao: r.live_mode,
        pagadorEmail: r.payer?.email ?? null,
      })),
    });
  } catch (erro) {
    res.status(502).json({ erro: erro.message });
  }
});

// pagamentos dos últimos 30 dias no Mercado Pago, cruzados com os pedidos do
// site — mostra pagamento aprovado cujo pedido não está no histórico. Sem
// dado pessoal (nem e-mail do pagador)
aplicacao.get("/pagamentos/recentes", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  if (!MP_ACCESS_TOKEN) return res.status(503).json({ erro: "Mercado Pago ainda não configurado." });
  try {
    const busca = await mp(
      "/v1/payments/search?sort=date_created&criteria=desc&range=date_created&begin_date=NOW-30DAYS&end_date=NOW&limit=100"
    );
    const porNumero = new Map(pedidosLoja.map((p) => [p.numero, p]));
    res.set("Cache-Control", "no-store");
    res.json({
      ok: true,
      pagamentos: (busca.results ?? []).map((r) => {
        const pedido = r.external_reference ? porNumero.get(String(r.external_reference)) : null;
        return {
          id: r.id,
          status: r.status,
          detalhe: r.status_detail,
          pedido: r.external_reference ?? null,
          pedidoNoSite: Boolean(pedido),
          statusNoSite: pedido?.status ?? null,
          valor: r.transaction_amount,
          meio: r.payment_method_id,
          criadoEm: r.date_created,
          aprovadoEm: r.date_approved,
          producao: r.live_mode,
        };
      }),
    });
  } catch (erro) {
    res.status(502).json({ erro: erro.message });
  }
});

// ===== API do painel externo (somente leitura) =====
// Para o painel de gestão do grupo acompanhar as vendas das quatro lojas ao
// vivo. Token próprio (PAINEL_API_TOKENS, separados por vírgula), diferente
// da chave do admin — dá para trocar ou revogar sem mexer no site. Só
// leitura: nada aqui altera pedido. Dados do cliente vão no mínimo para
// gestão (nome, e-mail, cidade/UF): sem CPF, telefone ou endereço completo.
// Documentação: docs/api-painel.md
const PAINEL_TOKENS = (process.env.PAINEL_API_TOKENS ?? "")
  .split(",")
  .map((t) => t.trim())
  .filter((t) => t.length >= 24);
const PAINEL_WEBHOOK_URL = (process.env.PAINEL_WEBHOOK_URL ?? "").trim();

function tokenPainelValido(req) {
  const token = tokenDoCabecalho(req);
  return tokenNaLista(token, PAINEL_TOKENS) || tokenNaLista(token, PAINEL_ADMIN_TOKENS);
}

function exigirTokenPainel(req, res, next) {
  if (PAINEL_TOKENS.length === 0 && PAINEL_ADMIN_TOKENS.length === 0) {
    return res.status(503).json({ erro: "API do painel não configurada." });
  }
  if (!tokenPainelValido(req)) return res.status(401).json({ erro: "Token inválido ou ausente." });
  res.set("Cache-Control", "no-store");
  next();
}

/** pedido no formato público da API (sem CPF, telefone nem endereço completo) */
function pedidoParaPainel(p) {
  return {
    numero: p.numero,
    loja: p.loja,
    data: p.data,
    status: p.status,
    pagoEm: p.pagoEm ?? null,
    meio: p.meio,
    totalCentavos: p.totalCentavos,
    descontoCentavos: p.descontoCentavos ?? 0,
    cupom: p.cupom ?? null,
    frete: p.freteNome || null,
    afiliado: p.afiliado ?? null,
    vendedor: p.vendedorUsuario ?? null,
    cliente: {
      nome: p.clienteNome,
      email: p.clienteEmail,
      cidade: p.endereco?.cidade ?? null,
      uf: p.endereco?.uf ?? null,
    },
    itens: (p.itens ?? []).map((i) => ({
      sku: i.sku ?? null,
      titulo: i.titulo,
      quantidade: i.quantidade,
      precoCentavos: i.precoCentavos,
    })),
    enviadoAoBling: Boolean(p.blingId),
  };
}

/** filtros comuns: ?desde=AAAA-MM-DD&ate=AAAA-MM-DD&loja=&status= */
function filtrarPedidosPainel(q) {
  const desde = q.desde ? new Date(`${q.desde}T00:00:00-03:00`).getTime() : 0;
  const ate = q.ate ? new Date(`${q.ate}T23:59:59.999-03:00`).getTime() : Infinity;
  const loja = q.loja ? String(q.loja) : null;
  const status = q.status ? String(q.status) : null;
  return pedidosLoja.filter((p) => {
    const t = new Date(p.data).getTime();
    return t >= desde && t <= ate && (!loja || p.loja === loja) && (!status || p.status === status);
  });
}

const diaBrasilia = (iso) =>
  new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

aplicacao.get("/api/v1/resumo", exigirTokenPainel, (req, res) => {
  const lista = filtrarPedidosPainel({ ...req.query, status: undefined });
  const pagos = lista.filter((p) => p.status === "pago");
  const somar = (l) => l.reduce((s, p) => s + (p.totalCentavos ?? 0), 0);
  const agrupar = (chave) => {
    const mapa = {};
    for (const p of pagos) {
      const k = chave(p) || "outro";
      mapa[k] ??= { pedidos: 0, faturamentoCentavos: 0 };
      mapa[k].pedidos++;
      mapa[k].faturamentoCentavos += p.totalCentavos ?? 0;
    }
    return mapa;
  };
  const faturamento = somar(pagos);
  res.json({
    periodo: { desde: req.query.desde ?? null, ate: req.query.ate ?? null, loja: req.query.loja ?? null },
    pedidos: lista.length,
    pagos: pagos.length,
    aguardandoPagamento: lista.filter((p) => p.status === "aguardando_pagamento").length,
    cancelados: lista.filter((p) => p.status === "cancelado").length,
    faturamentoCentavos: faturamento,
    ticketMedioCentavos: pagos.length ? Math.round(faturamento / pagos.length) : 0,
    porLoja: agrupar((p) => p.loja),
    porMeio: agrupar((p) => p.meio),
    porDia: agrupar((p) => diaBrasilia(p.pagoEm ?? p.data)),
    atualizadoEm: new Date().toISOString(),
  });
});

aplicacao.get("/api/v1/pedidos", exigirTokenPainel, (req, res) => {
  const limite = Math.min(500, Math.max(1, Number(req.query.limite ?? 100) || 100));
  const lista = filtrarPedidosPainel(req.query);
  res.json({ total: lista.length, pedidos: lista.slice(0, limite).map(pedidoParaPainel) });
});

aplicacao.get("/api/v1/pedidos/:numero", exigirTokenPainel, (req, res) => {
  const p = pedidosLoja.find((x) => x.numero === String(req.params.numero));
  if (!p) return res.status(404).json({ erro: "Pedido não encontrado." });
  res.json(pedidoParaPainel(p));
});

// ao vivo: Server-Sent Events. Cada pedido criado, pago ou com status
// mudado chega na hora; um "ping" a cada 25s mantém a conexão aberta.
const assinantesPainel = new Set();
aplicacao.get("/api/v1/eventos", exigirTokenPainel, (req, res) => {
  res.set({ "Content-Type": "text/event-stream", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  res.write(`event: conectado\ndata: ${JSON.stringify({ em: new Date().toISOString() })}\n\n`);
  const ping = setInterval(() => res.write(`: ping\n\n`), 25_000);
  assinantesPainel.add(res);
  req.on("close", () => {
    clearInterval(ping);
    assinantesPainel.delete(res);
  });
});

function emitirEventoPainel(tipo, pedido) {
  const dados = { tipo, em: new Date().toISOString(), pedido: pedidoParaPainel(pedido) };
  for (const res of assinantesPainel) res.write(`event: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`);
  // e/ou empurra para o painel, se ele tiver um endereço para receber.
  // Assinatura HMAC-SHA256 do corpo com o 1º token, no cabeçalho X-Assinatura.
  if (PAINEL_WEBHOOK_URL && PAINEL_TOKENS[0]) {
    const corpo = JSON.stringify(dados);
    const assinatura = crypto.createHmac("sha256", PAINEL_TOKENS[0]).update(corpo).digest("hex");
    fetch(PAINEL_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Assinatura": assinatura },
      body: corpo,
      signal: AbortSignal.timeout(10_000),
    }).catch((erro) => console.error(`[painel] webhook falhou: ${erro.message}`));
  }
}

// ===== "Atualizar catálogo agora" (botão do painel) =====
// O catálogo é montado pelo robô do GitHub (sincronizar-catalogo.yml). O
// botão do admin só deixa um pedido aqui; o robô que acorda o servidor a
// cada 10 min vê o pedido e dispara a sincronização na hora, sem esperar a
// rodada diária. O robô devolve o resultado em /catalogo/atualizacao.
const ESTADO_CATALOGO_PADRAO = { pedidoEm: null, iniciadoEm: null, terminadoEm: null, resultado: null };
let estadoCatalogo = { ...ESTADO_CATALOGO_PADRAO, ...(doBanco("catalogo-atualizacao") ?? {}) };
function salvarEstadoCatalogo() {
  gravarNoBanco("catalogo-atualizacao", estadoCatalogo).catch(() => undefined);
}

aplicacao.get("/catalogo/atualizacao", (req, res) => {
  if (!ehRobo(req)) return res.status(403).json({ erro: "Chave inválida." });
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, ...estadoCatalogo, pendente: Boolean(estadoCatalogo.pedidoEm) });
});

aplicacao.post("/catalogo/atualizacao", (req, res) => {
  const acao = String(req.body?.acao ?? "");
  // pedir é o botão do painel (só o admin); iniciar e terminar são do robô
  if (!(acao === "pedir" ? ehAdmin(req) : ehRobo(req))) return res.status(403).json({ erro: "Chave inválida." });
  const agora = new Date().toISOString();
  if (acao === "pedir") {
    estadoCatalogo.pedidoEm ??= agora;
  } else if (acao === "iniciar") {
    estadoCatalogo = { ...estadoCatalogo, pedidoEm: null, iniciadoEm: agora, terminadoEm: null, resultado: null };
  } else if (acao === "terminar") {
    const resultado = String(req.body?.resultado ?? "");
    if (!["publicado", "sem-novidade", "falhou"].includes(resultado)) {
      return res.status(400).json({ erro: "Resultado inválido." });
    }
    estadoCatalogo = { ...estadoCatalogo, terminadoEm: agora, resultado };
  } else {
    return res.status(400).json({ erro: "Ação inválida." });
  }
  salvarEstadoCatalogo();
  console.log(`[catalogo] atualização: ${acao}${req.body?.resultado ? ` (${req.body.resultado})` : ""}`);
  res.json({ ok: true, ...estadoCatalogo, pendente: Boolean(estadoCatalogo.pedidoEm) });
});

// marcas cadastradas no Hub Suprir (com logo, quando houver) — o robô de
// catálogo usa para trazer a logo oficial de cada marca do próprio painel
aplicacao.get("/hub/marcas", async (req, res) => {
  if (!ehRobo(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  if (!HUB_API_KEY) return res.status(503).json({ erro: "Hub não configurado." });
  try {
    const r = await fetch(`${HUB_API_URL}/marcas`, {
      headers: { "X-API-Key": HUB_API_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    const corpo = await r.text();
    res.status(r.status).type(r.headers.get("content-type") ?? "application/json").send(corpo);
  } catch (erro) {
    res.status(502).json({ erro: erro.message });
  }
});

// diagnóstico do catálogo do Hub (só leitura, só o token de ADMIN do painel —
// a chave pública de exportação não serve aqui): consulta a ficha ou a
// listagem de produtos do Hub para ver o que vem das marcas que ficam fora da
// vitrine do e-commerce (Bradeco: Ruby Rose, Sallve, Bioderma…). Só caminhos
// /produtos e /marcas, só GET.
aplicacao.get("/hub/diagnostico", async (req, res) => {
  if (!tokenNaLista(tokenDoCabecalho(req), PAINEL_ADMIN_TOKENS)) {
    return res.status(403).json({ erro: "Token de admin obrigatório." });
  }
  if (!HUB_API_KEY) return res.status(503).json({ erro: "Hub não configurado." });
  const caminho = String(req.query.caminho ?? "");
  if (!/^\/(produtos|marcas)(\/[\w.\-]+)?(\?[\w=&%.+\- ]*)?$/.test(caminho)) {
    return res.status(400).json({ erro: "Caminho não permitido." });
  }
  try {
    const r = await fetch(`${HUB_API_URL}${caminho}`, {
      headers: { "X-API-Key": HUB_API_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(45_000),
    });
    res.set("Cache-Control", "no-store");
    res.status(r.status).type(r.headers.get("content-type") ?? "application/json").send(await r.text());
  } catch (erro) {
    res.status(502).json({ erro: erro.message });
  }
});

// ===== Cupons de desconto =====
// O admin cria no painel e o cupom passa a valer em qualquer aparelho. Antes
// ficavam só no navegador de quem criou — o cliente digitava e recebia
// "cupom não encontrado". A lista completa só sai com a chave do admin; o
// público só confere um código por vez.
const ARQ_CUPONS = "/tmp/cupons.json";
const CUPOM_BOAS_VINDAS = { codigo: "BEMVINDA10", tipo: "percentual", valor: 10, minimoCentavos: 9900, ativo: true };
/**
 * Cupons fixos no código: valem mesmo quando o banco está fora (o que o painel
 * salva some quando o servidor reinicia sem banco). Voltam a cada boot; o
 * painel ainda pode desligá-los até o próximo reinício.
 */
const CUPONS_FIXOS = [
  CUPOM_BOAS_VINDAS,
  // pedido no grupo, 18/12/2026: 15% a partir de R$ 99, sem data de fim
  { codigo: "DAY15", tipo: "percentual", valor: 15, minimoCentavos: 9900, ativo: true },
];
let cupons = [...CUPONS_FIXOS];
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_CUPONS)) cupons = JSON.parse(fs.readFileSync(ARQ_CUPONS, "utf8"));
  else if (Array.isArray(doBanco("cupons"))) cupons = doBanco("cupons");
} catch {
  /* ficam os cupons fixos */
}
for (const fixo of CUPONS_FIXOS) {
  if (!cupons.some((c) => c.codigo === fixo.codigo)) cupons.push(fixo);
}

function normalizarCupom(c) {
  const codigo = String(c?.codigo ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const tipo = c?.tipo === "valor" ? "valor" : "percentual";
  const valor = Math.round(Number(c?.valor));
  const minimoCentavos = Math.max(0, Math.round(Number(c?.minimoCentavos ?? 0)));
  if (!/^[A-Z0-9_-]{2,30}$/.test(codigo) || !Number.isFinite(valor) || valor <= 0) return null;
  if (tipo === "percentual" && valor > 90) return null;
  return { codigo, tipo, valor, minimoCentavos, ativo: c?.ativo !== false };
}

aplicacao.get("/cupons/validar", (req, res) => {
  res.set("Cache-Control", "no-store");
  const codigo = String(req.query.codigo ?? "").trim().toUpperCase();
  const cupom = cupons.find((c) => c.codigo === codigo && c.ativo);
  if (!cupom) return res.status(404).json({ ok: false });
  res.json({ ok: true, cupom });
});

aplicacao.get("/cupons/lista", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, cupons });
});

aplicacao.post("/cupons", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  if (!Array.isArray(req.body?.cupons)) return res.status(400).json({ erro: "Lista de cupons inválida." });
  const lista = [];
  for (const c of req.body.cupons) {
    const n = normalizarCupom(c);
    if (n && !lista.some((x) => x.codigo === n.codigo)) lista.push(n);
  }
  cupons = lista;
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_CUPONS, JSON.stringify(cupons));
  } catch {
    /* segue em memória + banco */
  }
  await gravarNoBanco("cupons", cupons);
  console.log(`[cupons] lista salva: ${cupons.map((c) => c.codigo).join(", ")}`);
  res.json({ ok: true, cupons });
});

// ===== Envio de banners da home pelo navegador =====
// O Mauricio sobe as artes aqui; o robô do GitHub coleta em
// /enviar-banners/exportar e o site ganha o carrossel.
const BANNERS_SLOTS = ["banner-1", "banner-2", "banner-3", "banner-4", "banner-5"];
// arte vertical opcional do mesmo banner, só para celular: um banner largo de
// desktop vira uma tira fininha e ilegível no telefone. Quando o slot "-mobile"
// existe, o site usa ele nas telas pequenas.
const BANNERS_SLOTS_MOBILE = BANNERS_SLOTS.map((s) => `${s}-mobile`);
const TODOS_SLOTS_BANNER = [...BANNERS_SLOTS, ...BANNERS_SLOTS_MOBILE];
// chave "loja:slot" → { mime, base64, versao }. Cada loja tem os próprios
// banners: antes era um conjunto só, e o banner subido no painel de uma loja
// aparecia nas quatro.
const bannersEnviados = new Map();
const chaveBanner = (loja, slot) => `${lojaValida(loja)}:${slot}`;
/** backup antigo guardava só "banner-1"; sem loja na chave, era da BeautyNow */
const normalizarChaveBanner = (k) => (k.includes(":") ? k : `beautynow:${k}`);
const ARQ_BANNERS = "/tmp/banners-enviados.json";
const BANNERS_BACKUP_URL = (process.env.BANNERS_BACKUP_URL ?? "").trim() ||
  "https://raw.githubusercontent.com/MauricioSUprir/teste/claude/beauty-now-ecommerce-fbfxh2/banners-enviados.json";
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_BANNERS)) {
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(ARQ_BANNERS, "utf8")))) {
      bannersEnviados.set(normalizarChaveBanner(k), v);
    }
  } else if (bancoInicial && [...bancoInicial.keys()].some((k) => k.startsWith("banner:"))) {
    // O banco diz QUAIS banners existem e a versão de cada um (sem a imagem).
    // A imagem vem do backup do GitHub (não gasta o tráfego do Supabase); só um
    // banner mais novo que o backup (subido há menos de ~10 min) é buscado no banco.
    const r = await fetch(BANNERS_BACKUP_URL, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    const backup = r?.ok ? ((await r.json().catch(() => null))?.banners ?? {}) : {};
    const doBackup = new Map(Object.entries(backup).map(([k, v]) => [normalizarChaveBanner(k), v]));
    for (const [k, v] of bancoInicial) {
      if (!k.startsWith("banner:") || v?.__apagado) continue;
      const chave = k.slice("banner:".length), copia = doBackup.get(chave);
      if (copia?.base64 && Number(copia.versao ?? 0) >= Number(v?.versao ?? 0)) {
        bannersEnviados.set(chave, copia);
        continue;
      }
      try {
        const linhas = await chamarBanco("ler_dados_prefixo", { p_prefixo: k });
        const linha = (linhas ?? []).find((l) => l.chave === k);
        if (linha?.valor?.base64) bannersEnviados.set(chave, linha.valor);
        else if (copia?.base64) bannersEnviados.set(chave, copia);
      } catch (erro) {
        console.error(`[banco] banner ${chave}: ${erro.message}`);
        if (copia?.base64) bannersEnviados.set(chave, copia);
      }
    }
    if (!r?.ok && r?.status !== 404) marcarFalhaRestauracao("banners");
  } else {
    // deploy novo apaga o /tmp — recarrega do backup versionado no GitHub
    const r = await fetch(BANNERS_BACKUP_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) {
      const backup = (await r.json())?.banners ?? {};
      for (const [k, v] of Object.entries(backup)) bannersEnviados.set(normalizarChaveBanner(k), v);
    } else if (r?.status !== 404) {
      marcarFalhaRestauracao("banners");
    }
  }
} catch {
  /* sem banners salvos */
}

async function salvarBanners() {
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_BANNERS, JSON.stringify(Object.fromEntries(bannersEnviados)));
  } catch {
    /* segue em memória */
  }
}

// ---- endpoints públicos do carrossel (o site busca daqui em tempo real) ----
aplicacao.get("/banners", (req, res) => {
  const loja = lojaValida(req.query.loja);
  // a versão vai na URL: trocou a arte, muda o endereço, e nenhum celular fica
  // mostrando a imagem antiga guardada no cache
  const url = (slot) => {
    const b = bannersEnviados.get(chaveBanner(loja, slot));
    return b ? `/banners/imagem/${slot}?loja=${loja}&v=${b.versao ?? 0}` : null;
  };
  const lista = BANNERS_SLOTS.filter((s) => bannersEnviados.has(chaveBanner(loja, s))).map((slot) => ({
    slot,
    url: url(slot),
    urlMobile: url(`${slot}-mobile`),
  }));
  // a lista muda quando o ADM sobe um banner: nunca pode vir de cache
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, banners: lista });
});

aplicacao.get("/banners/imagem/:slot", (req, res) => {
  const b = bannersEnviados.get(chaveBanner(req.query.loja, String(req.params.slot)));
  if (!b) return res.status(404).end();
  res.setHeader("Content-Type", b.mime);
  // a URL já carrega a versão (?v=), então a imagem pode ficar em cache à vontade
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.end(Buffer.from(b.base64, "base64"));
});

aplicacao.post("/enviar-banners/excluir", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const { slot, loja } = req.body ?? {};
  if (!TODOS_SLOTS_BANNER.includes(slot)) return res.status(400).json({ erro: "Banner inválido." });
  bannersEnviados.delete(chaveBanner(loja, slot));
  await salvarBanners();
  await gravarNoBanco(`banner:${chaveBanner(loja, slot)}`, APAGADO);
  res.json({ ok: true, total: bannersEnviados.size });
});

aplicacao.get("/enviar-banners", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).send(paginaExport("Chave inválida", "Use o link com ?chave= correto."));
  }
  // página antiga de envio: vale para a loja do link (?loja=), BeautyNow se faltar
  const lojaPagina = lojaValida(req.query.loja);
  const blocos = BANNERS_SLOTS.map((slot, i) => {
    const ok = bannersEnviados.has(chaveBanner(lojaPagina, slot));
    return `<div style="border:2px dashed ${ok ? "#1E8E5A" : "#c9c2dd"};border-radius:12px;padding:16px;margin:10px 0;background:#fff">
      <b>Banner ${i + 1}</b>${i > 0 ? " (opcional)" : ""} — <span id="st-${slot}" style="color:${ok ? "#1E8E5A" : "#777"}">${ok ? "✅ recebido" : "aguardando imagem"}</span><br>
      <input type="file" accept="image/*" style="margin-top:8px" onchange="enviar('${slot}', this)">
      <div id="pv-${slot}" style="margin-top:8px"></div>
    </div>`;
  }).join("");
  res.send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Enviar banners — BeautyNow</title></head>
  <body style="font-family:system-ui,sans-serif;background:#f4f2fa;margin:0;padding:24px">
  <div style="max-width:560px;margin:0 auto">
  <h1 style="color:#4A2882">Banners da home</h1>
  <p>Envie de 1 a 5 artes. <b>Formato ideal: deitado (paisagem), pelo menos 1200 de largura</b>
  — ex.: 1600×600. O carrossel troca sozinho a cada 20 segundos, na ordem dos números.</p>
  ${blocos}
  <p id="geral" style="font-weight:bold"></p>
  <script>
  const CHAVE = ${JSON.stringify(EXPORT_CHAVE)};
  const LOJA = ${JSON.stringify(lojaPagina)};
  async function enviar(slot, input) {
    const arquivo = input.files[0];
    if (!arquivo) return;
    const st = document.getElementById("st-" + slot);
    st.textContent = "enviando…"; st.style.color = "#B8730C";
    const leitor = new FileReader();
    leitor.onload = async () => {
      const base64 = String(leitor.result).split(",")[1];
      try {
        const r = await fetch("/enviar-banners/salvar?chave=" + encodeURIComponent(CHAVE), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slot, loja: LOJA, mime: arquivo.type || "image/png", base64 }),
        });
        const dados = await r.json();
        if (dados.ok) {
          st.textContent = "✅ recebido"; st.style.color = "#1E8E5A";
          document.getElementById("pv-" + slot).innerHTML =
            '<img src="data:' + (arquivo.type || "image/png") + ';base64,' + base64 + '" style="max-width:100%;border-radius:8px;border:1px solid #eee">';
          document.getElementById("geral").textContent = dados.total + " banner(s) recebido(s). Pode avisar o Claude!";
        } else {
          st.textContent = "❌ " + (dados.erro || "falhou — tente de novo"); st.style.color = "#c0392b";
        }
      } catch (e) {
        st.textContent = "❌ sem conexão — tente de novo"; st.style.color = "#c0392b";
      }
    };
    leitor.readAsDataURL(arquivo);
  }
  </script>
  </div></body></html>`);
});

aplicacao.post("/enviar-banners/salvar", express.json({ limit: "10mb" }), async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const { slot, mime, base64, loja } = req.body ?? {};
  if (!TODOS_SLOTS_BANNER.includes(slot) || !base64 || !String(mime ?? "").startsWith("image/")) {
    return res.status(400).json({ erro: "Envio inválido." });
  }
  const bytes = Buffer.from(String(base64), "base64");
  if (bytes.length < 1000 || bytes.length > 7_000_000) {
    return res.status(400).json({ erro: "Imagem vazia ou grande demais (máx. 7MB)." });
  }
  const chave = chaveBanner(loja, slot);
  bannersEnviados.set(chave, { mime: String(mime), base64: String(base64), versao: Date.now() });
  await salvarBanners();
  await gravarNoBanco(`banner:${chave}`, bannersEnviados.get(chave));
  console.log(`[enviar-banners] recebido: ${chaveBanner(loja, slot)} (${bytes.length} bytes)`);
  res.json({ ok: true, total: bannersEnviados.size });
});

// o que já é público no site: o robô de backup baixa sem chave
aplicacao.get("/enviar-banners/exportar", (req, res) => {
  res.json({
    total: bannersEnviados.size,
    restauracaoOk: !restauracaoFalhou,
    banners: Object.fromEntries(bannersEnviados),
  });
});

// ===== Bling (ERP) =====
// Toda venda APROVADA vira pedido no Bling, junto com os dos marketplaces.
// Fluxo: /bling/conectar (autorizar logado no Bling) → /bling/callback guarda
// os tokens → o webhook do Mercado Pago cria o pedido ao aprovar o pagamento.
const BLING_CLIENT_ID = (process.env.BLING_CLIENT_ID ?? "").trim();
const BLING_CLIENT_SECRET = (process.env.BLING_CLIENT_SECRET ?? "").trim();
const BLING_OAUTH = "https://www.bling.com.br/Api/v3/oauth";
const BLING_API = "https://api.bling.com.br/Api/v3";
const BLING_ARQ_TOKENS = "/tmp/bling-tokens.json";

let blingTokens = null; // { access, refresh, expiraEm }
try {
  const fs = await import("node:fs");
  if (fs.existsSync(BLING_ARQ_TOKENS)) {
    blingTokens = JSON.parse(fs.readFileSync(BLING_ARQ_TOKENS, "utf8"));
  } else if (doBanco("bling-tokens")?.refresh) {
    // o Bling troca o refresh token a cada renovação: o válido é sempre o
    // último guardado no banco, não o que ficou na variável do Render
    blingTokens = doBanco("bling-tokens");
  } else if (process.env.BLING_REFRESH_TOKEN) {
    blingTokens = { access: "", refresh: process.env.BLING_REFRESH_TOKEN.trim(), expiraEm: 0 };
  }
} catch {
  /* sem tokens salvos */
}

async function blingSalvarTokens() {
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(BLING_ARQ_TOKENS, JSON.stringify(blingTokens));
  } catch {
    /* disco indisponível — segue só em memória */
  }
  // o /tmp some quando o servidor reinicia; sem isto, o refresh token novo
  // se perdia e a conexão com o Bling caía na reinicialização seguinte
  await gravarNoBanco("bling-tokens", blingTokens);
}

async function blingTrocarToken(params) {
  const basic = Buffer.from(`${BLING_CLIENT_ID}:${BLING_CLIENT_SECRET}`).toString("base64");
  const resposta = await fetch(`${BLING_OAUTH}/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(20_000),
  });
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok || !corpo.access_token) {
    // o Bling v3 devolve { error: { type, message, description } } — sem
    // abrir o objeto, o erro aparecia como "[object Object]"
    const e = corpo.error;
    const detalhe =
      corpo.error_description ??
      (typeof e === "object" && e ? e.description || e.message || e.type : e) ??
      `HTTP ${resposta.status}`;
    throw new Error(`Bling OAuth: ${detalhe}`);
  }
  blingTokens = {
    access: corpo.access_token,
    refresh: corpo.refresh_token ?? blingTokens?.refresh ?? "",
    expiraEm: Date.now() + (Number(corpo.expires_in ?? 21600) - 300) * 1000,
  };
  await blingSalvarTokens();
  return blingTokens;
}

async function blingAccessToken() {
  if (!BLING_CLIENT_ID || !BLING_CLIENT_SECRET) throw new Error("Bling não configurado (client id/secret).");
  if (!blingTokens?.refresh && !blingTokens?.access) throw new Error("Bling não conectado. Abra /bling/conectar.");
  if (blingTokens.access && Date.now() < blingTokens.expiraEm) return blingTokens.access;
  await blingTrocarToken({ grant_type: "refresh_token", refresh_token: blingTokens.refresh });
  return blingTokens.access;
}

// O Bling aceita no máximo 3 chamadas por segundo. Cada pedido faz 2 ou 3
// (busca do contato, criação do contato, pedido) e, com dois pedidos em
// sequência, o Bling devolvia 429. As chamadas passam por uma fila com
// intervalo mínimo e, se mesmo assim vier 429, esperam e tentam de novo.
const BLING_INTERVALO_MS = 450;
let blingFila = Promise.resolve();
let blingUltimaChamada = 0;
function blingNaVez() {
  const vez = blingFila.then(async () => {
    const espera = blingUltimaChamada + BLING_INTERVALO_MS - Date.now();
    if (espera > 0) await new Promise((r) => setTimeout(r, espera));
    blingUltimaChamada = Date.now();
  });
  blingFila = vez.catch(() => undefined);
  return vez;
}

async function bling(caminho, opcoes = {}, tentativa = 1) {
  const token = await blingAccessToken();
  await blingNaVez();
  const resposta = await fetch(`${BLING_API}${caminho}`, {
    ...opcoes,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(opcoes.headers ?? {}),
    },
    signal: AbortSignal.timeout(25_000),
  });
  const corpo = await resposta.json().catch(() => ({}));
  if (resposta.status === 429 && tentativa < 4) {
    await new Promise((r) => setTimeout(r, 1500 * tentativa));
    return bling(caminho, opcoes, tentativa + 1);
  }
  if (!resposta.ok) {
    const detalhe = corpo?.error?.description ?? corpo?.error?.message ?? JSON.stringify(corpo).slice(0, 300);
    // erro de validação: o Bling diz campo a campo o que recusou
    const campos = (corpo?.error?.fields ?? [])
      .map((f) => `${f.element ?? f.namespace ?? "campo"}: ${f.msg ?? f.message ?? ""}`)
      .join("; ");
    throw new Error(`Bling HTTP ${resposta.status}: ${detalhe}${campos ? ` (${campos})` : ""}`);
  }
  return corpo;
}

/** id do produto no Bling pelo código (SKU); null se não houver */
const blingProdutos = new Map();
async function blingProdutoId(sku) {
  if (blingProdutos.has(sku)) return blingProdutos.get(sku);
  const busca = await bling(`/produtos?codigo=${encodeURIComponent(sku)}`).catch(() => null);
  const id = busca?.data?.find((p) => String(p.codigo) === String(sku))?.id ?? busca?.data?.[0]?.id ?? null;
  if (id) blingProdutos.set(sku, id);
  return id;
}

/** Acha (por CPF) ou cria o contato do cliente no Bling; devolve o id. */
async function blingContato(pedido) {
  const cpf = String(pedido.cpf ?? "").replace(/\D/g, "");
  if (cpf) {
    const busca = await bling(`/contatos?numeroDocumento=${cpf}`).catch(() => null);
    const existente = busca?.data?.[0]?.id;
    if (existente) return existente;
  }
  const e = pedido.endereco ?? {};
  const criado = await bling("/contatos", {
    method: "POST",
    body: JSON.stringify({
      nome: pedido.clienteNome || "Cliente BeautyNow",
      tipo: "F",
      situacao: "A", // o Bling v3 exige; sem isso recusava o contato
      indicadorIe: 9, // pessoa física: não contribuinte de ICMS
      numeroDocumento: cpf || undefined,
      celular: pedido.telefone || undefined,
      email: pedido.clienteEmail || undefined,
      endereco: {
        geral: {
          endereco: e.logradouro || undefined,
          numero: e.numero || undefined,
          complemento: e.complemento || undefined,
          bairro: e.bairro || undefined,
          cep: e.cep || undefined,
          municipio: e.cidade || undefined,
          uf: e.uf || undefined,
        },
      },
    }),
  });
  return criado?.data?.id;
}

const blingEnviados = new Set(); // números de pedido já criados (evita duplicar)
let blingUltimoErro = null;

async function criarPedidoNoBling(pedido) {
  if (!pedido?.numero || blingEnviados.has(pedido.numero)) return;
  // marca durável no histórico: blingEnviados some quando o servidor reinicia
  const registro = pedidosLoja.find((p) => p.numero === String(pedido.numero));
  if (registro?.blingId) return;
  try {
    const contatoId = await blingContato(pedido);
    if (!contatoId) throw new Error("não consegui criar o contato do cliente");
    const corpo = await bling("/pedidos/vendas", {
      method: "POST",
      body: JSON.stringify({
        numeroLoja: pedido.numero,
        data: String(pedido.data ?? new Date().toISOString()).slice(0, 10),
        contato: { id: contatoId },
        itens: await Promise.all(
          (pedido.itens ?? []).map(async (i) => {
            // produto já cadastrado no Bling: o item aponta para ele (com só o
            // código, o Bling tenta cadastrar de novo e recusa: "código já existe")
            const produtoId = i.sku ? await blingProdutoId(i.sku) : null;
            return {
              ...(produtoId ? { produto: { id: produtoId } } : { codigo: i.sku || undefined }),
              descricao: i.titulo || "Item do site",
              unidade: "UN",
              quantidade: i.quantidade || 1,
              valor: Math.round(i.precoCentavos ?? 0) / 100,
            };
          })
        ),
        observacoes: `Pedido do site BeautyNow (${pedido.meio ?? "pagamento"} aprovado). Total R$ ${(Math.round(pedido.totalCentavos ?? 0) / 100).toFixed(2)}${pedido.cupom ? ` · cupom ${pedido.cupom}` : ""} · frete ${pedido.freteNome ?? "-"}`,
      }),
    });
    blingEnviados.add(pedido.numero);
    blingUltimoErro = null;
    if (registro) {
      registro.blingId = corpo?.data?.id ?? true;
      salvarPedidosLoja();
    }
    console.log(`[bling] pedido ${pedido.numero} criado (id Bling ${corpo?.data?.id ?? "?"})`);
  } catch (erro) {
    blingUltimoErro = `${pedido.numero}: ${erro.message}`;
    console.error(`[bling] falha no pedido ${pedido.numero}:`, erro.message);
  }
}

// memória dos pedidos recebidos do site (o webhook do MP só traz o número)
const pedidosRecentes = new Map();
function guardarPedidoRecente(pedido) {
  if (!pedido?.numero) return;
  pedidosRecentes.set(pedido.numero, pedido);
  if (pedidosRecentes.size > 300) {
    pedidosRecentes.delete(pedidosRecentes.keys().next().value);
  }
}

// ===== Avaliações da loja (estrelas + comentário) =====
// Ficam no servidor para todo mundo ver. Persistem em /tmp (sobrevivem ao
// sono do Render) e, no boot, recarregam do backup versionado no GitHub —
// assim um deploy não apaga as avaliações já feitas.
const ARQ_AVALIACOES = "/tmp/avaliacoes.json";
const AVALIACOES_BACKUP_URL =
  "https://raw.githubusercontent.com/MauricioSUprir/teste/claude/beauty-now-ecommerce-fbfxh2/avaliacoes-backup.json";
let avaliacoes = [];
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_AVALIACOES)) {
    avaliacoes = JSON.parse(fs.readFileSync(ARQ_AVALIACOES, "utf8"));
  } else if (doBanco("avaliacoes")) {
    avaliacoes = doBanco("avaliacoes");
  } else {
    const r = await fetch(AVALIACOES_BACKUP_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) avaliacoes = (await r.json())?.avaliacoes ?? [];
    else if (r?.status !== 404) marcarFalhaRestauracao("avaliações");
  }
} catch {
  avaliacoes = [];
}

async function salvarAvaliacoes() {
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_AVALIACOES, JSON.stringify(avaliacoes));
  } catch {
    /* segue em memória */
  }
  await gravarNoBanco("avaliacoes", avaliacoes);
}

const ultimoEnvioAvaliacao = new Map(); // IP → timestamp (freio anti-spam)

aplicacao.get("/avaliacoes", (req, res) => {
  const lista = [...avaliacoes].sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 200);
  const media = lista.length
    ? Math.round((lista.reduce((s, a) => s + (a.nota ?? 0), 0) / lista.length) * 10) / 10
    : null;
  res.json({ ok: true, total: avaliacoes.length, media, avaliacoes: lista });
});

aplicacao.post("/avaliacoes", async (req, res) => {
  const ip = String(req.headers["x-forwarded-for"] ?? req.ip ?? "").split(",")[0];
  const ultimo = ultimoEnvioAvaliacao.get(ip) ?? 0;
  if (Date.now() - ultimo < 60_000) {
    return res.status(429).json({ erro: "Calma! Espere um minutinho para enviar outra avaliação." });
  }
  const { nome, nota, notaProduto, notaExperiencia, texto, pedido } = req.body ?? {};
  const n = Number(nota);
  if (!Number.isInteger(n) || n < 1 || n > 5) {
    return res.status(400).json({ erro: "Escolha de 1 a 5 estrelas." });
  }
  const limpo = (v, max) => String(v ?? "").trim().slice(0, max);
  const avaliacao = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    data: new Date().toISOString(),
    nome: limpo(nome, 80) || "Cliente BeautyNow",
    nota: n,
    notaProduto: Number.isInteger(Number(notaProduto)) ? Math.min(5, Math.max(1, Number(notaProduto))) : undefined,
    notaExperiencia: Number.isInteger(Number(notaExperiencia)) ? Math.min(5, Math.max(1, Number(notaExperiencia))) : undefined,
    texto: limpo(texto, 1000),
    pedido: limpo(pedido, 20) || undefined,
  };
  avaliacoes.push(avaliacao);
  if (avaliacoes.length > 2000) avaliacoes = avaliacoes.slice(-2000);
  ultimoEnvioAvaliacao.set(ip, Date.now());
  await salvarAvaliacoes();
  console.log(`[avaliacoes] nova: ${avaliacao.nota}★ de ${avaliacao.nome}`);
  res.json({ ok: true });
});

// backup para o robô do GitHub versionar (não perde avaliação em deploy)
// o que já é público no site: o robô de backup baixa sem chave
aplicacao.get("/avaliacoes/exportar", (req, res) => {
  res.json({ geradoEm: new Date().toISOString(), restauracaoOk: !restauracaoFalhou, avaliacoes });
});

// ===== Cadastro profissional Be2Beauty (B2B) =====
// O site profissional mostra o catálogo aberto mas esconde os preços até o
// CNPJ ser aprovado no painel do admin. Mesmo esquema de persistência das
// avaliações: /tmp (sobrevive ao sono) + backup versionado no GitHub
// recarregado no boot (deploy não apaga cadastros).
const ARQ_B2B = "/tmp/b2b-cadastros.json";
const B2B_BACKUP_URL =
  "https://raw.githubusercontent.com/MauricioSUprir/teste/claude/beauty-now-ecommerce-fbfxh2/b2b-backup.json";
let cadastrosB2B = [];
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_B2B)) {
    cadastrosB2B = JSON.parse(fs.readFileSync(ARQ_B2B, "utf8"));
  } else if (doBanco("b2b")) {
    cadastrosB2B = doBanco("b2b");
  } else {
    const r = await fetch(B2B_BACKUP_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) cadastrosB2B = decifrarBackup(await r.json())?.cadastros ?? [];
    else if (r?.status !== 404) marcarFalhaRestauracao("cadastros B2B");
  }
} catch {
  cadastrosB2B = [];
}

async function salvarB2B() {
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_B2B, JSON.stringify(cadastrosB2B));
  } catch {
    /* segue em memória */
  }
  await gravarNoBanco("b2b", cadastrosB2B);
}

/** 21/12/2026: avisa o Hub de cada cadastro B2B (novo ou decidido no painel). O Hub chama o
 * lojista aprovado no WhatsApp comercial para vender. Falha aqui nunca atrapalha o cadastro.
 * 24/12/2026: o hub respondeu 502 em 22/12 e o cadastro se perdeu (Viviane Coutinho) → agora
 * tenta 3 vezes com espera crescente (2 s, 6 s) quando o hub dá 5xx/429 ou erro de rede, e
 * loga cada tentativa. 4xx (fora 429) não adianta repetir. */
const HUB_TENTATIVAS = 3;
const HUB_ESPERAS_MS = [2_000, 6_000];
async function avisarHubCadastro(cadastro) {
  if (!HUB_API_KEY) return false;
  const corpo = JSON.stringify(cadastro);
  const quem = `${cadastro.cnpj}${cadastro.reenvio ? " (reenvio)" : ""}`;
  for (let tentativa = 1; tentativa <= HUB_TENTATIVAS; tentativa++) {
    let motivo;
    try {
      const r = await fetch(`${HUB_API_URL}/b2b-cadastro`, {
        method: "POST",
        headers: { "X-API-Key": HUB_API_KEY, "Content-Type": "application/json" },
        body: corpo,
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) {
        if (tentativa > 1) console.log(`[b2b] hub recebeu ${quem} na tentativa ${tentativa}`);
        return true;
      }
      motivo = `hub respondeu ${r.status}`;
      if (r.status < 500 && r.status !== 429) {
        console.error(`[b2b] ${motivo} ao avisar cadastro ${quem} — sem nova tentativa`);
        return false;
      }
    } catch (erro) {
      motivo = `falha de rede: ${erro.message}`;
    }
    const ultima = tentativa === HUB_TENTATIVAS;
    console.error(`[b2b] ${motivo} ao avisar cadastro ${quem} (tentativa ${tentativa}/${HUB_TENTATIVAS})${ultima ? " — DESISTI" : ""}`);
    if (!ultima) await new Promise((ok) => setTimeout(ok, HUB_ESPERAS_MS[tentativa - 1] ?? 6_000));
  }
  return false;
}

/** validação oficial de CNPJ (dígitos verificadores) */
function cnpjValido(cnpj) {
  const d = String(cnpj).replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (tamanho) => {
    const pesos = tamanho === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/**
 * Confere o CNPJ na base pública da Receita Federal.
 * Dígito verificador sozinho não prova nada: qualquer gerador de CNPJ da
 * internet devolve número com dígito certo. Aqui a pergunta é outra —
 * essa empresa existe e está ativa?
 *
 * Devolve { achou, ativa, razao, situacao, uf, cidade } ou null quando não
 * deu para consultar (API fora do ar, limite de uso, rede). null NÃO é
 * reprovação: nesse caso o cadastro segue para aprovação manual.
 */
async function consultarReceita(cnpj) {
  const fontes = [
    {
      url: `https://publica.cnpj.ws/cnpj/${cnpj}`,
      ler: (d) => ({
        razao: d.razao_social ?? "",
        situacao: d.estabelecimento?.situacao_cadastral ?? "",
        uf: d.estabelecimento?.estado?.sigla ?? "",
        cidade: d.estabelecimento?.cidade?.nome ?? "",
      }),
    },
    {
      url: `https://www.receitaws.com.br/v1/cnpj/${cnpj}`,
      ler: (d) => (d.status === "ERROR" ? null : { razao: d.nome ?? "", situacao: d.situacao ?? "", uf: d.uf ?? "", cidade: d.municipio ?? "" }),
    },
  ];
  for (const fonte of fontes) {
    try {
      const r = await fetch(fonte.url, { signal: AbortSignal.timeout(12_000) });
      if (r.status === 404) return { achou: false, ativa: false, razao: "", situacao: "", uf: "", cidade: "" };
      if (!r.ok) continue; // 429 (limite) ou 5xx: tenta a próxima fonte
      const dados = fonte.ler(await r.json());
      if (!dados) return { achou: false, ativa: false, razao: "", situacao: "", uf: "", cidade: "" };
      return { achou: true, ativa: /ativa/i.test(dados.situacao), ...dados };
    } catch {
      // rede ou timeout: tenta a próxima
    }
  }
  return null;
}

const ultimoCadastroB2B = new Map(); // IP → timestamp (freio anti-spam)

aplicacao.post("/b2b/cadastro", async (req, res) => {
  const ip = String(req.headers["x-forwarded-for"] ?? req.ip ?? "").split(",")[0];
  if (Date.now() - (ultimoCadastroB2B.get(ip) ?? 0) < 60_000) {
    return res.status(429).json({ erro: "Espere um minutinho antes de enviar outro cadastro." });
  }
  const limpo = (v, max) => String(v ?? "").trim().slice(0, max);
  const cnpj = String(req.body?.cnpj ?? "").replace(/\D/g, "");
  if (!cnpjValido(cnpj)) {
    return res.status(400).json({ erro: "CNPJ inválido — confira os 14 dígitos." });
  }
  const existente = cadastrosB2B.find((c) => c.cnpj === cnpj);
  if (existente) {
    // 24/12/2026: CNPJ já cadastrado — avisa o hub mesmo assim (marcado como reenvio) com o
    // contato digitado agora, para o comercial registrar o contato novo. O cadastro guardado
    // aqui não muda. "novo: false" diz ao site para NÃO contar Lead na Meta.
    ultimoCadastroB2B.set(ip, Date.now());
    const contato = {
      nome: limpo(req.body?.nome, 80),
      email: limpo(req.body?.email, 120).toLowerCase(),
      whatsapp: limpo(req.body?.whatsapp, 20),
    };
    console.log(`[b2b] reenvio de CNPJ já cadastrado (${existente.status}): ${existente.razao || existente.nome} (${cnpj})`);
    void avisarHubCadastro({
      ...existente,
      ...Object.fromEntries(Object.entries(contato).filter(([, v]) => v)),
      reenvio: true,
      reenviadoEm: new Date().toISOString(),
      contatoOriginal: { nome: existente.nome, email: existente.email, whatsapp: existente.whatsapp },
    });
    return res.json({ ok: true, status: existente.status, novo: false });
  }
  // CNPJ ativo na Receita libera na hora; o resto vai para a fila do admin
  const receita = await consultarReceita(cnpj);
  if (receita && !receita.achou) {
    return res.status(400).json({
      erro: "Esse CNPJ não consta na Receita Federal. Confira os 14 dígitos.",
    });
  }
  const aprovadoDireto = !!receita?.ativa;
  const motivo = !receita
    ? "consulta indisponível"
    : receita.ativa
      ? "ativo na Receita"
      : `situação "${receita.situacao}"`;

  const cadastro = {
    cnpj,
    // a razão social da Receita vale mais que a digitada no formulário
    razao: receita?.razao || limpo(req.body?.razao, 120),
    razaoInformada: limpo(req.body?.razao, 120),
    nome: limpo(req.body?.nome, 80),
    email: limpo(req.body?.email, 120).toLowerCase(),
    whatsapp: limpo(req.body?.whatsapp, 20),
    criadoEm: new Date().toISOString(),
    status: aprovadoDireto ? "aprovado" : "pendente",
    receita: receita
      ? { situacao: receita.situacao, uf: receita.uf, cidade: receita.cidade, conferidoEm: new Date().toISOString() }
      : null,
    liberacao: aprovadoDireto ? "automatica" : "manual",
    // origem do lead (UTMs/gclid/fbclid da 1ª visita) p/ o CRM de leads do hub — 23/12/2026
    origem: (() => {
      const o = req.body?.origem;
      if (!o || typeof o !== "object") return null;
      const r = {};
      for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "landing", "referrer", "capturadoEm"]) {
        if (o[k]) r[k] = limpo(o[k], 300);
      }
      return Object.keys(r).length ? r : null;
    })(),
  };
  cadastrosB2B.push(cadastro);
  if (cadastrosB2B.length > 5000) cadastrosB2B = cadastrosB2B.slice(-5000);
  ultimoCadastroB2B.set(ip, Date.now());
  await salvarB2B();
  console.log(`[b2b] cadastro ${cadastro.status} (${motivo}): ${cadastro.razao || cadastro.nome} (${cnpj})`);
  void avisarHubCadastro(cadastro);
  for (const destino of EMAILS_NOTIFICACAO) {
    enviarEmail({
      para: destino,
      assunto: aprovadoDireto
        ? `✅ Novo lojista liberado — ${cadastro.razao || cadastro.nome}`
        : `💼 Cadastro profissional para aprovar — ${cadastro.razao || cadastro.nome}`,
      texto:
        (aprovadoDireto
          ? `Cadastro liberado automaticamente: o CNPJ está ATIVO na Receita Federal.\n\n`
          : `Cadastro aguardando sua aprovação (${motivo}).\n\n`) +
        `CNPJ: ${cnpj}\nRazão social (Receita): ${cadastro.razao}\n` +
        `Responsável: ${cadastro.nome}\nE-mail: ${cadastro.email}\nWhatsApp: ${cadastro.whatsapp}\n` +
        (receita ? `Situação: ${receita.situacao} · ${receita.cidade}/${receita.uf}\n` : "") +
        `\nPainel do admin, aba Profissionais.`,
    }).catch((erro) => console.error(`[b2b] falha ao notificar: ${erro.message}`));
  }
  res.json({ ok: true, status: cadastro.status, razao: cadastro.razao, novo: true });
});

// consulta pública de situação (o navegador do profissional pergunta por aqui)
aplicacao.get("/b2b/status", (req, res) => {
  const cnpj = String(req.query.cnpj ?? "").replace(/\D/g, "");
  const cadastro = cadastrosB2B.find((c) => c.cnpj === cnpj);
  res.json({ ok: true, status: cadastro?.status ?? "nao_cadastrado" });
});

// lista completa para o painel do admin
aplicacao.get("/b2b/lista", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  res.json({ ok: true, total: cadastrosB2B.length, cadastros: [...cadastrosB2B].reverse() });
});

// aprovação/recusa pelo painel do admin
aplicacao.post("/b2b/decidir", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const cnpj = String(req.body?.cnpj ?? "").replace(/\D/g, "");
  const status = String(req.body?.status ?? "");
  if (!["aprovado", "recusado", "pendente"].includes(status)) {
    return res.status(400).json({ erro: "Status deve ser aprovado, recusado ou pendente." });
  }
  const cadastro = cadastrosB2B.find((c) => c.cnpj === cnpj);
  if (!cadastro) return res.status(404).json({ erro: "Cadastro não encontrado." });
  cadastro.status = status;
  cadastro.decididoEm = new Date().toISOString();
  await salvarB2B();
  console.log(`[b2b] ${cnpj} → ${status}`);
  void avisarHubCadastro(cadastro);
  if (cadastro.email && status !== "pendente") {
    enviarEmail({
      para: cadastro.email,
      assunto:
        status === "aprovado"
          ? "✅ Seu cadastro Be2Beauty foi aprovado!"
          : "Sobre o seu cadastro Be2Beauty",
      texto:
        status === "aprovado"
          ? // a Be2Beauty abriu a compra a todos em 16/10: o cadastro aprovado
            // passa a valer para as condições exclusivas (cupons), não para
            // "liberar preço"
            `Olá, ${cadastro.nome || "profissional"}!\n\nSeu cadastro profissional foi aprovado. A partir de agora você recebe as condições exclusivas da Be2Beauty para profissionais da beleza. Se o site pedir, informe o CNPJ ${cnpj} na página "Cadastro profissional".\n\nBoas compras!\nEquipe Be2Beauty`
          : `Olá, ${cadastro.nome || "profissional"}.\n\nSeu cadastro não foi aprovado neste momento. Em caso de dúvida, fale com a gente: (21) 99732-2464.\n\nEquipe Be2Beauty`,
    }).catch((erro) => console.error(`[b2b] falha ao avisar cliente: ${erro.message}`));
  }
  res.json({ ok: true, status });
});

// backup para o robô do GitHub versionar (não perde cadastro em deploy)
aplicacao.get("/b2b/exportar", (req, res) => {
  if (!podeExportarCifrado(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  res.json(
    cifrarBackup(
      { geradoEm: new Date().toISOString(), restauracaoOk: !restauracaoFalhou, cadastros: cadastrosB2B },
      cadastrosB2B.length
    )
  );
});

// ===== Preços manuais (admin) =====
// O admin escolhe um produto no painel e fixa um preço na mão. O valor fica
// AQUI (não no navegador dele), então vale para todos os clientes: o site
// consulta GET /catalogo/precos ao carregar e aplica por cima do catálogo.
// Escopo por loja: um preço fixado no BeautyNow não muda o da Be2Beauty.
// Valores SEMPRE em centavos (regra do projeto). precoPorCentavos null
// remove o preço manual e o produto volta ao preço padrão do catálogo.
const ARQ_PRECOS_MANUAIS = "/tmp/precos-manuais.json";
const PRECOS_BACKUP_URL =
  "https://raw.githubusercontent.com/MauricioSUprir/teste/claude/beauty-now-ecommerce-fbfxh2/precos-backup.json";
let precosManuais = { beautynow: {}, be2beauty: {}, pulse: {}, bradeco: {} };
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_PRECOS_MANUAIS)) {
    precosManuais = JSON.parse(fs.readFileSync(ARQ_PRECOS_MANUAIS, "utf8"));
  } else if (doBanco("precos")) {
    precosManuais = doBanco("precos");
  } else {
    const r = await fetch(PRECOS_BACKUP_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) {
      const dados = await r.json();
      precosManuais = dados?.precos ?? dados;
    } else if (r?.status !== 404) {
      marcarFalhaRestauracao("preços manuais");
    }
  }
  precosManuais.beautynow ??= {};
  precosManuais.be2beauty ??= {};
  precosManuais.pulse ??= {};
  precosManuais.bradeco ??= {};
} catch {
  precosManuais = { beautynow: {}, be2beauty: {}, pulse: {}, bradeco: {} };
}

async function salvarPrecosManuais() {
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_PRECOS_MANUAIS, JSON.stringify(precosManuais));
  } catch {
    /* segue em memória */
  }
  await gravarNoBanco("precos", precosManuais);
}

// site consulta ao carregar (público — preço é informação pública da loja)
aplicacao.get("/catalogo/precos", (req, res) => {
  const loja = lojaValida(req.query.loja);
  res.json({ ok: true, precos: precosManuais[loja] ?? {} });
});

// admin fixa ou remove o preço manual de um produto
aplicacao.post("/catalogo/precos", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const loja = lojaValida(req.body?.loja);
  const slug = String(req.body?.slug ?? "").trim();
  if (!slug) return res.status(400).json({ erro: "Informe o slug do produto." });

  if (req.body?.precoPorCentavos == null) {
    delete precosManuais[loja][slug];
    await salvarPrecosManuais();
    console.log(`[precos] ${loja}/${slug} → preço padrão restaurado`);
    return res.json({ ok: true, removido: true });
  }

  const precoPor = Number(req.body.precoPorCentavos);
  if (!Number.isInteger(precoPor) || precoPor <= 0 || precoPor > 100_000_00) {
    return res.status(400).json({ erro: "Preço inválido — envie centavos inteiros." });
  }
  let precoDe = null;
  if (req.body?.precoDeCentavos != null) {
    precoDe = Number(req.body.precoDeCentavos);
    if (!Number.isInteger(precoDe) || precoDe <= precoPor) {
      return res.status(400).json({ erro: "Preço 'de' precisa ser maior que o preço 'por'." });
    }
  }
  precosManuais[loja][slug] = {
    precoPorCentavos: precoPor,
    precoDeCentavos: precoDe,
    titulo: String(req.body?.titulo ?? "").slice(0, 120),
    em: new Date().toISOString(),
  };
  // não cresce sem limite (o catálogo tem ~1200 itens)
  const chaves = Object.keys(precosManuais[loja]);
  if (chaves.length > 3000) delete precosManuais[loja][chaves[0]];
  await salvarPrecosManuais();
  console.log(`[precos] ${loja}/${slug} → ${precoPor} centavos${precoDe ? ` (de ${precoDe})` : ""}`);
  res.json({ ok: true, precos: precosManuais[loja][slug] });
});

// export p/ backup versionado (mesmo padrão dos outros dados)
// o que já é público no site: o robô de backup baixa sem chave
aplicacao.get("/catalogo/precos/exportar", (req, res) => {
  res.json({ geradoEm: new Date().toISOString(), restauracaoOk: !restauracaoFalhou, precos: precosManuais });
});

// ===== Afiliados — programa independente do B2B =====
// O afiliado é uma entidade própria (não precisa ter cadastro B2B/CNPJ):
// cadastra nome + e-mail + WhatsApp (CNPJ opcional), o admin aprova, e ele
// entra no painel de QUALQUER aparelho fazendo login com e-mail + código
// (mesmo mecanismo de /codigo usado no site todo — sem senha por afiliado).
// A identidade em todo o sistema é o e-mail (minúsculo, sem espaço).
// Persistência: /tmp + backup versionado no GitHub (afiliados-backup.json).
const ARQ_AFILIADOS_CADASTRO = "/tmp/afiliados-cadastro.json";
const ARQ_AFILIADOS_VENDAS = "/tmp/afiliados-vendas.json";
const ARQ_AFILIADOS_PENDENTES = "/tmp/afiliados-pendentes.json";
const ARQ_AFILIADOS_SAQUES = "/tmp/afiliados-saques.json";
const AFILIADOS_BACKUP_URL =
  "https://raw.githubusercontent.com/MauricioSUprir/teste/claude/beauty-now-ecommerce-fbfxh2/afiliados-backup.json";
const COMISSAO_PADRAO_PCT = 10;
let afiliadosCadastro = [];
let vendasAfiliados = [];
// pedidos com afiliado ainda não pagos: numero → { codigo, totalCentavos, data }
// (persistido porque um boleto pode compensar dias depois, após deploy/sono)
let pendentesAfiliados = {};
// pedidos de resgate da comissão (o admin paga o Pix e marca como pago)
let saquesAfiliados = [];
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_AFILIADOS_CADASTRO)) {
    afiliadosCadastro = JSON.parse(fs.readFileSync(ARQ_AFILIADOS_CADASTRO, "utf8"));
  } else if (fs.existsSync(ARQ_AFILIADOS_VENDAS)) {
    vendasAfiliados = JSON.parse(fs.readFileSync(ARQ_AFILIADOS_VENDAS, "utf8"));
  } else if (doBanco("afiliados")) {
    const dados = doBanco("afiliados");
    afiliadosCadastro = dados.cadastro ?? [];
    vendasAfiliados = dados.vendas ?? [];
    pendentesAfiliados = dados.pendentes ?? {};
    saquesAfiliados = dados.saques ?? [];
  } else {
    const r = await fetch(AFILIADOS_BACKUP_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) {
      const dados = decifrarBackup(await r.json());
      afiliadosCadastro = dados?.cadastro ?? [];
      vendasAfiliados = dados?.vendas ?? [];
      pendentesAfiliados = dados?.pendentes ?? {};
      saquesAfiliados = dados?.saques ?? [];
    } else if (r?.status !== 404) {
      marcarFalhaRestauracao("afiliados");
    }
  }
  if (fs.existsSync(ARQ_AFILIADOS_VENDAS)) {
    vendasAfiliados = JSON.parse(fs.readFileSync(ARQ_AFILIADOS_VENDAS, "utf8"));
  }
  if (fs.existsSync(ARQ_AFILIADOS_PENDENTES)) {
    pendentesAfiliados = JSON.parse(fs.readFileSync(ARQ_AFILIADOS_PENDENTES, "utf8"));
  }
  if (fs.existsSync(ARQ_AFILIADOS_SAQUES)) {
    saquesAfiliados = JSON.parse(fs.readFileSync(ARQ_AFILIADOS_SAQUES, "utf8"));
  }
} catch {
  afiliadosCadastro = [];
  vendasAfiliados = [];
  pendentesAfiliados = {};
  saquesAfiliados = [];
}

async function salvarAfiliados() {
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_AFILIADOS_CADASTRO, JSON.stringify(afiliadosCadastro));
    fs.writeFileSync(ARQ_AFILIADOS_VENDAS, JSON.stringify(vendasAfiliados));
    fs.writeFileSync(ARQ_AFILIADOS_PENDENTES, JSON.stringify(pendentesAfiliados));
    fs.writeFileSync(ARQ_AFILIADOS_SAQUES, JSON.stringify(saquesAfiliados));
  } catch {
    /* segue em memória */
  }
  await gravarNoBanco("afiliados", {
    cadastro: afiliadosCadastro,
    vendas: vendasAfiliados,
    pendentes: pendentesAfiliados,
    saques: saquesAfiliados,
  });
}

/** saldo disponível para saque: comissão ganha − saques pedidos/pagos */
function saldoAfiliado(id) {
  const ganho = vendasAfiliados
    .filter((v) => v.afiliadoId === id)
    .reduce((s, v) => s + v.comissaoCentavos, 0);
  const retido = saquesAfiliados
    .filter((s) => s.afiliadoId === id && s.status !== "recusado")
    .reduce((s, x) => s + x.valorCentavos, 0);
  return Math.max(0, ganho - retido);
}

const slugAfiliado = (texto) =>
  String(texto)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 16) || "afiliado";

/** código do link do afiliado (?af=), único, derivado do nome */
function gerarCodigoAfiliado(nome) {
  const base = slugAfiliado(nome);
  let codigo = base;
  while (afiliadosCadastro.some((a) => a.codigoAfiliado === codigo)) {
    codigo = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return codigo;
}

/** cadastro do afiliado pelo e-mail (identidade única em todo o sistema) */
function afiliadoPorEmail(emailBruto) {
  const email = String(emailBruto ?? "").trim().toLowerCase();
  return afiliadosCadastro.find((a) => a.email === email);
}

// usuário de vendedor: SÓ MAIÚSCULAS, com pelo menos um número e um
// caractere especial, 4–20 caracteres — identifica o afiliado nas vendas
const USUARIO_VENDEDOR_RE = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%&*_.\-])[A-Z0-9!@#$%&*_.\-]{4,20}$/;

// pedido de entrada no programa de afiliados — CNPJ é OPCIONAL
aplicacao.post("/afiliados/cadastro", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  if (!emailValido(email)) return res.status(400).json({ erro: "E-mail inválido." });
  const nome = String(req.body?.nome ?? "").trim().slice(0, 80);
  if (!nome) return res.status(400).json({ erro: "Informe seu nome." });
  const whatsapp = String(req.body?.whatsapp ?? "").trim().slice(0, 20);
  const cnpjBruto = String(req.body?.cnpj ?? "").replace(/\D/g, "");
  if (cnpjBruto && !cnpjValido(cnpjBruto)) {
    return res.status(400).json({ erro: "CNPJ inválido — confira os 14 dígitos (ou deixe em branco)." });
  }
  const usuario = String(req.body?.usuario ?? "").trim();
  if (!USUARIO_VENDEDOR_RE.test(usuario)) {
    return res.status(400).json({
      erro: "Usuário de vendedor inválido — use SÓ LETRAS MAIÚSCULAS, com pelo menos um número e um caractere especial (ex.: MARIA#22).",
    });
  }
  // usuários repetidos são bloqueados — é o que diferencia cada afiliado
  if (afiliadosCadastro.some((a) => a.usuario === usuario)) {
    return res.status(409).json({ erro: "Este usuário de vendedor já existe — escolha outro." });
  }
  const chavePix = String(req.body?.chavePix ?? "").trim().slice(0, 120);
  if (!chavePix) return res.status(400).json({ erro: "Informe sua chave Pix (obrigatória para receber a comissão)." });

  const existente = afiliadoPorEmail(email);
  if (existente) return res.json({ ok: true, status: existente.status });

  const cadastro = {
    id: email,
    email,
    nome,
    whatsapp,
    cnpj: cnpjBruto || null,
    usuario,
    chavePix,
    criadoEm: new Date().toISOString(),
    status: "pendente",
    codigoAfiliado: null,
    comissaoPct: COMISSAO_PADRAO_PCT,
  };
  afiliadosCadastro.push(cadastro);
  if (afiliadosCadastro.length > 5000) afiliadosCadastro = afiliadosCadastro.slice(-5000);
  await salvarAfiliados();
  console.log(`[afiliados] novo cadastro: ${nome} (${email}) usuario=${usuario}`);
  for (const destino of EMAILS_NOTIFICACAO) {
    enviarEmail({
      para: destino,
      assunto: `🤝 Novo pedido de afiliado — ${nome}`,
      texto:
        `Novo pedido de entrada no programa de afiliados:\n\n` +
        `Nome: ${nome}\nUsuário de vendedor: ${usuario}\nE-mail: ${email}\nWhatsApp: ${whatsapp}\n` +
        `Chave Pix: ${chavePix}\nCNPJ: ${cnpjBruto || "não informado"}\n\n` +
        `Aprove no painel do admin (aba Afiliados).`,
    }).catch((erro) => console.error(`[afiliados] falha ao notificar: ${erro.message}`));
  }
  res.json({ ok: true, status: "pendente" });
});

// consulta pública de situação (o afiliado pergunta pelo próprio e-mail)
aplicacao.get("/afiliados/cadastro/status", (req, res) => {
  const cadastro = afiliadoPorEmail(req.query.email);
  res.json({ ok: true, status: cadastro?.status ?? "nao_cadastrado", usuario: cadastro?.usuario ?? null });
});

// consulta pública do vendedor — pela ?codigo= (aviso ao entrar no link) ou
// pelo ?usuario= (validação do campo "usuário do vendedor" no pagamento)
aplicacao.get("/afiliados/vendedor", (req, res) => {
  const codigo = String(req.query.codigo ?? "").trim().toLowerCase();
  const usuario = String(req.query.usuario ?? "").trim();
  const cadastro = codigo
    ? afiliadosCadastro.find((a) => a.codigoAfiliado === codigo)
    : usuario
      ? afiliadosCadastro.find((a) => a.usuario === usuario)
      : null;
  if (!cadastro || cadastro.status !== "aprovado") {
    return res.status(404).json({ erro: "Vendedor não encontrado." });
  }
  res.json({ ok: true, usuario: cadastro.usuario ?? null, codigo: cadastro.codigoAfiliado ?? null });
});

// o painel do afiliado exige e-mail + usuário de vendedor combinando
aplicacao.get("/afiliados/conferir-usuario", (req, res) => {
  const cadastro = afiliadoPorEmail(req.query.email);
  const usuario = String(req.query.usuario ?? "").trim();
  // sem cadastro ainda: livre (a pessoa vai se cadastrar em seguida)
  const confere = !cadastro || !cadastro.usuario || cadastro.usuario === usuario;
  res.json({ ok: true, confere });
});

// lista completa para o painel do admin aprovar/recusar
aplicacao.get("/afiliados/lista", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  res.json({ ok: true, total: afiliadosCadastro.length, cadastros: [...afiliadosCadastro].reverse() });
});

// admin aprova/recusa o pedido de entrada no programa
aplicacao.post("/afiliados/decidir", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const status = String(req.body?.status ?? "");
  if (!["aprovado", "recusado", "pendente"].includes(status)) {
    return res.status(400).json({ erro: "Status deve ser aprovado, recusado ou pendente." });
  }
  const cadastro = afiliadoPorEmail(req.body?.email);
  if (!cadastro) return res.status(404).json({ erro: "Cadastro não encontrado." });
  cadastro.status = status;
  cadastro.decididoEm = new Date().toISOString();
  // aprovado já sai com o código de link pronto (o checkout traduz usuário → código)
  if (status === "aprovado" && !cadastro.codigoAfiliado) {
    cadastro.codigoAfiliado = gerarCodigoAfiliado(cadastro.nome);
  }
  await salvarAfiliados();
  console.log(`[afiliados] ${cadastro.email} → ${status}`);
  if (status !== "pendente") {
    enviarEmail({
      para: cadastro.email,
      assunto:
        status === "aprovado"
          ? "✅ Seu cadastro de afiliado foi aprovado!"
          : "Sobre o seu cadastro de afiliado",
      texto:
        status === "aprovado"
          ? `Olá, ${cadastro.nome}!\n\nSeu cadastro de afiliado foi aprovado. Acesse a página de afiliados, entre com o e-mail ${cadastro.email} e um código chega na sua caixa de entrada para você ver o seu link e acompanhar suas vendas.\n\nBoas vendas!`
          : `Olá, ${cadastro.nome}.\n\nSeu cadastro de afiliado não foi aprovado neste momento. Em caso de dúvida, fale com a gente: (21) 99732-2464.`,
    }).catch((erro) => console.error(`[afiliados] falha ao avisar cadastro: ${erro.message}`));
  }
  res.json({ ok: true, status });
});

/**
 * O ADM cadastra o afiliado direto pelo painel — sem a pessoa precisar pedir
 * entrada e esperar aprovação. Já nasce aprovado, com o link pronto.
 * Usuário de vendedor e chave Pix são opcionais aqui: sem usuário, o sistema
 * cria um a partir do nome; a chave Pix o afiliado pode passar depois (só é
 * exigida na hora de resgatar a comissão).
 */
aplicacao.post("/afiliados/admin-cadastrar", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  if (!emailValido(email)) return res.status(400).json({ erro: "E-mail inválido." });
  const nome = String(req.body?.nome ?? "").trim().slice(0, 80);
  if (!nome) return res.status(400).json({ erro: "Informe o nome do afiliado." });
  const whatsapp = String(req.body?.whatsapp ?? "").trim().slice(0, 20);
  const chavePix = String(req.body?.chavePix ?? "").trim().slice(0, 120);
  const cnpjBruto = String(req.body?.cnpj ?? "").replace(/\D/g, "");
  if (cnpjBruto && !cnpjValido(cnpjBruto)) {
    return res.status(400).json({ erro: "CNPJ inválido — confira os 14 dígitos (ou deixe em branco)." });
  }
  const pctBruto = req.body?.comissaoPct;
  const comissaoPct =
    pctBruto === undefined || pctBruto === null || pctBruto === "" ? COMISSAO_PADRAO_PCT : Number(pctBruto);
  if (!Number.isFinite(comissaoPct) || comissaoPct < 0 || comissaoPct > 90) {
    return res.status(400).json({ erro: "Comissão deve ficar entre 0% e 90%." });
  }

  let usuario = String(req.body?.usuario ?? "").trim().toUpperCase();
  if (usuario) {
    if (!USUARIO_VENDEDOR_RE.test(usuario)) {
      return res.status(400).json({
        erro: "Usuário de vendedor inválido — letras maiúsculas, com pelo menos um número e um caractere especial (ex.: MARIA#22). Ou deixe em branco que o sistema cria.",
      });
    }
  } else {
    // ex.: "Maria Souza" → MARIA#27 (sem acento, até 12 letras)
    const base =
      nome
        .split(/\s+/)[0]
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 12) || "VENDEDOR";
    do {
      usuario = `${base}#${String(Math.floor(Math.random() * 90) + 10)}`;
    } while (afiliadosCadastro.some((a) => a.usuario === usuario));
  }
  if (afiliadosCadastro.some((a) => a.usuario === usuario && a.email !== email)) {
    return res.status(409).json({ erro: "Este usuário de vendedor já existe — escolha outro." });
  }

  const existente = afiliadoPorEmail(email);
  if (existente?.status === "aprovado") {
    return res.status(409).json({ erro: "Este e-mail já é de um afiliado aprovado." });
  }

  // e-mail que já tinha pedido entrada (pendente/recusado): aprova com os dados novos
  const cadastro = existente ?? { id: email, email, criadoEm: new Date().toISOString() };
  Object.assign(cadastro, {
    nome,
    whatsapp,
    cnpj: cnpjBruto || null,
    usuario,
    chavePix: chavePix || cadastro.chavePix || "",
    status: "aprovado",
    decididoEm: new Date().toISOString(),
    comissaoPct,
    cadastradoPeloAdmin: true,
    // o link sai para a loja em cujo painel o ADM cadastrou
    loja: lojaValida(req.body?.loja),
  });
  if (!cadastro.codigoAfiliado) cadastro.codigoAfiliado = gerarCodigoAfiliado(nome);
  if (!existente) {
    afiliadosCadastro.push(cadastro);
    if (afiliadosCadastro.length > 5000) afiliadosCadastro = afiliadosCadastro.slice(-5000);
  }
  await salvarAfiliados();
  console.log(`[afiliados] cadastrado pelo admin: ${nome} (${email}) usuario=${usuario}`);

  const link = `${dadosDaLoja(cadastro.loja).siteUrl}/?af=${encodeURIComponent(cadastro.codigoAfiliado)}`;
  enviarEmail({
    para: email,
    assunto: "🤝 Você agora é afiliado — seu link já está pronto",
    texto:
      `Olá, ${nome}!\n\n` +
      `Você foi cadastrado no programa de afiliados com ${comissaoPct}% de comissão em cada venda.\n\n` +
      `Seu link: ${link}\n` +
      `Seu usuário de vendedor: ${usuario} (o cliente pode digitar no pagamento)\n\n` +
      `Para acompanhar suas vendas, entre na página de afiliados com o e-mail ${email} — ` +
      `um código chega na sua caixa de entrada.` +
      (cadastro.chavePix ? "" : `\n\nFalta a sua chave Pix para receber a comissão: informe na hora de resgatar.`) +
      `\n\nBoas vendas!`,
  }).catch((erro) => console.error(`[afiliados] falha ao avisar afiliado: ${erro.message}`));

  res.json({ ok: true, usuario, codigo: cadastro.codigoAfiliado, link, comissaoPct });
});

// gera (ou devolve) o link de afiliado — só para cadastro aprovado
aplicacao.post("/afiliados/link", async (req, res) => {
  const cadastro = afiliadoPorEmail(req.body?.email);
  if (!cadastro) return res.status(404).json({ erro: "Cadastro não encontrado." });
  if (cadastro.status !== "aprovado") {
    return res.status(403).json({ erro: "O cadastro precisa estar aprovado para gerar o link." });
  }
  if (!cadastro.codigoAfiliado) {
    cadastro.codigoAfiliado = gerarCodigoAfiliado(cadastro.nome);
    await salvarAfiliados();
    console.log(`[afiliados] código criado: ${cadastro.codigoAfiliado} (${cadastro.email})`);
  }
  res.json({
    ok: true,
    codigo: cadastro.codigoAfiliado,
    url: `${cadastro.loja ? dadosDaLoja(cadastro.loja).siteUrl : SITE_URL}/?af=${encodeURIComponent(cadastro.codigoAfiliado)}`,
    pct: Number(cadastro.comissaoPct ?? COMISSAO_PADRAO_PCT),
  });
});

// painel do próprio afiliado: vendas, comissão e código — o acesso exige o
// e-mail E o usuário de vendedor combinando (além do código enviado por e-mail)
aplicacao.get("/afiliados/painel", (req, res) => {
  const cadastro = afiliadoPorEmail(req.query.email);
  if (!cadastro || cadastro.status !== "aprovado") {
    return res.status(403).json({ erro: "Cadastro não aprovado." });
  }
  if (cadastro.usuario && String(req.query.usuario ?? "").trim() !== cadastro.usuario) {
    return res.status(403).json({ erro: "Usuário de vendedor não confere." });
  }
  const id = cadastro.id;
  const minhas = vendasAfiliados.filter((v) => v.afiliadoId === id);
  const meusSaques = saquesAfiliados.filter((s) => s.afiliadoId === id);
  res.json({
    ok: true,
    nome: cadastro.nome,
    usuario: cadastro.usuario ?? null,
    chavePix: cadastro.chavePix ?? null,
    codigo: cadastro.codigoAfiliado ?? null,
    url: cadastro.codigoAfiliado
      ? `${SITE_URL}/?af=${encodeURIComponent(cadastro.codigoAfiliado)}`
      : null,
    pct: Number(cadastro.comissaoPct ?? COMISSAO_PADRAO_PCT),
    totais: {
      vendas: minhas.length,
      vendidoCentavos: minhas.reduce((s, v) => s + v.totalCentavos, 0),
      comissaoCentavos: minhas.reduce((s, v) => s + v.comissaoCentavos, 0),
      disponivelCentavos: saldoAfiliado(id),
      aguardandoSaqueCentavos: meusSaques
        .filter((s) => s.status === "pendente")
        .reduce((s, x) => s + x.valorCentavos, 0),
      sacadoCentavos: meusSaques
        .filter((s) => s.status === "pago")
        .reduce((s, x) => s + x.valorCentavos, 0),
    },
    vendas: minhas.slice(-200).reverse(),
    saques: meusSaques.slice(-50).reverse(),
  });
});

// afiliado pede o resgate da comissão (Pix manual: o admin paga e marca)
aplicacao.post("/afiliados/saque", async (req, res) => {
  const cadastro = afiliadoPorEmail(req.body?.email);
  if (!cadastro || cadastro.status !== "aprovado") {
    return res.status(403).json({ erro: "Cadastro não aprovado." });
  }
  const chavePix = String(req.body?.chavePix ?? "").trim().slice(0, 120);
  if (!chavePix) return res.status(400).json({ erro: "Informe a chave Pix para receber." });
  const disponivel = saldoAfiliado(cadastro.id);
  const valor = req.body?.valorCentavos != null ? Number(req.body.valorCentavos) : disponivel;
  if (!Number.isInteger(valor) || valor <= 0) {
    return res.status(400).json({ erro: "Valor de saque inválido." });
  }
  if (valor > disponivel) {
    return res.status(400).json({ erro: "Valor maior que o saldo disponível." });
  }
  const saque = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    afiliadoId: cadastro.id,
    codigo: cadastro.codigoAfiliado ?? null,
    nome: cadastro.nome,
    email: cadastro.email,
    data: new Date().toISOString(),
    valorCentavos: valor,
    chavePix,
    status: "pendente",
  };
  saquesAfiliados.push(saque);
  if (saquesAfiliados.length > 5000) saquesAfiliados = saquesAfiliados.slice(-5000);
  await salvarAfiliados();
  console.log(`[afiliados] saque pedido: ${cadastro.email} ${valor} centavos (pix ${chavePix})`);
  for (const destino of EMAILS_NOTIFICACAO) {
    enviarEmail({
      para: destino,
      assunto: `💸 Pedido de saque de afiliado — ${cadastro.nome} (${formatarReais(valor)})`,
      texto:
        `O afiliado ${cadastro.nome} pediu o resgate da comissão:\n\n` +
        `Valor: ${formatarReais(valor)}\nChave Pix: ${chavePix}\nE-mail: ${cadastro.email}\n\n` +
        `Faça o Pix e marque como pago no painel do admin (aba Afiliados).`,
    }).catch((erro) => console.error(`[afiliados] falha ao avisar saque: ${erro.message}`));
  }
  res.json({ ok: true, saque });
});

// admin marca o saque como pago (depois de fazer o Pix) ou recusa (devolve o saldo)
aplicacao.post("/afiliados/saque-decidir", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const id = String(req.body?.id ?? "");
  const status = String(req.body?.status ?? "");
  if (!["pago", "recusado"].includes(status)) {
    return res.status(400).json({ erro: "Status deve ser pago ou recusado." });
  }
  const saque = saquesAfiliados.find((s) => s.id === id);
  if (!saque) return res.status(404).json({ erro: "Saque não encontrado." });
  if (saque.status !== "pendente") {
    return res.status(400).json({ erro: "Este saque já foi decidido." });
  }
  saque.status = status;
  saque.decididoEm = new Date().toISOString();
  await salvarAfiliados();
  console.log(`[afiliados] saque ${id} → ${status}`);
  if (saque.email) {
    enviarEmail({
      para: saque.email,
      assunto:
        status === "pago"
          ? `✅ Seu saque de ${formatarReais(saque.valorCentavos)} foi pago!`
          : "Sobre o seu pedido de saque",
      texto:
        status === "pago"
          ? `Olá, ${saque.nome || "afiliado"}!\n\nSeu resgate de ${formatarReais(saque.valorCentavos)} foi enviado para a chave Pix ${saque.chavePix}.\n\nObrigado por divulgar a BeautyNow!`
          : `Olá, ${saque.nome || "afiliado"}.\n\nSeu pedido de saque de ${formatarReais(saque.valorCentavos)} não foi aprovado e o valor voltou para o seu saldo. Em caso de dúvida: (21) 99732-2464.`,
    }).catch((erro) => console.error(`[afiliados] falha ao avisar afiliado: ${erro.message}`));
  }
  res.json({ ok: true, status });
});

// visão do admin: todos os afiliados aprovados, vendas de cada um e totais gerais
aplicacao.get("/afiliados/admin", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const afiliados = afiliadosCadastro
    .filter((c) => c.status === "aprovado")
    .map((c) => {
      const minhas = vendasAfiliados.filter((v) => v.afiliadoId === c.id);
      return {
        id: c.id,
        email: c.email,
        nome: c.nome,
        usuario: c.usuario ?? null,
        chavePix: c.chavePix ?? null,
        whatsapp: c.whatsapp,
        cnpj: c.cnpj,
        codigo: c.codigoAfiliado ?? null,
        pct: Number(c.comissaoPct ?? COMISSAO_PADRAO_PCT),
        vendas: minhas.length,
        vendidoCentavos: minhas.reduce((s, v) => s + v.totalCentavos, 0),
        comissaoCentavos: minhas.reduce((s, v) => s + v.comissaoCentavos, 0),
        disponivelCentavos: saldoAfiliado(c.id),
      };
    });
  res.json({
    ok: true,
    afiliados,
    geral: {
      vendas: vendasAfiliados.length,
      vendidoCentavos: vendasAfiliados.reduce((s, v) => s + v.totalCentavos, 0),
      comissaoCentavos: vendasAfiliados.reduce((s, v) => s + v.comissaoCentavos, 0),
      saquesPendentes: saquesAfiliados.filter((s) => s.status === "pendente").length,
      aPagarCentavos: saquesAfiliados
        .filter((s) => s.status === "pendente")
        .reduce((s, x) => s + x.valorCentavos, 0),
    },
    ultimas: vendasAfiliados.slice(-100).reverse(),
    saques: saquesAfiliados.slice(-100).reverse(),
  });
});

// admin define a comissão (%) de um afiliado — vale para as PRÓXIMAS vendas
aplicacao.post("/afiliados/comissao", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const pct = Number(req.body?.pct);
  if (!Number.isFinite(pct) || pct < 0 || pct > 90) {
    return res.status(400).json({ erro: "Comissão deve ser um número entre 0 e 90 (%)." });
  }
  const cadastro = afiliadoPorEmail(req.body?.email);
  if (!cadastro) return res.status(404).json({ erro: "Cadastro não encontrado." });
  cadastro.comissaoPct = pct;
  await salvarAfiliados();
  console.log(`[afiliados] comissão de ${cadastro.email} → ${pct}%`);
  res.json({ ok: true, pct });
});

/** anota o pedido como indicado pelo afiliado; a comissão só conta quando pagar */
function anotarPedidoAfiliado(pedido) {
  const codigo = String(pedido?.afiliado ?? "").trim().toLowerCase();
  const numero = String(pedido?.numero ?? "");
  if (!codigo || !numero) return;
  if (!afiliadosCadastro.some((a) => a.codigoAfiliado === codigo)) return;
  pendentesAfiliados[numero] = {
    codigo,
    totalCentavos: Number(pedido.totalCentavos ?? 0),
    data: new Date().toISOString(),
  };
  // não cresce sem limite: mantém os 500 mais recentes
  const chaves = Object.keys(pendentesAfiliados);
  if (chaves.length > 500) delete pendentesAfiliados[chaves[0]];
  salvarAfiliados();
  console.log(`[afiliados] pedido ${numero} indicado por ${codigo}`);
}

/** pagamento aprovado → credita a venda ao afiliado (uma vez só por pedido) */
async function creditarVendaAfiliado(numero, totalCentavosPagos) {
  const pendente = pendentesAfiliados[String(numero)];
  if (!pendente) return;
  if (vendasAfiliados.some((v) => v.pedido === String(numero))) return; // webhook repete
  const cadastro = afiliadosCadastro.find((a) => a.codigoAfiliado === pendente.codigo);
  if (!cadastro) return;
  const pct = Number(cadastro.comissaoPct ?? COMISSAO_PADRAO_PCT);
  const total = totalCentavosPagos || pendente.totalCentavos || 0;
  const venda = {
    pedido: String(numero),
    codigo: pendente.codigo,
    afiliadoId: cadastro.id,
    data: new Date().toISOString(),
    totalCentavos: total,
    pct,
    comissaoCentavos: Math.round((total * pct) / 100),
  };
  vendasAfiliados.push(venda);
  if (vendasAfiliados.length > 10_000) vendasAfiliados = vendasAfiliados.slice(-10_000);
  delete pendentesAfiliados[String(numero)];
  await salvarAfiliados();
  console.log(
    `[afiliados] venda ${numero} creditada a ${pendente.codigo}: ${total} centavos, ${pct}% = ${venda.comissaoCentavos}`
  );
}

// credita manualmente um pedido anotado (venda paga fora do MP, ou teste do
// admin) — mesmo caminho que o webhook usa, então prova o fluxo inteiro
aplicacao.post("/afiliados/creditar-manual", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const numero = String(req.body?.numero ?? "");
  if (!pendentesAfiliados[numero]) {
    return res.status(404).json({ erro: "Pedido não está anotado como indicação de afiliado." });
  }
  await creditarVendaAfiliado(numero, 0);
  const venda = vendasAfiliados.find((v) => v.pedido === numero);
  if (!venda) return res.status(500).json({ erro: "Não foi possível creditar." });
  res.json({ ok: true, venda });
});

// exclui um cadastro de afiliado e tudo dele (vendas, saques, pendências) —
// usado para limpar cadastros de teste ou remover um afiliado de vez
aplicacao.post("/afiliados/excluir", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const cadastro = afiliadoPorEmail(req.body?.email);
  if (!cadastro) return res.status(404).json({ erro: "Cadastro não encontrado." });
  afiliadosCadastro = afiliadosCadastro.filter((a) => a.id !== cadastro.id);
  vendasAfiliados = vendasAfiliados.filter((v) => v.afiliadoId !== cadastro.id);
  saquesAfiliados = saquesAfiliados.filter((s) => s.afiliadoId !== cadastro.id);
  for (const [numero, p] of Object.entries(pendentesAfiliados)) {
    if (p.codigo === cadastro.codigoAfiliado) delete pendentesAfiliados[numero];
  }
  await salvarAfiliados();
  console.log(`[afiliados] cadastro ${cadastro.email} excluído com vendas e saques`);
  res.json({ ok: true });
});

// exclui um cadastro B2B (profissional/CNPJ) — programa independente do de afiliados
aplicacao.post("/b2b/excluir", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const cnpj = String(req.body?.cnpj ?? "").replace(/\D/g, "");
  const cadastro = cadastrosB2B.find((c) => c.cnpj === cnpj);
  if (!cadastro) return res.status(404).json({ erro: "Cadastro não encontrado." });
  cadastrosB2B = cadastrosB2B.filter((c) => c.cnpj !== cnpj);
  await salvarB2B();
  console.log(`[b2b] cadastro ${cnpj} excluído`);
  res.json({ ok: true });
});

// backup para o robô do GitHub versionar (afiliados não se perdem em deploy)
aplicacao.get("/afiliados/exportar", (req, res) => {
  if (!podeExportarCifrado(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  res.json(
    cifrarBackup(
      {
        geradoEm: new Date().toISOString(),
        restauracaoOk: !restauracaoFalhou,
        cadastro: afiliadosCadastro,
        vendas: vendasAfiliados,
        pendentes: pendentesAfiliados,
        saques: saquesAfiliados,
      },
      afiliadosCadastro.length + vendasAfiliados.length + saquesAfiliados.length + Object.keys(pendentesAfiliados).length
    )
  );
});

// ===== Envio de logos pelo navegador (sem depender de anexo no chat) =====
// O Mauricio arrasta as imagens na página; ficam guardadas aqui e o robô do
// GitHub coleta em /enviar-logos/exportar para versionar no repositório.
const LOGOS_FALTANTES = ["jacques-janine", "batiste", "latika", "mawwal", "reyou"];
const NOMES_FALTANTES = {
  "jacques-janine": "Jacques Janine",
  batiste: "Batiste",
  latika: "Latika",
  mawwal: "Mawwal",
  reyou: "Reyou",
};
const logosEnviadas = new Map(); // slug → { mime, base64 }
const ARQ_LOGOS_ENVIADAS = "/tmp/logos-enviadas.json";
try {
  const fs = await import("node:fs");
  if (fs.existsSync(ARQ_LOGOS_ENVIADAS)) {
    for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(ARQ_LOGOS_ENVIADAS, "utf8")))) {
      logosEnviadas.set(k, v);
    }
  }
} catch {
  /* sem logos salvas */
}

aplicacao.get("/enviar-logos", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).send(paginaExport("Chave inválida", "Use o link com ?chave= correto."));
  }
  const blocos = LOGOS_FALTANTES.map((slug) => {
    const ok = logosEnviadas.has(slug);
    return `<div style="border:2px dashed ${ok ? "#1E8E5A" : "#c9c2dd"};border-radius:12px;padding:16px;margin:10px 0;background:#fff">
      <b>${NOMES_FALTANTES[slug]}</b> — <span id="st-${slug}" style="color:${ok ? "#1E8E5A" : "#777"}">${ok ? "✅ recebida" : "aguardando imagem"}</span><br>
      <input type="file" accept="image/*" style="margin-top:8px" onchange="enviar('${slug}', this)">
      <div id="pv-${slug}" style="margin-top:8px">${ok ? "" : ""}</div>
    </div>`;
  }).join("");
  res.send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Enviar logos — BeautyNow</title></head>
  <body style="font-family:system-ui,sans-serif;background:#f4f2fa;margin:0;padding:24px">
  <div style="max-width:560px;margin:0 auto">
  <h1 style="color:#4A2882">Logos das marcas</h1>
  <p>Para cada marca abaixo, clique em <b>Escolher arquivo</b> e selecione a imagem da logo
  (aquela que você salvou no computador). O envio é automático ao escolher.</p>
  ${blocos}
  <p id="geral" style="font-weight:bold"></p>
  <script>
  const CHAVE = ${JSON.stringify(EXPORT_CHAVE)};
  async function enviar(slug, input) {
    const arquivo = input.files[0];
    if (!arquivo) return;
    const st = document.getElementById("st-" + slug);
    st.textContent = "enviando…"; st.style.color = "#B8730C";
    const leitor = new FileReader();
    leitor.onload = async () => {
      const base64 = String(leitor.result).split(",")[1];
      try {
        const r = await fetch("/enviar-logos/salvar?chave=" + encodeURIComponent(CHAVE), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, mime: arquivo.type || "image/png", base64 }),
        });
        const dados = await r.json();
        if (dados.ok) {
          st.textContent = "✅ recebida"; st.style.color = "#1E8E5A";
          document.getElementById("pv-" + slug).innerHTML =
            '<img src="data:' + (arquivo.type || "image/png") + ';base64,' + base64 + '" style="max-height:60px;max-width:220px;background:#fff;border:1px solid #eee;border-radius:8px;padding:4px">';
          document.getElementById("geral").textContent = dados.total + " de ${LOGOS_FALTANTES.length} logos recebidas. Pode avisar o Claude!";
        } else {
          st.textContent = "❌ " + (dados.erro || "falhou — tente de novo"); st.style.color = "#c0392b";
        }
      } catch (e) {
        st.textContent = "❌ sem conexão — tente de novo"; st.style.color = "#c0392b";
      }
    };
    leitor.readAsDataURL(arquivo);
  }
  </script>
  </div></body></html>`);
});

aplicacao.post("/enviar-logos/salvar", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  const { slug, mime, base64 } = req.body ?? {};
  if (!LOGOS_FALTANTES.includes(slug) || !base64 || !String(mime ?? "").startsWith("image/")) {
    return res.status(400).json({ erro: "Envio inválido." });
  }
  const bytes = Buffer.from(String(base64), "base64");
  if (bytes.length < 400 || bytes.length > 5_000_000) {
    return res.status(400).json({ erro: "Imagem vazia ou grande demais (máx. 5MB)." });
  }
  logosEnviadas.set(slug, { mime: String(mime), base64: String(base64) });
  try {
    const fs = await import("node:fs");
    fs.writeFileSync(ARQ_LOGOS_ENVIADAS, JSON.stringify(Object.fromEntries(logosEnviadas)));
  } catch {
    /* segue em memória */
  }
  console.log(`[enviar-logos] recebida: ${slug} (${bytes.length} bytes)`);
  res.json({ ok: true, total: logosEnviadas.size });
});

aplicacao.get("/enviar-logos/exportar", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  res.json({ total: logosEnviadas.size, logos: Object.fromEntries(logosEnviadas) });
});

aplicacao.get("/bling/conectar", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).send(paginaExport("Chave inválida", "Use o link com ?chave= correto."));
  }
  if (!BLING_CLIENT_ID) {
    return res.status(400).send(paginaExport("Falta configurar", "Preencha <b>BLING_CLIENT_ID</b> e <b>BLING_CLIENT_SECRET</b> no Render."));
  }
  const url = `${BLING_OAUTH}/authorize?response_type=code&client_id=${encodeURIComponent(BLING_CLIENT_ID)}&state=${encodeURIComponent(EXPORT_CHAVE)}`;
  res.redirect(url);
});

aplicacao.get("/bling/callback", async (req, res) => {
  const { code, state } = req.query ?? {};
  if (!code || String(state ?? "") !== EXPORT_CHAVE) {
    return res.status(400).send(paginaExport("Autorização inválida", "Recomece em /bling/conectar."));
  }
  try {
    await blingTrocarToken({ grant_type: "authorization_code", code: String(code) });
    reenviarPagosAoBling().catch(() => undefined);
    res.send(
      paginaExport(
        "✅ Bling conectado!",
        "O site já pode criar pedidos no Bling automaticamente a cada venda aprovada.<br><br>Pode fechar esta página."
      )
    );
  } catch (erro) {
    console.error("[bling] falha no callback:", erro.message);
    res.status(502).send(paginaExport("Falha ao conectar", `O Bling recusou: <b>${erro.message}</b><br><br>Confira o Client ID/Secret no Render e tente de novo.`));
  }
});

/**
 * Pedidos pagos (últimos 30 dias) que ainda não chegaram ao Bling — porque a
 * conexão estava caída na hora do pagamento — vão de novo. Roda quando o
 * Bling é (re)conectado e junto com a conferência de pagamentos.
 */
let reenvioBlingEmAndamento = false;
async function reenviarPagosAoBling() {
  if (reenvioBlingEmAndamento || !BLING_CLIENT_ID || !(blingTokens?.refresh || blingTokens?.access)) return;
  reenvioBlingEmAndamento = true;
  try {
    await blingAccessToken(); // conexão caída: nem tenta pedido por pedido
    const limite = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const faltando = pedidosLoja
      .filter((p) => p.status === "pago" && !p.blingId && new Date(p.data).getTime() >= limite)
      .slice(0, 20);
    for (const p of faltando) await criarPedidoNoBling(pedidosRecentes.get(p.numero) ?? p);
  } catch (erro) {
    blingUltimoErro = erro.message;
  } finally {
    reenvioBlingEmAndamento = false;
  }
}

aplicacao.get("/bling/status", async (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  let conexao = "desconectado";
  if (blingTokens?.refresh || blingTokens?.access) {
    conexao = "conectado";
    try {
      await blingAccessToken();
    } catch (erro) {
      conexao = `com problema: ${erro.message}`;
    }
  }
  res.json({
    configurado: Boolean(BLING_CLIENT_ID && BLING_CLIENT_SECRET),
    conexao,
    pedidosEnviados: [...blingEnviados],
    ultimoErro: blingUltimoErro,
  });
});

// devolve o refresh token atual pra colar em BLING_REFRESH_TOKEN no Render —
// assim a conexão sobrevive a um deploy do servidor (sem isso, /tmp some a
// cada deploy e é preciso clicar em /bling/conectar de novo). NUNCA commitar
// esse valor em lugar nenhum do repositório — só copiar pro painel do Render.
aplicacao.get("/bling/refresh-token", (req, res) => {
  if (!ehAdmin(req)) {
    return res.status(403).json({ erro: "Chave inválida." });
  }
  if (!blingTokens?.refresh) {
    return res.status(404).json({ erro: "Bling não conectado. Abra /bling/conectar primeiro." });
  }
  res.json({ refreshToken: blingTokens.refresh });
});

// ===== Contas do Beauty Shopping (shopping 3D) =====
await montarContasShopping(aplicacao, {
  doBancoComPrefixo,
  gravarNoBanco,
  APAGADO,
  cifrarBackup,
  decifrarBackup,
  marcarFalhaRestauracao,
  restauracaoOk: () => !restauracaoFalhou,
  tokenDoCabecalho,
  emailValido,
  pedirCodigo,
  conferirCodigo,
});

aplicacao.listen(PORTA, () => {
  console.log(`Servidor BeautyNow na porta ${PORTA} · e-mail=${EMAIL_MODO} · origens=${ORIGENS.join(", ")}`);
});
