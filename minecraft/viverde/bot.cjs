// Jogador automático: recebe ordens pela entrada padrão (uma por linha) e responde em JSON.
const mineflayer = require("mineflayer"), { Vec3 } = require("vec3");
const [, , porta, nome, versao] = process.argv;
const b = mineflayer.createBot({ host: "127.0.0.1", port: +porta, username: nome, auth: "offline", version: versao, physicsEnabled: true });
const diz = o => console.log(JSON.stringify(o));
b.once("spawn", () => diz({ ok: "entrou" }));
b.on("kicked", r => diz({ expulso: JSON.stringify(r).slice(0, 300) }));
b.on("error", e => diz({ erro: String(e).slice(0, 300) }));
b.on("death", () => diz({ morreu: 1 }));
require("readline").createInterface({ input: process.stdin }).on("line", async l => {
  const [c, ...a] = l.split(" ");
  try {
    if (c === "agacha") {
      const on = a[0] === "1";
      b.setControlState("sneak", on);
      try { b._client.write("player_input", { inputs: { shift: on } }); } catch (e) { diz({ aviso: String(e) }); }
    }
    if (c === "estado") return diz({ ok: 1, pos: b.entity.position, vel: b.entity.velocity, chao: b.entity.onGround, sneak: b.getControlState("sneak"), mao: b.heldItem && b.heldItem.name, vida: b.health });
    if (c === "fala") b.chat(a.join(" "));
    if (c === "olha") await b.look(+a[0], +a[1], true);
    if (c === "aperta") {
      const q = b.blockAt(new Vec3(+a[0], +a[1], +a[2]));
      await b.lookAt(q.position.offset(.5, .5, .5), true); await b.activateBlock(q);
      return diz({ ok: l, bloco: q.name });
    }
    diz({ ok: l });
  } catch (e) { diz({ erro: l + " " + e }); }
});
