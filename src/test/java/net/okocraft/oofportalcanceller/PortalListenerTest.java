package net.okocraft.oofportalcanceller;

import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.WorldBorder;
import org.bukkit.block.BlockState;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerPortalEvent;
import org.bukkit.event.player.PlayerTeleportEvent.TeleportCause;
import org.bukkit.event.world.PortalCreateEvent;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PortalListenerTest {

    private final Map<String, World> worlds = new HashMap<>();
    private final PortalListener listener = new PortalListener(this.worlds::get);

    /** An overworld "world" whose border is a square of the given size around the given centre; the border includes its lower edge and not its upper edge. */
    private World overworld(double centerX, double centerZ, double size) {
        var world = mock(World.class);
        var border = mock(WorldBorder.class);
        when(world.getName()).thenReturn("world");
        when(world.getEnvironment()).thenReturn(World.Environment.NORMAL);
        when(world.getWorldBorder()).thenReturn(border);
        when(border.getCenter()).thenReturn(new Location(world, centerX, 0, centerZ));
        when(border.getSize()).thenReturn(size);
        when(border.isInside(any(Location.class))).thenAnswer(invocation -> {
            var location = invocation.<Location>getArgument(0);
            double half = size / 2;
            return location.getX() >= centerX - half && location.getX() < centerX + half
                    && location.getZ() >= centerZ - half && location.getZ() < centerZ + half;
        });
        this.worlds.put("world", world);
        return world;
    }

    private static World nether(String name) {
        var world = mock(World.class);
        when(world.getName()).thenReturn(name);
        when(world.getEnvironment()).thenReturn(World.Environment.NETHER);
        when(world.getWorldBorder()).thenReturn(mock(WorldBorder.class));
        return world;
    }

    private static Player player() {
        return mock(Player.class);
    }

    private static PlayerPortalEvent trip(Player player, Location from, Location to) {
        return new PlayerPortalEvent(player, from, to, TeleportCause.NETHER_PORTAL, 128, true, 16);
    }

    private static BlockState block(int x, int z) {
        var state = mock(BlockState.class);
        when(state.getX()).thenReturn(x);
        when(state.getZ()).thenReturn(z);
        return state;
    }

    private static PortalCreateEvent frame(World world, Entity entity, BlockState... blocks) {
        return new PortalCreateEvent(List.of(blocks), world, entity, PortalCreateEvent.CreateReason.FIRE);
    }

    // A border of 1000 around 0 holds the nether columns -61 to 59: the portal's mean position, scaled by 8, stays inside.

    @Test
    void aTripToTheMiddleOfTheAreaIsLeftAsItIs() {
        var overworld = this.overworld(0, 0, 1000);
        var nether = nether("world_nether");
        var to = new Location(nether, 10, 64, 10);
        var event = trip(player(), new Location(overworld, 80, 64, 80), to);

        this.listener.onPlayerPortal(event);

        assertFalse(event.isCancelled());
        assertSame(to, event.getTo());
        assertEquals(16, event.getCreationRadius());
        assertEquals(16, event.getSearchRadius());
    }

    @Test
    void theCreationRadiusIsShrunkToTheDistanceToTheEdge() {
        var overworld = this.overworld(0, 0, 1000);
        var event = trip(player(), new Location(overworld, 0, 64, 0), new Location(nether("world_nether"), 50, 64, 0));

        this.listener.onPlayerPortal(event);

        assertEquals(9, event.getCreationRadius());
        assertEquals(9, event.getSearchRadius());
    }

    @Test
    void aDestinationOutsideTheAreaIsMovedToItsEdgeAndGetsNoRoomToBuild() {
        var overworld = this.overworld(0, 0, 1000);
        var event = trip(player(), new Location(overworld, 0, 64, 0), new Location(nether("world_nether"), 200, 64, 10));

        this.listener.onPlayerPortal(event);

        assertFalse(event.isCancelled());
        assertEquals(59.5, event.getTo().getX());
        assertEquals(10, event.getTo().getZ());
        assertEquals(0, event.getCreationRadius());
        assertEquals(0, event.getSearchRadius());
    }

    @Test
    void theAreaFollowsTheCenterAndTheSizeOfTheOverworldBorder() {
        var overworld = this.overworld(1000, 0, 1000);
        var event = trip(player(), new Location(overworld, 1000, 64, 0), new Location(nether("world_nether"), 0, 64, 0));

        this.listener.onPlayerPortal(event);

        // The border runs from 500 to 1500: the columns 64 to 184.
        assertEquals(64.5, event.getTo().getX());
    }

    @Test
    void theBorderOfTheNetherIsNotTheOneThatDecides() {
        var overworld = this.overworld(0, 0, 1000);
        var nether = nether("world_nether");
        var netherBorder = nether.getWorldBorder();
        when(netherBorder.getSize()).thenReturn(20.0);
        when(netherBorder.getCenter()).thenReturn(new Location(nether, 500, 0, 500));
        when(netherBorder.isInside(any(Location.class))).thenReturn(false);
        var to = new Location(nether, 10, 64, 10);
        var event = trip(player(), new Location(overworld, 0, 64, 0), to);

        this.listener.onPlayerPortal(event);

        assertFalse(event.isCancelled());
        assertSame(to, event.getTo());
        assertEquals(16, event.getCreationRadius());
    }

    @Test
    void aPlayerOutsideTheBorderIsRefusedAndToldWhy() {
        var overworld = this.overworld(0, 0, 1000);
        var player = player();
        var event = trip(player, new Location(overworld, 600, 64, 0), new Location(nether("world_nether"), 10, 64, 10));

        this.listener.onPlayerPortal(event);

        assertTrue(event.isCancelled());
        verify(player).sendMessage(Messages.PLAYER_OUTSIDE_BORDER);
    }

    @Test
    void aBorderTooSmallToHoldAPortalRefusesTheTripAndTellsThePlayer() {
        var overworld = this.overworld(0, 0, 32);
        var player = player();
        var event = trip(player, new Location(overworld, 0, 64, 0), new Location(nether("world_nether"), 0, 64, 0));

        this.listener.onPlayerPortal(event);

        assertTrue(event.isCancelled());
        verify(player).sendMessage(Messages.PORTAL_OUTSIDE_BORDER);
    }

    @Test
    void aBorderOfOnePortalColumnStillTakesTheTrip() {
        var overworld = this.overworld(0, 0, 40);
        var event = trip(player(), new Location(overworld, 0, 64, 0), new Location(nether("world_nether"), 5, 64, 5));

        this.listener.onPlayerPortal(event);

        assertFalse(event.isCancelled());
        assertEquals(-0.5, event.getTo().getX());
    }

    @Test
    void aTripThatIsNotThroughANetherPortalIsLeftAlone() {
        var overworld = this.overworld(0, 0, 1000);
        var to = new Location(nether("world_nether"), 200, 64, 200);
        var event = new PlayerPortalEvent(player(), new Location(overworld, 600, 64, 0), to, TeleportCause.END_PORTAL, 128, true, 16);

        this.listener.onPlayerPortal(event);

        assertFalse(event.isCancelled());
        assertSame(to, event.getTo());
    }

    @Test
    void aTripToTheOverworldIsLeftAlone() {
        var overworld = this.overworld(0, 0, 1000);
        var to = new Location(overworld, 200, 64, 200);
        var event = trip(player(), new Location(nether("world_nether"), 0, 64, 0), to);

        this.listener.onPlayerPortal(event);

        assertFalse(event.isCancelled());
        assertSame(to, event.getTo());
    }

    @Test
    void aNetherWithoutAnOverworldOfTheSameNameIsLeftAlone() {
        var overworld = this.overworld(0, 0, 1000);
        var to = new Location(nether("lobby_nether"), 200, 64, 200);
        var event = trip(player(), new Location(overworld, 600, 64, 0), to);

        this.listener.onPlayerPortal(event);

        assertFalse(event.isCancelled());
        assertSame(to, event.getTo());
    }

    @Test
    void aPortalWhoseBlocksAreInsideTheBorderIsCreated() {
        this.overworld(0, 0, 1000);
        var event = frame(nether("world_nether"), player(), block(10, 10), block(11, 10), block(10, 11));

        this.listener.onPortalCreate(event);

        assertFalse(event.isCancelled());
    }

    @Test
    void aPortalOutsideTheBorderIsCancelledAndThePlayerIsTold() {
        this.overworld(0, 0, 1000);
        var player = player();
        var event = frame(nether("world_nether"), player, block(70, 0), block(71, 0));

        this.listener.onPortalCreate(event);

        assertTrue(event.isCancelled());
        verify(player).sendMessage(Messages.PORTAL_OUTSIDE_BORDER);
    }

    @Test
    void anEntityThatIsNotAPlayerIsNotToldButTheCreationIsCancelled() {
        this.overworld(0, 0, 1000);
        var event = frame(nether("world_nether"), mock(Entity.class), block(70, 0));

        this.listener.onPortalCreate(event);

        assertTrue(event.isCancelled());
    }

    @Test
    void aPortalIsJudgedByTheMeanPositionOfItsBlocks() {
        this.overworld(0, 0, 200);
        // One block scaled to -112 is outside, but the mean (-12.5 * 8 = -100) is exactly at the lower limit.
        var event = frame(nether("world_nether"), player(), block(-14, 0), block(-12, 0));

        this.listener.onPortalCreate(event);

        assertFalse(event.isCancelled());
    }

    @Test
    void aPortalIsJudgedAtTheCenterOfItsBlocksNotAtTheirMinCorner() {
        this.overworld(0, 0, 200);
        // The min corner -13 scales to -104 (outside), the center -12.5 to -100 (inside).
        var onTheLimit = frame(nether("world_nether"), player(), block(-13, 0));
        var below = frame(nether("world_nether"), player(), block(-14, 0));
        // The upper limit 100 is not inside: the center 12.5 * 8 is on it.
        var onTheUpperLimit = frame(nether("world_nether"), player(), block(12, 0));

        this.listener.onPortalCreate(onTheLimit);
        this.listener.onPortalCreate(below);
        this.listener.onPortalCreate(onTheUpperLimit);

        assertFalse(onTheLimit.isCancelled());
        assertTrue(below.isCancelled());
        assertTrue(onTheUpperLimit.isCancelled());
    }

    @Test
    void theZAxisIsJudgedLikeTheXAxis() {
        this.overworld(0, 0, 200);
        var inside = frame(nether("world_nether"), player(), block(0, -13));
        var outside = frame(nether("world_nether"), player(), block(0, -14));

        this.listener.onPortalCreate(inside);
        this.listener.onPortalCreate(outside);

        assertFalse(inside.isCancelled());
        assertTrue(outside.isCancelled());
    }

    @Test
    void thePortalIsJudgedAgainstTheCenterAndTheSizeOfTheOverworldBorder() {
        this.overworld(1000, 0, 1000);
        var around1000 = frame(nether("world_nether"), player(), block(125, 0));
        var around0 = frame(nether("world_nether"), player(), block(0, 0));

        this.listener.onPortalCreate(around1000);
        this.listener.onPortalCreate(around0);

        assertFalse(around1000.isCancelled());
        assertTrue(around0.isCancelled());
    }

    @Test
    void aPortalOfTheOverworldIsNotJudged() {
        var overworld = this.overworld(0, 0, 200);
        var player = player();
        var event = frame(overworld, player, block(500, 500));

        this.listener.onPortalCreate(event);

        assertFalse(event.isCancelled());
        verify(player, never()).sendMessage(Messages.PORTAL_OUTSIDE_BORDER);
    }

    @Test
    void aFrameWithoutBlocksIsNotJudged() {
        this.overworld(0, 0, 200);
        var event = new PortalCreateEvent(List.of(), nether("world_nether"), player(), PortalCreateEvent.CreateReason.FIRE);

        this.listener.onPortalCreate(event);

        assertFalse(event.isCancelled());
    }

    @Test
    void aNetherWithoutAnOverworldOfTheSameNameIsNotJudged() {
        this.overworld(0, 0, 200);
        var event = frame(nether("lobby_nether"), player(), block(500, 500));

        this.listener.onPortalCreate(event);

        assertFalse(event.isCancelled());
    }
}
