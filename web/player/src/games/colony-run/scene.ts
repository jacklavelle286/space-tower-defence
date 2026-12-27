// Colony Run's drawing (PG2): Phaser draws a level being played (world.ts) with PG1's art and nothing else; the
// rules are the world's. Two scenes: the Moon's three layers behind (they repeat across and move slower than the
// level, the far ones slowest), and the level in front: its tiles, beacons, gates, crystals, the airlock, the aliens and
// the astronaut. The level steps at 120 a second whatever the frame rate. With reduced motion asked for, the layers
// stay still and the props do not shimmer, glow or bob; the astronaut and aliens still walk, as that is the game.
//
// PG2A: a closed gate's force field goes on up to the sky above its picture; a spin turns the astronaut round and
// shows its reach as a ring; a zoom down leaves speed lines and a dust ring where it lands; tougher aliens are a little
// bigger, with a pip above for each hit they have left, and flash when hit. Under reduced motion the ring and pips
// stay, without the turning, lines or bursts.
//
// PG2B: the level pieces. Low gravity's haze over its cells; crumbly floor and cracked rocks as tiles that vanish in a
// puff of rubble when broken; bounce pads that squash and spring; moving and falling walkways (a falling one shakes
// before it drops); oxygen bubbles that bob and pop. A crystal the remote (or the mouse) points at, near enough to
// pull in, gets a ring; B (or a click) pulls it in along a beam. Under reduced motion the haze, bubbles and walkways
// do not shimmer, bob or shake, and nothing pops.
//
// PG4: two astronauts, each with its number in its player's colour above it; the camera frames both (camera.ts),
// zooming out as they spread. Each closed gate wears the colour and number of whoever's turn it is. Player 2 points at
// crystals with its own remote (`pointOf`), and the beam comes from whoever pulled the crystal in.
//
// PG4A: the supply pods (lit, then dark once emptied, with a burst), the capsules bobbing where they rest, the shots
// (a comet turned the way it flies, a thrown alien turning over), a burst in the shot's colour where one ends, the ice
// over a frozen alien and the bubble round a caught one, the tractor beam's cone up to the alien it holds, and a ring
// on the alien a player with the tractor beam points at. The suit is tinted in the power-up's colour. Under reduced
// motion nothing bobs, turns or bursts.
import { AUTO, Game, type GameObjects, Scale, Scene } from "phaser";
import { assetUrl } from "@scd/shared/assets";
import { type ArtAsset, frameKey, frameUrl } from "@scd/shared/map";
import { ALIEN_AWAY_MS, ALIEN_H, ALIEN_W, frozen, isHere, SPIN_REACH } from "./aliens";
import { ALIEN_WALKS, astronautArt, type AstronautArt, type AstronautId, BOSS_ART, bossLook, CAPSULES, levelArt, MOON, PIECES, type Place, POWER_ART, PROPS, WORLD_ART, type WorldArt } from "./art";
import { BEATEN_MS, gone as bossGone, hurt as bossHurt, SHIELD } from "./boss";
import { framing, VIEW_ROWS } from "./camera";
import { TILE } from "./feel";
import { type Hero, HERO_W, type Moves, POUND_HANG_MS, pounding, SPIN_MS, spinning } from "./hero";
import { GATE_HEIGHT, key as cellKey } from "./level";
import { bubbleHere, geyserPhase, shaking } from "./pieces";
import { POWER_COLOURS, type PowerKind } from "./powers";
import { tileFor, walkwayTiles } from "./tiles";
import { type PlayerIndex, SHOCK_REACH, STEP, type World, type WorldEvent } from "./world";

export { VIEW_ROWS } from "./camera";
/** Each player's colour (PG4): player 1 amber, player 2 pink; told apart from the gates' light blue. */
export const PLAYER_COLOURS = [0xffc23d, 0xff6fcf] as const;
/** How fast the hills and the near layer move, against the level. */
const HILLS = 0.25;
const NEAR = 0.55;
/** The gates' force field above their picture, and the spin's ring (the gate art's light blue). */
const FIELD = 0x7fe4ff;
/** A tougher alien is drawn this much bigger for each hit past the first. */
const TOUGH_GROWTH = 0.15;
/** How long a burst (a double jump's puff, a zoom down's dust) shows, ms. */
const BURST_MS = 300;
/** PG4B: a comet dash's streaks stay this long after it ends (ms), so they show. */
const DASH_TRAIL_MS = 200;
/** PG3: the boss drawn this big (px; its box is its MOVES size), its bubble, and the shield crystal's colour. */
const BOSS_SIZE = 3.4 * TILE;
const BUBBLE_SIZE = 3.6 * TILE;
const BUBBLE_ALPHA = 0.6;
const SHIELD_TINT = 0xff8ad8;
/** PG4C: the star shield's suit cycles through these colours, one each this long (ms); the buddy's zap shows this long. */
const STAR_COLOURS = [0xfff07a, 0xff9ee8, 0x8fe3ff, 0x8fef6f] as const;
const STAR_STEP_MS = 120;
const ZAP_MS = 200;
/** A bounce pad shows squashed, then sprung, this long after a bounce (ms). */
const PAD_SQUASH_MS = 90;
const PAD_SPRING_MS = 380;
/** A pop or puff of rubble plays at this many ms a frame. */
const POP_MS = 70;
/** The pointer counts as on a crystal within this many tiles of its middle. */
const POINT_REACH = 0.9;

/** A colour this share of the way to white (PG4A: a suit's tint, so the suit is the power-up's colour and its outline
 *  and face still read). */
function towardWhite(colour: number, share: number): number {
  const mix = (c: number) => Math.round(c + (255 - c) * share);
  return (mix((colour >> 16) & 0xff) << 16) | (mix((colour >> 8) & 0xff) << 8) | mix(colour & 0xff);
}

/** What the stage offers the journeys' hook: where a place in the level (tiles) is on the page. */
export interface StageView {
  toScreen(x: number, y: number): { x: number; y: number };
}

export interface StageDeps {
  readonly world: World;
  /** Each player's astronaut (player 2's used once it joins). */
  readonly astronauts: readonly [AstronautId, AstronautId];
  /** A player's moves now. */
  readonly moves: (player: PlayerIndex) => Moves;
  /** Where player 2's remote points on the page, or null (player 1's is the page's pointer). */
  readonly pointOf?: (player: PlayerIndex) => { x: number; y: number } | null;
  /** False while paused: nothing steps (a question stops the world by itself). */
  readonly running: () => boolean;
  readonly onEvents: (events: readonly WorldEvent[]) => void;
  readonly reducedMotion: boolean;
  /** PG6, PG7: the world's place, for its pictures (the Moon, if not given). */
  readonly place?: Place;
  /** Every picture is loaded and the level drawn. */
  readonly onReady?: () => void;
  /** Given the stage's view once it is drawn (the journeys' hook uses it). */
  readonly expose?: (view: StageView) => void;
}

