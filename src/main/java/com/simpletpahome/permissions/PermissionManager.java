package com.simpletpahome.permissions;

import com.simpletpahome.compat.ServerBridge;
import com.simpletpahome.config.ConfigManager;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public final class PermissionManager {
    public static final String TPA = "simpletpahome.tpa";
    public static final String TPAHERE = "simpletpahome.tpahere";
    public static final String HOME = "simpletpahome.home";
    public static final String SETHOME = "simpletpahome.sethome";
    public static final String DELHOME = "simpletpahome.delhome";
    public static final String ADMIN = "simpletpahome.admin";
    public static final String BYPASS_COOLDOWN = "simpletpahome.bypass.cooldown";
    public static final String BYPASS_LIMIT = "simpletpahome.bypass.limit";

    private static final Set<String> DEFAULT_PLAYER_PERMISSIONS = Set.of(
            TPA, TPAHERE, HOME, SETHOME, DELHOME
    );

    private final ConfigManager configManager;
    private final ServerBridge serverBridge;
    private final Method externalPermissionCheck;

    public PermissionManager(ConfigManager configManager, ServerBridge serverBridge) {
        this.configManager = configManager;
        this.serverBridge = serverBridge;
        this.externalPermissionCheck = detectFabricPermissionsApi();
    }

    public boolean hasPermission(UUID playerUuid, String permission) {
        if (playerUuid == null || permission == null) {
            return false;
        }
        // 1. Admin UUID in config/simpletpahome.json or Minecraft 1.6.4 OP list grants all permissions
        if (isAdmin(playerUuid)) {
            return true;
        }

        // 2. Check optional Fabric Permissions API via reflection (non-fatal if absent on 1.6.4)
        Boolean external = checkExternalPermission(playerUuid, permission);
        if (external != null) {
            return external;
        }

        // 3. Per-UUID overrides in config/simpletpahome.json
        MapCheckResult override = checkConfigOverride(playerUuid, permission);
        if (override == MapCheckResult.ALLOW) {
            return true;
        }
        if (override == MapCheckResult.DENY) {
            return false;
        }

        // 4. Default player permissions (basic TPA & Home nodes enabled; admin & bypass nodes denied)
        return DEFAULT_PLAYER_PERMISSIONS.contains(permission);
    }

    public boolean isAdmin(UUID playerUuid) {
        if (playerUuid == null) {
            return false;
        }
        if (configManager.isAdminUuid(playerUuid)) {
            return true;
        }
        if (checkConfigOverride(playerUuid, ADMIN) == MapCheckResult.ALLOW) {
            return true;
        }
        return serverBridge.isOperator(playerUuid);
    }

    public boolean canBypassCooldown(UUID playerUuid) {
        return hasPermission(playerUuid, BYPASS_COOLDOWN) || isAdmin(playerUuid);
    }

    public boolean canBypassHomeLimit(UUID playerUuid) {
        return hasPermission(playerUuid, BYPASS_LIMIT) || isAdmin(playerUuid);
    }

    private MapCheckResult checkConfigOverride(UUID playerUuid, String permission) {
        var map = configManager.getConfig().playerPermissions;
        if (map == null || map.isEmpty()) {
            return MapCheckResult.UNSET;
        }
        List<String> granted = map.get(playerUuid.toString());
        if (granted == null) {
            return MapCheckResult.UNSET;
        }
        if (granted.contains("-" + permission)) {
            return MapCheckResult.DENY;
        }
        if (granted.contains(permission) || granted.contains("simpletpahome.*")) {
            return MapCheckResult.ALLOW;
        }
        return MapCheckResult.UNSET;
    }

    private Method detectFabricPermissionsApi() {
        try {
            Class<?> apiClass = Class.forName("me.lucko.fabric.api.permissions.v0.Permissions");
            return apiClass.getMethod("check", UUID.class, String.class);
        } catch (Throwable ignored) {
            // Expected on vanilla Fabric 1.6.4 where modern fabric-permissions-api is unavailable
            return null;
        }
    }

    private Boolean checkExternalPermission(UUID playerUuid, String permission) {
        if (externalPermissionCheck == null) {
            return null;
        }
        try {
            Object result = externalPermissionCheck.invoke(null, playerUuid, permission);
            if (result instanceof Boolean b) {
                return b;
            }
        } catch (Throwable ignored) {
            return null;
        }
        return null;
    }

    private enum MapCheckResult {
        ALLOW,
        DENY,
        UNSET
    }
}
