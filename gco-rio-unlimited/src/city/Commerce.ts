import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { EventBus } from "../core/EventBus";
import type { GameEvents } from "../core/events";
import { createRng } from "../core/math";
import type { InteractionSystem } from "../interaction/Interaction";
import type { Person, PeopleSystem } from "../npc/People";
import { repair, repairPrice } from "../vehicles/condition";
import { storage } from "../platform/storage";
import type { Wanted } from "../police/Wanted";
import type { PlayerCombat } from "../player/PlayerCombat";
import type { Vehicle } from "../vehicles/Vehicle";
import type { VehicleSystem } from "../vehicles/VehicleSystem";
import { CAR_COLORS } from "../vehicles/specs";
import type { Counter } from "../world/balcoes/balcoes";
import { FLOOR_Y, type PlaceSpec, type ShopItem, type Spot, doorWorld, toLocal, toWorld, worldYaw } from "../world/places/places";
import {
  type BankAccount,
  BANK_RATE,
  PAINT_PRICE,
  ROBBERY_CLOSED,
  ROBBERY_TIME,
  type Result,
  type StoredCar,
  type Wallet,
  accrue,
  brl,
  buy,
  dayTurned,
  deposit,
  insideSpot,
  newPaint,
  robberyLoot,
  robberyStep,
  uselessReason,
  withdraw,
} from "./commerceRules";
import { type Stash, SLEEP_HOURS, emptyStash, loadStash, payHome, sleepBlocked, stashAmmo, stashArmor, takeAmmo, wearArmor } from "./homeRules";

/** O que o comércio precisa do resto do jogo. */
export interface CommerceHost {
  bus: EventBus<GameEvents>;
  interaction: InteractionSystem;
  places: readonly PlaceSpec[];
  /** Balcões da calçada (v0.17.0): lojas de balcão dos bairros, caixas eletrônicos e ambulantes. */
  counters: readonly Counter[];
  vehicles: VehicleSystem;
  removeVehicle(v: Vehicle): void;
  wallet: PlayerCombat;
  wanted: Wanted;
  profileLevel: string;
  playerFeet(): Vector3;
  /** Câmera: posição e direção (para saber se a pistola aponta para o atendente). */
  camera(): { pos: Vector3; dir: Vector3 };
  hour(): number;
  /** Jogador pode agir (a pé, vivo, jogo rodando). */
  onFoot(): boolean;
  setOutfit(index: number): void;
  dropMoney(at: Vector3, amount: number): void;
  /** Online (v0.33.0): assalto com amigos por perto, o servidor divide (true: o dinheiro não cai no balcão). */
  shareLoot?(loot: number, kind: string, place: string): boolean;
  /** O lugar onde o jogador está (sala da loja), ou null. */
  currentPlace(): PlaceSpec | null;
  /** Dorme `hours` horas: o relógio anda e a vida enche (v0.20.0). */
  sleep(hours: number): void;
  /** Tranca ou destranca a porta de um imóvel (v0.20.0). */
  setLocked(id: string, locked: boolean): void;
}

interface SavedCommerce {
  bank?: number;
  outfit?: number;
  garages?: Record<string, StoredCar | null>;
  /** Imóveis comprados (ids) e o armário dos esconderijos (v0.20.0). */
  homes?: string[];
  stash?: Stash;
}

interface PanelOption {
  label: string;
  detail: string;
  dim: () => boolean;
  run: () => Result | null;
}

/** O que o painel e o assalto precisam saber de uma loja ou de um balcão. */
interface Desk {
  id: string;
  name: string;
  clerk?: unknown;
}

interface Staff {
  clerk: Person | null;
  customers: Person[];
  /** Pessoas que ainda vão aparecer (uma por vez, para não pesar num quadro). */
  queue: Array<() => void>;
}

/** Raio para pôr gente dentro das lojas e para tirar (m). */
const STAFF_IN = 42;
const STAFF_OUT = 62;
/** Clientes por loja, conforme o perfil gráfico. */
const CUSTOMERS: Record<string, number> = { low: 1, medium: 2, high: 3, ultra: 3, cinematic: 3 };
const SAVE_KEY = "comercio";

/**
 * Função dos estabelecimentos: balcão das lojas (compras), banco (depósito,
 * saque e rendimento), garagem (guarda o carro entre uma sessão e outra),
 * oficina (pintura), assalto e as pessoas dentro (atendente e clientes).
 */
export class Commerce {
  readonly bank: BankAccount;
  outfit: number;
  /** Imóveis do jogador (esconderijos) e o armário deles. */
  readonly homes = new Set<string>();
  stash: Stash;
  private readonly garages = new Map<string, Vehicle>();
  private readonly closedUntil = new Map<string, number>();
  private readonly staff = new Map<string, Staff>();
  private people: PeopleSystem | null = null;
  private panel: { place: Desk; anchor: { x: number; z: number }; options: PanelOption[]; selected: number; title: string; subtitle: () => string; atm: boolean } | null = null;
  private time = 0;
  private staffTimer = 0;
  private garageTimer = 0;
  private prevHour: number;
  private robbing: { place: Desk; progress: number; warned: boolean } | null = null;
  private garageHint = "";
  private readonly rng = createRng(2024);
  private visits = 0;