function loadAll(scene: Scene, assets: readonly ArtAsset[]): void {
  for (const asset of assets) {
    for (let n = 1; n <= asset.frames; n += 1) {
      const key = frameKey(asset, n);
      if (!scene.textures.exists(key)) scene.load.image(key, assetUrl(frameUrl(asset, n)));
    }
  }
}

/** Frame `n` of an animation, round and round every `ms` per frame; frame 1 when still. */
const looped = (asset: ArtAsset, clock: number, ms: number, still = false) => frameKey(asset, still ? 1 : (Math.floor(clock / ms) % asset.frames) + 1);

/** Clank's plates are seen falling this long (ms). */
const PLATES_MS = 800;



/** The Moon's three layers behind the level (its own camera, never zoomed). The hills and the near layer are each a
 *  row of copies of their picture side by side, moved along and round as the level scrolls (a tiled sprite would wrap
 *  the picture's bottom edge onto its top, a faint line). */
class BackdropScene extends Scene {
  #sky: GameObjects.Image | null = null;
  readonly #rows: { asset: ArtAsset; factor: number; lift: number; copies: GameObjects.Image[] }[] = [];

  constructor(
    private readonly deps: StageDeps,
    private readonly scrollOf: () => number,
    private readonly groundOf: () => number | null,
  ) {
    super({ key: "backdrop", active: false });
  }

  create(): void {
    const art = WORLD_ART[this.deps.place ?? "moon"];
    this.#sky = this.add.image(0, 0, art.sky.id).setOrigin(0, 0);
    this.#rows.push({ asset: art.hills, factor: HILLS, lift: 0.08, copies: [] }, { asset: art.near, factor: NEAR, lift: 0.12, copies: [] });
    this.#layout();
    this.scale.on("resize", this.#layout, this);
  }

  #layout(): void {
    const { width, height } = this.scale;
    const sky = this.#sky;
    if (sky === null) return;
    // The sky covers the screen; the hills and near layer keep their share of its height and repeat across.
    const cover = Math.max(width / MOON.sky.displaySize[0], height / MOON.sky.displaySize[1]);
    sky.setDisplaySize(MOON.sky.displaySize[0] * cover, MOON.sky.displaySize[1] * cover);
    for (const row of this.#rows) {
      const h = (height * row.asset.displaySize[1]) / MOON.sky.displaySize[1];
      const w = (row.asset.displaySize[0] * h) / row.asset.displaySize[1];
      const needed = Math.ceil(width / w) + 1;
      while (row.copies.length < needed) row.copies.push(this.add.image(0, 0, row.asset.id).setOrigin(0, 1));
      for (const copy of row.copies) copy.setDisplaySize(w + 1, h);
    }
  }

  override update(): void {
    // The hills stand on the level's ground line, and the near dust and rocks just in front of them.
    const ground = this.groundOf() ?? this.scale.height;
    const scroll = this.deps.reducedMotion ? 0 : this.scrollOf();
    for (const row of this.#rows) {
      const first = row.copies[0];
      if (first === undefined) continue;
      const w = first.displayWidth - 1;
      // A positive remainder: the camera's scroll can be below 0 at the level's start, and % keeps the sign.
      const shift = -((((scroll * row.factor) % w) + w) % w);
      row.copies.forEach((copy, i) => copy.setPosition(shift + i * w, ground + first.displayHeight * row.lift));
    }
  }
}

/** One astronaut as drawn: its picture, its number tag, and what it did last frame (for its bursts). */
interface Drawn {
  readonly art: AstronautArt;
  readonly image: GameObjects.Image;
  readonly tag: GameObjects.Text;
  was: { doubled: boolean; pounding: boolean };
  grabWas: boolean;
  /** PG4B: the rocket pack and the moon boots it wears, made when first needed. */
  pack?: GameObjects.Image;
  boots?: GameObjects.Image;
  /** PG4C: the satellite buddy circling it, made when first needed. */
  buddy?: GameObjects.Image;
}

class LevelScene extends Scene {
  readonly #drawn: Drawn[] = [];
  /** Each gate's turn badge (PG4). */
  readonly #badges: GameObjects.Text[] = [];
  readonly #aliens: GameObjects.Image[] = [];
  readonly #gates: GameObjects.Image[] = [];
  readonly #beacons: GameObjects.Image[] = [];
  readonly #crystals: GameObjects.Image[] = [];
  #airlock: GameObjects.Image | null = null;
  /** PG3: the boss, its bubble, and the shield crystal showing. */
  #boss: GameObjects.Image | null = null;
  #bossBubble: GameObjects.Image | null = null;
  #shield: GameObjects.Image | null = null;
  /** The force fields above the gates (behind everything that moves), and the effects in front. */
  #fields: GameObjects.Graphics | null = null;
  #fx: GameObjects.Graphics | null = null;
  /** PG4C: the satellite buddy's zaps, over the astronauts and the aliens. */
  #zaps: GameObjects.Graphics | null = null;
  /** The bursts showing: where (tiles) and when they began (the level's clock). */
  #bursts: { x: number; y: number; at: number; size: number }[] = [];
  /** When each gate began opening and each crystal popped (scene time), for their animations. */
  readonly #openedAt = new Map<number, number>();
  readonly #poppedAt = new Map<number, number>();
  #carry = 0;
  // PG2B's pieces, and the pops and puffs playing (scene time).
  /** Low gravity's haze, each cell a frame apart (so no grid shows). */
  readonly #lowGravity: { image: GameObjects.Image; offset: number }[] = [];
  readonly #breakables = new Map<string, GameObjects.Image>();
  readonly #pads: GameObjects.Image[] = [];
  readonly #platforms: GameObjects.Container[] = [];
  readonly #bubbles: GameObjects.Image[] = [];
  #bubbleWas: boolean[] = [];
  #pops: { asset: ArtAsset; at: number; image: GameObjects.Image }[] = [];
  #rows = VIEW_ROWS;
  // PG4A: the pods (and whether each was still full), the capsules and shots by their ids (with where each shot last
  // was, for its burst), and the ice and bubbles over aliens.
  readonly #pods: GameObjects.Image[] = [];
  #podWas: boolean[] = [];
  readonly #capsules = new Map<number, GameObjects.Image>();
  readonly #shots = new Map<number, { image: GameObjects.Image; x: number; y: number; kind: PowerKind }>();
  readonly #ice: GameObjects.Image[] = [];
  readonly #traps: GameObjects.Image[] = [];
  // PG4B: each secret room's cover (drawn as rock until found), and the last shockwave drawn.
  readonly #covers: GameObjects.Image[][] = [];
  #shockAt = Number.NEGATIVE_INFINITY;
  // PG6, PG7: the world's art, its icicles and geysers, and when Clank's last plates fell (scene time).
  readonly #art: WorldArt;
  readonly #icicles: GameObjects.Image[] = [];
  readonly #geysers: GameObjects.Image[] = [];
  #platesAt = Number.NEGATIVE_INFINITY;
  #shieldWas = SHIELD;

  constructor(private readonly deps: StageDeps) {
    super({ key: "level" });
    this.#art = WORLD_ART[deps.place ?? "moon"];
  }

