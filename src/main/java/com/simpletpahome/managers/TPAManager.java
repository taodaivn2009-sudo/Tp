package com.simpletpahome.managers;

import com.simpletpahome.compat.ServerBridge;
import com.simpletpahome.config.ConfigManager;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.permissions.PermissionManager;
import com.simpletpahome.storage.DataStorage;
import com.simpletpahome.storage.PlayerData;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

public final class TPAManager {
    public enum RequestType {
        TPA,
        TPA_HERE
    }

    public record TpaRequest(
            UUID senderUuid,
            UUID receiverUuid,
            RequestType type,
            long createdAtMillis,
            long expiresAtMillis
    ) {}

    private final ServerBridge serverBridge;
    private final ConfigManager configManager;
    private final LanguageManager languageManager;
    private final PermissionManager permissionManager;
    private final CooldownManager cooldownManager;
    private final TeleportManager teleportManager;
    private final DataStorage dataStorage;
    private final LongSupplier clockMillis;

    // One outgoing request per sender and one incoming request per receiver
    private final Map<UUID, TpaRequest> outgoingBySender = new ConcurrentHashMap<>();
    private final Map<UUID, TpaRequest> incomingByReceiver = new ConcurrentHashMap<>();

    public TPAManager(
            ServerBridge serverBridge,
            ConfigManager configManager,
            LanguageManager languageManager,
            PermissionManager permissionManager,
            CooldownManager cooldownManager,
            TeleportManager teleportManager,
            DataStorage dataStorage
    ) {
        this(serverBridge, configManager, languageManager, permissionManager, cooldownManager,
                teleportManager, dataStorage, System::currentTimeMillis);
    }

    public TPAManager(
            ServerBridge serverBridge,
            ConfigManager configManager,
            LanguageManager languageManager,
            PermissionManager permissionManager,
            CooldownManager cooldownManager,
            TeleportManager teleportManager,
            DataStorage dataStorage,
            LongSupplier clockMillis
    ) {
        this.serverBridge = serverBridge;
        this.configManager = configManager;
        this.languageManager = languageManager;
        this.permissionManager = permissionManager;
        this.cooldownManager = cooldownManager;
        this.teleportManager = teleportManager;
        this.dataStorage = dataStorage;
        this.clockMillis = clockMillis;
    }

