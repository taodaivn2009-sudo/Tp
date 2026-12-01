package com.simpletpahome.storage;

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
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

public final class DataStorage {
    private static final Gson GSON = new GsonBuilder()
            .setPrettyPrinting()
            .disableHtmlEscaping()
            .create();

    private final Path dataDir;
    private final Path backupDir;
    private final Path corruptDir;
    private final int maxBackupsPerPlayer;

    private final Map<UUID, PlayerData> cache = new ConcurrentHashMap<>();
    private final Set<UUID> dirtyPlayers = ConcurrentHashMap.newKeySet();
    private final ScheduledExecutorService ioExecutor;

    public DataStorage(Path modConfigDir, int autoSaveIntervalSeconds, int maxBackupsPerPlayer) {
        this.dataDir = modConfigDir.resolve("playerdata");
        this.backupDir = modConfigDir.resolve("backups");
        this.corruptDir = modConfigDir.resolve("corrupt");
        this.maxBackupsPerPlayer = Math.max(1, maxBackupsPerPlayer);
        this.ioExecutor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread thread = new Thread(r, "SimpleTPAHome-IO");
            thread.setDaemon(true);
            return thread;
        });

        try {
            Files.createDirectories(dataDir);
            Files.createDirectories(backupDir);
            Files.createDirectories(corruptDir);
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Could not create storage directories: " + ex.getMessage());
        }

        long interval = Math.max(10L, autoSaveIntervalSeconds);
        this.ioExecutor.scheduleAtFixedRate(this::flushDirtyInternal, interval, interval, TimeUnit.SECONDS);
    }

    public PlayerData getOrCreate(UUID uuid, String lastKnownName) {
        PlayerData existing = cache.get(uuid);
        if (existing != null) {
            if (lastKnownName != null && !lastKnownName.equals(existing.getLastKnownName())) {
                existing.setLastKnownName(lastKnownName);
                markDirty(uuid);
            }
            return existing;
        }
        return cache.computeIfAbsent(uuid, id -> loadFromDiskOrCreate(id, lastKnownName));
    }

    public void markDirty(UUID uuid) {
        if (uuid != null && cache.containsKey(uuid)) {
            dirtyPlayers.add(uuid);
        }
    }

    public void saveAsync(UUID uuid) {
        PlayerData data = cache.get(uuid);
        if (data == null) {
            return;
        }
        dirtyPlayers.remove(uuid);
        PlayerData snapshot = data.deepCopy();
        ioExecutor.execute(() -> writePlayerSnapshot(uuid, snapshot));
    }

    public void flushAllSync() {
        if (!ioExecutor.isShutdown()) {
            try {
                ioExecutor.submit(() -> {}).get(5, TimeUnit.SECONDS);
            } catch (Exception ex) {
                if (ex instanceof InterruptedException) {
                    Thread.currentThread().interrupt();
                }
            }
        }
        for (UUID uuid : dirtyPlayers.toArray(new UUID[0])) {
            dirtyPlayers.remove(uuid);
            PlayerData data = cache.get(uuid);
            if (data != null) {
                writePlayerSnapshot(uuid, data.deepCopy());
            }
        }
    }

    public void shutdown() {
        flushAllSync();
        ioExecutor.shutdown();
        try {
            if (!ioExecutor.awaitTermination(5, TimeUnit.SECONDS)) {
                ioExecutor.shutdownNow();
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            ioExecutor.shutdownNow();
        }
    }

    public void clearCacheForTesting() {
        cache.clear();
        dirtyPlayers.clear();
    }

    public Path getPlayerFile(UUID uuid) {
        return dataDir.resolve(uuid.toString() + ".json");
    }

    private void flushDirtyInternal() {
        for (UUID uuid : dirtyPlayers.toArray(new UUID[0])) {
            if (dirtyPlayers.remove(uuid)) {
                PlayerData data = cache.get(uuid);
                if (data != null) {
                    writePlayerSnapshot(uuid, data.deepCopy());
                }
            }
        }
    }

    private PlayerData loadFromDiskOrCreate(UUID uuid, String lastKnownName) {
        Path file = getPlayerFile(uuid);
        if (!Files.exists(file)) {
            PlayerData fresh = new PlayerData(uuid, lastKnownName);
            dirtyPlayers.add(uuid);
            return fresh;
        }

        PlayerData loaded = tryReadFile(file, uuid);
        if (loaded != null) {
            if (lastKnownName != null && !lastKnownName.equals(loaded.getLastKnownName())) {
                loaded.setLastKnownName(lastKnownName);
                dirtyPlayers.add(uuid);
            }
            return loaded;
        }

        // File is corrupted: quarantine and try restoring latest valid backup
        quarantineCorruptFile(file, uuid);
        PlayerData restored = tryRestoreLatestBackup(uuid);
        if (restored != null) {
            System.err.println("[SimpleTPAHome] Restored player data for " + uuid + " from backup.");
            dirtyPlayers.add(uuid);
            return restored;
        }

        System.err.println("[SimpleTPAHome] No valid backup for " + uuid + ". Re-initializing clean profile.");
        PlayerData clean = new PlayerData(uuid, lastKnownName);
        dirtyPlayers.add(uuid);
        return clean;
    }

    private PlayerData tryReadFile(Path file, UUID expectedUuid) {
        try (Reader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
            PlayerData parsed = GSON.fromJson(reader, PlayerData.class);
            if (parsed == null) {
                return null;
            }
            parsed.sanitize(expectedUuid);
            return parsed;
        } catch (IOException | JsonParseException | IllegalArgumentException ex) {
            System.err.println("[SimpleTPAHome] Corrupt JSON detected in " + file.getFileName() + ": " + ex.getMessage());
            return null;
        }
    }

    private void quarantineCorruptFile(Path file, UUID uuid) {
        try {
            Files.createDirectories(corruptDir);
            Path target = corruptDir.resolve(uuid + "-" + System.currentTimeMillis() + ".corrupt.json");
            Files.move(file, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Failed to quarantine corrupt file: " + ex.getMessage());
        }
    }

    private PlayerData tryRestoreLatestBackup(UUID uuid) {
        String prefix = uuid.toString() + "-";
        try (Stream<Path> stream = Files.list(backupDir)) {
            List<Path> backups = stream
                    .filter(p -> p.getFileName().toString().startsWith(prefix) && p.getFileName().toString().endsWith(".json"))
                    .sorted(Comparator.comparing(Path::getFileName).reversed())
                    .toList();
            for (Path backup : backups) {
                PlayerData candidate = tryReadFile(backup, uuid);
                if (candidate != null) {
                    return candidate;
                }
            }
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Could not inspect backup directory: " + ex.getMessage());
        }
        return null;
    }

    private synchronized void writePlayerSnapshot(UUID uuid, PlayerData snapshot) {
        Path file = getPlayerFile(uuid);
        try {
            Files.createDirectories(dataDir);
            if (Files.exists(file)) {
                createRollingBackup(uuid, file);
            }
            Path tempFile = dataDir.resolve(uuid + ".json.tmp");
            try (Writer writer = Files.newBufferedWriter(tempFile, StandardCharsets.UTF_8)) {
                GSON.toJson(snapshot, writer);
            }
            try {
                Files.move(tempFile, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException atomicUnsupported) {
                Files.move(tempFile, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Failed to save player data for " + uuid + ": " + ex.getMessage());
        }
    }

    private void createRollingBackup(UUID uuid, Path currentFile) {
        try {
            Files.createDirectories(backupDir);
            Path backupFile = backupDir.resolve(uuid + "-" + System.currentTimeMillis() + ".json");
            Files.copy(currentFile, backupFile, StandardCopyOption.REPLACE_EXISTING);

            String prefix = uuid.toString() + "-";
            try (Stream<Path> stream = Files.list(backupDir)) {
                List<Path> backups = stream
                        .filter(p -> p.getFileName().toString().startsWith(prefix) && p.getFileName().toString().endsWith(".json"))
                        .sorted(Comparator.comparing(Path::getFileName).reversed())
                        .toList();
                for (int i = maxBackupsPerPlayer; i < backups.size(); i++) {
                    Files.deleteIfExists(backups.get(i));
                }
            }
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Failed to write rolling backup for " + uuid + ": " + ex.getMessage());
        }
    }
}
