import { scenario } from "@okocraft/paper-e2e";
import {
  type Frame,
  INTERIOR_BLOCKS,
  NETHER,
  OVERWORLD,
  PORTAL_CREATE_EVENT,
  forceloadArea,
  PORTAL_WINDOW_MS,
  ignite,
  portalBlocks,
} from "./support.ts";

/** Overworld border size 100: the limits are [-50, 50). The nether frame scales to x = 200, the overworld frame stands at x = 200. */
const BORDER_SIZE = 100;
const IN_NETHER: Frame = { dimension: "nether", plane: "x", at: 25, start: -2 };
const IN_OVERWORLD: Frame = { dimension: "overworld", plane: "x", at: 200, start: -2 };

export default scenario({
  id: "BT-004",
  title: "Only portals of the nether are judged against the overworld border",
  bots: ["Alice"],
  async run(env, t) {
    await forceloadArea(env, [15, -20], [35, 20], NETHER);
    await forceloadArea(env, [190, -20], [210, 20], OVERWORLD);
    await env.setWorldBorder({ size: BORDER_SIZE, center: [0, 0] });
    await env.listen(PORTAL_CREATE_EVENT);

    await t.step(
      "A portal is lit outside the border in the overworld and at the same scaled position in the nether",
      async () => {
        const overworld = await ignite(env, IN_OVERWORLD);
        const nether = await ignite(env, IN_NETHER);
        t.check({
          key: "overworld",
          title: "A portal lit in the overworld outside the overworld border is created",
          observed: { overworld },
          expect: {
            "the portal blocks exist": overworld.portalBlocks === INTERIOR_BLOCKS,
            "the event was not cancelled": overworld.events.join() === "false",
          },
        });
        await t.checkAbsent({
          key: "nether",
          title: "The nether portal at the same scaled position is cancelled",
          control: "overworld",
          window: { ms: PORTAL_WINDOW_MS, reason: "a portal would appear within the ignition" },
          observe: async () => ({
            events: nether.events,
            portals: await portalBlocks(env, IN_NETHER),
          }),
          expect: ({ events, portals }) => ({
            "the event was cancelled": events.join() === "true",
            "no portal block exists": portals === 0,
          }),
        });
      },
    );
  },
});
