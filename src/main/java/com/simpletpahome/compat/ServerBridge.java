package com.simpletpahome.compat;

import java.util.UUID;

public interface ServerBridge {
    record Location(double x, double y, double z, float yaw, float pitch, int dimension) {}

    boolean isOnline(UUID playerUuid);

    UUID findOnlinePlayerUuidByName(String playerName);

    String getPlayerName(UUID playerUuid);

    boolean isOperator(UUID playerUuid);

    Location getPlayerLocation(UUID playerUuid);

    boolean isDimensionLoaded(int dimensionId);

    boolean isSafeLocation(Location location);

    boolean teleportPlayer(UUID playerUuid, Location destination);

    void sendMessage(UUID playerUuid, String formattedMessage);
}
