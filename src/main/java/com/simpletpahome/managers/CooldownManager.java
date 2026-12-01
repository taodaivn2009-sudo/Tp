package com.simpletpahome.managers;

import com.simpletpahome.permissions.PermissionManager;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

public final class CooldownManager {
    public static final String CATEGORY_TPA = "tpa";
    public static final String CATEGORY_HOME = "home";
    public static final String CATEGORY_TPA_SPAM = "tpa_spam";

    private final PermissionManager permissionManager;
    private final LongSupplier clockMillis;
    private final Map<String, Long> expirations = new ConcurrentHashMap<>();

    public CooldownManager(PermissionManager permissionManager) {
        this(permissionManager, System::currentTimeMillis);
    }

    public CooldownManager(PermissionManager permissionManager, LongSupplier clockMillis) {
        this.permissionManager = permissionManager;
        this.clockMillis = clockMillis;
    }

    public long getRemainingSeconds(UUID playerUuid, String category) {
        if (playerUuid == null || category == null) {
            return 0L;
        }
        if (permissionManager.canBypassCooldown(playerUuid)) {
            return 0L;
        }
        String key = buildKey(playerUuid, category);
        Long expireAt = expirations.get(key);
        if (expireAt == null) {
            return 0L;
        }
        long remainingMs = expireAt - clockMillis.getAsLong();
        if (remainingMs <= 0L) {
            expirations.remove(key);
            return 0L;
        }
        return (long) Math.ceil(remainingMs / 1000.0);
    }

    public void startCooldown(UUID playerUuid, String category, int durationSeconds) {
        if (playerUuid == null || category == null || durationSeconds <= 0) {
            return;
        }
        if (permissionManager.canBypassCooldown(playerUuid)) {
            return;
        }
        long expireAt = clockMillis.getAsLong() + (durationSeconds * 1000L);
        expirations.put(buildKey(playerUuid, category), expireAt);
    }

    public void clearPlayer(UUID playerUuid) {
        if (playerUuid == null) {
            return;
        }
        String prefix = playerUuid + ":";
        expirations.keySet().removeIf(k -> k.startsWith(prefix));
    }

    public void cleanupExpired() {
        long now = clockMillis.getAsLong();
        expirations.entrySet().removeIf(entry -> entry.getValue() <= now);
    }

    private static String buildKey(UUID uuid, String category) {
        return uuid + ":" + category;
    }
}