  constructor(private readonly host: CommerceHost) {
    const saved = storage.load<SavedCommerce>(SAVE_KEY) ?? {};
    this.bank = { balance: typeof saved.bank === "number" ? Math.max(0, saved.bank) : 0 };
    this.outfit = typeof saved.outfit === "number" ? saved.outfit : 0;
    this.stash = loadStash(saved.stash);
    const homeIds = new Set(host.places.filter((p) => p.home).map((p) => p.id));
    for (const id of saved.homes ?? []) if (homeIds.has(id)) this.homes.add(id);
    for (const id of homeIds) host.setLocked(id, !this.homes.has(id));
    this.prevHour = host.hour();
    for (const p of host.places) this.register(p);
    for (const c of host.counters) this.registerCounter(c);
    // carros guardados na última vez
    for (const p of host.places) {
      const car = saved.garages?.[p.id];
      if (p.kind !== "garagem" || !p.carSpot || !car) continue;
      const [x, z] = toWorld(p, p.carSpot.u, p.carSpot.v);
      // de frente para a porta: é só entrar e sair dirigindo (carro ou moto guardada)
      const v = host.vehicles.spawnById(car.spec, car.color, new Vector3(x, FLOOR_Y, z), worldYaw(p, Math.PI));
      // volta com a gasolina e a lataria de quando foi guardado
      if (typeof car.fuel === "number") v.cond.fuel = Math.min(1, Math.max(0, car.fuel)) * v.cond.tank;
      if (typeof car.health === "number" && car.health > 0) {
        v.cond.health = Math.min(100, car.health);
        v.syncState();
      }
      this.garages.set(p.id, v);
    }
  }

  /** Carros guardados nas garagens. */
  get storedCars(): number {
    return this.garages.size;
  }

  /** Novo jogo: saldo zerado, roupa de antes e garagens vazias (os carros guardados somem). */
  resetProgress(): void {
    this.bank.balance = 0;
    if (this.outfit !== 0) {
      this.outfit = 0;
      this.host.setOutfit(0);
    }
    const vs = this.host.vehicles;
    for (const v of this.garages.values()) if (vs.vehicles.includes(v) && vs.driven !== v) this.host.removeVehicle(v);
    this.garages.clear();
    for (const id of this.homes) this.host.setLocked(id, true);
    this.homes.clear();
    this.stash = emptyStash();
    this.save();
  }

  /** Pessoas carregadas: atendentes e clientes passam a aparecer. */
  attachPeople(people: PeopleSystem): void {
    this.people = people;
  }

  get panelOpen(): boolean {
    return !!this.panel;
  }

  // ---------------------------------------------------------------- balcões

  private register(p: PlaceSpec): void {
    const h = this.host;
    const at = (s: Spot | { u: number; v: number }) => {
      const [x, z] = toWorld(p, s.u, s.v);
      return { x, y: FLOOR_Y, z };
    };
    if (p.home) {
      this.registerHome(p, at);
      return;
    }
    if (p.kind === "banco" && p.service) {
      h.interaction.register({
        id: `${p.id}-caixa`,
        position: at(p.service),
        radius: 1.8,
        getPrompt: () => this.closedPrompt(p) ?? `Falar com o caixa do ${p.name}`,
        interact: () => this.closedMessage(p) ?? this.openBank(p, at(p.service!)),
      });
      // caixas eletrônicos: o mesmo painel, sem atendente
      p.modules.forEach((m, i) => {
        if (m.type !== "atm") return;
        const pos = at({ u: m.u + Math.sin(m.yaw) * 0.7, v: m.v + Math.cos(m.yaw) * 0.7 });
        h.interaction.register({
          id: `${p.id}-atm-${i}`,
          position: pos,
          radius: 1.3,
          getPrompt: () => "Usar o caixa eletrônico",
          interact: () => this.openBank(p, pos, true),
        });
      });
      return;
    }
    if (p.kind === "oficina" && p.service) {
      h.interaction.register({
        id: `${p.id}-pintura`,
        position: at(p.service),
        radius: 2.2,
        getPrompt: () => {
          const closed = this.closedPrompt(p);
          if (closed) return closed;
          const car = this.carOnLift(p);
          if (!car) return "Oficina: deixe um carro no elevador para consertar ou pintar";
          // estragado: primeiro o conserto; inteiro: pintura
          const fix = repairPrice(car.cond);
          if (fix === null) return `O ${car.spec.name} queimou: não tem conserto`;
          return fix > 0 ? `Consertar o ${car.spec.name} (${brl(fix)})` : `Pintar o ${car.spec.name} (${brl(PAINT_PRICE)})`;
        },
        interact: () => this.closedMessage(p) ?? this.service(p),
      });
      return;
    }
    if (p.items.length && p.service) {
      h.interaction.register({
        id: `${p.id}-balcao`,
        position: at(p.service),
        radius: 1.8,
        getPrompt: () => this.closedPrompt(p) ?? `Comprar na ${p.label.toLowerCase()} (${p.name})`,
        interact: () => this.closedMessage(p) ?? this.openShop(p, at(p.service!)),
      });
    }
  }

  // ---------------------------------------------------------------- imóveis e esconderijos (v0.20.0)

