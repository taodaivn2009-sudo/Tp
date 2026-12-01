import type { ModSourceFile } from './types';

export const MANAGER_JAVA_FILES: ModSourceFile[] = [
  {
    path: 'src/main/java/com/simpletpahome/managers/CooldownManager.java',
    language: 'java',
    category: 'managers',
    descriptionVi: 'Quản lý Cooldown riêng biệt cho TPA, Home và chống spam yêu cầu, hỗ trợ Admin bypass qua PermissionManager.',
    descriptionEn: 'Tracks independent cooldowns for TPA, Home, and anti-spam rate limiting, respecting Admin cooldown bypass permissions.',
    content: `package com.simpletpahome.managers;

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
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/managers/TeleportManager.java',
    language: 'java',
    category: 'managers',
    descriptionVi: 'Xử lý đếm ngược dịch chuyển (mặc định 3 giây), kiểm tra di chuyển để hủy, kiểm tra trực tuyến, kiểm tra dimension và vị trí an toàn.',
    descriptionEn: 'Handles teleport warmup countdown (default 3s), movement cancellation, online presence check, dimension check, and safe landing verification.',
    content: `package com.simpletpahome.managers;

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
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/managers/TPAManager.java',
    language: 'java',
    category: 'managers',
    descriptionVi: 'Quản lý toàn bộ vòng đời TPA/TPAHere: 1 yêu cầu/chiều, tự hết hạn 60s, chống spam, toggle nhận TPA và tự hủy khi người chơi thoát.',
    descriptionEn: 'Manages full TPA/TPAHere lifecycle: 1 request per direction, 60s expiration, spam guard, TPA toggle, and disconnect cleanup.',
    content: `package com.simpletpahome.managers;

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
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/managers/HomeManager.java',
    language: 'java',
    category: 'managers',
    descriptionVi: 'Quản lý toàn bộ lệnh Home (/sethome, /home, /delhome, /homes, /renamehome), kiểm tra giới hạn 3 Home, dimension, an toàn và lưu UUID.',
    descriptionEn: 'Manages all Home operations (/sethome, /home, /delhome, /homes, /renamehome), 3-home limit + admin bypass, dimension & safety validation, and UUID persistence.',
    content: `package com.simpletpahome.managers;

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
`,
  },
];
