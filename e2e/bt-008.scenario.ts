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
/** Nether blocks the plugin lets a portal's blocks take (see BT-007). */
const INSIDE_BLOCKS = [-4, 4] as const;
const SEARCHED_BLOCKS = [-30, 30] as const;

/** Both players stand 2.5 blocks inside the edge, where the game would build up to 16 nether blocks (128) beyond it. */
const EAST: Frame = { dimension: "overworld", plane: "x", at: 47, start: -2 };
const NORTH: Frame = { dimension: "overworld", plane: "z", at: -47, start: -2 };
const IN_EAST = [47.5, -58, 0.5] as const;
const IN_NORTH = [0.5, -58, -46.5] as const;

export default scenario({
  id: "BT-008",
  title: "A trip from near the border edge is moved inside the border",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    await env.server.runUntil("minecraft:gamemode creative Alice", /game mode/);
    await env.server.runUntil("minecraft:gamemode creative Bob", /game mode/);
    await env.forceload([40, -20], [55, 20], { world: OVERWORLD });
    await env.forceload([-20, -55], [20, -40], { world: OVERWORLD });
    await env.forceload([-30, -30], [30, 30], { world: NETHER });
    await env.setWorldBorder({ size: BORDER_SIZE, center: [0, 0] });
    await env.listen(PORTAL_CREATE_EVENT);
    await ignite(env, EAST);
    await ignite(env, NORTH);

    const trips = new Map<string, Awaited<ReturnType<typeof travel>>>();
    await t.step("Alice is moved into the east portal and Bob into the north one", async () => {
      trips.set("Alice", await travel(env, "Alice", IN_EAST));
      trips.set("Bob", await travel(env, "Bob", IN_NORTH));
    });
    const inside = await netherPortals(env, ...INSIDE_BLOCKS);
    const searched = await netherPortals(env, ...SEARCHED_BLOCKS);
    t.check({
      key: "arrive",
      title: "Both players reach the nether and a portal exists inside the border",
      observed: { trips: Object.fromEntries(trips), inside, searched },
      expect: {
        "Alice is in the nether": trips.get("Alice")?.arrived === true,
        "Bob is in the nether": trips.get("Bob")?.arrived === true,
        "Alice's portal was created, not cancelled": trips.get("Alice")?.events.join() === "false",
        "no portal creation of Bob was cancelled":
          trips.get("Bob")?.events.every((e) => e === "false") === true,
        "portal blocks exist inside the border": inside > 0,
      },
    });
    await t.checkAbsent({
      key: "none-outside",
      title: "No portal block was built where its scaled position lies outside the border",
      control: "arrive",
      window: { ms: PORTAL_WINDOW_MS, reason: "the portals are built within the trips" },
      observe: async () => ({
        inside: await netherPortals(env, ...INSIDE_BLOCKS),
        searched: await netherPortals(env, ...SEARCHED_BLOCKS),
      }),
      expect: ({ inside: within, searched: all }) => ({
        "every portal block within 30 nether blocks lies inside": all === within,
      }),
    });
  },
});
