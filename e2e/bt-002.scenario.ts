import { scenario } from "@okocraft/paper-e2e";
import {
  INTERIOR_BLOCKS,
  PORTAL_WINDOW_MS,
  forceload,
  ignite,
  listenPortalCreate,
  netherBorder,
  overworldBorder,
  portalBlocks,
  portalEventsSince,
  type Frame,
} from "./support.ts";

/** Overworld border size 200: [900, 1100) when centred on x = 1000, [-100, 100) on 0 (centres are given as x.0, as the command otherwise centres on the block, x.5). */
const BORDER_SIZE = 200;
const NETHER_BORDER_SIZE = 20;

const frame = (at: number): Frame => ({ dimension: "nether", plane: "x", at, start: -2 });
/** Scaled by 8: 1000, 0 and 88. */
const AT_BORDER_CENTRE = frame(125);
const AT_ORIGIN = frame(0);
const OUTSIDE_NETHER_BORDER = frame(11);

export default scenario({
  id: "BT-002",
  title: "The decision follows the overworld border's centre and size, not the nether's border",
  bots: ["Alice"],
  async run(env, t) {
    await env.server.runUntil("gamemode creative Alice", /Set own game mode|game mode/);
    await forceload(env, "nether", [-20, -20], [20, 20]);
    await forceload(env, "nether", [110, -20], [140, 20]);
    await listenPortalCreate(env);
    await overworldBorder(env, BORDER_SIZE, [1000, 0]);

    await t.step("A portal at the border centre and one at nether x = 0 are lit", async () => {
      const created = await ignite(env, AT_BORDER_CENTRE);
      const origin = await ignite(env, AT_ORIGIN);
      t.check({
        key: "centre",
        title: "With the border centred on x = 1000, a portal scaled to 1000 is created",
        observed: { created },
        expect: {
          "the portal blocks exist": created.portalBlocks === INTERIOR_BLOCKS,
          "the event was not cancelled": created.events.join() === "false",
        },
      });
      await t.checkAbsent({
        key: "centre-outside",
        title: "With the border centred on x = 1000, a portal scaled to 0 is cancelled",
        control: "centre",
        window: { ms: PORTAL_WINDOW_MS, reason: "a portal would appear within the ignition" },
        observe: async () => ({
          events: portalEventsSince(env, origin.mark),
          portals: await portalBlocks(env, AT_ORIGIN),
        }),
        expect: ({ events, portals }) => ({
          "the event was cancelled": events.join() === "true",
          "no portal block exists": portals === 0,
        }),
      });
    });

    await t.step("The border is centred on 0 again and the same frame is lit again", async () => {
      await overworldBorder(env, BORDER_SIZE, [0, 0]);
      const again = await ignite(env, AT_ORIGIN);
      t.check({
        key: "moved",
        title: "After the border moved back to 0, the frame that was cancelled is created",
        observed: { again },
        expect: {
          "the portal blocks exist": again.portalBlocks === INTERIOR_BLOCKS,
          "the event was not cancelled": again.events.join() === "false",
        },
      });
    });

    await t.step("The nether border shrinks and a portal outside it is lit", async () => {
      const netherWidth = await netherBorder(env, NETHER_BORDER_SIZE);
      const outside = await ignite(env, OUTSIDE_NETHER_BORDER);
      t.check({
        key: "nether-border",
        title:
          "A portal outside the nether's own border but inside the overworld border is created",
        observed: { netherWidth, outside },
        expect: {
          "the nether border is 20 blocks wide": netherWidth === NETHER_BORDER_SIZE,
          "the portal blocks exist": outside.portalBlocks === INTERIOR_BLOCKS,
          "the event was not cancelled": outside.events.join() === "false",
        },
      });
    });
  },
});
