package com.simpletpahome.managers;

import com.simpletpahome.compat.ServerBridge;
import com.simpletpahome.compat.ServerBridge.Location;
import com.simpletpahome.config.ConfigManager;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.permissions.PermissionManager;
import com.simpletpahome.storage.DataStorage;
import com.simpletpahome.storage.HomeData;
import com.simpletpahome.storage.PlayerData;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

public final class HomeManager {
    public static final String DEFAULT_HOME_NAME = "home";
    private static final Pattern VALID_HOME_NAME = Pattern.compile("^[A-Za-z0-9_-]{1,24}$");

    private final ServerBridge serverBridge;
    private final ConfigManager configManager;
    private final LanguageManager languageManager;
    private final PermissionManager permissionManager;
    private final CooldownManager cooldownManager;
    private final TeleportManager teleportManager;
    private final DataStorage dataStorage;

    public HomeManager(
            ServerBridge serverBridge,
            ConfigManager configManager,
            LanguageManager languageManager,
            PermissionManager permissionManager,
            CooldownManager cooldownManager,
            TeleportManager teleportManager,
            DataStorage dataStorage
    ) {
        this.serverBridge = serverBridge;
        this.configManager = configManager;
        this.languageManager = languageManager;
        this.permissionManager = permissionManager;
        this.cooldownManager = cooldownManager;
        this.teleportManager = teleportManager;
        this.dataStorage = dataStorage;
    }

    public boolean setHome(UUID playerUuid, String rawName) {
        if (!configManager.isCommandEnabled("sethome")) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(playerUuid, PermissionManager.SETHOME)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.no_permission"));
            return false;
        }

        String name = (rawName == null || rawName.isBlank()) ? DEFAULT_HOME_NAME : rawName.trim();
        if (!isValidHomeName(name)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.invalid_name"));
            return false;
        }

        PlayerData data = dataStorage.getOrCreate(playerUuid, serverBridge.getPlayerName(playerUuid));
        if (data.hasHome(name)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.already_exists", "home", name));
            return false;
        }

        int limit = configManager.getConfig().defaultHomeLimit;
        if (!permissionManager.canBypassHomeLimit(playerUuid) && data.getHomeCount() >= limit) {
            serverBridge.sendMessage(
                    playerUuid,
                    languageManager.format("home.limit_reached", "current", data.getHomeCount(), "limit", limit)
            );
            return false;
        }

        Location loc = serverBridge.getPlayerLocation(playerUuid);
        if (loc == null) {
            return false;
        }

        HomeData home = new HomeData(
                name,
                playerUuid,
                loc.x(),
                loc.y(),
                loc.z(),
                loc.yaw(),
                loc.pitch(),
                loc.dimension(),
                System.currentTimeMillis()
        );
        data.putHome(home);
        dataStorage.saveAsync(playerUuid);

