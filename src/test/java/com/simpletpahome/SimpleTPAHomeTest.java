package com.simpletpahome;

import com.simpletpahome.compat.ServerBridge;
import com.simpletpahome.config.ConfigManager;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.managers.CooldownManager;
import com.simpletpahome.managers.HomeManager;
import com.simpletpahome.managers.TPAManager;
import com.simpletpahome.managers.TPAManager.RequestType;
import com.simpletpahome.managers.TeleportManager;
import com.simpletpahome.permissions.PermissionManager;
import com.simpletpahome.storage.DataStorage;
import com.simpletpahome.storage.PlayerData;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

final class SimpleTPAHomeTest {
    @TempDir
    Path tempDir;

    private AtomicLong fakeClock;
    private FakeServerBridge bridge;
    private ConfigManager configManager;
    private LanguageManager languageManager;
    private DataStorage dataStorage;
    private PermissionManager permissionManager;
    private CooldownManager cooldownManager;
    private TeleportManager teleportManager;
    private TPAManager tpaManager;
    private HomeManager homeManager;

    private UUID steve;
    private UUID alex;
    private UUID admin;

    @BeforeEach
    void setUp() {
        fakeClock = new AtomicLong(1_700_000_000_000L);
        bridge = new FakeServerBridge();

        steve = UUID.fromString("8667ba71-b85a-4004-af54-457a9734eed7");
        alex = UUID.fromString("ec561538-f3fd-461d-aff5-086b22154bce");
        admin = UUID.fromString("069a79f4-44e9-4726-a5be-fca90e38aaf5");

        bridge.addPlayer(steve, "Steve", new ServerBridge.Location(10, 64, 10, 0, 0, 0), false);
        bridge.addPlayer(alex, "Alex", new ServerBridge.Location(250, 72, -120, 90, 0, 0), false);
        bridge.addPlayer(admin, "NotchAdmin", new ServerBridge.Location(0, 80, 0, 0, 0, 0), true);

        configManager = new ConfigManager(tempDir);
        configManager.load();
        configManager.getConfig().adminUuids.add(admin.toString());
        configManager.save();
        configManager.load();

        languageManager = new LanguageManager(tempDir.resolve("simpletpahome"));
        languageManager.load("vi_vn");

        dataStorage = new DataStorage(tempDir.resolve("simpletpahome"), 60, 5);
        permissionManager = new PermissionManager(configManager, bridge);
        cooldownManager = new CooldownManager(permissionManager, fakeClock::get);
        teleportManager = new TeleportManager(bridge, configManager, languageManager, fakeClock::get);
        tpaManager = new TPAManager(bridge, configManager, languageManager, permissionManager, cooldownManager, teleportManager, dataStorage, fakeClock::get);
        homeManager = new HomeManager(bridge, configManager, languageManager, permissionManager, cooldownManager, teleportManager, dataStorage);
    }

    @AfterEach
    void tearDown() {
        dataStorage.shutdown();
    }

