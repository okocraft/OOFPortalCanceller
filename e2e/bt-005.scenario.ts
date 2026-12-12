import { scenario } from "@okocraft/paper-e2e";
import {
  INTERIOR_BLOCKS,
  NETHER,
  OVERWORLD,
  forceload,
  ignite,
  listenPortalCreate,
  overworldBorder,
  portalEventsSince,
  type Frame,
} from "./support.ts";

/**
 * The portal is far outside a border of size 100, and the nether side is searched within 16
 * blocks of 300 / 8 = 37.5, which scales to 168..428: outside [-50, 50) and inside the enlarged
 * [-500, 500), wherever in that radius the game builds.
 */
const SMALL_BORDER = 100;
const LARGE_BORDER = 1_000;
const PORTAL: Frame = { dimension: "overworld", plane: "x", at: 300, start: -2 };
const INSIDE_PORTAL = [300.5, -58, 0.5] as const;
const NEXT_TO_PORTAL = [295.5, -58, 0.5] as const;
const NETHER_ARRIVAL_AREA = { from: [20, 0, -20], to: [60, 127, 20] } as const;

/** The portal delay of a creative player is one tick; the trip is decided within this time. */
const TRIP_WINDOW_MS = 3_000;

export default scenario({
  id: "BT-005",
  title: "A portal trip whose nether portal would lie outside the border is refused",
  bots: ["Alice"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await env.server.runUntil("gamemode creative Alice", /Set own game mode|game mode/);
    await forceload(env, "overworld", [290, -20], [310, 20]);
    await forceload(env, "nether", [20, -20], [60, 20]);
    await overworldBorder(env, SMALL_BORDER);
    await listenPortalCreate(env);
    const lit = await ignite(env, PORTAL);
    t.check({
      key: "lit",
      title:
        "The overworld portal outside the border is lit (the plugin does not judge the overworld)",
      observed: { lit },
      expect: { "the portal blocks exist": lit.portalBlocks === INTERIOR_BLOCKS },
    });

    const netherPortals = () =>
      env.count("nether_portal", NETHER_ARRIVAL_AREA.from, NETHER_ARRIVAL_AREA.to, "world_nether");
    const enter = async () => {
      const mark = env.server.lines.length;
      await env.teleport("Alice", ...INSIDE_PORTAL, { world: OVERWORLD });
      return mark;
    };

    await t.step("Alice is moved into the portal with the small border", async () => {
      alice.clear(); // the game mode change was told to Alice; only the trip counts
      const mark = await enter();
      await t.checkAbsent({
        key: "refused",
        title:
          "With the small border the trip is refused: Alice stays in the overworld and no nether portal is built",
        control: "arrives",
        window: { ms: TRIP_WINDOW_MS, reason: "the trip is decided within the portal delay" },
        observe: async () => ({
          world: (await env.position("Alice"))?.world,
          events: portalEventsSince(env, mark),
          portals: await netherPortals(),
          messages: alice.received().messages,
        }),
        expect: ({ world, events, portals, messages }) => ({
          "the portal creation was cancelled":
            events.length > 0 && events.every((e) => e === "true"),
          "Alice is still in the overworld": world === OVERWORLD,
          "no nether portal block exists": portals === 0,
          "Alice was told nothing": messages.length === 0,
        }),
      });
    });

    await t.step("The border grows, Alice leaves the portal and enters it again", async () => {
      await overworldBorder(env, LARGE_BORDER);
      await env.teleport("Alice", ...NEXT_TO_PORTAL, { world: OVERWORLD });
      const mark = await enter();
      const arrived = await env.waitUntil(
        async () => (await env.position("Alice"))?.world === NETHER,
        TRIP_WINDOW_MS,
      );
      const events = portalEventsSince(env, mark);
      const portals = await netherPortals();
      t.check({
        key: "arrives",
        title: "With the border enlarged the same trip works: Alice reaches the nether",
        observed: { arrived, events, portals },
        expect: {
          "Alice is in the nether": arrived,
          "the first portal event was not cancelled": events[0] === "false",
          "a nether portal was built": portals > 0,
        },
      });
    });
  },
});
