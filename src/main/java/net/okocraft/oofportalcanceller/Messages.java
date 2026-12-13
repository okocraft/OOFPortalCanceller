package net.okocraft.oofportalcanceller;

import dev.siroshun.mcmsgdef.DefaultMessageDefiner;
import dev.siroshun.mcmsgdef.MessageKey;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.UnmodifiableView;

import java.util.Map;

final class Messages {

    private static final DefaultMessageDefiner DEFINER = DefaultMessageDefiner.create();

    static final MessageKey PORTAL_OUTSIDE_BORDER = DEFINER.define(
            "oofportalcanceller.portal.outside-border",
            "<red>The portal could not be created because it would be outside the world border.</red>"
    );

    static final MessageKey PLAYER_OUTSIDE_BORDER = DEFINER.define(
            "oofportalcanceller.portal.player-outside-border",
            "<red>You cannot use a portal while you are outside the world border.</red>"
    );

    static @NotNull @UnmodifiableView Map<String, String> defaultMessages() {
        return DEFINER.getCollectedMessages();
    }

    private Messages() {
        throw new UnsupportedOperationException();
    }
}
