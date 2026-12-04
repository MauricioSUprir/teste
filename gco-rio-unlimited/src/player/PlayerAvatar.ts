import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { dampAngle } from "../core/math";
import type { Character, CharacterLibrary } from "../characters/CharacterLibrary";
import { LayeredAnimator, upperGroupsFor } from "../characters/layers";
import { type Look, randomLook } from "../characters/looks";
import { outfitLook } from "../city/commerceRules";
import { createRng } from "../core/math";
import type { AvatarPose } from "../character/Avatar";
import { buildPistol, placePistol } from "./PlayerCombat";

const BASE = ["Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Crouch_Idle_Loop", "Crouch_Fwd_Loop", "Jump_Start", "Jump_Loop", "Jump_Land", "Pistol_Idle_Loop", "Hit_Chest", "Death01", "Driving_Loop", "Swim_Idle_Loop", "Swim_Fwd_Loop"];
const UPPER = ["Pistol_Aim_Neutral", "Pistol_Shoot", "Pistol_Reload", "Punch_Jab", "Punch_Cross"];

/** Aparência do protagonista com a roupa `outfit` (ver OUTFITS). */
export function playerLook(outfit: number): Look {
  return outfitLook(randomLook(createRng(1), "jogador"), outfit);
}

/**
 * Corpo do jogador com esqueleto e animações (PROVISÓRIO: o protagonista
 * oficial depende da aprovação do proprietário). Mesma interface do boneco de
 * cápsulas, mais a camada de combate (mirar, atirar, recarregar, socar).
 */
export class PlayerAvatar {
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[];
  readonly char: Character;
  readonly anim: LayeredAnimator;
  readonly pistol: Mesh;
  private readonly hand: TransformNode | undefined;
  yaw = 0;
  private wasGrounded = true;
  private landing = 0;
  private visible = true;
  /** Estado de combate vindo do jogo. */
  armed = false;
  aiming = false;
  aimPitch = 0;
  dead = false;

  constructor(scene: Scene, lib: CharacterLibrary, look: Look = playerLook(0)) {
    this.char = lib.create("jogador", look, [...BASE, ...UPPER]);
    this.root = this.char.root;
    this.meshes = [...this.char.meshes];
    const base = new Map([...this.char.animatorGroups].filter(([n]) => BASE.includes(n)));
    this.anim = new LayeredAnimator(base, upperGroupsFor(this.char, UPPER));
    this.anim.play("Idle_Loop");
    this.pistol = buildPistol(scene);
    this.meshes.push(this.pistol);
    this.hand = this.char.nodes.get("hand_r");
  }

  setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    this.char.setVisible(v);
    this.pistol.isVisible = v && this.armed;
  }

  /** Tiro: animação de disparo por cima da mira. */
  shoot(): void {
    this.anim.playUpper("Pistol_Shoot", false, 1.6, () => this.anim.playUpper(this.aiming ? "Pistol_Aim_Neutral" : null), true);
  }

  reload(): void {
    this.anim.playUpper("Pistol_Reload", false, 1.1, () => this.anim.playUpper(this.aiming ? "Pistol_Aim_Neutral" : null), true);
  }

  punch(side: number): void {
    this.anim.playUpper(side ? "Punch_Cross" : "Punch_Jab", false, 1.5, () => this.anim.playUpper(null), true);
  }

  hurt(): void {
    if (!this.anim.currentUpper) this.anim.playUpper(null);
  }

  die(): void {
    this.dead = true;
    this.anim.playUpper(null);
    this.anim.play("Death01", false);
  }

  revive(): void {
    this.dead = false;
    this.anim.play("Idle_Loop");
  }

  /** Montado na moto: sentado, mãos à frente (a moto cuida da posição e da inclinação do corpo). */
  ride(dt: number): void {
    if (this.dead) {
      this.anim.update(dt);
      return;
    }
    if (this.anim.currentUpper) this.anim.playUpper(null);
    this.anim.play("Driving_Loop");
    this.anim.update(dt);
    this.pistol.isVisible = false;
    this.wasGrounded = true;
    this.landing = 0;
  }

  update(dt: number, pose: AvatarPose, targetYaw: number): void {
    if (this.dead) {
      this.anim.update(dt);
      return;
    }
    this.yaw = dampAngle(this.yaw, targetYaw, pose.speed > 0.3 || this.aiming ? 14 : 6, dt);
    this.root.rotation.y = this.yaw;
    // camada base pelo movimento
    const s = pose.speed;
    if (pose.swimming) {
      // nadando: braçadas (ou boiando parado), sem arma na mão
      if (this.anim.currentUpper) this.anim.playUpper(null);
      this.anim.play(s > 0.3 ? "Swim_Fwd_Loop" : "Swim_Idle_Loop", true, s > 0.3 ? Math.min(1.5, Math.max(0.75, s / 1.6)) : 1);
      this.wasGrounded = true;
      this.landing = 0;
      this.anim.update(dt);
      this.pistol.isVisible = false;
      return;
    }
    if (!pose.grounded) {
      this.anim.play(pose.verticalSpeed > 0.5 ? "Jump_Start" : "Jump_Loop", pose.verticalSpeed <= 0.5, 1);
    } else if (!this.wasGrounded) {
      this.landing = 0.25;
      this.anim.play("Jump_Land", false, 1.4);
    } else if (this.landing > 0) {
      this.landing -= dt;
    } else if (pose.crouched) {
      this.anim.play(s > 0.3 ? "Crouch_Fwd_Loop" : "Crouch_Idle_Loop", true, s > 0.3 ? s / 1.4 : 1);
    } else if (s < 0.3) {
      this.anim.play(this.armed ? "Pistol_Idle_Loop" : "Idle_Loop");
    } else if (s < 2.4) {
      this.anim.play("Walk_Loop", true, s / 1.3);
    } else if (s < 5) {
      this.anim.play("Jog_Fwd_Loop", true, s / 3.6);
    } else {
      this.anim.play("Sprint_Loop", true, s / 6.4);
    }
    this.wasGrounded = pose.grounded;
    // camada de cima: mira
    const upper = this.anim.currentUpper;
    if (this.aiming && this.armed && (!upper || upper === "Pistol_Aim_Neutral")) this.anim.playUpper("Pistol_Aim_Neutral");
    if (!this.aiming && upper === "Pistol_Aim_Neutral") this.anim.playUpper(null);
    this.anim.update(dt);
    // pistola na mão
    this.pistol.isVisible = this.visible && this.armed;
    if (this.armed && this.hand) placePistol(this.pistol, this.root, this.hand, 0, this.aimPitch, this.aiming);
  }

  dispose(): void {
    this.anim.dispose();
    this.pistol.dispose();
    this.char.dispose();
  }
}
