import { scenario } from "@okocraft/paper-e2e";
import {
  type Frame,
  INTERIOR_BLOCKS,
  NETHER,
  NETHER_NAME,
  OVERWORLD,
  PLAYER_OUTSIDE_BORDER_MESSAGE,
  PORTAL_CREATE_EVENT,
  TRIP_WINDOW_MS,
  ignite,
  portalEventsSince,
} from "./support.ts";

/**
 * Both portals are far outside a border of size 100, so the player standing in the first one is outside it. The nether side is searched within 16 blocks
 * of 300 / 8 = 37.5 (21.5..53.5), which scales to 172..428: outside [-50, 50) and inside the
 * enlarged [-500, 500), wherever in that radius the game builds. The mirror portal is at -300.
 */
const SMALL_BORDER = 100;
const LARGE_BORDER = 1_000;
const REFUSED_PORTAL: Frame = { dimension: "overworld", plane: "x", at: 300, start: -2 };
const CONTROL_PORTAL: Frame = { dimension: "overworld", plane: "x", at: -300, start: -2 };
const INSIDE_REFUSED = [300.5, -58, 0.5] as const;
const AWAY_FROM_PORTALS = [0.5, -60, 0.5] as const;
const INSIDE_CONTROL = [-299.5, -58, 0.5] as const;
const REFUSED_AREA = { from: [16, 0, -24], to: [60, 127, 24] } as const;
const CONTROL_AREA = { from: [-60, 0, -24], to: [-16, 127, 24] } as const;

export default scenario({
  id: "BT-005",
  title: "A player outside the border is refused his trip and told why",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await env.server.runUntil("minecraft:gamemode creative Alice", /game mode/);
    await env.server.runUntil("minecraft:gamemode creative Bob", /game mode/);
    await env.forceload([290, -20], [310, 20], { world: OVERWORLD });
    await env.forceload([-310, -20], [-290, 20], { world: OVERWORLD });
    await env.forceload([16, -24], [60, 24], { world: NETHER });
    await env.forceload([-60, -24], [-16, 24], { world: NETHER });
    await env.setWorldBorder({ size: SMALL_BORDER, center: [0, 0] });
    await env.listen(PORTAL_CREATE_EVENT);
    const lit = await ignite(env, REFUSED_PORTAL);
    const litControl = await ignite(env, CONTROL_PORTAL);
    t.check({
      key: "lit",
      title:
        "The overworld portals outside the border are lit (the plugin does not judge the overworld)",
      observed: { lit, litControl },
      expect: {
        "the first portal blocks exist": lit.portalBlocks === INTERIOR_BLOCKS,
        "the second portal blocks exist": litControl.portalBlocks === INTERIOR_BLOCKS,
      },
    });

    const portalsIn = (area: {
      from: readonly [number, number, number];
      to: readonly [number, number, number];
    }) => env.count("nether_portal", area.from, area.to, NETHER_NAME);

    await t.step("Alice is moved into the first portal with the small border", async () => {
      alice.clear(); // the game mode change was told to Alice; only the trip counts
      const mark = env.server.mark();
      await env.teleport("Alice", ...INSIDE_REFUSED, { world: OVERWORLD });
      await t.checkAbsent({
        key: "refused",
        title:
          "With the small border the trip is refused: Alice stays in the overworld and no nether portal is built",
        control: "arrives",
        window: { ms: TRIP_WINDOW_MS, reason: "the trip is decided within the portal delay" },
        observe: async () => ({
          world: (await env.position("Alice"))?.world,
          events: portalEventsSince(env, mark),
          portals: await portalsIn(REFUSED_AREA),
          messages: alice.received().messages,
        }),
        expect: ({ world, events, portals, messages }) => ({
          "the game built no portal, so no portal-creation event was called": events.length === 0,
          "Alice is still in the overworld": world === OVERWORLD,
          "no nether portal block exists": portals === 0,
          "Alice was told why, once":
            messages.filter((m) => m === PLAYER_OUTSIDE_BORDER_MESSAGE).length === 1,
        }),
      });
      // Standing in a refused portal must not turn into a trip once the border grows.
      await env.teleport("Alice", ...AWAY_FROM_PORTALS, { world: OVERWORLD });
    });

    await t.step("With the border enlarged, Bob is moved into the second portal", async () => {
      await env.setWorldBorder({ size: LARGE_BORDER, center: [0, 0] });
      const mark = env.server.mark();
      await env.teleport("Bob", ...INSIDE_CONTROL, { world: OVERWORLD });
      const arrived = await env.waitUntil(
        async () => (await env.position("Bob"))?.world === NETHER,
        TRIP_WINDOW_MS,
      );
      const events = portalEventsSince(env, mark);
      const portals = await portalsIn(CONTROL_AREA);
      const aliceMessages = alice.received().messages;
      t.check({
        key: "arrives",
        title: "With the border enlarged the same kind of trip works: Bob reaches the nether",
        observed: { arrived, events, portals, aliceMessages },
        expect: {
          "Bob is in the nether": arrived,
          "the first portal event was not cancelled": events[0] === "false",
          "a nether portal was built": portals > 0,
          "Alice, who is online, was told of Bob's advancement": aliceMessages.some((m) =>
            m.includes("Bob has made the advancement"),
          ),
        },
      });
    });
  },
});
