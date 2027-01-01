import "./ui/ui.css";
import { SetMissingSideEffectWarningsEnabled } from "@babylonjs/core/Misc/devTools";
import { Game } from "./core/Game";
import { Ui } from "./ui/Ui";

async function main(): Promise<void> {
  const canvas = document.getElementById("game") as HTMLCanvasElement;
  const ui = new Ui(document.getElementById("ui")!);
  const params = new URLSearchParams(location.search);
  // Em desenvolvimento e testes, avisa quando falta importar um módulo do motor.
  if (import.meta.env.DEV || params.get("test") === "1") SetMissingSideEffectWarningsEnabled(true);
  try {
    const game = await Game.create({ canvas, params, onProgress: (f, t) => ui.setLoading(f, t) });
    ui.attach(game);
    if (game.testMode) (window as unknown as { __gco: unknown }).__gco = game.debugApi();
    if (params.get("benchmark") === "1") ui.startBenchmark();
    else if (params.get("autostart") === "1") game.play();
  } catch (err) {
    console.error(err);
    ui.showFatal(err);
  }
}

void main();
