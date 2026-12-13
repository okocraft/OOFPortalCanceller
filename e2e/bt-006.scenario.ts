import { scenario } from "@okocraft/paper-e2e";
import {
  type Frame,
  INTERIOR_BLOCKS,
  NETHER,
  PORTAL_CREATE_EVENT,
  PORTAL_WINDOW_MS,
  ignite,
  portalBlocks,
} from "./support.ts";

/** Overworld border size 200 centred on 0: the limits are [-100, 100). */
const BORDER_SIZE = 200;

/**
 * A portal's position is the centre of its blocks: a frame in the plane x = 12 stands at 12.5, which
 * scales to 100 (outside), and one at x = -13 stands at -12.5, which scales to -100 (inside). The
 * min corner of the blocks, 12 and -13, would scale to 96 (inside) and -104 (outside).
 */
const INSIDE_AT = -13;
const OUTSIDE_AT = 12;

const frame = (plane: "x" | "z", at: number): Frame => ({
  dimension: "nether",
  plane,
  at,
  start: -2,
});

export default scenario({
  id: "BT-006",
  title: "A portal is judged at the centre of its blocks, not at their min corner",
  bots: ["Alice"],
  async run(env, t) {
    await env.forceload([-20, -20], [20, 20], { world: NETHER });
    await env.setWorldBorder({ size: BORDER_SIZE, center: [0, 0] });
    await env.listen(PORTAL_CREATE_EVENT);

    const results = new Map<string, Awaited<ReturnType<typeof ignite>>>();
    const cases = [
      { name: "x = -13", frame: frame("x", INSIDE_AT) },
      { name: "z = -13", frame: frame("z", INSIDE_AT) },
      { name: "x = 12", frame: frame("x", OUTSIDE_AT) },
      { name: "z = 12", frame: frame("z", OUTSIDE_AT) },
    ];
    for (const c of cases) {
      await t.step(`A portal is lit in the nether at ${c.name}`, async () => {
        results.set(c.name, await ignite(env, c.frame));
      });
    }
    const of = (name: string) => results.get(name);
    const made = (name: string) =>
      of(name)?.portalBlocks === INTERIOR_BLOCKS && of(name)?.events.join() === "false";

    t.check({
      key: "inside",
      title: "Portals whose centre scales to the lower limit (-100) are created on each axis",
      observed: { "x = -13": of("x = -13"), "z = -13": of("z = -13") },
      expect: {
        "x = -13 is created": made("x = -13"),
        "z = -13 is created": made("z = -13"),
      },
    });
    const outside = cases.filter((c) => c.frame.at === OUTSIDE_AT);
    await t.checkAbsent({
      key: "outside",
      title:
        "Portals whose centre scales to the upper limit (100, excluded) are cancelled on each axis",
      control: "inside",
      window: { ms: PORTAL_WINDOW_MS, reason: "a portal would appear within the ignition" },
      observe: async () => ({
        portals: Object.fromEntries(
          await Promise.all(outside.map(async (c) => [c.name, await portalBlocks(env, c.frame)])),
        ),
        events: Object.fromEntries(outside.map((c) => [c.name, of(c.name)?.events])),
      }),
      expect: ({ portals, events }) => ({
        "x = 12 is cancelled": portals["x = 12"] === 0 && events["x = 12"]?.join() === "true",
        "z = 12 is cancelled": portals["z = 12"] === 0 && events["z = 12"]?.join() === "true",
      }),
    });
  },
});
