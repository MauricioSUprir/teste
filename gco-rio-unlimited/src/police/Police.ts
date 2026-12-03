import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../core/math";
import type { RoadGraph } from "../world/roads";
import { profileAt } from "../vehicles/specs";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import { type TrafficSystem, laneSegment } from "../traffic/Traffic";
import type { PeopleSystem, Person } from "../npc/People";
import type { Wanted } from "./Wanted";

interface PoliceCar {
  v: Vehicle;
  deployed: boolean;
  officers: Person[];
  lights: [Mesh, Mesh];
}

/** Viaturas por nível de alerta (limitado pelo perfil de qualidade). */
const MAX_CARS: Record<string, number> = { low: 2, medium: 3, high: 4, ultra: 5, cinematic: 5 };

/**
 * Polícia: viaturas que perseguem pelas ruas, param perto do jogador e
 * descem policiais; giroflex e sirene; decide se o jogador está sendo visto
 * (para o alerta esfriar só quando ele despista).
 */
export class PoliceSystem {
  readonly cars: PoliceCar[] = [];
  seen = false;
  private readonly rng = createRng(1999);
  private spawnTimer = 0;
  private flash = 0;
  private readonly mats: { bar: PBRMaterial; red: StandardMaterial; blue: StandardMaterial; stripe: PBRMaterial; word: StandardMaterial };

  constructor(
    private readonly scene: Scene,
    private readonly graph: RoadGraph,
    private readonly vehicles: VehicleSystem,
    private readonly traffic: TrafficSystem,
    private readonly people: PeopleSystem,
    private readonly wanted: Wanted,
    private readonly profile: string,
    private readonly ctx: { playerPos(): Vector3; siren(at: Vector3 | null): void },
  ) {
    const bar = new PBRMaterial("viatura-barra", scene);
    bar.albedoColor = new Color3(0.05, 0.05, 0.06);
    bar.roughness = 0.4;
    const lamp = (name: string, c: Color3) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.emissiveColor = c;
      return m;
    };
    const stripe = new PBRMaterial("viatura-faixa", scene);
    stripe.albedoColor = Color3.FromHexString("#00B8C8");
    stripe.roughness = 0.35;
    stripe.metallic = 0.2;
    const tex = new DynamicTexture("viatura-texto", { width: 512, height: 128 }, scene, true);
    const g = tex.getContext() as CanvasRenderingContext2D;
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = "#0b2a4a";
    g.font = "bold 92px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("POLÍCIA", 256, 68);
    tex.hasAlpha = true;
    tex.update();
    const word = new StandardMaterial("viatura-palavra", scene);
    word.diffuseTexture = tex;
    word.useAlphaFromDiffuseTexture = true;
    word.backFaceCulling = false;
    this.mats = { bar, red: lamp("giroflex-vermelho", new Color3(1, 0.05, 0.05)), blue: lamp("giroflex-azul", new Color3(0.1, 0.3, 1)), stripe, word };
  }

  /** Pinta a viatura: faixas, nome nas portas e giroflex no teto. */
  private livery(v: Vehicle): [Mesh, Mesh] {
    const s = v.spec;
    const roof = profileAt(s.profile.roof, (s.profile.roofPanel[0] + s.profile.roofPanel[1]) / 2);
    const scene = this.scene;
    const part = (w: number, h: number, d: number, x: number, y: number, z: number, m: PBRMaterial | StandardMaterial) => {
      const b = CreateBox("viatura-peca", { width: w, height: h, depth: d }, scene);
      b.parent = v.root;
      b.position.set(x, y, z);
      b.material = m;
      b.isPickable = false;
      return b;
    };
    part(1.05, 0.09, 0.26, 0, roof + 0.05, -0.15, this.mats.bar);
    const red = part(0.42, 0.08, 0.2, -0.27, roof + 0.12, -0.15, this.mats.red);
    const blue = part(0.42, 0.08, 0.2, 0.27, roof + 0.12, -0.15, this.mats.blue);
    const beltY = profileAt(s.profile.belt, 0.5);
    for (const side of [-1, 1]) {
      part(0.012, 0.13, s.length * 0.72, side * (s.width / 2 - 0.005), beltY - 0.3, 0, this.mats.stripe);
      const w = CreatePlane("viatura-nome", { width: 0.95, height: 0.24 }, scene);
      w.parent = v.root;
      w.position.set(side * (s.width / 2 + 0.002), beltY - 0.12, 0.15);
      w.rotation.y = side * Math.PI / 2 * -1;
      w.material = this.mats.word;
      w.isPickable = false;
    }
    return [red, blue];
  }

  private spawnChaser(): void {
    const p = this.ctx.playerPos();
    for (let tries = 0; tries < 16; tries++) {
      const e = this.graph.edges[this.rng.int(0, this.graph.edges.length - 1)]!;
      const seg = laneSegment(this.graph, e, 0);
      const s = this.rng.range(0, seg.len);
      const x = seg.a.x + seg.dir.x * s;
      const z = seg.a.z + seg.dir.z * s;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 70 || d > 160) continue;
      const tc = this.traffic.add(e, s, 1, 1, () => {
        const q = this.ctx.playerPos();
        return { x: q.x, z: q.z };
      }, 1.75);
      this.cars.push({ v: tc.v, deployed: false, officers: [], lights: this.livery(tc.v) });
      return;
    }
  }

  /** Para a viatura perto do jogador e desce os policiais. */
  private deploy(c: PoliceCar): void {
    c.deployed = true;
    this.traffic.release(c.v);
    const yaw = c.v.yaw;
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const n = this.profile === "low" ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const side = i === 0 ? -1 : 1;
      const at = c.v.position.add(right.scale(side * (c.v.spec.width / 2 + 0.7)));
      c.officers.push(this.people.spawn("policial", new Vector3(at.x, 0.05, at.z), yaw));
    }
  }

  update(dt: number): void {
    const p = this.ctx.playerPos();
    const level = this.wanted.level;
    this.flash += dt;
    const on = Math.floor(this.flash * 5) % 2 === 0;
    let sirenDist = Infinity;
    let sirenAt: Vector3 | null = null;
    this.seen = false;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!;
      const d = Vector3.Distance(c.v.position, p);
      // giroflex piscando (alternado)
      c.lights[0].isVisible = level > 0 ? on : true;
      c.lights[1].isVisible = level > 0 ? !on : true;
      if (level > 0 && d < sirenDist) {
        sirenDist = d;
        sirenAt = c.v.position;
      }
      if (!c.deployed && level > 0 && d < 24) this.deploy(c);
      if (d < 38) this.seen = true;
      // viatura esquecida longe: sai de cena
      if (d > 170 || (level === 0 && d > 90)) {
        if (!c.deployed) this.traffic.release(c.v);
        this.vehicles.remove(c.v);
        this.cars.splice(i, 1);
      }
    }
    for (const person of this.people.people) {
      if (person.role !== "policial" || !person.alive) continue;
      if (Vector3.Distance(person.feet, p) < 55 && this.people.canSee(person, p)) {
        this.seen = true;
        break;
      }
    }
    this.wanted.update(dt, this.seen);
    this.ctx.siren(level > 0 && sirenDist < 200 ? sirenAt : null);
    if (level === 0) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = 3;
    const active = this.cars.filter((c) => !c.deployed || Vector3.Distance(c.v.position, p) < 70).length;
    if (active < Math.min(level, MAX_CARS[this.profile] ?? 3)) this.spawnChaser();
  }
}
