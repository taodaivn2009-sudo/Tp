package com.simpletpahome.managers;

import com.simpletpahome.compat.ServerBridge;
import com.simpletpahome.compat.ServerBridge.Location;
import com.simpletpahome.config.ConfigManager;
import com.simpletpahome.language.LanguageManager;

import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

public final class TeleportManager {
    private final ServerBridge serverBridge;
    private final ConfigManager configManager;
    private final LanguageManager languageManager;
    private final LongSupplier clockMillis;

    private final Map<UUID, PendingTeleport> pendingTeleports = new ConcurrentHashMap<>();

    public TeleportManager(
            ServerBridge serverBridge,
            ConfigManager configManager,
            LanguageManager languageManager
    ) {
        this(serverBridge, configManager, languageManager, System::currentTimeMillis);
    }

    public TeleportManager(
            ServerBridge serverBridge,
            ConfigManager configManager,
            LanguageManager languageManager,
            LongSupplier clockMillis
    ) {
        this.serverBridge = serverBridge;
        this.configManager = configManager;
        this.languageManager = languageManager;
        this.clockMillis = clockMillis;
    }

    public boolean scheduleTeleport(
            UUID travelerUuid,
            UUID requiredOnlinePartnerUuid,
            Supplier<Location> destinationSupplier,
            Runnable onSuccess
    ) {
        if (!serverBridge.isOnline(travelerUuid)) {
            return false;
        }
        if (pendingTeleports.containsKey(travelerUuid)) {
            serverBridge.sendMessage(travelerUuid, languageManager.format("teleport.already_pending"));
            return false;
        }

        int delaySeconds = configManager.getConfig().teleportDelaySeconds;
        if (delaySeconds <= 0) {
            return executeNow(travelerUuid, requiredOnlinePartnerUuid, destinationSupplier, onSuccess);
        }

        Location startLocation = serverBridge.getPlayerLocation(travelerUuid);
        if (startLocation == null) {
            return false;
        }

        long now = clockMillis.getAsLong();
        PendingTeleport pending = new PendingTeleport(
                travelerUuid,
                requiredOnlinePartnerUuid,
                startLocation,
                destinationSupplier,
                onSuccess,
                now + (delaySeconds * 1000L),
                delaySeconds
        );
        pendingTeleports.put(travelerUuid, pending);
        serverBridge.sendMessage(
                travelerUuid,
                languageManager.format("teleport.countdown_start", "seconds", delaySeconds)
        );
        return true;
    }

    public void tick() {
        if (pendingTeleports.isEmpty()) {
            return;
        }
        long now = clockMillis.getAsLong();
        boolean cancelOnMove = configManager.getConfig().cancelTeleportOnMove;
        double moveThreshold = configManager.getConfig().moveCancelThresholdBlocks;

        Iterator<Map.Entry<UUID, PendingTeleport>> iterator = pendingTeleports.entrySet().iterator();
        while (iterator.hasNext()) {
            Map.Entry<UUID, PendingTeleport> entry = iterator.next();
            PendingTeleport pending = entry.getValue();

            if (!serverBridge.isOnline(pending.travelerUuid)) {
                iterator.remove();
                continue;
            }

            if (pending.requiredPartnerUuid != null && !serverBridge.isOnline(pending.requiredPartnerUuid)) {
                iterator.remove();
                serverBridge.sendMessage(pending.travelerUuid, languageManager.format("teleport.cancelled_offline"));
                continue;
            }

            if (cancelOnMove && hasMoved(pending.travelerUuid, pending.startLocation, moveThreshold)) {
                iterator.remove();
                serverBridge.sendMessage(pending.travelerUuid, languageManager.format("teleport.cancelled_move"));
                continue;
            }

            long remainingMs = pending.executeAtMillis - now;
            if (remainingMs <= 0L) {
                iterator.remove();
                executeNow(
                        pending.travelerUuid,
                        pending.requiredPartnerUuid,
                        pending.destinationSupplier,
                        pending.onSuccess
                );
                continue;
            }

            int remainingSeconds = (int) Math.ceil(remainingMs / 1000.0);
            if (remainingSeconds < pending.lastAnnouncedSecond) {
                pending.lastAnnouncedSecond = remainingSeconds;
                serverBridge.sendMessage(
                        pending.travelerUuid,
                        languageManager.format("teleport.countdown_tick", "seconds", remainingSeconds)
                );
            }
        }
    }