  private registerHome(p: PlaceSpec, at: (s: Spot) => { x: number; y: number; z: number }): void {
    const h = this.host;
    const home = p.home!;
    const door = doorWorld(p, 0.9);
    h.interaction.register({
      id: `${p.id}-venda`,
      position: { x: door.x, y: FLOOR_Y, z: door.z },
      radius: 1.9,
      getPrompt: () => (this.homes.has(p.id) ? null : `Comprar ${p.name} (${brl(home.price)})`),
      interact: () => this.openHomeSale(p, door),
    });
    h.interaction.register({
      id: `${p.id}-cama`,
      position: at(home.bed),
      radius: 1.3,
      getPrompt: () => (this.homes.has(p.id) ? `Dormir (${SLEEP_HOURS} horas: vida cheia, jogo salvo)` : null),
      interact: () => this.sleepAt(p),
    });
    h.interaction.register({
      id: `${p.id}-armario`,
      position: at(home.stash),
      radius: 1.3,
      getPrompt: () => (this.homes.has(p.id) ? `Abrir o armário (munição ${this.stash.ammo}, colete ${this.stash.armor}/100)` : null),
      interact: () => this.openStash(p, at(home.stash)),
    });
  }

  private openHomeSale(p: PlaceSpec, anchor: { x: number; z: number }): string {
    if (this.homes.has(p.id)) return "";
    const pc = this.host.wallet;
    const price = p.home!.price;
    const options: PanelOption[] = [
      {
        label: `Comprar por ${brl(price)}`,
        detail: "Paga com o dinheiro na mão; o que faltar sai do banco",
        dim: () => this.homes.has(p.id) || pc.money + this.bank.balance < price,
        run: () => {
          if (this.homes.has(p.id)) return { ok: false, message: "Este imóvel já é seu" };
          const r = payHome(pc, this.bank, price, p.name);
          if (r.ok) this.ownHome(p);
          return r;
        },
      },
    ];
    this.openPanel({ id: p.id, name: p.name }, anchor, `${p.name} · à venda`, options, () =>
      this.homes.has(p.id)
        ? "Comprado! Entre: cama para dormir e salvar, armário para guardar munição e colete"
        : `Esconderijo: dormir e salvar, armário que a polícia não leva, e lá dentro ela perde o seu rastro bem mais rápido · Na mão: ${brl(pc.money)} · No banco: ${brl(this.bank.balance)}`,
    );
    return "";
  }

  private ownHome(p: PlaceSpec): void {
    this.homes.add(p.id);
    this.host.setLocked(p.id, false);
    this.save();
  }

  private sleepAt(p: PlaceSpec): string {
    if (!this.homes.has(p.id)) return "";
    const blocked = sleepBlocked(this.host.wanted.level);
    if (blocked) return blocked;
    this.host.sleep(SLEEP_HOURS);
    this.save();
    return `Você dormiu ${SLEEP_HOURS} horas. Vida cheia e jogo salvo.`;
  }

  /** Esconderijo da história (v0.27.0, o sítio): dormir e salvar, como na casa comprada. */
  sleepHideout(): string {
    const blocked = sleepBlocked(this.host.wanted.level);
    if (blocked) return blocked;
    this.host.sleep(SLEEP_HOURS);
    this.save();
    return `Você dormiu ${SLEEP_HOURS} horas na rede. Vida cheia e jogo salvo.`;
  }

  /** O baú do esconderijo da história: o mesmo armário das casas compradas (o que fica lá a polícia não leva). */
  openHideoutStash(anchor: { x: number; z: number }): string {
    return this.stashPanel({ id: "esconderijo-sitio", name: "Esconderijo do sítio" }, anchor, "Baú");
  }

  private openStash(p: PlaceSpec, anchor: { x: number; z: number }): string {
    if (!this.homes.has(p.id)) return "";
    return this.stashPanel({ id: p.id, name: p.name }, anchor, "Armário");
  }

  private stashPanel(p: { id: string; name: string }, anchor: { x: number; z: number }, what: string): string {
    const pc = this.host.wallet;
    const st = this.stash;
    const keep = (r: Result) => {
      if (r.ok) this.save();
      return r;
    };
    const options: PanelOption[] = [
      { label: "Guardar a munição de reserva", detail: "", dim: () => pc.reserve <= 0, run: () => keep(stashAmmo(pc, st)) },
      { label: "Pegar a munição guardada", detail: "", dim: () => st.ammo <= 0, run: () => keep(takeAmmo(pc, st)) },
      { label: "Guardar o colete", detail: "", dim: () => pc.armor < 1 || st.armor >= 100, run: () => keep(stashArmor(pc, st)) },
      { label: "Vestir o colete guardado", detail: "", dim: () => st.armor <= 0 || pc.armor >= 100, run: () => keep(wearArmor(pc, st)) },
    ];
    this.openPanel(p, anchor, `${what} · ${p.name}`, options, () => `No ${what.toLowerCase()}: ${st.ammo} balas, colete ${st.armor}/100 · Com você: ${pc.reserve} balas, colete ${Math.round(pc.armor)}/100 · o que fica aqui a polícia não leva`);
    return "";
  }

  /** O jogador está dentro de um esconderijo dele (a polícia perde o rastro mais rápido). */
  inOwnHome(): boolean {
    const p = this.host.currentPlace();
    return !!p && this.homes.has(p.id) && this.host.onFoot();
  }

