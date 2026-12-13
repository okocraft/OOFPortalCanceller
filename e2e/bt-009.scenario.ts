import { scenario } from "@okocraft/paper-e2e";
import {
  type Frame,
  NETHER,
  OUTSIDE_BORDER_MESSAGE,
  OVERWORLD,
  PORTAL_CREATE_EVENT,
  TRIP_WINDOW_MS,
  ignite,
  netherPortals,
  portalEventsSince,
  travel,
} from "./support.ts";

/** Limits [-10, 10): too small for a portal, whose column keeps 2 nether blocks (16) from the edge. */
const TINY_BORDER = 20;
const LARGE_BORDER = 200;
const REFUSED: Frame = { dimension: "overworld", plane: "x", at: 0, start: -2 };
const CONTROL: Frame = { dimension: "overworld", plane: "x", at: 20, start: -2 };
const IN_REFUSED = [0.5, -58, 0.5] as const;
const IN_CONTROL = [20.5, -58, 0.5] as const;
const AWAY = [5.5, -60, 5.5] as const;

export default scenario({
  id: "BT-009",
  title: "A border too small to hold a portal refuses the trip and tells the player",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await env.server.runUntil("minecraft:gamemode creative Alice", /game mode/);
    await env.server.runUntil("minecraft:gamemode creative Bob", /game mode/);
    await env.forceload([-10, -20], [30, 20], { world: OVERWORLD });
    await env.forceload([-30, -30], [30, 30], { world: NETHER });
    await env.setWorldBorder({ size: TINY_BORDER, center: [0, 0] });
    await env.listen(PORTAL_CREATE_EVENT);
    await ignite(env, REFUSED);
    await ignite(env, CONTROL);

    await t.step("Alice is moved into her portal, inside the tiny border", async () => {
      alice.clear();
      const mark = env.server.mark();
      await env.teleport("Alice", ...IN_REFUSED, { world: OVERWORLD });
      await t.checkAbsent({
        key: "refused",
        title: "Alice stays in the overworld, no portal is built and she is told why",
        control: "arrives",
        window: { ms: TRIP_WINDOW_MS, reason: "the trip is decided within the portal delay" },
        observe: async () => ({
          world: (await env.position("Alice"))?.world,
          events: portalEventsSince(env, mark),
          portals: await netherPortals(env, -30, 30),
          messages: alice.received().messages,
        }),
        expect: ({ world, events, portals, messages }) => ({
          "Alice is still in the overworld": world === OVERWORLD,
          "the game built nothing": events.length === 0 && portals === 0,
          "Alice was told why, once":
            messages.filter((m) => m === OUTSIDE_BORDER_MESSAGE).length === 1,
        }),
      });
      await env.teleport("Alice", ...AWAY, { world: OVERWORLD });
    });

    await t.step("With the border enlarged, Bob is moved into the other portal", async () => {
      await env.setWorldBorder({ size: LARGE_BORDER, center: [0, 0] });
      const trip = await travel(env, "Bob", IN_CONTROL);
      t.check({
        key: "arrives",
        title: "With the border enlarged the same kind of trip works: Bob reaches the nether",
        observed: { trip },
        expect: {
          "Bob is in the nether": trip.arrived,
          "the portal event was not cancelled": trip.events.join() === "false",
        },
      });
    });
  },
});
