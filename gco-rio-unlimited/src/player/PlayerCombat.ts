import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Node } from "@babylonjs/core/node";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { createRng } from "../core/math";
import { WEAPONS, type WeaponSpec } from "../combat/ballistics";
import type { CombatSystem, Target } from "../combat/CombatSystem";

export interface PlayerStatus {
  health: number;
  armor: number;
  money: number;
}

/** Pistola montada por código (corpo, ferrolho, cano, punho e gatilho). */
export function buildPistol(scene: Scene): Mesh {
  const metal = new PBRMaterial("pistola-metal", scene);
  metal.albedoColor = new Color3(0.06, 0.06, 0.065);
  metal.metallic = 0.85;
  metal.roughness = 0.38;
  const part = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => {
    const b = CreateBox("p", { width: w, height: h, depth: d }, scene);
    b.position.set(x, y, z);
    b.rotation.x = rx;
    return b;
  };
  const parts = [
    part(0.03, 0.034, 0.19, 0, 0.03, 0.06), // ferrolho
    part(0.028, 0.026, 0.16, 0, 0.002, 0.05), // armação
    part(0.012, 0.012, 0.02, 0, 0.03, 0.16), // ponta do cano
    part(0.028, 0.11, 0.045, 0, -0.045, -0.015, -0.28), // punho
    part(0.006, 0.02, 0.025, 0, -0.018, 0.035), // gatilho
  ];
  const m = Mesh.MergeMeshes(parts, true, true)!;
  m.name = "pistola";
  m.material = metal;
  m.isPickable = false;
  return m;
}

/**
 * Armas e vida do jogador: troca de arma, mira, tiro, soco, recarga, munição,
 * dano recebido, colete e dinheiro. Não sabe de câmera nem de animação: o
 * jogo pergunta o estado e chama as ações.
 */
export class PlayerCombat implements Target {
  readonly id = "jogador";
  readonly kind = "jogador" as const;
  readonly feet = new Vector3();
  readonly height = 1.76;
  readonly radius = 0.32;
  health = 100;
  armor = 0;
  money: number;
  /** Começa de mãos vazias; a pistola fica a um toque (tecla 1/Q ou botão Arma). */
  weapon: WeaponSpec = WEAPONS.punhos;
  readonly owned: WeaponSpec["id"][] = ["punhos", "pistola"];
  ammo = 12;
  reserve = 48;
  aiming = false;
  reloading = 0;
  cooldown = 0;
  punchSide = 0;
  /** Último dano recebido (para o efeito vermelho na tela). */
  hurtFlash = 0;
  onDown: ((reason: "hospital" | "preso") => void) | null = null;
  /** Levou dano (pontos antes do colete): vibração (v0.12.1). */
  onHurt: ((amount: number) => void) | null = null;
  private readonly rng = createRng(4242);

  constructor(money: number) {
    this.money = money;
  }

  get alive(): boolean {
    return this.health > 0;
  }

  get armed(): boolean {
    return this.weapon.id === "pistola";
  }

  damage(amount: number): void {
    if (this.health <= 0) return;
    const toArmor = Math.min(this.armor, amount * 0.7);
    this.armor -= toArmor;
    this.health = Math.max(0, this.health - (amount - toArmor));
    this.hurtFlash = 1;
    this.onHurt?.(amount);
    if (this.health <= 0) this.onDown?.("hospital");
  }

  nextWeapon(): void {
    const i = this.owned.indexOf(this.weapon.id);
    this.weapon = WEAPONS[this.owned[(i + 1) % this.owned.length]!];
    this.reloading = 0;
  }

  canFire(): boolean {
    if (this.cooldown > 0 || this.reloading > 0) return false;
    return this.weapon.id === "punhos" || this.ammo > 0;
  }

  /** Começa a recarregar (se der). Devolve true se começou. */
  reload(): boolean {
    if (this.weapon.id !== "pistola" || this.reloading > 0 || this.ammo >= this.weapon.magazine || this.reserve <= 0) return false;
    this.reloading = this.weapon.reloadTime;
    return true;
  }

