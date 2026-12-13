import type { E2eEnv } from "@okocraft/paper-e2e";

export const OVERWORLD = "minecraft:overworld";
export const NETHER = "minecraft:the_nether";

/** Bukkit names of the two worlds, as the plugin sees them (`<level>` and `<level>_nether`). */
export const OVERWORLD_NAME = "world";
export const NETHER_NAME = "world_nether";

export const PORTAL_CREATE_EVENT = "org.bukkit.event.world.PortalCreateEvent";

/** What the plugin tells a player whose portal it refuses (English: the bots use the default locale). */
export const OUTSIDE_BORDER_MESSAGE =
  "The portal could not be created because it would be outside the world border.";

/** What the plugin tells a player who stands outside the border and enters a portal. */
export const PLAYER_OUTSIDE_BORDER_MESSAGE =
  "You cannot use a portal while you are outside the world border.";

/** A 2x3 portal interior; a cancelled ignition leaves 0 of them. */
export const INTERIOR_BLOCKS = 6;

/** Which dimension a frame is built in. */
export type Dimension = "nether" | "overworld";

export interface Frame {
  readonly dimension: Dimension;
  /**
   * `"x"`: the frame stands in the plane x = `at` (portal axis Z), so the mean x of the portal
   * blocks is exactly `at`. `"z"`: the frame stands in the plane z = `at` (portal axis X).
   */
  readonly plane: "x" | "z";
  readonly at: number;
  /** The first coordinate of the 4-wide frame along its own axis. */
  readonly start: number;
}

/** What the server did with one ignition. */
export interface Ignition {
  /** `cancelled=` of every `PortalCreateEvent` logged for it, after all listeners ran. */
  readonly events: readonly string[];
  /** `nether_portal` blocks in the interior afterwards. */
  readonly portalBlocks: number;
}

/** The frame's lowest interior row; the nether has no negative heights. */
function baseY(dimension: Dimension): number {
  return dimension === "nether" ? 65 : -58;
}

function worldName(dimension: Dimension): string {
  return dimension === "nether" ? NETHER_NAME : OVERWORLD_NAME;
}

function dimensionId(dimension: Dimension): string {
  return dimension === "nether" ? NETHER : OVERWORLD;
}

/** Corners of the frame and of its interior, as `[from, to]` pairs. */
function boxes(frame: Frame) {
  const y = baseY(frame.dimension);
  const point = (along: number, up: number): [number, number, number] =>
    frame.plane === "x" ? [frame.at, y + up, along] : [along, y + up, frame.at];
  return {
    frame: [point(frame.start, -1), point(frame.start + 3, 3)] as const,
    interior: [point(frame.start + 1, 0), point(frame.start + 2, 2)] as const,
    ignition: point(frame.start + 1, 0),
  };
}

function pad(a: readonly [number, number, number], d: number): [number, number, number] {
  return [a[0] + d, a[1] + d, a[2] + d];
}

/**
 * Builds the frame (an obsidian rectangle, air inside) and sets fire in its interior, the way a
 * flint and steel would. The fire block stays in the frame when the portal is cancelled, so
 * a re-ignition clears the interior first and the result is read from `nether_portal` blocks.
 */
export async function ignite(env: E2eEnv, frame: Frame): Promise<Ignition> {
  const { frame: outer, interior, ignition } = boxes(frame);
  const world = dimensionId(frame.dimension);
  // Clear the surroundings so that terrain (lava, netherrack) cannot interfere with the fire.
  await env.fill(pad(outer[0], -1), pad(outer[1], 1), "minecraft:air", { world });
  await env.fill(outer[0], outer[1], "minecraft:obsidian", { world });
  await env.fill(interior[0], interior[1], "minecraft:air", { world });
  const before = env.server.mark();
  await env.setBlock(...ignition, "minecraft:fire", { world });
  await env.settle();
  const events = portalEventsSince(env, before);
  return { events, portalBlocks: await portalBlocks(env, frame) };
}

/**
 * `cancelled` of every `PortalCreateEvent` logged after the log position `mark` (`env.server.mark()`).
 * Read right after an ignition: a read to the end of the log would include later ignitions.
 */
export function portalEventsSince(env: E2eEnv, mark: number): string[] {
  return env.events(mark, "PortalCreateEvent").map((event) => String(event.cancelled));
}

/** `nether_portal` blocks in the frame's interior now. */
export async function portalBlocks(env: E2eEnv, frame: Frame): Promise<number> {
  const { interior } = boxes(frame);
  return env.count("nether_portal", interior[0], interior[1], worldName(frame.dimension));
}

/**
 * How long a "no portal appears" check watches: the portal is made inside the ignition, so a
 * second is far more than a late creation would need.
 */
export const PORTAL_WINDOW_MS = 1_000;

/** The portal delay of a creative player is one tick; a trip is decided within this time. */
export const TRIP_WINDOW_MS = 3_000;

/** What happened to a player moved into an overworld portal. */
export interface Trip {
  readonly arrived: boolean;
  /** Where the player stands afterwards, in blocks of the world he is in. */
  readonly world: string | undefined;
  readonly x: number | undefined;
  readonly z: number | undefined;
  /** `cancelled=` of every `PortalCreateEvent` of the trip, after all listeners ran. */
  readonly events: readonly string[];
}

/**
 * Moves `bot` (in creative mode, so the portal delay is one tick) to `at`, which must be inside a
 * lit overworld portal, and watches for him to reach the nether.
 */
export async function travel(
  env: E2eEnv,
  bot: string,
  at: readonly [number, number, number],
): Promise<Trip> {
  const mark = env.server.mark();
  await env.teleport(bot, ...at, { world: OVERWORLD });
  const arrived = await env.waitUntil(
    async () => (await env.position(bot))?.world === NETHER,
    TRIP_WINDOW_MS,
  );
  const position = await env.position(bot);
  return {
    arrived,
    world: position?.world,
    x: position?.x,
    z: position?.z,
    events: portalEventsSince(env, mark),
  };
}

/** `nether_portal` blocks of the nether in the square of nether blocks `[from, to]` on x and z. */
export function netherPortals(env: E2eEnv, from: number, to: number): Promise<number> {
  return env.count("nether_portal", [from, 0, from], [to, 127, to], NETHER_NAME);
}
