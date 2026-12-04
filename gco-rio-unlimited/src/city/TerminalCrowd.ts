import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../core/math";
import type { Person, PeopleSystem } from "../npc/People";
import { AEROPORTO } from "../world/regiao/aeroporto";
import { TERMINAL_CROWD, TERMINAL_FLOOR, terminalCrowdOrder } from "../world/regiao/terminal";

/** Perto assim do saguão o povo aparece; longe assim, some. */
const IN = 150;
const OUT = 190;

/**
 * Gente no terminal do aeroporto: atendentes do check-in, dos portões e do
 * café, passageiros na fila da inspeção, sentados esperando o embarque e na
 * esteira de bagagem. Aparecem um por vez quando o jogador chega perto (para
 * não travar o quadro) e saem todos quando ele vai embora.
 */
export class TerminalCrowd {
  private people: PeopleSystem | null = null;
  private crowd: Person[] = [];
  private queue: Array<() => void> = [];
  private active = false;
  private timer = 0;
  private visits = 0;

  constructor(
    private readonly playerFeet: () => Vector3,
    private readonly profileLevel: string,
  ) {}

  attachPeople(people: PeopleSystem): void {
    this.people = people;
  }

  /** Quantas pessoas apareceram no saguão (diagnóstico). */
  get count(): number {
    return this.crowd.length;
  }

  update(dt: number): void {
    const people = this.people;
    if (!people) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.25;
    const f = this.playerFeet();
    // distância até o retângulo do terminal (dentro dele é 0)
    const T = AEROPORTO.terminal;
    const d = Math.hypot(Math.max(T.x0 - f.x, 0, f.x - T.x1), Math.max(T.z0 - f.z, 0, f.z - T.z1));
    if (!this.active && d < IN) this.start(people);
    else if (this.active && d > OUT) this.stop(people);
    // uma pessoa nova por vez
    this.queue.shift()?.();
  }

  private start(people: PeopleSystem): void {
    this.active = true;
    const rng = createRng(4021 + 13 * ++this.visits);
    const want = TERMINAL_CROWD[this.profileLevel] ?? 30;
    const spots = terminalCrowdOrder().slice(0, want);
    // quem está mais perto do jogador aparece primeiro
    const f = this.playerFeet();
    spots.sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
    this.queue = spots.map((s) => () => {
      if (!this.active) return;
      const p = people.spawn(s.role === "atendente" ? "atendente" : "cliente", new Vector3(s.x, TERMINAL_FLOOR, s.z), s.yaw);
      p.startInside(s.yaw, s.seat, rng.chance(0.35), () => rng.next());
      this.crowd.push(p);
    });
  }

  private stop(people: PeopleSystem): void {
    this.active = false;
    this.queue = [];
    for (const p of this.crowd) people.despawn(p);
    this.crowd = [];
  }
}