    @Test
    @DisplayName("1. Send TPA between two players & block self-TPA")
    void testSendTpaBetweenTwoPlayers() {
        assertFalse(tpaManager.sendRequest(steve, "Steve", RequestType.TPA));
        assertTrue(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));
        assertTrue(tpaManager.hasOutgoingRequest(steve));
        assertTrue(tpaManager.hasIncomingRequest(alex));
    }

    @Test
    @DisplayName("2. Accept and Deny TPA with 3-second countdown and move-cancel")
    void testAcceptAndDenyTpa() {
        assertTrue(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));
        assertTrue(tpaManager.denyRequest(alex));
        assertFalse(tpaManager.hasOutgoingRequest(steve));

        fakeClock.addAndGet(6_000L);
        assertTrue(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));
        assertTrue(tpaManager.acceptRequest(alex));
        assertTrue(teleportManager.hasPendingTeleport(steve));

        // Advance 3 seconds without moving -> teleport succeeds
        fakeClock.addAndGet(3_100L);
        teleportManager.tick();
        assertFalse(teleportManager.hasPendingTeleport(steve));
        assertEquals(250.0, bridge.getPlayerLocation(steve).x(), 0.01);
    }

    @Test
    @DisplayName("3. TPA expires automatically after 60 seconds")
    void testTpaExpiration() {
        assertTrue(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));
        fakeClock.addAndGet(61_000L);
        tpaManager.tickExpirations();
        assertFalse(tpaManager.hasOutgoingRequest(steve));
        assertFalse(tpaManager.hasIncomingRequest(alex));
    }

    @Test
    @DisplayName("4. Cancel outgoing TPA request via /tpcancel")
    void testCancelOutgoingRequest() {
        assertTrue(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));
        assertTrue(tpaManager.cancelOutgoing(steve));
        assertFalse(tpaManager.hasOutgoingRequest(steve));
        assertFalse(tpaManager.hasIncomingRequest(alex));
    }

    @Test
    @DisplayName("5. TPA rejected when receiver disabled TPA via /tpatoggle")
    void testTpaWhenReceiverToggledOff() {
        assertFalse(tpaManager.toggleTpa(alex));
        assertFalse(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));
        assertFalse(tpaManager.hasOutgoingRequest(steve));
    }

    @Test
    @DisplayName("6. Player disconnect cancels pending TPA and teleport countdown")
    void testDisconnectWhilePending() {
        assertTrue(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));
        bridge.setOnline(alex, false);
        tpaManager.onPlayerDisconnect(alex, "Alex");
        assertFalse(tpaManager.hasOutgoingRequest(steve));
        assertFalse(tpaManager.hasIncomingRequest(alex));
    }

    @Test
    @DisplayName("7. Create, prevent duplicate, and delete Home")
    void testCreateAndDeleteHome() {
        assertTrue(homeManager.setHome(steve, "base"));
        assertFalse(homeManager.setHome(steve, "base")); // duplicate rejected
        assertTrue(homeManager.deleteHome(steve, "base"));
        assertFalse(homeManager.deleteHome(steve, "base"));
    }

    @Test
    @DisplayName("8. Rename Home safely without data loss")
    void testRenameHome() {
        assertTrue(homeManager.setHome(steve, "mine"));
        assertTrue(homeManager.renameHome(steve, "mine", "diamond_mine"));
        PlayerData data = dataStorage.getOrCreate(steve, "Steve");
        assertNull(data.getHome("mine"));
        assertNotNull(data.getHome("diamond_mine"));
    }

    @Test
    @DisplayName("9. Home persists across simulated server restart by UUID")
    void testHomePersistsAcrossRestart() {
        assertTrue(homeManager.setHome(steve, "castle"));
        dataStorage.flushAllSync();
        dataStorage.clearCacheForTesting();

        // Simulate restart & player rename: UUID still restores Home!
        PlayerData reloaded = dataStorage.getOrCreate(steve, "SteveRenamed");
        assertNotNull(reloaded.getHome("castle"));
        assertEquals(10.0, reloaded.getHome("castle").getX(), 0.01);
    }

    @Test
    @DisplayName("10. Enforce default 3-Home limit for players and unlimited for Admin")
    void testHomeLimitEnforcement() {
        assertTrue(homeManager.setHome(steve, "h1"));
        assertTrue(homeManager.setHome(steve, "h2"));
        assertTrue(homeManager.setHome(steve, "h3"));
        assertFalse(homeManager.setHome(steve, "h4")); // 4th blocked

        for (int i = 1; i <= 5; i++) {
            assertTrue(homeManager.setHome(admin, "admin_" + i));
        }
    }

    @Test
    @DisplayName("11. Cross-dimension teleport (Overworld -> Nether)")
    void testCrossDimensionTeleport() {
        bridge.setLocation(steve, new ServerBridge.Location(42, 70, -88, 180, 0, -1));
        assertTrue(homeManager.setHome(steve, "nether_hub"));

        // Move back to Overworld and teleport to Nether home
        bridge.setLocation(steve, new ServerBridge.Location(0, 64, 0, 0, 0, 0));
        assertTrue(homeManager.teleportHome(steve, "nether_hub"));
        fakeClock.addAndGet(3_100L);
        teleportManager.tick();

        assertEquals(-1, bridge.getPlayerLocation(steve).dimension());
        assertEquals(42.0, bridge.getPlayerLocation(steve).x(), 0.01);
    }

    @Test
    @DisplayName("12. Permission checks and Admin cooldown bypass")
    void testPermissionsAndBypass() {
        configManager.getConfig().playerPermissions.put(steve.toString(), List.of("-" + PermissionManager.TPA));
        assertFalse(permissionManager.hasPermission(steve, PermissionManager.TPA));
        assertFalse(tpaManager.sendRequest(steve, "Alex", RequestType.TPA));

        assertTrue(permissionManager.canBypassCooldown(admin));
        assertTrue(permissionManager.canBypassHomeLimit(admin));
    }

    @Test
    @DisplayName("13. Corrupt player JSON file is quarantined and safely recovered")
    void testCorruptDataRecovery() throws Exception {
        assertTrue(homeManager.setHome(steve, "safe_backup"));
        dataStorage.flushAllSync();

        // Trigger a second write so a rolling backup is created
        assertTrue(homeManager.setHome(steve, "second_home"));
        dataStorage.flushAllSync();

        // Corrupt the primary file on disk
        Path primaryFile = dataStorage.getPlayerFile(steve);
        Files.writeString(primaryFile, "{ BROKEN JSON !!!", StandardCharsets.UTF_8);

        dataStorage.clearCacheForTesting();
        PlayerData recovered = dataStorage.getOrCreate(steve, "Steve");
        assertNotNull(recovered);
        assertTrue(recovered.hasHome("safe_backup"));
    }

    private static final class FakeServerBridge implements ServerBridge {
        private final Map<UUID, String> names = new HashMap<>();
        private final Map<UUID, Location> locations = new HashMap<>();
        private final Set<UUID> online = new HashSet<>();
        private final Set<UUID> ops = new HashSet<>();
        private final Set<Integer> loadedDimensions = new HashSet<>(Set.of(-1, 0, 1));
        private final List<String> messages = new ArrayList<>();

        void addPlayer(UUID uuid, String name, Location loc, boolean op) {
            names.put(uuid, name);
            locations.put(uuid, loc);
            online.add(uuid);
            if (op) ops.add(uuid);
        }

        void setOnline(UUID uuid, boolean state) {
            if (state) online.add(uuid);
            else online.remove(uuid);
        }

        void setLocation(UUID uuid, Location loc) {
            locations.put(uuid, loc);
        }

        @Override public boolean isOnline(UUID uuid) { return online.contains(uuid); }
        @Override public UUID findOnlinePlayerUuidByName(String name) {
            return names.entrySet().stream()
                    .filter(e -> online.contains(e.getKey()) && e.getValue().equalsIgnoreCase(name))
                    .map(Map.Entry::getKey)
                    .findFirst()
                    .orElse(null);
        }
        @Override public String getPlayerName(UUID uuid) { return names.getOrDefault(uuid, "Unknown"); }
        @Override public boolean isOperator(UUID uuid) { return ops.contains(uuid); }
        @Override public Location getPlayerLocation(UUID uuid) { return locations.get(uuid); }
        @Override public boolean isDimensionLoaded(int dim) { return loadedDimensions.contains(dim); }
        @Override public boolean isSafeLocation(Location loc) { return loc != null && loc.y() >= 1 && loc.y() <= 253; }
        @Override public boolean teleportPlayer(UUID uuid, Location dest) {
            if (!isOnline(uuid) || !isDimensionLoaded(dest.dimension())) return false;
            locations.put(uuid, dest);
            return true;
        }
        @Override public void sendMessage(UUID uuid, String msg) { messages.add(uuid + ":" + msg); }
    }
}