  /** Balcão da calçada: compra (loja ou ambulante), saque e depósito (lotérica) ou caixa eletrônico. */
  private registerCounter(c: Counter): void {
    const pos = { x: c.x, y: c.y, z: c.z };
    if (c.kind === "atm") {
      this.host.interaction.register({ id: c.id, position: pos, radius: c.radius, getPrompt: () => "Usar o caixa eletrônico 24h", interact: () => this.openBank(c, pos, true) });
      return;
    }
    if (c.bank) {
      this.host.interaction.register({
        id: c.id,
        position: pos,
        radius: c.radius,
        getPrompt: () => this.closedPrompt(c) ?? `Sacar e depositar na ${c.name}`,
        interact: () => this.closedMessage(c) ?? this.openBank(c, pos),
      });
      return;
    }
    const art = /^(lanchonete|farmácia|lotérica|loja|barraca)/.test(c.label) ? "na" : "no";
    this.host.interaction.register({
      id: c.id,
      position: pos,
      radius: c.radius,
      getPrompt: () => this.closedPrompt(c) ?? `Comprar ${art} ${c.label} (${c.name})`,
      interact: () => this.closedMessage(c) ?? this.openShop(c, pos),
    });
  }

  /** Fechado (assaltado há pouco) ou sem atendente vivo. */
  private closedPrompt(p: Desk): string | null {
    if ((this.closedUntil.get(p.id) ?? 0) > this.time) return `${p.name}: fechado depois do assalto`;
    if (!this.clerkOk(p)) return `${p.name}: ninguém no balcão`;
    return null;
  }

  private closedMessage(p: Desk): string | null {
    if ((this.closedUntil.get(p.id) ?? 0) > this.time) return "Fechado depois do assalto. Volte daqui a alguns minutos.";
    if (!this.clerkOk(p)) return "Não tem ninguém para atender.";
    return null;
  }

  /** Atendente vivo (ou as pessoas ainda não carregaram: aí o balcão funciona sozinho). */
  private clerkOk(p: Desk): boolean {
    if (!p.clerk || !this.people) return true;
    const s = this.staff.get(p.id);
    if (!s || s.queue.length) return true;
    return !!s.clerk && s.clerk.alive;
  }

  private wallet(): Wallet {
    const w = this.host.wallet;
    return { money: w.money, health: w.health, armor: w.armor, reserve: w.reserve, outfit: this.outfit };
  }

  private applyWallet(w: Wallet): void {
    const pc = this.host.wallet;
    pc.money = w.money;
    pc.health = w.health;
    pc.armor = w.armor;
    pc.reserve = w.reserve;
    if (w.outfit !== this.outfit) {
      this.outfit = w.outfit;
      this.host.setOutfit(w.outfit);
      this.save();
    }
  }

  private openShop(p: Desk & { items: readonly ShopItem[] }, anchor: { x: number; z: number }): string {
    const options: PanelOption[] = p.items.map((item) => ({
      label: item.name,
      detail: `${brl(item.price)} · ${effectText(item)}`,
      dim: () => this.host.wallet.money < item.price || !!uselessReason(this.wallet(), item),
      run: () => {
        const w = this.wallet();
        const r = buy(w, item);
        if (r.ok) this.applyWallet(w);
        return r;
      },
    }));
    const hasHealth = p.items.some((i) => i.health);
    const hasAmmo = p.items.some((i) => i.ammo || i.armor);
    this.openPanel(p, anchor, p.name, options, () => {
      const w = this.host.wallet;
      const parts = [`Na mão: ${brl(w.money)}`];
      if (hasHealth) parts.push(`Vida ${Math.round(w.health)}/100`);
      if (hasAmmo) parts.push(`Colete ${Math.round(w.armor)}/100 · Munição ${w.reserve}`);
      return parts.join(" · ");
    });
    return "";
  }

  private openBank(p: Desk, anchor: { x: number; z: number }, atm = false): string {
    const pc = this.host.wallet;
    const acc = this.bank;
    const move = (r: Result) => {
      if (r.ok) this.save();
      return r;
    };
    const options: PanelOption[] = [
      { label: "Depositar R$ 100", detail: "", dim: () => pc.money <= 0, run: () => move(deposit(pc, acc, 100)) },
      { label: "Depositar R$ 1.000", detail: "", dim: () => pc.money <= 0, run: () => move(deposit(pc, acc, 1000)) },
      { label: "Depositar tudo", detail: "", dim: () => pc.money <= 0, run: () => move(deposit(pc, acc, pc.money)) },
      { label: "Sacar R$ 100", detail: "", dim: () => acc.balance <= 0, run: () => move(withdraw(pc, acc, 100)) },
      { label: "Sacar R$ 1.000", detail: "", dim: () => acc.balance <= 0, run: () => move(withdraw(pc, acc, 1000)) },
      { label: "Sacar tudo", detail: "", dim: () => acc.balance <= 0, run: () => move(withdraw(pc, acc, acc.balance)) },
    ];
    const pct = `${(BANK_RATE * 100).toLocaleString("pt-BR")}%`;
    this.openPanel(p, anchor, atm ? (p.name.startsWith("Caixa 24h") ? p.name : `${p.name} · caixa eletrônico`) : p.name, options, () => `Na conta: ${brl(acc.balance)} · Na mão: ${brl(pc.money)} · rende ${pct} por dia de jogo`, atm);
    return "";
  }

  private openPanel(place: Desk, anchor: { x: number; z: number }, title: string, options: PanelOption[], subtitle: () => string, atm = false): void {
    options.push({ label: "Sair", detail: "", dim: () => false, run: () => null });
    this.panel = { place, anchor, options, selected: 0, title, subtitle, atm };
    this.emitPanel();
  }

