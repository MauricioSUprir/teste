// Servidor do modo online do GCO: Rio Unlimited (v0.28.0).
//
// Guarda as salas (código de 5 letras, até 8 jogadores), repassa a posição
// de cada jogador para os outros 10 vezes por segundo e o chat. As regras
// ficam em ../src/net/lobby.ts e ../src/net/protocol.ts, os mesmos arquivos
// que o jogo usa (o Node roda TypeScript simples direto, a partir da 22.18).
//
// Uso: node index.mjs  (porta: PORT, padrão 8787)
// Variáveis: PORT, ALLOWED_ORIGINS (sites que podem conectar, separados por
// vírgula; as máquinas locais sempre podem), MAX_CONNECTIONS, MAX_ROOMS.
import http from "node:http";
import { WebSocketServer } from "ws";
import { Lobby } from "../src/net/lobby.ts";
import { MAX_MESSAGE, PROTOCOL, TICK_HZ, originAllowed } from "../src/net/protocol.ts";

const PORT = Number(process.env.PORT ?? 8787);
const ALLOWED = (process.env.ALLOWED_ORIGINS ?? "https://gco-rio-unlimited.onrender.com")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const lobby = new Lobby({
  rand: Math.random,
  maxConnections: Number(process.env.MAX_CONNECTIONS ?? 200),
  maxRooms: Number(process.env.MAX_ROOMS ?? 60),
});
const started = Date.now();

const server = http.createServer((req, res) => {
  // /saude: para o Render saber que está de pé (e para os testes)
  if (req.url === "/saude" || req.url === "/") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: true, protocolo: PROTOCOL, conexoes: lobby.connections, salas: lobby.roomCount, ligado: Math.round((Date.now() - started) / 1000) }));
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({
  server,
  maxPayload: MAX_MESSAGE,
  perMessageDeflate: false,
  verifyClient: ({ origin }, done) => (originAllowed(origin, ALLOWED) ? done(true) : done(false, 403, "Origem não permitida")),
});

wss.on("connection", (ws) => {
  const send = (msg) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  };
  const id = lobby.connect(send, () => ((ws.dropReason = "fechada pela sala (lotado ou mensagens demais)"), ws.close(1008, "servidor")), Date.now());
  if (id === null) return;
  ws.alive = true;
  ws.on("pong", () => (ws.alive = true));
  ws.on("message", (data, isBinary) => {
    // quem está mandando mensagem está vivo, mesmo que o pong atrase
    ws.alive = true;
    if (isBinary) return;
    // uma mensagem que dê erro não derruba o servidor (e a sala de todo mundo): fica no registro
    try {
      lobby.receive(id, data.toString(), Date.now());
    } catch (err) {
      console.error("GCO online: erro numa mensagem", err);
    }
  });
  // toda conexão que fecha fica no registro, com o código (1000/1001: o jogo saiu; 1006: caiu sem aviso;
  // 1008: o servidor fechou; 1009: mensagem grande demais) e o motivo, quando foi o servidor
  ws.on("close", (code) => {
    lobby.disconnect(id);
    console.log(`GCO online: conexão ${id} fechou (código ${code}${ws.dropReason ? `, ${ws.dropReason}` : ""})`);
  });
  ws.on("error", () => lobby.disconnect(id));
});

// posição de todos, 10 vezes por segundo
setInterval(() => {
  try {
    lobby.tick(Date.now());
  } catch (err) {
    console.error("GCO online: erro no tique", err);
  }
}, 1000 / TICK_HZ);
// conexões que pararam de responder caem (o navegador fechou sem avisar)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) {
      ws.dropReason = "sem resposta ao ping em 20 s";
      ws.terminate();
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 20_000);

server.listen(PORT, () => console.log(`GCO online: porta ${PORT}, protocolo ${PROTOCOL}, origens ${ALLOWED.join(", ") || "-"} e máquinas locais`));

const stop = () => {
  console.log("GCO online: desligando");
  wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
