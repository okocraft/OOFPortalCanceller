package net.okocraft.oofportalcanceller;

import dev.siroshun.mcmsgdef.directory.DirectorySource;
import dev.siroshun.mcmsgdef.directory.MessageProcessors;
import dev.siroshun.mcmsgdef.file.PropertiesFile;
import net.kyori.adventure.key.Key;
import net.kyori.adventure.translation.GlobalTranslator;
import net.kyori.adventure.translation.Translator;
import org.bukkit.plugin.java.JavaPlugin;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.io.IOException;
import java.util.Locale;
import java.util.Map;

public class Main extends JavaPlugin {

    private Translator messageSource;

    @Override
    public void onEnable() {
        try {
            loadMessages();
        } catch (IOException e) {
            getSLF4JLogger().error("Could not load messages; players will not see the reason of a refused portal.", e);
        }
        getServer().getPluginManager().registerEvents(new PortalListener(getServer()::getWorld), this);
    }

    @Override
    public void onDisable() {
        if (messageSource != null) {
            GlobalTranslator.translator().removeSource(messageSource);
            messageSource = null;
        }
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