  private emitPanel(): void {
    const pn = this.panel;
    if (!pn) {
      this.host.bus.emit("ui:panel", { open: false });
      return;
    }
    this.host.bus.emit("ui:panel", {
      open: true,
      title: pn.title,
      subtitle: pn.subtitle(),
      options: pn.options.map((o) => ({ label: o.label, detail: o.detail, dim: o.dim() })),
      selected: pn.selected,
    });
  }

  closePanel(): void {
    if (!this.panel) return;
    this.panel = null;
    this.emitPanel();
  }

  /** Escolhe a opção `i` do painel aberto (toque, clique, número ou controle). */
  choose(i: number): void {
    const pn = this.panel;
    if (!pn) return;
    const o = pn.options[i];
    if (!o) return;
    pn.selected = i;
    const r = o.run();
    if (!r) {
      this.closePanel();
      return;
    }
    this.host.bus.emit("ui:toast", { message: r.message });
    this.emitPanel();
  }

  /** Comandos do painel: números escolhem; o controle anda com o direcional e confirma com X; E/Usar fecha. */
  panelInput(menu: { digits: number[]; nav: number }, interact: boolean, gamepad: boolean): void {
    const pn = this.panel;
    if (!pn) return;
    for (const d of menu.digits) if (d - 1 < pn.options.length) return this.choose(d - 1);
    if (menu.nav) {
      const n = pn.options.length;
      pn.selected = (((pn.selected + menu.nav) % n) + n) % n;
      this.emitPanel();
    }
    if (interact) {
      if (gamepad) this.choose(pn.selected);
      else this.closePanel();
    }
  }

  // ---------------------------------------------------------------- oficina e garagem

  /** Carro (de quem não é do trânsito) parado na vaga da oficina ou da garagem. */
  private carIn(p: PlaceSpec, margin: number): Vehicle | null {
    const spot = p.carSpot;
    if (!spot) return null;
    for (const v of this.host.vehicles.vehicles) {
      if (v.ai || v.driven || Math.abs(v.speed) > 0.6) continue;
      const [u, vv] = toLocal(p, v.position.x, v.position.z);
      if (insideSpot(u, vv, spot, margin)) return v;
    }
    return null;
  }

  private carOnLift(p: PlaceSpec): Vehicle | null {
    return this.carIn(p, 0.9);
  }

  /** Balcão da oficina: conserta o carro estragado ou, inteiro, pinta. */
  private service(p: PlaceSpec): string {
    const car = this.carOnLift(p);
    if (!car) return "Traga um carro até o elevador da oficina e saia dele.";
    const fix = repairPrice(car.cond);
    if (fix === null) return `O ${car.spec.name} queimou: não tem conserto`;
    if (fix === 0) return this.paint(p);
    const pc = this.host.wallet;
    if (pc.money < fix) return `Dinheiro insuficiente: faltam ${brl(fix - pc.money)}`;
    pc.money -= fix;
    repair(car.cond);
    car.syncState();
    this.garageTimer = 0;
    return `${car.spec.name} consertado (lataria e motor): −${brl(fix)}`;
  }

  private paint(p: PlaceSpec): string {
    const car = this.carOnLift(p);
    if (!car) return "Traga um carro até o elevador da oficina e saia dele.";
    const pc = this.host.wallet;
    if (pc.money < PAINT_PRICE) return `Dinheiro insuficiente: faltam ${brl(PAINT_PRICE - pc.money)}`;
    pc.money -= PAINT_PRICE;
    car.setColor(newPaint(car.color, CAR_COLORS, () => this.rng.next()));
    // carro guardado que foi pintado: a garagem lembra a cor nova
    this.garageTimer = 0;
    return `${car.spec.name} pintado de cor nova: −${brl(PAINT_PRICE)}`;
  }

  /** Garagens: o carro parado dentro fica guardado (e volta na próxima vez que o jogo abrir). */
  private updateGarages(): void {
    const feet = this.host.playerFeet();
    let changed = false;
    for (const p of this.host.places) {
      if (p.kind !== "garagem") continue;
      const inside = this.carIn(p, 0.7);
      const stored = this.garages.get(p.id) ?? null;
      if (inside && inside !== stored) {
        this.garages.set(p.id, inside);
        changed = true;
        const d = Math.hypot(feet.x - inside.position.x, feet.z - inside.position.z);
        if (d < 20) this.host.bus.emit("ui:toast", { message: `${inside.spec.name} guardado na garagem: ele continua aqui na próxima vez que você jogar` });
      } else if (!inside && stored && !this.storedStillThere(p, stored)) {
        this.garages.delete(p.id);
        changed = true;
      } else if (stored && this.savedColor.get(p.id) !== savedSig(stored)) {
        changed = true;
      }
    }
    if (changed) this.save();
  }

  /** O carro guardado ainda está na vaga (mesmo andando devagar dentro dela)? */
  private storedStillThere(p: PlaceSpec, v: Vehicle): boolean {
    if (!this.host.vehicles.vehicles.includes(v)) return false;
    const [u, vv] = toLocal(p, v.position.x, v.position.z);
    return !!p.carSpot && insideSpot(u, vv, p.carSpot, 0.7);
  }

  /** O que foi gravado de cada carro guardado (cor e lataria): pintou ou consertou, grava de novo. */
  private readonly savedColor = new Map<string, string>();