  /** The camera's left edge, in screen pixels, for the layers behind. */
  scroll = (): number => (this.cameras?.main ? this.cameras.main.scrollX * this.cameras.main.zoom : 0);

  /** Where the level's main ground line is on the screen (the start's row's floor, or the boss's), for the layers
   *  behind. */
  ground = (): number | null => {
    const cam = this.cameras?.main;
    if (!cam) return null;
    // In a boss's arena (PG3), the floor it walks, below the start's ledge.
    const level = this.deps.world.level;
    const row = (level.boss ?? level.start).row + 1;
    return (row * TILE - cam.worldView.y) * cam.zoom;
  };

  preload(): void {
    const [one, two] = this.deps.astronauts;
    loadAll(this, levelArt(one, this.deps.place ?? "moon"));
    if (two !== one) loadAll(this, Object.values(astronautArt(two)));
  }

  create(): void {
    const { world } = this.deps;
    const level = world.level;
    this.scene.launch("backdrop");
    this.scene.sendToBack("backdrop");
    for (const cell of level.lowGravity) {
      const [col, row] = cell.split(",").map(Number) as [number, number];
      const image = this.add.image(col * TILE, row * TILE, frameKey(MOON.lowGravity, 1)).setOrigin(0, 0).setDisplaySize(TILE, TILE);
      this.#lowGravity.push({ image, offset: ((col * 3 + row * 2) % MOON.lowGravity.frames) * 240 });
    }
    for (let row = 0; row < level.height; row += 1) {
      for (let col = 0; col < level.width; col += 1) {
        const tile = tileFor(level, col, row, this.#art);
        // A pixel over each side, so no seam shows between tiles at any zoom.
        if (tile === null) continue;
        const image = this.add.image(col * TILE - 0.5, row * TILE - 0.5, tile.id).setOrigin(0, 0).setDisplaySize(TILE + 1, TILE + 1);
        if (tile === this.#art.crumble || tile === this.#art.rock) this.#breakables.set(cellKey(col, row), image);
      }
    }
    // PG4B: a secret room is drawn as rock until it is found.
    for (const room of level.secrets) {
      this.#covers.push(
        [...room].map((cell) => {
          const [col, row] = cell.split(",").map(Number) as [number, number];
          const fill = (col * 7 + row * 3) % 5 === 0 ? this.#art.groundFill2 : this.#art.groundFill;
          return this.add.image(col * TILE - 0.5, row * TILE - 0.5, fill.id).setOrigin(0, 0).setDisplaySize(TILE + 1, TILE + 1).setDepth(2);
        }),
      );
    }
    const end = level.end;
    if (end !== null) this.#airlock = this.#place(PROPS.airlockClosed, end.col + 0.5, end.row + 1);
    for (const b of level.beacons) this.#beacons.push(this.#place(PROPS.beaconOff, b.col + 0.5, b.row + 1));
    for (const g of level.gates) {
      this.#gates.push(this.#place(PROPS.gateClosed, g.col + 0.5, g.row + 1));
      this.#badges.push(this.#label());
    }
    this.#fields = this.add.graphics();
    for (const p of level.pads) this.#pads.push(this.#place(PROPS.bouncePad, p.col + 0.5, p.row + 1));
    for (const p of world.platforms) {
      const pieces = walkwayTiles(p.run.kind, p.run.length).map((asset, i) =>
        this.add.image(i * TILE - 0.5, -0.5, asset.id).setOrigin(0, 0).setDisplaySize(TILE + 1, TILE + 1),
      );
      this.#platforms.push(this.add.container(p.x * TILE, p.y * TILE, pieces));
    }
    for (const p of world.pods) this.#pods.push(this.#place(POWER_ART.pod, p.cell.col, p.cell.row));
    this.#podWas = world.pods.map((p) => p.full);
    for (const c of level.crystals) this.#crystals.push(this.#place(PROPS.crystal, c.col + 0.5, c.row + 0.5));
    if (world.boss !== null) {
      this.#shield = this.#place(PROPS.crystal, 0, 0).setTint(SHIELD_TINT).setVisible(false);
      this.#boss = this.#place(BOSS_ART.walk, 0, 0).setDisplaySize(BOSS_SIZE, BOSS_SIZE);
      this.#bossBubble = this.#place(BOSS_ART.bubbleFull, 0, 0).setDisplaySize(BUBBLE_SIZE, BUBBLE_SIZE).setAlpha(BUBBLE_ALPHA);
    }
    for (const b of level.bubbles) this.#bubbles.push(this.#place(PROPS.bubble, b.col + 0.5, b.row + 0.5));
    for (const ic of level.icicles) this.#icicles.push(this.#place(PIECES.icicle, ic.col + 0.5, ic.row));
    for (const g of level.geysers) this.#geysers.push(this.#place(PIECES.geyser, g.col + 0.5, g.row + 1));
    this.#bubbleWas = world.bubbles.map(() => true);
    world.aliens.forEach((_, i) => {
      this.#aliens.push(this.#place(ALIEN_WALKS[i % ALIEN_WALKS.length] as ArtAsset, 0, 0));
      this.#ice.push(this.#place(POWER_ART.ice, 0, 0).setVisible(false).setAlpha(0.85));
      this.#traps.push(this.#place(POWER_ART.trap, 0, 0).setVisible(false));
    });
    this.#fx = this.add.graphics();
    this.#zaps = this.add.graphics().setDepth(1.3);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, level.width * TILE, level.height * TILE);
    const view = framing(world.players.map((p) => p.hero), this.scale.width / Math.max(1, this.scale.height));
    this.#rows = view.rows;
    this.#zoom();
    this.scale.on("resize", this.#zoom, this);
    cam.centerOn(view.x * TILE, view.y * TILE);
    // A click (or tap) on a crystal near enough pulls it in, as player 1's remote's B does.
    this.input.on("pointerdown", () => this.#grabPointed(0));
    this.#draw();
    this.deps.onReady?.();
    this.deps.expose?.({ toScreen: (x, y) => this.#toScreen(x, y) });
  }

  /** Where a place in the level (tiles) is on the page. */
  #toScreen(x: number, y: number): { x: number; y: number } {
    const cam = this.cameras.main;
    const rect = this.game.canvas.getBoundingClientRect();
    const sx = rect.width / this.scale.width;
    const sy = rect.height / this.scale.height;
    return { x: rect.left + (x * TILE - cam.worldView.x) * cam.zoom * sx, y: rect.top + (y * TILE - cam.worldView.y) * cam.zoom * sy };
  }

  /** A number tag (an astronaut's, or a gate's turn), drawn over everything. */
  #label(): GameObjects.Text {
    return this.add
      .text(0, 0, "", { fontFamily: "system-ui, sans-serif", fontSize: "30px", fontStyle: "bold", color: "#1b1d3a", align: "center", padding: { x: 10, y: 2 } })
      .setOrigin(0.5, 1)
      .setDepth(10)
      .setVisible(false);
  }

  /** Player `who`'s astronaut as drawn, made when it is first needed (player 2 joins part-way). */
  #drawnFor(who: number): Drawn {
    let d = this.#drawn[who];
    if (d === undefined) {
      const art = astronautArt(this.deps.astronauts[who === 0 ? 0 : 1]);
      d = { art, image: this.#place(art.idle, 0, 0), tag: this.#label(), was: { doubled: false, pounding: false }, grabWas: false };
      this.#drawn[who] = d;
    }
    return d;
  }

  /** The crystal a player points at (not taken), or null: player 1 with the page's pointer, player 2 with its remote. */
  #pointed(who: PlayerIndex): number | null {
    const at = this.#pointAt(who);
    if (at === null) return null;
    const { world } = this.deps;
    let best: number | null = null;
    let nearest = POINT_REACH;
    world.level.crystals.forEach((_, i) => {
      const c = world.crystalAt(i);
      if (c === null || world.crystalsTaken[i] === true) return;
      const d = Math.hypot(at.x / TILE - c.x, at.y / TILE - c.y);
      if (d <= nearest) {
        nearest = d;
        best = i;
      }
    });
    return best;
  }

  /** Where a player points, in the level's pixels: player 1 with the page's pointer, player 2 with its remote. */
  #pointAt(who: PlayerIndex): { x: number; y: number } | null {
    if (who === 0) {
      const pointer = this.input.activePointer;
      return this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    }
    const page = this.deps.pointOf?.(who) ?? null;
    if (page === null) return null;
    const rect = this.game.canvas.getBoundingClientRect();
    const x = ((page.x - rect.left) * this.scale.width) / Math.max(1, rect.width);
    const y = ((page.y - rect.top) * this.scale.height) / Math.max(1, rect.height);
    return this.cameras.main.getWorldPoint(x, y);
  }

  /** PG4A: the alien a player with the tractor beam points at, that it could lift; or null. */
  #pointedAlien(who: PlayerIndex): number | null {
    const { world } = this.deps;
    if (world.players[who]?.power !== "tractor") return null;
    const at = this.#pointAt(who);
    if (at === null) return null;
    let best: number | null = null;
    let nearest = POINT_REACH;
    world.aliens.forEach((a, i) => {
      if (!world.canLift(i, who)) return;
      const d = Math.hypot(at.x / TILE - (a.x + ALIEN_W / 2), at.y / TILE - (a.y + ALIEN_H / 2));
      if (d <= nearest) {
        nearest = d;
        best = i;
      }
    });
    return best;
  }

