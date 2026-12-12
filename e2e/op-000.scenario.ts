import { scenario } from "@okocraft/paper-e2e";
import { NETHER_NAME } from "./support.ts";

/** A failure after the enable line would be logged within this time. */
const LATE_ERROR_WINDOW_MS = 1_000;

export default scenario({
  id: "OP-000",
  title: "OOFPortalCanceller enables and a player can join",
  bots: ["Alice"],
  async run(env, t) {
    const logged = () => env.server.lines.filter((line) => line.includes("OOFPortalCanceller"));
    // The plugin only acts in `<level>_nether`; a renamed world would make every negative check
    // of the suite fail for a reason that has nothing to do with the rule, so the name is asserted once here.
    const obsidianAtOrigin = await env.count("obsidian", [0, 64, 0], [0, 64, 0], NETHER_NAME);
    t.check({
      key: "enabled",
      title: "OOFPortalCanceller is enabled and the nether world has the name it acts on",
      observed: { pluginLines: logged(), obsidianAtOrigin },
      expect: {
        "the plugin was enabled once":
          logged().filter((l) => l.includes("Enabling OOFPortalCanceller")).length === 1,
        "the nether world world_nether answers a block count": Number.isInteger(obsidianAtOrigin),
      },
    });
    await t.checkAbsent({
      key: "no-failure",
      title: "OOFPortalCanceller logs no error and is not disabled again",
      control: "enabled",
      window: {
        ms: LATE_ERROR_WINDOW_MS,
        reason: "a failure would be logged within this window",
      },
      observe: () => ({ pluginLines: logged() }),
      expect: ({ pluginLines }) => ({
        "no plugin line is an error": pluginLines.every((l) => !/\b(ERROR|SEVERE)\b/.test(l)),
        "the plugin is not disabled": pluginLines.every((l) => !l.includes("Disabling")),
      }),
    });
  },
});