    public void cancelForPlayer(UUID playerUuid) {
        if (playerUuid == null) {
            return;
        }
        pendingTeleports.remove(playerUuid);
        Iterator<Map.Entry<UUID, PendingTeleport>> iterator = pendingTeleports.entrySet().iterator();
        while (iterator.hasNext()) {
            PendingTeleport pending = iterator.next().getValue();
            if (playerUuid.equals(pending.requiredPartnerUuid)) {
                iterator.remove();
                if (serverBridge.isOnline(pending.travelerUuid)) {
                    serverBridge.sendMessage(pending.travelerUuid, languageManager.format("teleport.cancelled_offline"));
                }
            }
        }
    }

    public boolean hasPendingTeleport(UUID playerUuid) {
        return pendingTeleports.containsKey(playerUuid);
    }

    private boolean executeNow(
            UUID travelerUuid,
            UUID requiredPartnerUuid,
            Supplier<Location> destinationSupplier,
            Runnable onSuccess
    ) {
        if (!serverBridge.isOnline(travelerUuid)) {
            return false;
        }
        if (requiredPartnerUuid != null && !serverBridge.isOnline(requiredPartnerUuid)) {
            serverBridge.sendMessage(travelerUuid, languageManager.format("teleport.cancelled_offline"));
            return false;
        }

        Location destination = destinationSupplier.get();
        if (destination == null || !serverBridge.isDimensionLoaded(destination.dimension())) {
            serverBridge.sendMessage(travelerUuid, languageManager.format("teleport.cancelled_unsafe"));
            return false;
        }

        if (configManager.getConfig().safeLocationCheck && !serverBridge.isSafeLocation(destination)) {
            serverBridge.sendMessage(travelerUuid, languageManager.format("teleport.cancelled_unsafe"));
            return false;
        }

        boolean teleported = serverBridge.teleportPlayer(travelerUuid, destination);
        if (!teleported) {
            serverBridge.sendMessage(travelerUuid, languageManager.format("teleport.cancelled_unsafe"));
            return false;
        }

        if (onSuccess != null) {
            onSuccess.run();
        }
        serverBridge.sendMessage(travelerUuid, languageManager.format("teleport.success"));
        return true;
    }

    private boolean hasMoved(UUID playerUuid, Location start, double thresholdBlocks) {
        Location current = serverBridge.getPlayerLocation(playerUuid);
        if (current == null) {
            return true;
        }
        if (current.dimension() != start.dimension()) {
            return true;
        }
        double dx = current.x() - start.x();
        double dy = current.y() - start.y();
        double dz = current.z() - start.z();
        return (dx * dx + dy * dy + dz * dz) > (thresholdBlocks * thresholdBlocks);
    }

    private static final class PendingTeleport {
        final UUID travelerUuid;
        final UUID requiredPartnerUuid;
        final Location startLocation;
        final Supplier<Location> destinationSupplier;
        final Runnable onSuccess;
        final long executeAtMillis;
        int lastAnnouncedSecond;

        PendingTeleport(
                UUID travelerUuid,
                UUID requiredPartnerUuid,
                Location startLocation,
                Supplier<Location> destinationSupplier,
                Runnable onSuccess,
                long executeAtMillis,
                int lastAnnouncedSecond
        ) {
            this.travelerUuid = travelerUuid;
            this.requiredPartnerUuid = requiredPartnerUuid;
            this.startLocation = startLocation;
            this.destinationSupplier = destinationSupplier;
            this.onSuccess = onSuccess;
            this.executeAtMillis = executeAtMillis;
            this.lastAnnouncedSecond = lastAnnouncedSecond;
        }
    }
}
