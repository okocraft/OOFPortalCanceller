package net.okocraft.oofportalcanceller;

import dev.siroshun.mcmsgdef.directory.DirectorySource;
import dev.siroshun.mcmsgdef.directory.MessageProcessors;
import dev.siroshun.mcmsgdef.file.PropertiesFile;
import net.kyori.adventure.key.Key;
import net.kyori.adventure.translation.GlobalTranslator;
import net.kyori.adventure.translation.Translator;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.WorldBorder;
import org.bukkit.block.BlockState;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerPortalEvent;
import org.bukkit.event.player.PlayerTeleportEvent;
import org.bukkit.event.world.PortalCreateEvent;
import org.bukkit.plugin.java.JavaPlugin;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.ToIntFunction;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class Main extends JavaPlugin implements Listener {

    private static final Pattern NETHER_WORLD_NAME_PATTERN = Pattern.compile("(.+)_nether");

    private static final int COORDINATE_SCALE = 8;

    /**
     * How far (in nether blocks) the blocks of a portal the game builds can lie from the column it picks:
     * the frame spans {@code -1..2} blocks along its axis and the fallback platform one block to each side.
     * Keeping the column this far inside the border keeps the portal's mean position inside as well
     * (deliberately more than the mean needs, about 1.5 blocks, so that the fallback never cancels these portals).
     */
    private static final int PORTAL_REACH = 2;

    private Translator messageSource;

    @Override
    public void onEnable() {
        try {
            loadMessages();
        } catch (IOException e) {
            getSLF4JLogger().error("Could not load messages; players will not see the reason of a refused portal.", e);
        }
        getServer().getPluginManager().registerEvents(this, this);
    }

    @Override
    public void onDisable() {
        if (messageSource != null) {
            GlobalTranslator.translator().removeSource(messageSource);
            messageSource = null;
        }
    }

    /**
     * Moves the destination of a player's trip into the nether area whose portals lie inside the
     * overworld border, and shrinks the radius in which the game builds the portal to that area.
     * Judging only the portal after the game has chosen its place would refuse a player who stands
     * well inside the border because the portal may be built up to the creation radius away.
     */
    @EventHandler(priority = EventPriority.HIGHEST, ignoreCancelled = true)
    private void onPlayerPortal(PlayerPortalEvent event) {
        if (event.getCause() != PlayerTeleportEvent.TeleportCause.NETHER_PORTAL) {
            return;
        }

        Location to = event.getTo();
        World destination = overworldOf(to.getWorld());
        if (destination == null) {
            return;
        }

        WorldBorder border = destination.getWorldBorder();
        Location from = event.getFrom();
        Range xRange = portalRange(border.getCenter().getX(), border.getSize());
        Range zRange = portalRange(border.getCenter().getZ(), border.getSize());
        // A player already outside the border is not taken inside.
        if (!border.isInside(new Location(destination, from.getX(), 0, from.getZ()))) {
            event.setCancelled(true);
            event.getPlayer().sendMessage(Messages.PLAYER_OUTSIDE_BORDER);
            return;
        }
        // A border too small for any portal has no place to build one.
        if (xRange == null || zRange == null) {
            event.setCancelled(true);
            event.getPlayer().sendMessage(Messages.PORTAL_OUTSIDE_BORDER);
            return;
        }

        int x = xRange.clamp(to.getBlockX());
        int z = zRange.clamp(to.getBlockZ());
        if (x != to.getBlockX() || z != to.getBlockZ()) {
            Location moved = to.clone();
            moved.setX(x != to.getBlockX() ? x + 0.5 : to.getX());
            moved.setZ(z != to.getBlockZ() ? z + 0.5 : to.getZ());
            event.setTo(moved);
        }

        int radius = Math.min(event.getCreationRadius(), Math.min(xRange.distanceToEdge(x), zRange.distanceToEdge(z)));
        event.setCreationRadius(radius);
        // An existing portal beyond the allowed area would take the player outside the border as well.
        event.setSearchRadius(Math.min(event.getSearchRadius(), radius));
    }

    /**
     * The fallback for portals that did not come from {@link #onPlayerPortal}: portals lit by hand,
     * built for other entities, or whose destination another plugin changed afterwards.
     */
    @EventHandler(ignoreCancelled = true)
    private void onPortalCreate(PortalCreateEvent event) {
        World world = event.getWorld();
        if (world.getEnvironment() != World.Environment.NETHER || event.getBlocks().isEmpty()) {
            return;
        }

        World destination = overworldOf(world);
        if (destination == null) {
            return;
        }

        Location loc = averageLocation(destination, event.getBlocks()).multiply(COORDINATE_SCALE);
        if (!destination.getWorldBorder().isInside(loc)) {
            event.setCancelled(true);
            if (event.getEntity() instanceof Player player) {
                player.sendMessage(Messages.PORTAL_OUTSIDE_BORDER);
            }
        }
    }

    private @Nullable World overworldOf(@NotNull World nether) {
        if (nether.getEnvironment() != World.Environment.NETHER) {
            return null;
        }
        Matcher matcher = NETHER_WORLD_NAME_PATTERN.matcher(nether.getName());
        return matcher.matches() ? getServer().getWorld(matcher.group(1)) : null;
    }

    /**
     * The nether block coordinates (inclusive) on one axis that a portal's column may take so that
     * the portal's mean block-centre position, scaled by 8, lies in {@code [centre - size / 2, centre + size / 2)}.
     */
    private static @Nullable Range portalRange(double borderCenter, double borderSize) {
        double min = borderCenter - borderSize / 2;
        double max = borderCenter + borderSize / 2;
        int lowest = (int) Math.ceil(min / COORDINATE_SCALE - 0.5) + PORTAL_REACH;
        int highest = (int) Math.ceil(max / COORDINATE_SCALE - 0.5) - 1 - PORTAL_REACH;
        return lowest <= highest ? new Range(lowest, highest) : null;
    }

    private record Range(int lowest, int highest) {

        int clamp(int value) {
            return Math.max(lowest, Math.min(highest, value));
        }

        int distanceToEdge(int value) {
            return Math.min(value - lowest, highest - value);
        }
    }

    private static Location averageLocation(World world, List<BlockState> blocks) {
        return new Location(
                world,
                averageBlockCentre(blocks, BlockState::getX),
                0,
                averageBlockCentre(blocks, BlockState::getZ)
        );
    }

    /**
     * The mean of the block centres: block coordinates are the min corners, half a block (4 overworld
     * blocks once scaled) lower than the centres.
     */
    private static double averageBlockCentre(List<BlockState> blocks, ToIntFunction<BlockState> getter) {
        return blocks.stream()
                .mapToInt(getter)
                .average()
                .orElse(Double.MIN_VALUE) + 0.5;
    }

    private void loadMessages() throws IOException {
        Translator source = DirectorySource.propertiesFiles(getDataFolder().toPath().resolve("languages"))
                .defaultLocale(Locale.ENGLISH, Locale.JAPANESE)
                .primaryLocale(Locale.ENGLISH)
                .messageProcessor(MessageProcessors.appendMissingMessagesToPropertiesFile(this::loadDefaultMessages))
                .loadAsMiniMessageTranslationStore(Key.key("oofportalcanceller", "languages"));
        GlobalTranslator.translator().addSource(source);
        messageSource = source;
    }

    private @Nullable Map<String, String> loadDefaultMessages(@NotNull Locale locale) throws IOException {
        if (locale.equals(Locale.ENGLISH)) {
            return Messages.defaultMessages();
        }
        try (var input = getResource("languages/" + locale + ".properties")) {
            return input != null ? PropertiesFile.load(input) : null;
        }
    }
}
