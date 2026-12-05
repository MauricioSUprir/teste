import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Person, PeopleSystem } from "../npc/People";
import { BALL_R, type SportMatch, createMatch } from "../npc/sports";
import { type CourtSpec, sandHeightAt } from "../world/orla/layout";

/** Perto assim da quadra (da borda dela) a partida começa; longe assim, acaba. */
const IN = 80;
const OUT = 100;

interface CourtRun {
  spec: CourtSpec;
  match: SportMatch | null;
  crew: Person[];
  ball: Mesh;
  /** Jogo parado (alguém fugiu, apanhou ou morreu): a bola cai e fica. */
  stopped: boolean;
  fall: number;
  visits: number;
  /** Quem ainda vai aparecer (um por quadro). */
  queue: Array<() => void>;
}

/**
 * Esportes na areia (v0.23.0): vôlei de dupla e pelada de 3 contra 3. Quando
 * o jogador chega perto de uma quadra, os jogadores aparecem (um por quadro)
 * e a partida começa (ver npc/sports). Tiro, briga ou atropelamento param o
 * jogo: quem estava jogando vira banhista e foge como os outros; a bola cai
 * na areia. Longe da quadra, todos saem de cena e a quadra fica pronta para
 * outro jogo.
 */
export class BeachSports {
  private people: PeopleSystem | null = null;
  private readonly runs: CourtRun[];

  constructor(
    scene: Scene,
    courts: readonly CourtSpec[],
    private readonly playerFeet: () => Vector3,
    addShadow: (m: AbstractMesh) => void,
  ) {
    const volleyMat = new StandardMaterial("bola-volei", scene);
    volleyMat.diffuseColor = new Color3(1, 0.86, 0.2);
    volleyMat.specularColor = new Color3(0.25, 0.25, 0.25);
    const soccerMat = new StandardMaterial("bola-futebol", scene);
    soccerMat.diffuseColor = new Color3(0.97, 0.97, 0.95);
    soccerMat.specularColor = new Color3(0.25, 0.25, 0.25);
    this.runs = courts.map((spec) => {
      const ball = CreateSphere(`bola-${spec.id}`, { diameter: BALL_R * 2, segments: 8 }, scene);
      ball.material = spec.kind === "volei" ? volleyMat : soccerMat;
      ball.isPickable = false;
      ball.setEnabled(false);
      addShadow(ball);
      return { spec, match: null, crew: [], ball, stopped: false, fall: 0, visits: 0, queue: [] };
    });
  }

  attachPeople(people: PeopleSystem): void {
    this.people = people;
  }

  update(dt: number): void {
    const people = this.people;
    if (!people) return;
    const f = this.playerFeet();
    for (const r of this.runs) {
      const c = r.spec;
      const d = Math.hypot(Math.max(0, Math.abs(f.x - c.x) - c.hw), Math.max(0, Math.abs(f.z - c.z) - c.hd));
      if (!r.match && d < IN && people.enabled) this.start(r, people);
      else if (r.match && d > OUT) this.stop(r, people);
      if (!r.match) continue;
      // um jogador novo por quadro; a partida só anda com todo mundo em quadra
      const next = r.queue.shift();
      if (next) {
        next();
        continue;
      }
      if (!r.stopped && r.crew.some((p) => !this.playing(p, people))) this.halt(r);
      if (!r.stopped) {
        r.match.step(dt);
        const b = r.match.ball;
        r.ball.position.set(b.x, sandHeightAt(b.z) + b.y, b.z);
      } else {
        // bola solta: cai e fica na areia
        const floor = sandHeightAt(r.ball.position.z) + BALL_R;
        r.fall -= 9.8 * dt;
        r.ball.position.y = Math.max(floor, r.ball.position.y + r.fall * dt);
        if (r.ball.position.y <= floor) r.fall = 0;
      }
    }
  }

  /** Ainda está jogando (em cena, vivo, sem susto nem briga). */
  private playing(p: Person, people: PeopleSystem): boolean {
    return p.alive && p.sport !== null && people.people.includes(p) && p.state !== "fugir" && p.state !== "atingido" && p.state !== "brigar" && p.state !== "morto";
  }

  private start(r: CourtRun, people: PeopleSystem): void {
    const c = r.spec;
    // cada visita é um jogo diferente
    const seed = 5000 + Math.round(c.x) * 7 + 131 * ++r.visits;
    const match = createMatch(c, seed);
    r.match = match;
    r.stopped = false;
    r.fall = 0;
    r.crew = [];
    const b = match.ball;
    r.ball.position.set(b.x, sandHeightAt(b.z) + b.y, b.z);
    r.ball.setEnabled(true);
    r.queue = match.players.map((p, index) => () => {
      const person = people.spawn("esporte", new Vector3(p.x, sandHeightAt(p.z), p.z), p.face);
      // fora do jogo fica em pé conversando, como um banhista (ver updateBather)
      person.activity = "conversa";
      person.sport = { match, index };
      r.crew.push(person);
    });
  }

  /** Para o jogo: quem ainda está em quadra sai da partida. */
  private halt(r: CourtRun): void {
    r.stopped = true;
    r.fall = 0;
    for (const p of r.crew) p.sport = null;
  }

  private stop(r: CourtRun, people: PeopleSystem): void {
    for (const p of r.crew) if (people.people.includes(p)) people.despawn(p);
    r.crew = [];
    r.queue = [];
    r.match = null;
    r.stopped = false;
    r.ball.setEnabled(false);
  }

  /** Estado das quadras (testes e depuração). */
  status(): Array<{ id: string; kind: CourtSpec["kind"]; active: boolean; stopped: boolean; players: number; score: [number, number] | null; stats: Record<string, number> | null; ball: [number, number, number] | null; t: number }> {
    return this.runs.map((r) => ({
      id: r.spec.id,
      kind: r.spec.kind,
      active: !!r.match,
      stopped: r.stopped,
      players: r.crew.filter((p) => p.sport !== null).length,
      score: r.match ? [r.match.score[0], r.match.score[1]] : null,
      stats: r.match ? { ...r.match.stats } : null,
      ball: r.match ? [r.ball.position.x, r.ball.position.y, r.ball.position.z] : null,
      t: r.match?.t ?? 0,
    }));
  }

  /** Ids das pessoas jogando numa quadra (testes). */
  crewOf(id: string): string[] {
    return this.runs.find((r) => r.spec.id === id)?.crew.map((p) => p.id) ?? [];
  }
}
