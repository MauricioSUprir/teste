import { describe, expect, it } from "vitest";
import { KEY_ACTIONS, MOUSE_ACTIONS, PAD_ACTIONS, type Action } from "../../src/platform/input/bindings";
import { CONTROLS_HELP, controlsHtml, keyLabel, MOUSE_LABELS, PAD_LABELS, startHint } from "../../src/ui/controlsHelp";

/** Linhas que explicam a ação, nas seções do aparelho. */
const rowsFor = (device: "teclado" | "controle", action: Action) =>
  CONTROLS_HELP.filter((s) => s.device === device).flatMap((s) => s.rows.filter((r) => r.actions?.includes(action)));

describe("tela de Controles", () => {
  it("toda tecla do teclado aparece, na linha da sua ação", () => {
    for (const [code, action] of Object.entries(KEY_ACTIONS)) {
      const rows = rowsFor("teclado", action);
      expect(rows.length, `ação ${action} sem linha no teclado`).toBeGreaterThan(0);
      expect(rows.some((r) => r.keys.includes(keyLabel(code))), `tecla ${code} (${action}) não aparece`).toBe(true);
    }
  });

  it("todo botão do mouse aparece, na linha da sua ação", () => {
    for (const [btn, action] of Object.entries(MOUSE_ACTIONS)) {
      const label = MOUSE_LABELS[Number(btn)];
      expect(label).toBeDefined();
      expect(rowsFor("teclado", action).some((r) => r.keys.includes(label!)), `mouse ${btn} (${action})`).toBe(true);
    }
  });

  it("todo botão do controle aparece, na linha da sua ação", () => {
    for (const [btn, action] of Object.entries(PAD_ACTIONS)) {
      const label = PAD_LABELS[Number(btn)];
      expect(label, `botão ${btn} sem nome`).toBeDefined();
      expect(rowsFor("controle", action).some((r) => r.keys.includes(label!)), `botão ${label} (${action})`).toBe(true);
    }
  });

  it("toda ação do jogo tem tecla e botão de controle explicados", () => {
    const actions = new Set<Action>([...Object.values(KEY_ACTIONS), ...Object.values(MOUSE_ACTIONS), ...Object.values(PAD_ACTIONS)]);
    for (const a of actions) {
      expect(rowsFor("teclado", a).length, `teclado: ${a}`).toBeGreaterThan(0);
      // no controle, andar devagar é inclinar pouco o analógico (não há botão)
      if (a !== "walk") expect(rowsFor("controle", a).length, `controle: ${a}`).toBeGreaterThan(0);
    }
    expect(CONTROLS_HELP.find((s) => s.id === "controle")!.rows[0]!.text).toMatch(/devagar/);
  });

  it("a seção do aparelho em uso vem primeiro", () => {
    expect(controlsHtml("celular")).toMatch(/^<section data-dev="celular">/);
    expect(controlsHtml("controle")).toMatch(/^<section data-dev="controle">/);
    expect(controlsHtml("teclado")).toMatch(/^<section data-dev="teclado">/);
    // todas as seções em qualquer ordem
    for (const d of ["celular", "controle", "teclado"] as const) expect(controlsHtml(d).match(/<section/g)).toHaveLength(CONTROLS_HELP.length);
  });

  it("a dica do começo cita armas no teclado e no controle", () => {
    expect(startHint("teclado")).toMatch(/Q arma/);
    expect(startHint("teclado")).toMatch(/R recarregar/);
    expect(startHint("controle")).toMatch(/RT socar\/atirar/);
    expect(startHint("celular")).toMatch(/Atirar/);
  });
});