  update(dt: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.5);
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        const need = this.weapon.magazine - this.ammo;
        const take = Math.min(need, this.reserve);
        this.ammo += take;
        this.reserve -= take;
        this.reloading = 0;
      }
    }
  }

  /**
   * Atira na direção da mira. `origin` é o ponto da câmera à frente do
   * jogador (para não acertar o que está entre a câmera e ele).
   */
  shoot(combat: CombatSystem, origin: Vector3, dir: Vector3, muzzle: Vector3, moving: boolean) {
    if (!this.canFire() || this.weapon.id !== "pistola") return null;
    this.ammo--;
    this.cooldown = this.weapon.cooldown;
    const spread = (this.aiming ? this.weapon.spread : this.weapon.spread * 3) * (moving ? 1.8 : 1);
    const r = combat.fire(origin, dir, this.weapon, { byPlayer: true, shooterId: this.id, spread, rnd: () => this.rng.next(), muzzle });
    if (this.ammo === 0) this.reload();
    return r;
  }

  punch(combat: CombatSystem, yaw: number): Target | null {
    if (!this.canFire()) return null;
    this.cooldown = this.weapon.cooldown;
    this.punchSide = 1 - this.punchSide;
    return combat.punch(this.feet, yaw, WEAPONS.punhos, { byPlayer: true, shooterId: this.id });
  }

  /** Volta ao jogo (hospital ou delegacia). */
  respawn(): void {
    this.health = 100;
    this.armor = 0;
    this.reloading = 0;
    this.cooldown = 0.5;
  }
}

/**
 * Coloca a pistola na mão direita do personagem, apontando para onde ele mira.
 *
 * A arma fica presa ao corpo (filha da raiz do personagem), na posição da mão
 * calculada neste quadro: assim ela acompanha o boneco sem atraso nem tremor,
 * mesmo correndo. A direção não depende dos eixos do osso da mão: `relYaw` é
 * o giro em relação ao corpo e `pitch` a inclinação da mira.
 */
export function placePistol(pistol: Mesh, root: TransformNode, hand: TransformNode, relYaw: number, pitch: number, aiming: boolean): void {
  // ossos deste quadro (as animações já foram aplicadas): da raiz até a mão
  const chain: TransformNode[] = [];
  for (let n: Node | null = hand; n && n !== root; n = n.parent) chain.push(n as TransformNode);
  root.computeWorldMatrix(true);
  for (let i = chain.length - 1; i >= 0; i--) chain[i]!.computeWorldMatrix(true);
  root.getWorldMatrix().invertToRef(TMP_INV);
  const local = Vector3.TransformCoordinatesToRef(hand.getAbsolutePosition(), TMP_INV, TMP_POS);
  if (pistol.parent !== root) pistol.parent = root;
  const s = root.scaling.x || 1;
  pistol.scaling.setAll(1 / s);
  const q = Quaternion.RotationYawPitchRoll(relYaw, aiming ? pitch : 0.25, 0);
  pistol.rotationQuaternion = q;
  // o punho fica na palma: recua um pouco a arma ao longo da direção
  const fwd = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(q);
  pistol.position.copyFrom(local).addInPlace(fwd.scale(-0.02 / s)).addInPlace(new Vector3(0, -0.02 / s, 0));
}

/** Larga a arma no chão ao lado de quem caiu (deitada, na altura do chão). */
export function dropPistol(pistol: Mesh, groundY: number, yaw: number): void {
  const at = pistol.getAbsolutePosition().clone();
  pistol.parent = null;
  pistol.scaling.setAll(1);
  pistol.position.set(at.x, groundY + 0.03, at.z);
  pistol.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw + 1.2, 0, Math.PI / 2);
}

const TMP_INV = new Matrix();
const TMP_POS = new Vector3();