  /** B or a click: the crystal a player points at is pulled in, if it is near enough; else, with the tractor beam, the
   *  alien it points at is lifted (PG4A). */
  #grabPointed(who: PlayerIndex): void {
    const { world, running, onEvents } = this.deps;
    if (who >= world.players.length || !running()) return;
    const index = this.#pointed(who);
    if (index !== null && world.grab(index, who)) {
      onEvents([who === 0 ? { kind: "grab", index } : { kind: "grab", index, player: who }]);
      return;
    }
    const alien = this.#pointedAlien(who);
    if (alien === null) return;
    const events = world.lift(alien, who);
    if (events.length > 0) onEvents(events);
  }

  /** A pop or puff of rubble at (x, y) in pixels, played once; tinted (PG4A's burst) if a colour is given. */
  #pop(asset: ArtAsset, x: number, y: number, tint?: number): void {
    if (this.deps.reducedMotion) return;
    const image = this.add.image(x, y, frameKey(asset, 1)).setOrigin(0.5, 0.5).setDisplaySize(asset.displaySize[0], asset.displaySize[1]);
    if (tint !== undefined) image.setTint(tint);
    this.#pops.push({ asset, at: this.time.now, image });
  }

  #zoom(): void {
    this.cameras.main.setZoom(this.scale.height / (this.#rows * TILE));
  }

  /** An image of `asset` at its display size, its anchor at (col, row) in tiles. */
  /** PG3: the boss walks (waving the wand after a hop), facing the way it goes, flashing after a jump on it, and
   *  shrinking away when beaten; its bubble over it, full, then thin, then fading, then gone; and the shield crystal
   *  showing, bobbing. */
  #drawBoss(now: number, still: boolean): void {
    const { world } = this.deps;
    const boss = world.boss;
    const image = this.#boss;
    const bubble = this.#bossBubble;
    if (boss === null || image === null || bubble === null) return;
    const clock = world.clock;
    const midX = (boss.x + boss.w / 2) * TILE;
    const feet = (boss.y + boss.h) * TILE;
    const wand = clock < boss.wandUntil;
    // Clank's plates fall each time a question takes his shield down a step (PG6).
    if (boss.shield < this.#shieldWas) this.#platesAt = now;
    this.#shieldWas = boss.shield;
    const art = bossLook(boss.kind, boss.shield, wand, boss.mode === "charge", now - this.#platesAt < PLATES_MS);
    const shake = boss.mode === "warn" && !still ? Math.sin(now / 18) * 5 : 0;
    const t = boss.beatenAt === null ? 0 : Math.min(1, (clock - boss.beatenAt) / BEATEN_MS);
    const flash = bossHurt(boss, clock) ? (still ? 0.6 : Math.floor(clock / 90) % 2 === 0 ? 0.35 : 1) : 1;
    image
      .setVisible(!bossGone(boss, clock))
      .setTexture(looped(art, clock, wand ? 110 : 140, still))
      .setDisplaySize(BOSS_SIZE * (1 - t * 0.9), BOSS_SIZE * (1 - t * 0.9))
      .setPosition(midX + shake, feet - (still ? 0 : t * TILE * 2))
      .setFlipX(boss.facing < 0)
      .setAlpha((1 - t) * flash);
    // The bubble (Queen Bubbla's, and the Glorp's once his armour is off): full while it has 2 or more questions to go,
    // thin with 1, gone once down. Clank has his armour instead.
    const bubbled = boss.kind === "bubbla" || (boss.kind === "glorp" && boss.shield < SHIELD);
    const up = bubbled && boss.shield > 0 && boss.beatenAt === null;
    bubble.setVisible(up).setPosition(midX, feet - BOSS_SIZE * 0.45);
    if (up) bubble.setTexture(frameKey(boss.shield >= SHIELD - 1 ? BOSS_ART.bubbleFull : BOSS_ART.bubbleThin, 1)).setAlpha(boss.shield === SHIELD - 1 ? BUBBLE_ALPHA * 0.85 : BUBBLE_ALPHA);
    const shield = world.shieldCrystal;
    const crystal = this.#shield;
    if (crystal === null) return;
    crystal.setVisible(shield !== null && world.waiting?.kind !== "shield");
    if (shield === null) return;
    const bob = still ? 0 : Math.sin(now / 300) * 4;
    crystal.setTexture(looped(PROPS.crystal, now, 180, still)).setPosition((shield.cell.col + 0.5) * TILE, (shield.cell.row + 0.5) * TILE + bob);
    // With two astronauts, the ring in the colour of whoever's turn it is (as a gate's badge).
    if (world.twoPlayers && this.#fx !== null) this.#fx.lineStyle(4, PLAYER_COLOURS[world.shieldTurn], 0.9).strokeCircle((shield.cell.col + 0.5) * TILE, (shield.cell.row + 0.5) * TILE + bob, TILE * 0.6);
  }

  #place(asset: ArtAsset, col: number, row: number): GameObjects.Image {
    return this.add
      .image(col * TILE, row * TILE, frameKey(asset, 1))
      .setOrigin(asset.anchor[0], asset.anchor[1])
      .setDisplaySize(asset.displaySize[0], asset.displaySize[1]);
  }

  override update(_time: number, delta: number): void {
    const { world, running, moves, onEvents } = this.deps;
    if (running() && !world.still) {
      world.players.forEach((_, i) => {
        const who = i as PlayerIndex;
        const d = this.#drawnFor(who);
        const grab = moves(who).grab === true;
        if (grab && !d.grabWas) this.#grabPointed(who);
        d.grabWas = grab;
      });
      this.#carry += Math.min(delta, 100) / 1000;
      const events: WorldEvent[] = [];
      while (this.#carry >= STEP && !world.still) {
        this.#carry -= STEP;
        events.push(...world.step(moves(0), world.twoPlayers ? moves(1) : undefined));
      }
      if (events.length > 0) onEvents(events);
    } else {
      this.#carry = 0;
    }
    this.#draw();
  }

  /** One astronaut: knocked back, in the air (up or down), running, or standing; its spin, speed lines and bursts; and
   *  its number in its player's colour while two play. */
  #drawHero(hero: Hero, who: number, returnedAt: number): void {
    const { world, reducedMotion: still } = this.deps;
    const clock = world.clock;
    const d = this.#drawnFor(who);
    const art = d.art;
    const bumped = clock < hero.bumpedUntil;
    const key = bumped
      ? frameKey(art.bump, 1)
      : !hero.onGround
        ? frameKey(hero.vy < 0 ? art.jump : art.fall, 1)
        : Math.abs(hero.vx) > 0.4
          ? looped(art.run, clock, 1000 / 12)
          : looped(art.idle, clock, 250);
    const back = clock - returnedAt;
    const flash = bumped ? (still ? 0.6 : Math.floor(clock / 90) % 2 === 0 ? 0.4 : 1) : 1;
    // A spin turns the astronaut round twice (its width shrinks and grows, flipping as it passes edge-on).
    const spin = spinning(hero, clock) && !still ? Math.cos(((hero.spinUntil - clock) / SPIN_MS) * Math.PI * 4) : 1;
    const midX = (hero.x + hero.w / 2) * TILE;
    const feetY = (hero.y + hero.h) * TILE;
    const alpha = back < 600 ? (back / 600) * flash : flash;
    // PG4B: drawn at its size (shrunk, or the mega suit's), and upside down with gravity over (its feet on the
    // ceiling: the picture hangs down from the box's top).
    const scale = hero.w / HERO_W;
    const over = hero.gravity === -1;
    const tall = art.idle.displaySize[1] * scale;
    d.image
      .setVisible(true)
      .setTexture(key)
      .setDisplaySize(Math.max(4, art.idle.displaySize[0] * scale * Math.abs(spin)), tall)
      .setPosition(midX, over ? hero.y * TILE + tall : feetY)
      .setFlipX(spin < 0 ? hero.facing > 0 : hero.facing < 0)
      .setFlipY(over)
      .setDepth(1)
      .setAlpha(alpha);
    this.#drawGear(d, hero, midX, over ? hero.y * TILE : feetY, tall, alpha);
    // PG4A: the suit in the power-up's colour.
    const player = world.players[who];
    const power = player?.power ?? null;
    const guard = player?.guard ?? null;
    if (guard === "star") d.image.setTint(towardWhite(still ? STAR_COLOURS[0] : (STAR_COLOURS[Math.floor(clock / STAR_STEP_MS) % STAR_COLOURS.length] ?? STAR_COLOURS[0]), 0.3));
    else if (power === null) d.image.clearTint();
    else d.image.setTint(towardWhite(POWER_COLOURS[power], 0.4));
    const colour = PLAYER_COLOURS[who === 0 ? 0 : 1];
    d.tag
      .setVisible(world.twoPlayers)
      .setText(String(who + 1))
      .setBackgroundColor(`#${colour.toString(16).padStart(6, "0")}`)
      .setPosition(midX, over ? hero.y * TILE + tall + 40 : feetY - tall - 6)
      .setAlpha(Math.max(0.3, alpha));

    const fx = this.#fx;
    if (fx === null) return;
    const midY = (hero.y + hero.h / 2) * TILE;
    this.#drawGuard(d, guard, player?.buddyZap ?? null, midX, midY, over ? hero.y * TILE + tall * 0.28 : feetY - tall * 0.72, tall, alpha);
    if (spinning(hero, clock)) fx.lineStyle(4, FIELD, 0.7).strokeCircle(midX, midY, (hero.w / 2 + SPIN_REACH) * TILE);
    // A zoom down: speed lines above while it drops.
    if (pounding(hero) && hero.poundFrom !== null && clock - hero.poundFrom >= POUND_HANG_MS && !still) {
      fx.lineStyle(3, 0xffffff, 0.6);
      for (const dx of [-0.25, 0, 0.25]) fx.lineBetween(midX + dx * TILE, feetY - TILE * 1.1, midX + dx * TILE, feetY - TILE * 2);
    }
    // A comet dash (PG4B): streaks behind, for a moment after it too.
    if (clock < hero.dashUntil + DASH_TRAIL_MS && !still) {
      fx.lineStyle(4, POWER_COLOURS.dash, 0.8);
      for (const dy of [0.25, 0.5, 0.75]) {
        const y = (hero.y + hero.h * dy) * TILE;
        const from = hero.facing > 0 ? hero.x * TILE : (hero.x + hero.w) * TILE;
        fx.lineBetween(from, y, from - hero.facing * TILE * 1.6, y);
      }
    }
    // A double jump's puff under the feet, and a zoom down's dust where it lands.
    if (hero.doubled && !d.was.doubled) this.#bursts.push({ x: midX, y: feetY, at: clock, size: 0.5 });
    if (d.was.pounding && !pounding(hero) && hero.onGround) this.#bursts.push({ x: midX, y: feetY, at: clock, size: 1.4 });
    d.was = { doubled: hero.doubled, pounding: pounding(hero) };
  }

  /** PG4B: the rocket pack on the astronaut's back and the moon boots on its feet, while it holds them. `feetY`: the
   *  feet's side of the box (its top with gravity over). */
  #drawGear(d: Drawn, hero: Hero, midX: number, feetY: number, tall: number, alpha: number): void {
    const { world, reducedMotion: still } = this.deps;
    const over = hero.gravity === -1;
    const scale = hero.w / HERO_W;
    if (hero.gear === "rocket" && d.pack === undefined) d.pack = this.#imageFor(POWER_ART.rocketPack).setDepth(0.9);
    if (hero.gear === "boots" && d.boots === undefined) d.boots = this.#imageFor(POWER_ART.boots).setDepth(1.1);
    if (d.pack !== undefined) {
      const midY = over ? feetY + tall * 0.45 : feetY - tall * 0.45;
      d.pack
        .setVisible(hero.gear === "rocket")
        .setTexture(looped(POWER_ART.rocketPack, world.clock, 90, still))
        .setDisplaySize(POWER_ART.rocketPack.displaySize[0] * scale * 0.75, POWER_ART.rocketPack.displaySize[1] * scale * 0.75)
        .setPosition(midX - hero.facing * TILE * 0.45 * scale, midY)
        .setFlipY(over)
        .setAlpha(alpha);
    }
    if (d.boots !== undefined) {
      d.boots
        .setVisible(hero.gear === "boots")
        .setDisplaySize(POWER_ART.boots.displaySize[0] * scale * 0.8, POWER_ART.boots.displaySize[1] * scale * 0.8)
        .setOrigin(0.5, over ? 0 : 1)
        .setPosition(midX, feetY)
        .setFlipX(hero.facing < 0)
        .setFlipY(over)
        .setAlpha(alpha);
    }
  }

  /** PG4C: the star shield's glow, the bubble helmet round the head (at `headY`), and the satellite buddy circling,
   *  with its zap. */
  #drawGuard(
    d: Drawn,
    guard: string | null,
    zap: { x: number; y: number; at: number } | null,
    midX: number,
    midY: number,
    headY: number,
    tall: number,
    alpha: number,
  ): void {
    const { world, reducedMotion: still } = this.deps;
    const fx = this.#fx;
    const clock = world.clock;
    if (fx === null) return;
    if (guard === "star") fx.fillStyle(POWER_COLOURS.star, still ? 0.2 : 0.16 + 0.08 * Math.sin(clock / 80)).fillCircle(midX, midY, tall * 0.75);
    if (guard === "helmet") {
      fx.fillStyle(POWER_COLOURS.helmet, 0.18).fillCircle(midX, headY, tall * 0.4);
      fx.lineStyle(4, POWER_COLOURS.helmet, 0.9 * alpha).strokeCircle(midX, headY, tall * 0.4);
    }
    if (guard === "buddy" && d.buddy === undefined) d.buddy = this.#imageFor(POWER_ART.buddy).setDepth(1.2);
    if (d.buddy === undefined) return;
    const turn = still ? 0 : clock / 500;
    const bx = midX + Math.cos(turn) * TILE * 0.95;
    const by = midY - tall * 0.55 + Math.sin(turn) * TILE * 0.3;
    d.buddy.setVisible(guard === "buddy").setPosition(bx, by).setTexture(looped(POWER_ART.buddy, clock, 300, still)).setAlpha(alpha);
    const zaps = this.#zaps;
    if (guard === "buddy" && zap !== null && clock - zap.at < ZAP_MS && zaps !== null) {
      zaps.lineStyle(6, POWER_COLOURS.buddy, 0.95).lineBetween(bx, by, zap.x * TILE, zap.y * TILE);
      zaps.fillStyle(POWER_COLOURS.buddy, 0.7).fillCircle(zap.x * TILE, zap.y * TILE, TILE * 0.35);
    }
  }

  /** An image for a capsule or shot, made when first needed. */
  #imageFor(asset: ArtAsset): GameObjects.Image {
    return this.add.image(0, 0, frameKey(asset, 1)).setOrigin(asset.anchor[0], asset.anchor[1]).setDisplaySize(asset.displaySize[0], asset.displaySize[1]);
  }

  /** PG4A: the pods, capsules and shots; the tractor beam and the ring on an alien pointed at. */
  #drawPowers(): void {
    const { world, reducedMotion: still } = this.deps;
    const now = this.time.now;
    const clock = world.clock;
    const fx = this.#fx;
    world.pods.forEach((pod, i) => {
      const image = this.#pods[i];
      if (image === undefined) return;
      image.setTexture(pod.full ? looped(POWER_ART.pod, now, 400, still) : frameKey(POWER_ART.podEmpty, 1));
      if (this.#podWas[i] === true && !pod.full) this.#pop(POWER_ART.zap, (pod.cell.col + 0.5) * TILE, pod.cell.row * TILE, POWER_COLOURS[pod.kind]);
      this.#podWas[i] = pod.full;
    });

    const capsules = new Set<number>();
    for (const c of world.capsules) {
      capsules.add(c.id);
      let image = this.#capsules.get(c.id);
      if (image === undefined) {
        image = this.#imageFor(CAPSULES[c.kind]);
        this.#capsules.set(c.id, image);
      }
      const bob = still || c.vy !== 0 ? 0 : Math.sin(now / 250 + c.id) * 4;
      image.setPosition(c.x * TILE, c.y * TILE + bob);
    }
    for (const [id, image] of this.#capsules) {
      if (capsules.has(id)) continue;
      this.#pop(POWER_ART.zap, image.x, image.y, 0xffffff);
      image.destroy();
      this.#capsules.delete(id);
    }

    const shots = new Set<number>();
    for (const s of world.shots) {
      shots.add(s.id);
      let drawn = this.#shots.get(s.id);
      if (drawn === undefined) {
        const asset = s.kind === "tractor" ? ((ALIEN_WALKS[(s.alien ?? 0) % ALIEN_WALKS.length] as ArtAsset) ?? POWER_ART.plasma) : POWER_ART[s.kind];
        const image = this.#imageFor(asset).setOrigin(0.5, 0.5);
        drawn = { image, x: 0, y: 0, kind: s.kind };
        this.#shots.set(s.id, drawn);
      }
      drawn.x = s.x * TILE;
      drawn.y = s.y * TILE;
      const turning = !still && (s.kind === "tractor" || s.kind === "orbit");
      drawn.image
        .setPosition(drawn.x, drawn.y)
        .setFlipX(s.vx < 0)
        .setRotation(s.kind === "tractor" && turning ? (clock - s.from) / 80 : 0);
      if (s.kind !== "tractor") drawn.image.setTexture(looped(POWER_ART[s.kind], clock, 90, still));
    }
    for (const [id, drawn] of this.#shots) {
      if (shots.has(id)) continue;
      this.#pop(POWER_ART.zap, drawn.x, drawn.y, POWER_COLOURS[drawn.kind]);
      drawn.image.destroy();
      this.#shots.delete(id);
    }

    if (fx === null) return;
    // The tractor beam: a cone from the astronaut's head up to the alien it holds.
    for (const p of world.players) {
      const alien = p.lifting === null ? undefined : world.aliens[p.lifting];
      if (alien === undefined) continue;
      const hx = (p.hero.x + p.hero.w / 2) * TILE;
      const hy = p.hero.y * TILE;
      const ax = (alien.x + ALIEN_W / 2) * TILE;
      const ay = (alien.y + ALIEN_H) * TILE;
      fx.fillStyle(POWER_COLOURS.tractor, still ? 0.3 : 0.22 + 0.08 * Math.sin(now / 90)).fillTriangle(hx - 6, hy, hx + 6, hy, ax - 26, ay).fillTriangle(hx + 6, hy, ax + 26, ay, ax - 26, ay);
      fx.lineStyle(3, POWER_COLOURS.tractor, 0.9).lineBetween(hx, hy, ax, ay);
    }
    world.players.forEach((_, who) => {
      const i = this.#pointedAlien(who as PlayerIndex);
      const a = i === null ? undefined : world.aliens[i];
      if (a !== undefined) fx.lineStyle(4, POWER_COLOURS.tractor, 0.95).strokeCircle((a.x + ALIEN_W / 2) * TILE, (a.y + ALIEN_H / 2) * TILE, TILE * 0.7);
    });
  }

  #draw(): void {
    const { world, reducedMotion: still } = this.deps;
    const now = this.time.now;
    const clock = world.clock;
    const fx = this.#fx;
    fx?.clear();
    this.#zaps?.clear();
    this.#bursts = this.#bursts.filter((b) => clock - b.at < BURST_MS);
    world.players.forEach((player, i) => this.#drawHero(player.hero, i, player.returnedAt));
    this.#drawn.forEach((d, i) => {
      if (i < world.players.length) return;
      d.image.setVisible(false);
      d.tag.setVisible(false);
    });
    // PG4B: the moon boots' shockwave, a wide ring along the ground.
    const shock = world.lastShock;
    if (shock !== null && shock.at !== this.#shockAt) {
      this.#shockAt = shock.at;
      this.#bursts.push({ x: shock.x * TILE, y: shock.y * TILE, at: shock.at, size: SHOCK_REACH * 2 });
    }
    // PG4B: a secret room found shows itself.
    world.secretsFound.forEach((found, i) => {
      for (const cover of this.#covers[i] ?? []) if (found && cover.visible) cover.setAlpha(still ? 0 : Math.max(0, cover.alpha - 0.06)).setVisible(cover.alpha > 0.06);
    });
    if (fx !== null && !still) {
      for (const b of this.#bursts) {
        const t = (clock - b.at) / BURST_MS;
        // A shockwave's ring (PG4B, the widest) is drawn thicker, so it shows on the ground.
        fx.lineStyle(b.size > 2 ? 7 : 3, 0xffffff, 0.8 * (1 - t)).strokeEllipse(b.x, b.y, b.size * TILE * (0.6 + t), b.size * TILE * 0.3 * (0.6 + t));
      }
    }

    // The aliens walk; one jumped on shoots up and away to its portal, and is back later.
    world.aliens.forEach((alien, i) => {
      const image = this.#aliens[i];
      const walk = ALIEN_WALKS[i % ALIEN_WALKS.length] as ArtAsset;
      if (image === undefined) return;
      const away = !isHere(alien, clock);
      const gone = clock - (alien.awayUntil - ALIEN_AWAY_MS);
      // A thrown alien is drawn as the shot it is (PG4A), not whooshing away.
      const thrown = world.shots.some((s) => s.alien === i);
      image.setVisible(!thrown && (!away || (!still && gone < 350)));
      const lift = away ? (gone / 350) * TILE * 2 : 0;
      const shrink = (away ? Math.max(0.1, 1 - gone / 350) : 1) * (1 + (alien.hits - 1) * TOUGH_GROWTH);
      const hurt = clock < alien.hurtUntil;
      const x = (alien.x + ALIEN_W / 2) * TILE;
      const y = (alien.y + ALIEN_H) * TILE - lift;
      image
        .setTexture(looped(walk, clock, 1000 / 10))
        .setDisplaySize(walk.displaySize[0] * shrink, walk.displaySize[1] * shrink)
        .setPosition(x, y)
        .setFlipX(alien.dir < 0)
        .setAlpha(hurt ? (still ? 0.6 : Math.floor(clock / 80) % 2 === 0 ? 0.35 : 1) : 1);
      // PG4A: the ice over a frozen alien, the bubble round a caught one.
      this.#ice[i]?.setVisible(frozen(alien, clock)).setPosition(x, (alien.y + ALIEN_H) * TILE + 4);
      this.#traps[i]?.setVisible(!away && alien.caughtFrom !== null).setPosition(x, (alien.y + ALIEN_H / 2) * TILE);
      // A pip for each hit a tougher alien has left (hollow for the ones taken).
      if (alien.hits > 1 && !away && fx !== null) {
        const top = y - walk.displaySize[1] * shrink - 10;
        for (let k = 0; k < alien.hits; k += 1) {
          const px = x + (k - (alien.hits - 1) / 2) * 18;
          fx.lineStyle(3, 0x1b1d3a, 1).strokeCircle(px, top, 7);
          if (k < alien.hitsLeft) fx.fillStyle(0xff6b8b, 1).fillCircle(px, top, 6);
          else fx.fillStyle(0xffffff, 0.5).fillCircle(px, top, 6);
        }
      }
    });

    this.#drawPowers();

    // A closed gate's force field goes on up to the sky above its picture (PG2A), shimmering unless still.
    const fields = this.#fields;
    fields?.clear();
    world.level.gates.forEach((gate, i) => {
      if (fields === null || world.gatesOpen[i] === true) return;
      const shimmer = still ? 0.4 : 0.3 + 0.12 * Math.sin(now / 160 + i);
      const top = (gate.row + 1 - GATE_HEIGHT) * TILE + 6;
      const sky = -VIEW_ROWS * TILE;
      fields.fillStyle(FIELD, shimmer).fillRect((gate.col + 0.3) * TILE, sky, TILE * 0.4, top - sky);
    });

    world.gatesOpen.forEach((open, i) => {
      const image = this.#gates[i];
      if (image === undefined) return;
      // With two playing, a closed gate wears the colour and number of whoever's turn it is (PG4).
      const gate = world.level.gates[i];
      const badge = this.#badges[i];
      if (badge !== undefined && gate !== undefined) {
        const turn = world.gateTurn(i);
        badge
          .setVisible(world.twoPlayers && !open)
          .setText(String(turn + 1))
          .setBackgroundColor(`#${PLAYER_COLOURS[turn].toString(16).padStart(6, "0")}`)
          .setPosition((gate.col + 0.5) * TILE, (gate.row + 1 - GATE_HEIGHT) * TILE - 8);
      }
      if (!open) {
        image.setTexture(looped(PROPS.gateClosed, now, 140, still));
        return;
      }
      if (!this.#openedAt.has(i)) this.#openedAt.set(i, now);
      const frame = Math.floor((now - (this.#openedAt.get(i) ?? now)) / 110);
      image.setTexture(still || frame >= PROPS.gateOpening.frames ? frameKey(PROPS.gateOpen, 1) : frameKey(PROPS.gateOpening, frame + 1));
    });

    world.beaconsLit.forEach((lit, i) => this.#beacons[i]?.setTexture(lit ? looped(PROPS.beaconOn, now, 220, still) : frameKey(PROPS.beaconOff, 1)));

    // PG2B's pieces.
    for (const { image, offset } of this.#lowGravity) image.setTexture(looped(MOON.lowGravity, now + (still ? 0 : offset), 240, still));
    for (const [cell, image] of this.#breakables) {
      if (!image.visible || !world.level.broken.has(cell)) continue;
      image.setVisible(false);
      const [col, row] = cell.split(",").map(Number) as [number, number];
      this.#pop(PROPS.rubble, (col + 0.5) * TILE, (row + 0.5) * TILE);
    }
    world.level.pads.forEach((pad, i) => {
      const bounce = world.lastBounce;
      const since = bounce !== null && bounce.col === pad.col && bounce.row === pad.row ? clock - bounce.at : Number.POSITIVE_INFINITY;
      this.#pads[i]?.setTexture(frameKey(PROPS.bouncePad, since < PAD_SQUASH_MS ? 2 : since < PAD_SPRING_MS ? 3 : 1));
    });
    world.platforms.forEach((p, i) => {
      const jiggle = shaking(p, clock) && !still ? Math.sin(now / 25) * 3 : 0;
      this.#platforms[i]?.setPosition(p.x * TILE + jiggle, p.y * TILE).setVisible(p.awayUntil === 0);
    });
    world.bubbles.forEach((b, i) => {
      const image = this.#bubbles[i];
      if (image === undefined) return;
      const here = bubbleHere(b, clock);
      const x = (b.cell.col + 0.5) * TILE;
      const y = (b.cell.row + 0.5) * TILE + (still ? 0 : Math.sin(now / 400 + i * 2) * 5);
      if (!here && this.#bubbleWas[i] === true) this.#pop(PROPS.bubblePop, x, y);
      this.#bubbleWas[i] = here;
      image.setVisible(here).setPosition(x, y).setTexture(looped(PROPS.bubble, now, 200, still));
    });
    // PG6: an icicle shakes (between its two frames), falls, and is gone a while once smashed (with a burst).
    world.icicles.forEach((ic, i) => {
      const image = this.#icicles[i];
      if (image === undefined) return;
      const shakes = ic.mode === "shake";
      const jiggle = shakes && !still ? Math.sin(now / 20) * 3 : 0;
      if (ic.mode === "away" && image.visible) this.#bursts.push({ x: (ic.cell.col + 0.5) * TILE, y: (ic.y + 0.9) * TILE, at: clock, size: 0.6 });
      image
        .setVisible(ic.mode !== "away")
        .setPosition((ic.cell.col + 0.5) * TILE + jiggle, ic.y * TILE)
        .setTexture(frameKey(PIECES.icicle, shakes && (clock - ic.since) % 200 > 100 ? 2 : 1));
    });
    // PG7: a geyser quiet, rumbling, or erupting (its last two frames, in turn).
    world.level.geysers.forEach((_, i) => {
      const phase = geyserPhase(i, clock);
      const frame = phase === "quiet" ? 1 : phase === "rumble" ? 2 : still ? 3 : 3 + (Math.floor(now / 120) % 2);
      this.#geysers[i]?.setTexture(frameKey(PIECES.geyser, frame));
    });
    this.#pops = this.#pops.filter((pop) => {
      const frame = Math.floor((now - pop.at) / POP_MS);
      if (frame < pop.asset.frames) {
        pop.image.setTexture(frameKey(pop.asset, frame + 1));
        return true;
      }
      pop.image.destroy();
      return false;
    });

    // Crystals: floating, being pulled in along a beam, or popped. One a player points at, near enough, gets a ring.
    const pointed = world.players.map((_, who) => this.#pointed(who as PlayerIndex));
    world.crystalsTaken.forEach((taken, i) => {
      const image = this.#crystals[i];
      const at = world.crystalAt(i);
      if (image === undefined || at === null) return;
      if (!taken) {
        const pulled = world.pulling?.index === i;
        const bob = still || pulled ? 0 : Math.sin(now / 300 + i) * 4;
        image.setTexture(looped(PROPS.crystal, now, 180, still)).setPosition(at.x * TILE, at.y * TILE + bob);
        const puller = world.players[world.pulling?.player ?? 0]?.hero;
        if (pulled && fx !== null && puller !== undefined) {
          const hero = puller;
          const hx = (hero.x + hero.w / 2) * TILE;
          const hy = (hero.y + hero.h / 2) * TILE;
          fx.lineStyle(10, FIELD, 0.35).lineBetween(hx, hy, at.x * TILE, at.y * TILE);
          fx.lineStyle(3, 0xffffff, 0.9).lineBetween(hx, hy, at.x * TILE, at.y * TILE);
        } else if (pointed.some((p, who) => p === i && world.canGrab(i, who as PlayerIndex)) && fx !== null) {
          fx.lineStyle(4, FIELD, 0.9).strokeCircle(at.x * TILE, at.y * TILE + bob, TILE * 0.7);
        }
        return;
      }
      if (!this.#poppedAt.has(i)) this.#poppedAt.set(i, now);
      const frame = Math.floor((now - (this.#poppedAt.get(i) ?? now)) / 60);
      if (still || frame >= PROPS.crystalPop.frames) image.setVisible(false);
      else image.setTexture(frameKey(PROPS.crystalPop, frame + 1)).setDisplaySize(PROPS.crystalPop.displaySize[0], PROPS.crystalPop.displaySize[1]);
    });

    const open = world.ended || (world.boss !== null && world.boss.beatenAt !== null);
    this.#airlock?.setTexture(frameKey(open ? PROPS.airlockOpen : PROPS.airlockClosed, 1));
    this.#drawBoss(now, still);

    // The camera follows the astronaut a little ahead of where it faces, or frames both (PG4), zooming out as they
    // spread; eased so it does not jolt.
    const cam = this.cameras.main;
    const view = framing(world.players.map((p) => p.hero), this.scale.width / Math.max(1, this.scale.height));
    const rows = this.#rows + (view.rows - this.#rows) * 0.05;
    if (Math.abs(rows - this.#rows) > 0.001) {
      this.#rows = rows;
      this.#zoom();
    }
    const mid = cam.midPoint;
    cam.centerOn(mid.x + (view.x * TILE - mid.x) * 0.1, mid.y + (view.y * TILE - mid.y) * 0.1);
  }
}

/** Starts the level's drawing in `parent`; returns what stops it. */
export function startStage(parent: HTMLElement, deps: StageDeps): () => void {
  const level = new LevelScene(deps);
  const backdrop = new BackdropScene(deps, level.scroll, level.ground);
  const game = new Game({
    type: AUTO,
    parent,
    backgroundColor: "#141633",
    scale: { mode: Scale.RESIZE, width: parent.clientWidth || window.innerWidth, height: parent.clientHeight || window.innerHeight },
    scene: [level, backdrop],
    // The keys are read by the screen (ColonyRun.tsx), so a question's panel keeps its own.
    input: { keyboard: false },
  });
  return () => game.destroy(true);
}