    public boolean sendRequest(UUID senderUuid, String targetName, RequestType type) {
        String commandKey = type == RequestType.TPA ? "tpa" : "tpahere";
        String requiredPerm = type == RequestType.TPA ? PermissionManager.TPA : PermissionManager.TPAHERE;

        if (!configManager.isCommandEnabled(commandKey)) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(senderUuid, requiredPerm)) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.no_permission"));
            return false;
        }

        UUID targetUuid = serverBridge.findOnlinePlayerUuidByName(targetName);
        if (targetUuid == null) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.player_not_found", "player", targetName));
            return false;
        }
        if (senderUuid.equals(targetUuid)) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.self_tpa"));
            return false;
        }

        long cooldownLeft = cooldownManager.getRemainingSeconds(senderUuid, CooldownManager.CATEGORY_TPA);
        if (cooldownLeft > 0) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.cooldown", "seconds", cooldownLeft));
            return false;
        }

        long spamLeft = cooldownManager.getRemainingSeconds(senderUuid, CooldownManager.CATEGORY_TPA_SPAM);
        if (spamLeft > 0) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.rate_limit", "seconds", spamLeft));
            return false;
        }

        String senderName = serverBridge.getPlayerName(senderUuid);
        String resolvedTargetName = serverBridge.getPlayerName(targetUuid);

        PlayerData targetData = dataStorage.getOrCreate(targetUuid, resolvedTargetName);
        if (!targetData.isTpaEnabled()) {
            serverBridge.sendMessage(senderUuid, languageManager.format("tpa.target_toggled_off", "player", resolvedTargetName));
            return false;
        }

        tickExpirations();

        if (outgoingBySender.containsKey(senderUuid)) {
            serverBridge.sendMessage(senderUuid, languageManager.format("tpa.already_pending_outgoing"));
            return false;
        }
        if (incomingByReceiver.containsKey(targetUuid)) {
            serverBridge.sendMessage(senderUuid, languageManager.format("tpa.already_pending_incoming", "player", resolvedTargetName));
            return false;
        }

        int expireSeconds = configManager.getConfig().tpaExpirationSeconds;
        long now = clockMillis.getAsLong();
        TpaRequest request = new TpaRequest(senderUuid, targetUuid, type, now, now + (expireSeconds * 1000L));
        outgoingBySender.put(senderUuid, request);
        incomingByReceiver.put(targetUuid, request);

        cooldownManager.startCooldown(
                senderUuid,
                CooldownManager.CATEGORY_TPA_SPAM,
                configManager.getConfig().tpaSpamWindowSeconds
        );

        if (type == RequestType.TPA) {
            serverBridge.sendMessage(senderUuid, languageManager.format("tpa.sent", "player", resolvedTargetName, "seconds", expireSeconds));
            serverBridge.sendMessage(targetUuid, languageManager.format("tpa.received", "player", senderName, "seconds", expireSeconds));
        } else {
            serverBridge.sendMessage(senderUuid, languageManager.format("tpa.here_sent", "player", resolvedTargetName, "seconds", expireSeconds));
            serverBridge.sendMessage(targetUuid, languageManager.format("tpa.here_received", "player", senderName, "seconds", expireSeconds));
        }
        return true;
    }

    public boolean acceptRequest(UUID receiverUuid) {
        if (!configManager.isCommandEnabled("tpaccept")) {
            serverBridge.sendMessage(receiverUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(receiverUuid, PermissionManager.TPA)) {
            serverBridge.sendMessage(receiverUuid, languageManager.format("error.no_permission"));
            return false;
        }

        tickExpirations();
        TpaRequest request = incomingByReceiver.remove(receiverUuid);
        if (request == null) {
            serverBridge.sendMessage(receiverUuid, languageManager.format("tpa.no_pending_incoming"));
            return false;
        }
        outgoingBySender.remove(request.senderUuid());

        if (!serverBridge.isOnline(request.senderUuid())) {
            serverBridge.sendMessage(receiverUuid, languageManager.format("teleport.cancelled_offline"));
            return false;
        }

        String senderName = serverBridge.getPlayerName(request.senderUuid());
        String receiverName = serverBridge.getPlayerName(receiverUuid);
        serverBridge.sendMessage(receiverUuid, languageManager.format("tpa.accepted_receiver", "player", senderName));
        serverBridge.sendMessage(request.senderUuid(), languageManager.format("tpa.accepted_sender", "player", receiverName));

        UUID travelerUuid = request.type() == RequestType.TPA ? request.senderUuid() : receiverUuid;
        UUID anchorUuid = request.type() == RequestType.TPA ? receiverUuid : request.senderUuid();

        return teleportManager.scheduleTeleport(
                travelerUuid,
                anchorUuid,
                () -> serverBridge.getPlayerLocation(anchorUuid),
                () -> cooldownManager.startCooldown(
                        request.senderUuid(),
                        CooldownManager.CATEGORY_TPA,
                        configManager.getConfig().tpaCooldownSeconds
                )
        );
    }

    public boolean denyRequest(UUID receiverUuid) {
        if (!configManager.isCommandEnabled("tpdeny")) {
            serverBridge.sendMessage(receiverUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(receiverUuid, PermissionManager.TPA)) {
            serverBridge.sendMessage(receiverUuid, languageManager.format("error.no_permission"));
            return false;
        }

        tickExpirations();
        TpaRequest request = incomingByReceiver.remove(receiverUuid);
        if (request == null) {
            serverBridge.sendMessage(receiverUuid, languageManager.format("tpa.no_pending_incoming"));
            return false;
        }
        outgoingBySender.remove(request.senderUuid());

        String senderName = serverBridge.getPlayerName(request.senderUuid());
        String receiverName = serverBridge.getPlayerName(receiverUuid);
        serverBridge.sendMessage(receiverUuid, languageManager.format("tpa.denied_receiver", "player", senderName));
        if (serverBridge.isOnline(request.senderUuid())) {
            serverBridge.sendMessage(request.senderUuid(), languageManager.format("tpa.denied_sender", "player", receiverName));
        }
        return true;
    }

    public boolean cancelOutgoing(UUID senderUuid) {
        if (!configManager.isCommandEnabled("tpcancel")) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(senderUuid, PermissionManager.TPA)) {
            serverBridge.sendMessage(senderUuid, languageManager.format("error.no_permission"));
            return false;
        }

        tickExpirations();
        TpaRequest request = outgoingBySender.remove(senderUuid);
        if (request == null) {
            serverBridge.sendMessage(senderUuid, languageManager.format("tpa.no_pending_outgoing"));
            return false;
        }
        incomingByReceiver.remove(request.receiverUuid(), request);

        String senderName = serverBridge.getPlayerName(senderUuid);
        String receiverName = serverBridge.getPlayerName(request.receiverUuid());
        serverBridge.sendMessage(senderUuid, languageManager.format("tpa.cancelled_sender", "player", receiverName));
        if (serverBridge.isOnline(request.receiverUuid())) {
            serverBridge.sendMessage(request.receiverUuid(), languageManager.format("tpa.cancelled_receiver", "player", senderName));
        }
        return true;
    }

    public boolean toggleTpa(UUID playerUuid) {
        if (!configManager.isCommandEnabled("tpatoggle")) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.command_disabled"));
            return false;
        }
        if (!permissionManager.hasPermission(playerUuid, PermissionManager.TPA)) {
            serverBridge.sendMessage(playerUuid, languageManager.format("error.no_permission"));
            return false;
        }

        PlayerData data = dataStorage.getOrCreate(playerUuid, serverBridge.getPlayerName(playerUuid));
        boolean next = !data.isTpaEnabled();
        data.setTpaEnabled(next);
        dataStorage.saveAsync(playerUuid);
        serverBridge.sendMessage(playerUuid, languageManager.format(next ? "tpa.toggle_on" : "tpa.toggle_off"));
        return next;
    }

    public void sendHelp(UUID playerUuid) {
        serverBridge.sendMessage(playerUuid, languageManager.format("tpa.help.header"));
        serverBridge.sendMessage(playerUuid, languageManager.format("tpa.help.line1"));
        serverBridge.sendMessage(playerUuid, languageManager.format("tpa.help.line2"));
        serverBridge.sendMessage(playerUuid, languageManager.format("tpa.help.line3"));
        serverBridge.sendMessage(playerUuid, languageManager.format("tpa.help.line4"));
        serverBridge.sendMessage(playerUuid, languageManager.format("tpa.help.line5"));
        serverBridge.sendMessage(playerUuid, languageManager.format("tpa.help.line6"));
    }

    public void tickExpirations() {
        if (outgoingBySender.isEmpty()) {
            return;
        }
        long now = clockMillis.getAsLong();
        List<TpaRequest> expired = new ArrayList<>();
        for (TpaRequest request : outgoingBySender.values()) {
            if (now >= request.expiresAtMillis()) {
                expired.add(request);
            }
        }
        for (TpaRequest req : expired) {
            if (outgoingBySender.remove(req.senderUuid(), req)) {
                incomingByReceiver.remove(req.receiverUuid(), req);
                String senderName = serverBridge.getPlayerName(req.senderUuid());
                String receiverName = serverBridge.getPlayerName(req.receiverUuid());
                if (serverBridge.isOnline(req.senderUuid())) {
                    serverBridge.sendMessage(req.senderUuid(), languageManager.format("tpa.expired_sender", "player", receiverName));
                }
                if (serverBridge.isOnline(req.receiverUuid())) {
                    serverBridge.sendMessage(req.receiverUuid(), languageManager.format("tpa.expired_receiver", "player", senderName));
                }
            }
        }
    }

    public void onPlayerDisconnect(UUID disconnectedUuid, String playerName) {
        TpaRequest outgoing = outgoingBySender.remove(disconnectedUuid);
        if (outgoing != null) {
            incomingByReceiver.remove(outgoing.receiverUuid(), outgoing);
            if (serverBridge.isOnline(outgoing.receiverUuid())) {
                serverBridge.sendMessage(
                        outgoing.receiverUuid(),
                        languageManager.format("tpa.cancelled_disconnect", "player", playerName)
                );
            }
        }

        TpaRequest incoming = incomingByReceiver.remove(disconnectedUuid);
        if (incoming != null) {
            outgoingBySender.remove(incoming.senderUuid(), incoming);
            if (serverBridge.isOnline(incoming.senderUuid())) {
                serverBridge.sendMessage(
                        incoming.senderUuid(),
                        languageManager.format("tpa.cancelled_disconnect", "player", playerName)
                );
            }
        }

        teleportManager.cancelForPlayer(disconnectedUuid);
    }

    public boolean hasOutgoingRequest(UUID senderUuid) {
        return outgoingBySender.containsKey(senderUuid);
    }

    public boolean hasIncomingRequest(UUID receiverUuid) {
        return incomingByReceiver.containsKey(receiverUuid);
    }
}
