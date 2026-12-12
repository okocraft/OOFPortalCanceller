import { scenario } from "@okocraft/paper-e2e";
import {
  INTERIOR_BLOCKS,
  forceload,
  ignite,
  listenPortalCreate,
  overworldBorder,
  PORTAL_WINDOW_MS,
  portalBlocks,
  portalEventsSince,
  type Frame,
} from "./support.ts";

/** Overworld border size 200 centred on 0: the limits are [-100, 100). */
const BORDER_SIZE = 200;

/**
 * Frame positions, chosen to agree whether the plugin's position (the mean of block corners) or
 * the portal's real centre (half a block further) is meant: 8 x 11 = 88, 8 x -12 = -96 inside;
 * 8 x 13 = 104, 8 x -14 = -112 outside.
 */
const INSIDE = [11, -12] as const;
const OUTSIDE = [13, -14] as const;

const frame = (plane: "x" | "z", at: number): Frame => ({
  dimension: "nether",
  plane,
  at,
  start: -2,
});

export default scenario({
  id: "BT-001",
  title: "Nether portals are created inside the overworld border and cancelled outside",
  bots: ["Alice"],
  async run(env, t) {
    await forceload(env, "nether", [-20, -20], [20, 20]);
    await overworldBorder(env, BORDER_SIZE);
    await listenPortalCreate(env);

    const cases = [
      { name: "x = 11", frame: frame("x", INSIDE[0]), created: true },
      { name: "x = -12", frame: frame("x", INSIDE[1]), created: true },
      { name: "z = 11", frame: frame("z", INSIDE[0]), created: true },
      { name: "z = -12", frame: frame("z", INSIDE[1]), created: true },
      { name: "x = 13", frame: frame("x", OUTSIDE[0]), created: false },
      { name: "x = -14", frame: frame("x", OUTSIDE[1]), created: false },
      { name: "z = 13", frame: frame("z", OUTSIDE[0]), created: false },
      { name: "z = -14", frame: frame("z", OUTSIDE[1]), created: false },
    ];
    const results = new Map<string, Awaited<ReturnType<typeof ignite>>>();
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
      title: "Portals whose scaled position is inside the border are created on each axis and sign",
      observed: {
        "x = 11": of("x = 11"),
        "x = -12": of("x = -12"),
        "z = 11": of("z = 11"),
        "z = -12": of("z = -12"),
      },
      expect: {
        "x = 11 is created": made("x = 11"),
        "x = -12 is created": made("x = -12"),
        "z = 11 is created": made("z = 11"),
        "z = -12 is created": made("z = -12"),
      },
    });
    const outside = cases.filter((c) => !c.created);
    await t.checkAbsent({
      key: "outside",
      title:
        "Portals whose scaled position is outside the border are cancelled on each axis and sign",
      control: "inside",
      window: { ms: PORTAL_WINDOW_MS, reason: "a portal would appear within the ignition" },
      observe: async () => ({
        portals: Object.fromEntries(
          await Promise.all(outside.map(async (c) => [c.name, await portalBlocks(env, c.frame)])),
        ),
        events: Object.fromEntries(
          outside.map((c) => [c.name, portalEventsSince(env, of(c.name)?.mark ?? 0)]),
        ),
      }),
      expect: ({ portals, events }) => ({
        "x = 13 is cancelled": portals["x = 13"] === 0 && events["x = 13"]?.join() === "true",
        "x = -14 is cancelled": portals["x = -14"] === 0 && events["x = -14"]?.join() === "true",
        "z = 13 is cancelled": portals["z = 13"] === 0 && events["z = 13"]?.join() === "true",
        "z = -14 is cancelled": portals["z = -14"] === 0 && events["z = -14"]?.join() === "true",
      }),
    });
  },
});
