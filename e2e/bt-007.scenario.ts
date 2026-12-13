import { scenario } from "@okocraft/paper-e2e";
import {
  type Frame,
  NETHER,
  OVERWORLD,
  PORTAL_CREATE_EVENT,
  PORTAL_WINDOW_MS,
  ignite,
  netherPortals,
  travel,
} from "./support.ts";

/** Limits [-50, 50). */
const BORDER_SIZE = 100;
/**
 * The plugin keeps the column of the portal 2 nether blocks inside the limits (-4..3); the portal
 * blocks reach one block further along the axis (-4..4). Nether blocks -6..5 are the ones whose
 * scaled centres lie inside the border at all. The searched square is far wider than the game's
 * creation radius (16), but a portal beyond it is not looked for.
 */
const INSIDE_BLOCKS = [-4, 4] as const;
const SEARCHED_BLOCKS = [-30, 30] as const;

/** A player at x = 11.5 is well inside the border; the game builds his nether portal up to 16 blocks from 11.5 / 8 = 1.4. */
const PORTAL: Frame = { dimension: "overworld", plane: "x", at: 11, start: -2 };
const INSIDE_PORTAL = [11.5, -58, 0.5] as const;

export default scenario({
  id: "BT-007",
  title: "A player inside the border is not refused his trip and arrives at a portal inside it",
  bots: ["Alice"],
  async run(env, t) {
    await env.server.runUntil("minecraft:gamemode creative Alice", /game mode/);
    await env.forceload([0, -20], [20, 20], { world: OVERWORLD });
    await env.forceload([-30, -30], [30, 30], { world: NETHER });
    await env.setWorldBorder({ size: BORDER_SIZE, center: [0, 0] });
    await env.listen(PORTAL_CREATE_EVENT);
    await ignite(env, PORTAL);

    await t.step("Alice is moved into the overworld portal", async () => {
      const alice = env.bot("Alice");
      alice.clear(); // the game mode change was told to Alice; only the trip counts
      const trip = await travel(env, "Alice", INSIDE_PORTAL);
      const inside = await netherPortals(env, ...INSIDE_BLOCKS);
      const searched = await netherPortals(env, ...SEARCHED_BLOCKS);
      t.check({
        key: "arrives",
        title: "Alice reaches the nether through a portal built inside the border",
        observed: { trip, inside, searched, messages: alice.received().messages },
        expect: {
          "Alice is in the nether": trip.arrived,
          "the portal was created, not cancelled": trip.events.join() === "false",
          "a nether portal was built": inside > 0,
          "Alice stands where the border allows":
            trip.x !== undefined &&
            trip.z !== undefined &&
            Math.abs(trip.x * 8) < BORDER_SIZE / 2 &&
            Math.abs(trip.z * 8) < BORDER_SIZE / 2,
        },
      });
      await t.checkAbsent({
        key: "none-outside",
        title: "No portal block was built where its scaled position lies outside the border",
        control: "arrives",
        window: { ms: PORTAL_WINDOW_MS, reason: "the portal is built within the trip" },
        observe: async () => ({
          inside: await netherPortals(env, ...INSIDE_BLOCKS),
          searched: await netherPortals(env, ...SEARCHED_BLOCKS),
        }),
        expect: ({ inside: within, searched: all }) => ({
          "every portal block within 30 nether blocks lies inside": all === within,
        }),
      });
    });
  },
});
