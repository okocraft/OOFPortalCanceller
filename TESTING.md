# Game Test Guidelines

## Scope

These tests cover the user-visible rule of OOFPortalCanceller on the current Paper runtime. A PASS means:

- A portal that is created in the nether is cancelled when its position scaled by 8 lies outside the world border of the paired overworld, and created otherwise.
- The decision follows the overworld border's size and centre (not the nether's own border) and the mean position of the centres of the portal's blocks, on both axes and both signs.
- Portals created in the overworld are not judged.
- A player's trip through an overworld portal is moved so that the portal the game builds lies inside the border: a player inside the border is not refused, and one near the edge arrives at a portal inside it. A player already outside the border, or a border too small to hold a portal, is refused and told why.
- The plugin enables once and logs no error.

The Baseline Smoke Tests below are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-009`). They run on a real Paper server with a bot player: build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`; see its [README](https://github.com/okocraft/public-ops/tree/main/paper-e2e)), or start the `E2E` workflow before a release.

How the cases work: a frame of obsidian is built by the console and lit with `setblock fire`, which fires `PortalCreateEvent` (`FIRE`). The final state of the event is read through the helper's `e2elisten`, and the result is read from the count of `nether_portal` blocks in the frame (6 when created, 0 when cancelled; the fire block stays after a cancel). A trip is a creative bot teleported into a lit overworld portal; the portals the game builds are counted in squares of the nether. Border centres are set with decimals (`worldborder center 0.0 0.0`; integers centre on the block, x.5). Borders are per world: the console's `worldborder` changes the overworld, and the nether's needs `execute in minecraft:the_nether run`. The border's limits are `[min, max)`.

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
The same portal whose scaled position lies outside the overworld's border is cancelled: no portal block appears; a player who caused the creation is told why. This applies to lit portals (`FIRE`) and to portals the game builds for something other than a player's trip. For a player's trip the plugin acts earlier (CB-006), so that the portal the game builds is not cancelled, or the trip is refused before anything is built.

Importance:
This is the plugin's purpose.

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### CB-003: Border centre and size, and the mean of the blocks

Description:
The decision reads the overworld's border (centre and size) at the time of the event, not the nether's own border, and judges a portal by its centre (the mean of its blocks' centres: a block at x stands at x + 0.5), so a frame partly beyond the limit is judged by its centre, not by the lit block or an edge block.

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

### CB-006: A player's trip is moved inside the border

Description:
When a player enters an overworld portal and the game is about to build the nether portal, the plugin moves the destination and shrinks the creation and search radii so that every portal the game can build or reuse lies inside the overworld border when scaled by 8 (the portal's column is kept 2 nether blocks inside the limits, deliberately more than the mean needs); the player is then not refused only because the game would have picked a place up to 16 nether blocks (128 overworld blocks) away. A player who is already outside the border is refused with "you cannot use a portal while you are outside the world border", and a border too small to hold a portal refuses with "the portal could not be created because it would be outside the world border"; both messages exist in English and Japanese and nothing is built. A player outside the border was refused before too, but silently and only when the game happened to pick a place outside; now he is always refused and told.

Importance:
A player standing well inside the border must be able to travel; a refusal without a reason looks like a bug.

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`
- `src/main/java/net/okocraft/oofportalcanceller/Messages.java`
- `src/main/resources/languages/ja.properties`

## Platform Dependency Points

### DP-001: `PortalCreateEvent`

Platform:
Paper | Bukkit API

Usage:
The plugin handles `PortalCreateEvent` (`ignoreCancelled = true`): `getWorld()`, `getBlocks()`, `getEntity()` and `setCancelled`. For a lit portal the blocks are the interior and the frame without corners; for a trip they are the portal and its frame. For a player's trip the event is only the fallback: the plugin first changes the destination in `PlayerPortalEvent` (DP-005).

Affected behaviors:
- CB-001
- CB-002
- CB-003
- CB-004
- CB-006

Regression risks:
- The event no longer fires for lit or travel portals, or no longer honors cancellation.
- The block list no longer covers the portal, so the judged position is wrong.

Relevant APIs / concepts:
- `PortalCreateEvent`, `BlockState`, event cancellation

Related code:
- `src/main/java/net/okocraft/oofportalcanceller/Main.java`

### DP-005: `PlayerPortalEvent`

Platform:
Paper | Bukkit API

Usage:
The plugin handles `PlayerPortalEvent` (`HIGHEST`, `ignoreCancelled = true`, so that the destination set by other plugins is the one judged) for `NETHER_PORTAL` trips: `getFrom()`, `getTo()`, `setTo`, `getCreationRadius`, `setCreationRadius`, `getSearchRadius`, `setSearchRadius` and `setCancelled`. The game builds the portal within the creation radius of the destination.

Affected behaviors:
- CB-006

Regression risks:
- The event stops carrying the destination or the creation radius, or the game stops honoring them.

Relevant APIs / concepts:
- `PlayerPortalEvent`, `PlayerTeleportEvent.TeleportCause`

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
`WorldBorder#isInside(Location)`, `getCenter` and `getSize` of the overworld; the position is built from the mean block-centre x and z times 8.

Affected behaviors:
- CB-001
- CB-002
- CB-003
- CB-006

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
`plugin.yml` declares the main class, `api-version` and `folia-supported`. The plugin has no commands or permissions. `languages/ja.properties` is bundled and the message files are written to the plugin folder.

Affected behaviors:
- CB-005
- CB-006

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

### BT-005: A player outside the border is refused his trip and told why

Purpose:
Show the real travel path for a player who stands outside the border, with a positive control in the same run.

Setup:
1. Log in test players A and B in creative mode.
2. Set the overworld border to size 100.
3. Light overworld portals at x = 300 and x = -300 (outside the border; the plugin does not judge the overworld).

Operation:
1. Move A into the portal at x = 300 and watch the trip.
2. Enlarge the border to size 1000 and move B into the portal at x = -300 (an independent portal, so that the control does not depend on step 1).

Pass criteria:
- Step 1: A stays in the overworld, the game builds no portal (no portal-creation event, no nether portal block around x = 37), and A receives the "you cannot use a portal while you are outside the world border" message once.
- Step 2 (control): B reaches the nether, the first event is not cancelled and a nether portal is built around x = -37.

Covers:
- CB-002
- CB-006
- DP-001
- DP-005

### BT-006: A portal is judged at the centre of its blocks

Purpose:
Show that the judged position is the centre of the portal's blocks, not their min corner (a 4-block shift once scaled).

Setup:
1. Log in test player A.
2. Set the overworld border to size 200 centred on (0, 0): limits `[-100, 100)`.

Operation:
1. Light a frame in the plane x = -13 and in the plane z = -13 (centre -12.5, scaled -100).
2. Light a frame in the plane x = 12 and in the plane z = 12 (centre 12.5, scaled 100; the min corner 12 would scale to 96).

Pass criteria:
- Step 1: both are created (the lower limit is included; the min corner -13 would scale to -104).
- Step 2: both are cancelled (the upper limit is excluded).

Covers:
- CB-001
- CB-002
- CB-003
- DP-001
- DP-003

### BT-007: A player inside the border is not refused his trip

Purpose:
Show that a player well inside the border arrives, and that the portal the game builds for him lies inside the border (before the fix the game picked a place up to 16 nether blocks away, and the portal was cancelled).

Setup:
1. Log in test player A in creative mode.
2. Set the overworld border to size 100: limits `[-50, 50)`.
3. Light an overworld portal at x = 11.

Operation:
1. Move A into the portal (he stands at x = 11.5, which scales to 1.4 in the nether) and watch the trip.

Pass criteria:
- A reaches the nether, the portal creation is not cancelled, and a nether portal is built.
- Every nether portal block in a wide area (30 blocks around the origin) lies in the nether blocks -4 to 4 on both axes (the column range 2 inside the limits, plus the portal's width), and A stands inside the border when scaled.

Covers:
- CB-006
- DP-001
- DP-003
- DP-005

### BT-008: A trip from near the border edge is moved inside the border

Purpose:
Show that a player 2.5 blocks inside the edge arrives at a portal inside the border: the destination is moved and the creation radius shrunk.

Setup:
1. Log in test players A and B in creative mode.
2. Set the overworld border to size 100.
3. Light overworld portals at x = 47 (east edge) and z = -47 (north edge).

Operation:
1. Move A into the east portal and B into the north portal.

Pass criteria:
- Both reach the nether, A's portal creation is not cancelled, and portal blocks exist inside the border.
- Both players got their own portal (the clamped destinations are about 6 blocks apart and the search radius is 0 at the edge), and no portal block exists in the wide nether area outside nether blocks -4 to 4 (control: both arrived).

Covers:
- CB-006
- DP-001
- DP-005

### BT-009: A border too small to hold a portal refuses the trip and tells the player

Purpose:
Show the refusal that has no place to build, and that it is explained.

Setup:
1. Log in test players A and B in creative mode.
2. Set the overworld border to size 20.
3. Light overworld portals at x = 0 and x = 20.

Operation:
1. Move A into the portal at x = 0.
2. Enlarge the border to size 200 and move B into the portal at x = 20 (an independent portal).

Pass criteria:
- Step 1: A stays in the overworld, the game builds nothing, and A receives the "portal could not be created because it would be outside the world border" message once.
- Step 2 (control): B reaches the nether and the portal creation is not cancelled.

Covers:
- CB-006
- DP-005

## Not Automated

- A nether world without the `_nether` suffix, a missing overworld, `a_nether_nether`, a custom or end destination, and the case-insensitive world lookup: the test server has only `world` and `world_nether`.
- `ignoreCancelled` (another plugin cancels first): the final state is the same cancelled event.
- CB-004 is shown as non-interference only: an overworld portal is created with or without the plugin, so BT-004 cannot fail on that part (its nether half does).
- The `PortalCreateEvent` fallback telling a player (`getEntity()` is a player only for a few creation paths) and the Japanese text: no bot path reaches them. A trip already stopped by `PlayerPortalEvent` is the only message the bots see. Other entities' portal trips (`EntityPortalEvent` is not handled; their portals are judged by the fallback only, so a mob near the edge can be refused although the player is not). A trip into an existing nether portal outside the allowed area (the search radius is shrunk by the same code path as the creation radius, which BT-008 exercises only through a radius of 0).
- The overworld environment guard on its own: the name pattern already rejects `world` (BT-004 shows only that overworld portals are not judged). Existing portals after the border shrinks (no code path). The exact border edge (Paper's `[min, max)`, not the plugin). The End platform. Folia thread ownership of the overworld border read (the helper plugin is Paper-only).
