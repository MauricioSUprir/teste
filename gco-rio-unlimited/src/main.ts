import "./ui/ui.css";
import { SetMissingSideEffectWarningsEnabled } from "@babylonjs/core/Misc/devTools";
import { Game } from "./core/Game";
import { startHavokDownload } from "./physics/Physics";
import { sanitizeSettings } from "./core/settings";
import { storage } from "./platform/storage";

// a física é o maior arquivo depois do motor: começa a baixar antes de tudo
void startHavokDownload().catch(() => undefined);
import { Ui } from "./ui/Ui";

async function main(): Promise<void> {
  const canvas = document.getElementById("game") as HTMLCanvasElement;
  const ui = new Ui(document.getElementById("ui")!);
  const params = new URLSearchParams(location.search);
  // Em desenvolvimento e testes, avisa quando falta importar um módulo do motor.
  if (import.meta.env.DEV || params.get("test") === "1") SetMissingSideEffectWarningsEnabled(true);
  const testMode = params.get("test") === "1";
  const automatic = params.get("autostart") === "1" || params.get("benchmark") === "1";
  const wantIntro =
    params.get("intro") === "1" || (!testMode && !automatic && params.get("intro") !== "0" && sanitizeSettings(storage.load("settings")).showIntro);
  try {
    // o jogo carrega por trás enquanto a abertura toca
    const gamePromise = Game.create({ canvas, params, onProgress: (f, t) => ui.setLoading(f, t) });
    gamePromise.catch(() => undefined); // o erro é tratado abaixo, depois da abertura
    if (wantIntro) {
      const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      const small = Math.min(window.innerWidth, window.innerHeight) <= 600 || /Mobi|Android|iPhone/i.test(navigator.userAgent);
      await ui.runIntro(small, isTouch);
    }
    const game = await gamePromise;
    ui.attach(game);
    if (game.testMode) (window as unknown as { __gco: unknown }).__gco = game.debugApi();
    if (params.get("benchmark") === "1") {
      await game.whenReady();
      ui.startBenchmark();
    } else if (params.get("autostart") === "1") {
      await game.whenReady();
      game.play();
    }
  } catch (err) {
    console.error(err);
    ui.showFatal(err);
  }
}

void main();