  private save(): void {
    const garages: Record<string, StoredCar | null> = {};
    this.savedColor.clear();
    for (const [id, v] of this.garages) {
      garages[id] = { spec: v.spec.id, color: v.color, fuel: Math.round((v.cond.fuel / v.cond.tank) * 1000) / 1000, health: Math.round(v.cond.health) };
      this.savedColor.set(id, savedSig(v));
    }
    storage.save(SAVE_KEY, { bank: this.bank.balance, outfit: this.outfit, garages, homes: [...this.homes], stash: { ...this.stash } } satisfies SavedCommerce);
  }

  // ---------------------------------------------------------------- assalto

  private updateRobbery(dt: number): void {
    const h = this.host;
    const pc = h.wallet;
    let target: { place: Desk; clerk: Person } | null = null;
    if (h.onFoot() && pc.armed && pc.aiming && this.people) {
      const cam = h.camera();
      for (const [id, s] of this.staff) {
        const c = s.clerk;
        if (!c || !c.alive || (this.closedUntil.get(id) ?? 0) > this.time) continue;
        const to = c.feet.add(new Vector3(0, 1.1, 0)).subtract(cam.pos);
        const d = to.length();
        if (d > 11) continue;
        const cos = Vector3.Dot(to.scale(1 / d), cam.dir);
        if (cos > Math.cos(0.17)) {
          target = { place: this.deskById(id)!, clerk: c };
          break;
        }
      }
    }
    const r = this.robbing;
    if (target && (!r || r.place.id !== target.place.id)) this.robbing = { place: target.place, progress: 0, warned: false };
    const cur = this.robbing;
    if (!cur) return;
    cur.progress = robberyStep(cur.progress, !!target && target.place.id === cur.place.id, dt);
    const staff = this.staff.get(cur.place.id);
    if (target && staff) {
      // o atendente se abaixa de medo; os clientes também
      target.clerk.cower = Math.max(target.clerk.cower, 4);
      for (const c of staff.customers) if (c.alive) c.cower = Math.max(c.cower, 6);
      if (this.panel?.place.id === cur.place.id) this.closePanel();
      if (!cur.warned) {
        cur.warned = true;
        h.bus.emit("ui:toast", { message: this.counterById(cur.place.id)?.kind === "ambulante" ? "Assalto! Mantenha a mira no ambulante" : "Assalto! Mantenha a mira no atendente" });
      }
    }
    if (cur.progress >= ROBBERY_TIME) {
      this.robbing = null;
      this.finishRobbery(cur.place);
    } else if (cur.progress <= 0 && !target) {
      this.robbing = null;
    }
  }

  /** O caixa entregou: o dinheiro cai no balcão (ou é dividido com os amigos do online), a polícia é chamada e a loja fecha. */
  private finishRobbery(desk: Desk): { kind: string; loot: number; shared: boolean } {
    const h = this.host;
    const id = desk.id;
    const place = this.placeById(id);
    const counter = this.counterById(id);
    const kind = place?.kind ?? counter?.kind ?? "";
    const loot = robberyLoot(kind, () => this.rng.next());
    // com amigos do online por perto, o servidor divide: cada um põe a parte na carteira
    const shared = h.shareLoot?.(loot, kind, desk.name) ?? false;
    if (!shared) {
      // o dinheiro do caixa cai no balcão, do lado do cliente
      let at: Vector3;
      if (place) {
        const spot = place.service ?? place.clerk;
        const [x, z] = spot ? toWorld(place, spot.u, spot.v) : toWorld(place, 0, 0);
        at = new Vector3(x, FLOOR_Y, z);
      } else at = new Vector3(counter!.x, counter!.y, counter!.z);
      const half = Math.round(loot / 2);
      h.dropMoney(at, half);
      h.dropMoney(at.clone(), loot - half);
    }
    h.wanted.crime(kind === "banco" ? "assalto_banco" : "assalto", true);
    this.closedUntil.set(id, this.time + ROBBERY_CLOSED);
    const staff = this.staff.get(id);
    if (staff?.clerk) staff.clerk.cower = 30;
    const who = kind === "ambulante" ? "O ambulante" : "O atendente";
    h.bus.emit("ui:toast", { message: shared ? `${who} entregou ${brl(loot)}! Dividindo com a turma. A polícia foi chamada` : `${who} entregou ${brl(loot)}! A polícia foi chamada` });
    h.bus.emit("commerce:robbed", { id, name: desk.name, kind, loot });
    return { kind, loot, shared };
  }

