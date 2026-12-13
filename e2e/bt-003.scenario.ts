import { scenario } from "@okocraft/paper-e2e";
import {
  type Frame,
  INTERIOR_BLOCKS,
  NETHER,
  PORTAL_CREATE_EVENT,
  forceloadArea,
  PORTAL_WINDOW_MS,
  ignite,
  portalBlocks,
} from "./support.ts";

/** Overworld border size 100: the limits are [-50, 50). */
const BORDER_SIZE = 100;

/**
 * Frames 4 wide along x, in the planes z = -3 and z = 3 so that they do not overlap. Fire goes on
 * the lowest-x interior block. The mean block x is 5.5 (scaled 44, inside) for start 4 although the
 * outermost frame block x = 7 scales to 56; it is 6.5 (scaled 52, outside) for start 5 although
 * the fire block x = 6 scales to 48.
 */
const MEAN_INSIDE: Frame = { dimension: "nether", plane: "z", at: -3, start: 4 };
const MEAN_OUTSIDE: Frame = { dimension: "nether", plane: "z", at: 3, start: 5 };

export default scenario({
  id: "BT-003",
  title: "A portal is judged by the mean position of its blocks",
  bots: ["Alice"],
  async run(env, t) {
    await forceloadArea(env, [-20, -20], [20, 20], NETHER);
    await env.setWorldBorder({ size: BORDER_SIZE, center: [0, 0] });
    await env.listen(PORTAL_CREATE_EVENT);

    await t.step("The frames with mean x 5.5 and 6.5 are lit", async () => {
      const inside = await ignite(env, MEAN_INSIDE);
      const outside = await ignite(env, MEAN_OUTSIDE);
      t.check({
        key: "mean-inside",
        title: "A frame with one block scaled outside the border but its mean inside is created",
        observed: { inside },
        expect: {
          "the portal blocks exist": inside.portalBlocks === INTERIOR_BLOCKS,
          "the event was not cancelled": inside.events.join() === "false",
        },
      });
      await t.checkAbsent({
        key: "mean-outside",
        title:
          "A frame with its mean scaled outside the border is cancelled although its fire block is inside",
        control: "mean-inside",
        window: { ms: PORTAL_WINDOW_MS, reason: "a portal would appear within the ignition" },
        observe: async () => ({
          events: outside.events,
          portals: await portalBlocks(env, MEAN_OUTSIDE),
        }),
        expect: ({ events, portals }) => ({
          "the event was cancelled": events.join() === "true",
          "no portal block exists": portals === 0,
        }),
      });
    });
  },
});
