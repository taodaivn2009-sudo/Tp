package com.simpletpahome.config;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParseException;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public final class ConfigManager {
    private static final Gson GSON = new GsonBuilder()
            .setPrettyPrinting()
            .disableHtmlEscaping()
            .create();

    private final Path configFile;
    private volatile ModConfig config;
    private volatile Set<UUID> adminUuidSet = Collections.emptySet();

    public ConfigManager(Path configDir) {
        this.configFile = configDir.resolve("simpletpahome.json");
        this.config = new ModConfig();
    }

    public synchronized void load() {
        try {
            Files.createDirectories(configFile.getParent());
            if (!Files.exists(configFile)) {
                this.config = new ModConfig();
                save();
                rebuildIndexes();
                return;
            }
            try (Reader reader = Files.newBufferedReader(configFile, StandardCharsets.UTF_8)) {
                ModConfig loaded = GSON.fromJson(reader, ModConfig.class);
                if (loaded == null) {
                    throw new JsonParseException("Empty config JSON");
                }
                loaded.sanitize();
                this.config = loaded;
                rebuildIndexes();
            }
        } catch (IOException | JsonParseException ex) {
            quarantineCorruptConfig();
            this.config = new ModConfig();
            save();
            rebuildIndexes();
        }
    }

    public synchronized void save() {
        try {
            Files.createDirectories(configFile.getParent());
            Path tempFile = configFile.resolveSibling(configFile.getFileName() + ".tmp");
            try (Writer writer = Files.newBufferedWriter(tempFile, StandardCharsets.UTF_8)) {
                GSON.toJson(this.config, writer);
            }
            Files.move(tempFile, configFile, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException ignored) {
            try {
                try (Writer writer = Files.newBufferedWriter(configFile, StandardCharsets.UTF_8)) {
                    GSON.toJson(this.config, writer);
                }
            } catch (IOException e) {
                System.err.println("[SimpleTPAHome] Failed to write config/simpletpahome.json: " + e.getMessage());
            }
        }
    }

    private void quarantineCorruptConfig() {
        if (!Files.exists(configFile)) {
            return;
        }
        try {
            Path backup = configFile.resolveSibling("simpletpahome.corrupt-" + System.currentTimeMillis() + ".json");
            Files.move(configFile, backup, StandardCopyOption.REPLACE_EXISTING);
            System.err.println("[SimpleTPAHome] Corrupt config quarantined to: " + backup.getFileName());
        } catch (IOException e) {
            System.err.println("[SimpleTPAHome] Could not quarantine corrupt config: " + e.getMessage());
        }
    }

    private void rebuildIndexes() {
        Set<UUID> parsed = new HashSet<>();
        if (config.adminUuids != null) {
            for (String raw : config.adminUuids) {
                if (raw == null || raw.isBlank()) {
                    continue;
                }
                try {
                    parsed.add(UUID.fromString(raw.trim()));
                } catch (IllegalArgumentException ignored) {
                    System.err.println("[SimpleTPAHome] Skipping invalid admin UUID in config: " + raw);
                }
            }
        }
        this.adminUuidSet = Collections.unmodifiableSet(parsed);
    }

    public ModConfig getConfig() {
        return config;
    }

    public boolean isAdminUuid(UUID uuid) {
        return uuid != null && adminUuidSet.contains(uuid);
    }

    public boolean isCommandEnabled(String commandKey) {
        if (config.commands == null || commandKey == null) {
            return true;
        }
        Boolean enabled = config.commands.get(commandKey.toLowerCase(Locale.ROOT));
        return enabled == null || enabled;
    }

    public static final class ModConfig {
        public int defaultHomeLimit = 3;
        public int tpaExpirationSeconds = 60;
        public int teleportDelaySeconds = 3;
        public int tpaCooldownSeconds = 30;
        public int homeCooldownSeconds = 30;
        public int tpaSpamWindowSeconds = 5;
        public boolean cancelTeleportOnMove = true;
        public double moveCancelThresholdBlocks = 0.25;
        public boolean safeLocationCheck = true;
        public int autoSaveIntervalSeconds = 60;
        public int maxBackupsPerPlayer = 5;
        public String defaultLanguage = "vi_vn";
        public Map<String, Boolean> commands = defaultCommands();
        public List<String> adminUuids = new ArrayList<>();
        public Map<String, List<String>> playerPermissions = new HashMap<>();

        private static Map<String, Boolean> defaultCommands() {
            Map<String, Boolean> map = new HashMap<>();
            map.put("tpa", true);
            map.put("tpahere", true);
            map.put("tpaccept", true);
            map.put("tpdeny", true);
            map.put("tpcancel", true);
            map.put("tpatoggle", true);
            map.put("sethome", true);
            map.put("home", true);
            map.put("delhome", true);
            map.put("homes", true);
            map.put("renamehome", true);
            return map;
        }

        public void sanitize() {
            if (defaultHomeLimit < 0) defaultHomeLimit = 3;
            if (tpaExpirationSeconds < 5) tpaExpirationSeconds = 60;
            if (teleportDelaySeconds < 0) teleportDelaySeconds = 3;
            if (tpaCooldownSeconds < 0) tpaCooldownSeconds = 30;
            if (homeCooldownSeconds < 0) homeCooldownSeconds = 30;
            if (tpaSpamWindowSeconds < 0) tpaSpamWindowSeconds = 5;
            if (moveCancelThresholdBlocks < 0.05) moveCancelThresholdBlocks = 0.25;
            if (autoSaveIntervalSeconds < 10) autoSaveIntervalSeconds = 60;
            if (maxBackupsPerPlayer < 1) maxBackupsPerPlayer = 5;
            if (defaultLanguage == null || defaultLanguage.isBlank()) defaultLanguage = "vi_vn";
            if (commands == null) {
                commands = defaultCommands();
            } else {
                for (Map.Entry<String, Boolean> entry : defaultCommands().entrySet()) {
                    commands.putIfAbsent(entry.getKey(), entry.getValue());
                }
            }
            if (adminUuids == null) adminUuids = new ArrayList<>();
            if (playerPermissions == null) playerPermissions = new HashMap<>();
        }
    }
}