  /**
   * Testes: termina na hora o assalto de uma loja ou balcão (`id`, ou o
   * aberto mais perto do jogador), como se a mira tivesse ficado o tempo todo.
   */
  debugRob(id?: string): { id: string; name: string; kind: string; loot: number; shared: boolean } | null {
    let desk: Desk | undefined = id ? this.deskById(id) : undefined;
    if (!id) {
      // a loja ou o balcão aberto mais perto, com atendente; sem atendente aberto por perto
      // (o único foi assaltado e fechou, ou não há gente carregada): o aberto mais perto
      const feet = this.host.playerFeet();
      const nearest = (pool: Desk[]): Desk | undefined => {
        let best: Desk | undefined;
        let bd = Number.POSITIVE_INFINITY;
        for (const d of pool) {
          if ((this.closedUntil.get(d.id) ?? 0) > this.time) continue;
          const c = this.counterById(d.id);
          const p = this.placeById(d.id);
          const [x, z] = c ? [c.x, c.z] : p ? toWorld(p, 0, 0) : [Number.NaN, Number.NaN];
          const dist = Math.hypot(x - feet.x, z - feet.z);
          if (dist < bd) {
            bd = dist;
            best = d;
          }
        }
        return best;
      };
      const staffed = [...this.staff.keys()].map((k) => this.deskById(k)).filter((d): d is Desk => !!d);
      // só onde há atendente (caixa eletrônico, hospital e garagem não têm quem entregue o dinheiro)
      desk = nearest(staffed) ?? nearest([...this.host.places, ...this.host.counters].filter((d) => !!d.clerk));
    }
    if (!desk || (this.closedUntil.get(desk.id) ?? 0) > this.time) return null;
    this.robbing = null;
    return { id: desk.id, name: desk.name, ...this.finishRobbery(desk) };
  }

  private placeById(id: string): PlaceSpec | undefined {
    return this.host.places.find((p) => p.id === id);
  }

  private counterById(id: string): Counter | undefined {
    return this.host.counters.find((c) => c.id === id);
  }

  private deskById(id: string): Desk | undefined {
    return this.placeById(id) ?? this.counterById(id);
  }

  // ---------------------------------------------------------------- gente dentro

  private updateStaff(): void {
    const people = this.people;
    if (!people) return;
    const feet = this.host.playerFeet();
    for (const p of this.host.places) {
      if (!p.clerk && !p.browse.length && !p.seats.length) continue;
      const [cx, cz] = toWorld(p, p.width / 2, p.room.v1 / 2);
      const d = Math.hypot(feet.x - cx, feet.z - cz);
      const s = this.staff.get(p.id);
      if (!s && d < STAFF_IN) this.staff.set(p.id, { clerk: null, customers: [], queue: this.planStaff(p, people) });
      else if (s && d > STAFF_OUT) {
        if (s.clerk) people.despawn(s.clerk);
        for (const c of s.customers) people.despawn(c);
        this.staff.delete(p.id);
      }
    }
    // balcões da calçada: o atendente (ou o ambulante) e quem está encostado no balcão
    for (const c of this.host.counters) {
      if (!c.clerk) continue;
      const d = Math.hypot(feet.x - c.clerk.x, feet.z - c.clerk.z);
      const s = this.staff.get(c.id);
      if (!s && d < STAFF_IN) this.staff.set(c.id, { clerk: null, customers: [], queue: this.planCounterStaff(c, people) });
      else if (s && d > STAFF_OUT) {
        if (s.clerk) people.despawn(s.clerk);
        for (const q of s.customers) people.despawn(q);
        this.staff.delete(c.id);
      }
    }
    // no máximo uma pessoa nova por vez
    for (const s of this.staff.values()) {
      const next = s.queue.shift();
      if (next) {
        next();
        break;
      }
    }
  }

  /** Quem vai aparecer na loja: o atendente e alguns clientes (de pé ou sentados). */
  private planStaff(p: PlaceSpec, people: PeopleSystem): Array<() => void> {
    const out: Array<() => void> = [];
    const rng = createRng(p.seed + 7 * ++this.visits);
    const put = (spot: Spot, seatH: number | null, talk: boolean) => {
      const [x, z] = toWorld(p, spot.u, spot.v);
      const yaw = worldYaw(p, spot.yaw);
      const person = people.spawn(p.clerk === spot ? "atendente" : "cliente", new Vector3(x, FLOOR_Y, z), yaw);
      person.startInside(yaw, seatH, talk, () => rng.next());
      return person;
    };
    const s = () => this.staff.get(p.id);
    if (p.clerk) out.push(() => {
      const st = s();
      if (st) st.clerk = put(p.clerk!, null, false);
    });
    if (p.kind === "garagem" || p.kind === "oficina") return out;
    const want = Math.min(CUSTOMERS[this.host.profileLevel] ?? 2, p.browse.length + p.seats.length);
    const pool = [...p.browse.map((b) => ({ spot: b, seat: false })), ...p.seats.map((b) => ({ spot: b, seat: true }))];
    for (let i = 0; i < want && pool.length; i++) {
      const pick = pool.splice(rng.int(0, pool.length - 1), 1)[0]!;
      const seatH = pick.seat ? seatHeight(p, pick.spot) : null;
      const talk = rng.chance(0.4);
      out.push(() => {
        const st = s();
        if (st) st.customers.push(put(pick.spot, seatH, talk));
      });
    }
    return out;
  }