        serverBridge.sendMessage(playerUuid, languageManager.format("home.set_success", Map.of(
                "home", home.getName(),
                "x", formatCoord(home.getX()),
                "y", formatCoord(home.getY()),
                "z", formatCoord(home.getZ()),
                "dimension", home.getDimensionLabel()
        )));
        return true;
    }

    public boolean teleportHome(UUID playerUuid, String rawName) {
        if (!configManager.isCommandEnabled("home")) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(playerUuid, PermissionManager.HOME)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.no_permission"));
            return false;
        }

        long cooldownLeft = cooldownManager.getRemainingSeconds(playerUuid, CooldownManager.CATEGORY_HOME);
        if (cooldownLeft > 0) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.cooldown", "seconds", cooldownLeft));
            return false;
        }

        String name = (rawName == null || rawName.isBlank()) ? DEFAULT_HOME_NAME : rawName.trim();
        PlayerData data = dataStorage.getOrCreate(playerUuid, serverBridge.getPlayerName(playerUuid));
        HomeData home = data.getHome(name);
        if (home == null) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.not_found", "home", name));
            return false;
        }

        if (!serverBridge.isDimensionLoaded(home.getDimension())) {
            serverBridge.sendMessage(
                    playerUuid,
                    languageManager.format("home.invalid_dimension", "home", home.getName(), "dimension", home.getDimensionLabel())
            );
            return false;
        }

        Location targetLoc = new Location(
                home.getX(), home.getY(), home.getZ(),
                home.getYaw(), home.getPitch(),
                home.getDimension()
        );
        if (configManager.getConfig().safeLocationCheck && !serverBridge.isSafeLocation(targetLoc)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.unsafe_location", "home", home.getName()));
            return false;
        }

        return teleportManager.scheduleTeleport(
                playerUuid,
                null,
                () -> targetLoc,
                () -> cooldownManager.startCooldown(
                        playerUuid,
                        CooldownManager.CATEGORY_HOME,
                        configManager.getConfig().homeCooldownSeconds
                )
        );
    }

    public boolean deleteHome(UUID playerUuid, String name) {
        if (!configManager.isCommandEnabled("delhome")) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(playerUuid, PermissionManager.DELHOME)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.no_permission"));
            return false;
        }
        if (name == null || name.isBlank()) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.usage_delhome"));
            return false;
        }

        PlayerData data = dataStorage.getOrCreate(playerUuid, serverBridge.getPlayerName(playerUuid));
        HomeData removed = data.removeHome(name);
        if (removed == null) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.not_found", "home", name));
            return false;
        }

        dataStorage.saveAsync(playerUuid);
        serverBridge.sendMessage(playerUuid, languageManager.format("home.deleted", "home", removed.getName()));
        return true;
    }

    public boolean renameHome(UUID playerUuid, String oldName, String newName) {
        if (!configManager.isCommandEnabled("renamehome")) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(playerUuid, PermissionManager.SETHOME)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.no_permission"));
            return false;
        }
        if (oldName == null || oldName.isBlank() || newName == null || newName.isBlank()) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.usage_renamehome"));
            return false;
        }
        if (!isValidHomeName(newName.trim())) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.invalid_name"));
            return false;
        }

        PlayerData data = dataStorage.getOrCreate(playerUuid, serverBridge.getPlayerName(playerUuid));
        HomeData existing = data.getHome(oldName);
        if (existing == null) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.not_found", "home", oldName));
            return false;
        }

        String trimmedNew = newName.trim();
        if (data.hasHome(trimmedNew)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.already_exists", "home", trimmedNew));
            return false;
        }

        data.removeHome(oldName);
        data.putHome(existing.withRenamed(trimmedNew));
        dataStorage.saveAsync(playerUuid);
        serverBridge.sendMessage(playerUuid, languageManager.format("home.renamed", "old", existing.getName(), "new", trimmedNew));
        return true;
    }

    public void listHomes(UUID playerUuid) {
        if (!configManager.isCommandEnabled("homes")) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.command_disabled"));
            return;
        }
        if (!permissionManager.hasPermission(playerUuid, PermissionManager.HOME)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.no_permission"));
            return;
        }

        PlayerData data = dataStorage.getOrCreate(playerUuid, serverBridge.getPlayerName(playerUuid));
        Collection<HomeData> homes = data.getHomes();
        if (homes.isEmpty()) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.list_empty"));
            return;
        }

        String limitDisplay = permissionManager.canBypassHomeLimit(playerUuid)
                ? "∞"
                : String.valueOf(configManager.getConfig().defaultHomeLimit);
        serverBridge.sendMessage(
                playerUuid,
                languageManager.format("home.list_header", "count", homes.size(), "limit", limitDisplay)
        );
        for (HomeData home : homes) {
            serverBridge.sendMessage(playerUuid, languageManager.format("home.list_entry", Map.of(
                    "home", home.getName(),
                    "dimension", home.getDimensionLabel(),
                    "x", formatCoord(home.getX()),
                    "y", formatCoord(home.getY()),
                    "z", formatCoord(home.getZ())
            )));
        }
    }

    public static boolean isValidHomeName(String name) {
        return name != null && VALID_HOME_NAME.matcher(name).matches();
    }

    private static String formatCoord(double value) {
        return String.format("%.1f", value);
    }
}
