# Game Test Guidelines

## Scope

These tests cover the user-visible rule of OOFPortalCanceller on the current Paper runtime. A PASS means:

- A portal that is created in the nether is cancelled when its position scaled by 8 lies outside the world border of the paired overworld, and created otherwise.
- The decision follows the overworld border's size and centre (not the nether's own border) and the mean position of the portal's blocks, on both axes and both signs.
- Portals created in the overworld are not judged.
- A trip through an overworld portal that would need a nether portal outside the border is refused.
- The plugin enables once and logs no error.

The Baseline Smoke Tests below are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-005`). They run on a real Paper server with a bot player: build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`; see its [README](https://github.com/okocraft/public-ops/tree/main/paper-e2e)), or start the `E2E` workflow before a release.

How the cases work: a frame of obsidian is built by the console and lit with `setblock fire`, which fires `PortalCreateEvent` (`FIRE`). The final state of the event is read through the helper's `e2elisten`, and the result is read from the count of `nether_portal` blocks in the frame (6 when created, 0 when cancelled; the fire block stays after a cancel). Border centres are set with decimals (`worldborder center 0.0 0.0`; integers centre on the block, x.5). Borders are per world: the console's `worldborder` changes the overworld, and the nether's needs `execute in minecraft:the_nether run`. The border's limits are `[min, max)`.

## Core Behaviors

### CB-001: Portals inside the border are created

Description:
In a nether world named `<name>_nether` whose overworld `<name>` exists, a portal whose mean block position scaled by 8 lies inside the overworld's world border is created normally.

Importance:
The plugin must not stop legitimate portals.

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### CB-002: Portals outside the border are cancelled

Description:
The same portal whose scaled position lies outside the overworld's border is cancelled: no portal block appears and nothing is announced. This applies to lit portals (`FIRE`) and to the portal the game would build for a travelling player, where the player simply stays where he is.

Importance:
This is the plugin's purpose.

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### CB-003: Border centre and size, and the mean of the blocks

Description:
The decision reads the overworld's border (centre and size) at the time of the event, not the nether's own border, and judges a portal by its centre (the mean of its block positions), so a frame partly beyond the limit is judged by its centre, not by the lit block or an edge block.

Importance:
A decision based on the wrong border or on one block would cancel or allow the wrong portals.

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### CB-004: Only the nether is judged

Description:
Portals created in the overworld are not cancelled, even outside the overworld border.

Importance:
Overworld portals must keep working.

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### CB-005: Plugin loads

Description:
The plugin enables once without errors and needs no configuration; the nether world is named `world_nether`, the name the plugin acts on.

Importance:
If the nether were renamed, the plugin would not act and every negative case would fail for a reason that has nothing to do with the rule; OP-000 names the cause.

Related code:
- `src/main/resources/plugin.yml`

## Platform Dependency Points

### DP-001: `PortalCreateEvent`

Platform:
Paper | Bukkit API

Usage:
The plugin handles `PortalCreateEvent` (`ignoreCancelled = true`): `getWorld()`, `getBlocks()` and `setCancelled`. For a lit portal the blocks are the interior and the frame without corners; for a trip they are the portal and its frame.

Affected behaviors:
- CB-001
- CB-002
- CB-003
- CB-004

Regression risks:
- The event no longer fires for lit or travel portals, or no longer honors cancellation.
- The block list no longer covers the portal, so the judged position is wrong.

Relevant APIs / concepts:
- `PortalCreateEvent`, `BlockState`, event cancellation

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### DP-002: World naming and environment

Platform:
Paper | Bukkit API

Usage:
`World#getEnvironment`, `World#getName` matched against `(.+)_nether`, `Server#getWorld(String)`.

Affected behaviors:
- CB-001
- CB-004
- CB-005

Regression risks:
- The default nether world is no longer named `<level>_nether`.

Relevant APIs / concepts:
- `World.Environment.NETHER`

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### DP-003: World border

Platform:
Paper | Bukkit API

Usage:
`WorldBorder#isInside(Location)` of the overworld, built from the mean block x and z times 8.

Affected behaviors:
- CB-001
- CB-002
- CB-003

Regression risks:
- Border centre, size or edge semantics (`[min, max)`) change.

Relevant APIs / concepts:
- `WorldBorder`

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### DP-004: Plugin metadata and loading

Platform:
Paper | Bukkit API

Usage:
`plugin.yml` declares the main class, `api-version` and `folia-supported`. The plugin has no commands or permissions.

Affected behaviors:
- CB-005

Regression risks:
- The plugin fails to enable.

Relevant APIs / concepts:
- `plugin.yml`, `JavaPlugin`

Related code:
- `src/main/resources/plugin.yml`

## Baseline Smoke Tests

### OP-000: OOFPortalCanceller enables and a player can join

Purpose:
Verify that the plugin enables once on the current Paper runtime and that the nether world has the name the plugin acts on (the harness aborts when the player cannot join).

Pass criteria:
- The server log shows OOFPortalCanceller enabled once.
- A block count in `world_nether` answers (the world exists under that name).
- No error and no disable line for the plugin appears.

Covers:
- CB-005
- DP-002
- DP-004

### BT-001: Nether portals are created inside the overworld border and cancelled outside

Purpose:
Show the core rule on both axes and both signs, with a positive control in the same run.

Setup:
1. Log in test player A.
2. Set the overworld border to size 200 centred on (0, 0): limits `[-100, 100)`.
3. Forceload the nether area and register the event listener.

Operation:
1. Light a frame (fire on its lowest interior block) in the plane x = 11, -12, 13 and -14, and in the plane z = 11, -12, 13 and -14 (scaled 88, -96, 104 and -112; the other axis is at about -4).

Pass criteria:
- The four inside positions (11, -12 on x and z): the event is not cancelled and the interior holds 6 `nether_portal` blocks.
- The four outside positions (13, -14 on x and z): the event is cancelled and the interior holds no `nether_portal` block.

Covers:
- CB-001
- CB-002
- DP-001
- DP-002
- DP-003

### BT-002: The decision follows the overworld border's centre and size, not the nether's border

Purpose:
Show that the border is read at event time from the overworld.

Setup:
1. Log in test player A in creative mode (the border centre is far from it).
2. Set the overworld border to size 200 centred on (1000, 0): limits `[900, 1100)`.

Operation:
1. Light a frame at nether x = 125 (scaled 1000), then at nether x = 0 (scaled 0).
2. Centre the border back on (0, 0) and light the x = 0 frame again.
3. Set the nether's own border to size 20 and light a frame at nether x = 11 (scaled 88).
4. Shrink the overworld border to size 100 and light that frame again.

Pass criteria:
- Step 1: the x = 125 portal is created; the x = 0 portal is cancelled.
- Step 2: the same frame is now created.
- Step 3: the frame is created although it lies outside the nether's own border.
- Step 4: the same frame is now cancelled (88 is outside `[-50, 50)`).

Covers:
- CB-003
- DP-001
- DP-003

### BT-003: A portal is judged by the mean position of its blocks

Purpose:
Show that the mean of the block positions decides, not an extreme block or the fire block.

Setup:
1. Log in test player A.
2. Set the overworld border to size 100: limits `[-50, 50)`.

Operation:
1. Light a frame 4 wide along x at z = -3 with its first block at x = 4 (mean x 5.5, scaled 44; its outermost block x = 7 scales to 56).
2. Light a frame at z = 3 with its first block at x = 5 (mean x 6.5, scaled 52; its fire block x = 6 scales to 48).

Pass criteria:
- Step 1: created although one frame block scaled lies outside the border.
- Step 2: cancelled although the fire block scaled lies inside the border.

Covers:
- CB-003
- DP-001
- DP-003

### BT-004: Only portals of the nether are judged

Purpose:
Show that a portal lit in the overworld outside the overworld border is created, and that the same case in the nether is cancelled.

Setup:
1. Log in test player A.
2. Set the overworld border to size 100.

Operation:
1. Light a frame in the overworld at x = 200.
2. Light a frame in the nether at x = 25 (scaled 200).

Pass criteria:
- Overworld: the event is not cancelled and the portal is created.
- Nether: the event is cancelled and no portal block exists.

Covers:
- CB-004
- DP-001
- DP-002

### BT-005: A portal trip whose nether portal would lie outside the border is refused

Purpose:
Show the real travel path: the portal creation of a trip, not of a lit frame.

Setup:
1. Log in test players A and B in creative mode.
2. Set the overworld border to size 100.
3. Light overworld portals at x = 300 and x = -300 (outside the border; the plugin does not judge the overworld).

Operation:
1. Move A into the portal at x = 300 and watch the trip.
2. Enlarge the border to size 1000 and move B into the portal at x = -300 (an independent portal, so that the control does not depend on step 1).

Pass criteria:
- Step 1: every portal-creation event of the trip is cancelled, A stays in the overworld, no nether portal block is built around x = 37, and A receives no message.
- Step 2 (control): B reaches the nether, the first event is not cancelled and a nether portal is built around x = -37.

Covers:
- CB-001
- CB-002
- DP-001

## Not Automated

- A nether world without the `_nether` suffix, a missing overworld, `a_nether_nether`, a custom or end destination, and the case-insensitive world lookup: the test server has only `world` and `world_nether`.
- `ignoreCancelled` (another plugin cancels first): the final state is the same cancelled event.
- CB-004 is shown as non-interference only: an overworld portal is created with or without the plugin, so BT-004 cannot fail on that part (its nether half does).
- The overworld environment guard on its own: the name pattern already rejects `world` (BT-004 shows only that overworld portals are not judged). Existing portals after the border shrinks (no code path). The exact border edge (Paper's `[min, max)`, not the plugin). The End platform. Folia thread ownership of the overworld border read (the helper plugin is Paper-only).

## Held cases (suspected bugs)

These are not automated: a test would have to conform to the suspected behavior.

### H-1: A player inside the border can be refused his portal trip

Code: `Main.java` judges the nether portal that the game is about to build, scaled by 8. The game builds it up to `portal-create-radius` (16) blocks away from the point that matches the player, so a player standing inside the overworld border (limits about `[-50, 50)`) at x = 11.5 was refused: the `NETHER_PAIR` event was cancelled and the player stayed in the overworld. Without the plugin he arrived at nether x = -9.5, z = -5.5 (scaled about -76). Expected: the trip is judged by the traveller's position, or the player is told why it is refused.

### H-2: The mean uses block min corners (low, unsure)

`Main.java` averages integer block coordinates, which are the min corners, so the judged position is 4 overworld blocks lower than the portal's real centre. A frame in the plane x = 12 is judged 96 although its centre is 100; at x = -13 it is judged -104 although the centre -100 lies inside `[-100, 100)`. The cases use positions that agree under both readings.