  /** Quem aparece num balcão da calçada: o atendente parado atrás do balcão e os clientes de pé. */
  private planCounterStaff(c: Counter, people: PeopleSystem): Array<() => void> {
    const rng = createRng(hashId(c.id) + 7 * ++this.visits);
    const put = (spot: { x: number; y: number; z: number; yaw: number }, role: "atendente" | "cliente", talk: boolean) => {
      const person = people.spawn(role, new Vector3(spot.x, spot.y, spot.z), spot.yaw);
      person.startInside(spot.yaw, null, talk, () => rng.next());
      return person;
    };
    const s = () => this.staff.get(c.id);
    const out: Array<() => void> = [];
    out.push(() => {
      const st = s();
      if (st) st.clerk = put(c.clerk!, "atendente", false);
    });
    for (const q of c.customers) {
      const talk = rng.chance(0.6);
      out.push(() => {
        const st = s();
        if (st) st.customers.push(put(q, "cliente", talk));
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- quadro

  update(dt: number): void {
    const h = this.host;
    this.time += dt;
    // painel aberto: fecha ao se afastar do balcão (ou ao entrar num carro, cair...)
    const pn = this.panel;
    if (pn) {
      const f = h.playerFeet();
      if (!h.onFoot() || Math.hypot(f.x - pn.anchor.x, f.z - pn.anchor.z) > 2.6 || (!pn.atm && this.closedPrompt(pn.place))) this.closePanel();
      else if (Math.floor(this.time * 4) !== Math.floor((this.time - dt) * 4)) this.emitPanel();
    }
    this.updateRobbery(dt);
    this.staffTimer -= dt;
    if (this.staffTimer <= 0) {
      this.staffTimer = 0.3;
      this.updateStaff();
    }
    this.garageTimer -= dt;
    if (this.garageTimer <= 0) {
      this.garageTimer = 0.5;
      this.updateGarages();
      this.updateGarageHint();
    }
    // rendimento do banco a cada dia de jogo
    const hour = h.hour();
    if (dayTurned(this.prevHour, hour)) {
      const gained = accrue(this.bank, 1);
      if (gained > 0) {
        this.save();
        h.bus.emit("ui:toast", { message: `Sua conta no banco rendeu ${brl(gained)}` });
      }
    }
    this.prevHour = hour;
  }

  /** Entrou a pé numa garagem vazia: explica como guardar o carro (uma vez por visita). */
  private updateGarageHint(): void {
    const p = this.host.currentPlace();
    const id = p && p.kind === "garagem" && this.host.onFoot() && !this.garages.has(p.id) ? p.id : "";
    if (id && id !== this.garageHint) this.host.bus.emit("ui:toast", { message: "Sua garagem: entre dirigindo e saia do carro para guardá-lo aqui" });
    this.garageHint = id;
  }

  /** Ícones do minimapa (porta de cada estabelecimento). */
  markers(): Array<{ x: number; z: number; kind: string }> {
    const kind = (p: PlaceSpec): string => (p.home ? (this.homes.has(p.id) ? "esconderijo" : "imovel") : p.kind);
    return [...this.host.places.map((p) => ({ ...doorWorld(p, 0.5), kind: kind(p) })), ...this.host.counters.map((c) => ({ x: c.x, z: c.z, kind: c.kind as string }))];
  }

  /** Atendente da loja (testes): posição e estado. */
  clerkOf(id: string): { x: number; y: number; z: number; alive: boolean; cower: number; anim: string | null; weight: number } | null {
    const c = this.staff.get(id)?.clerk;
    return c ? { x: c.feet.x, y: c.feet.y, z: c.feet.z, alive: c.alive, cower: c.cower, anim: c.anim.current, weight: c.anim.baseWeight } : null;
  }

  /** Estado para testes e diagnóstico. */
  /** Id do carro guardado numa garagem (testes). */
  garageCarId(placeId: string): string | null {
    return this.garages.get(placeId)?.id ?? null;
  }

  debug(): { bank: number; outfit: number; garages: Record<string, string>; closed: string[]; staff: Record<string, { clerk: boolean; customers: number; pending: number }>; panel: string | null; robbing: number } {
    const garages: Record<string, string> = {};
    for (const [id, v] of this.garages) garages[id] = `${v.spec.id} ${v.color.map((c) => c.toFixed(2)).join(",")}`;
    const staff: Record<string, { clerk: boolean; customers: number; pending: number }> = {};
    for (const [id, s] of this.staff) staff[id] = { clerk: !!s.clerk?.alive, customers: s.customers.length, pending: s.queue.length };
    return {
      bank: this.bank.balance,
      outfit: this.outfit,
      garages,
      closed: [...this.closedUntil].filter(([, t]) => t > this.time).map(([id]) => id),
      staff,
      panel: this.panel?.title ?? null,
      robbing: this.robbing?.progress ?? 0,
    };
  }
}

/** Número a partir do id (semente das pessoas de cada balcão). */
function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** O que o item faz, em poucas palavras. */
function effectText(item: ShopItem): string {
  const parts: string[] = [];
  if (item.health) parts.push(`+${item.health} de vida`);
  if (item.armor) parts.push(`+${item.armor} de colete`);
  if (item.ammo) parts.push(`+${item.ammo} balas`);
  if (item.outfit !== undefined) parts.push("vestir");
  return parts.join(", ");
}

/** Altura do assento no lugar `spot` (cadeira, banqueta ou banco de espera). */
function seatHeight(p: PlaceSpec, spot: Spot): number {
  let best: { h: number; d: number } | null = null;
  for (const m of p.modules) {
    if (m.type !== "chair" && m.type !== "stool" && m.type !== "bench") continue;
    const d = Math.hypot(m.u - spot.u, m.v - spot.v);
    const h = m.type === "chair" ? 0.47 : m.type === "stool" ? m.h : 0.46;
    if (d < 1.2 && (!best || d < best.d)) best = { h, d };
  }
  return best?.h ?? 0.46;
}

/** Cor e lataria de um carro guardado (para saber se mudou desde a última gravação). */
function savedSig(v: Vehicle): string {
  return `${v.color.join(",")}|${Math.round(v.cond.health)}`;
}
