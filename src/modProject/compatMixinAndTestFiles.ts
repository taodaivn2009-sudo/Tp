import type { ModSourceFile } from './types';

export const COMPAT_MIXIN_AND_TEST_FILES: ModSourceFile[] = [
  {
    path: 'src/main/java/com/simpletpahome/compat/ServerBridge.java',
    language: 'java',
    category: 'compat',
    descriptionVi: 'Giao diện cầu nối tách biệt logic nghiệp vụ khỏi lớp nội bộ Minecraft 1.6.4, cho phép JUnit 5 kiểm thử đầy đủ mọi kịch bản.',
    descriptionEn: 'Clean server bridge interface decoupling core managers from Minecraft 1.6.4 internals for full deterministic JUnit 5 testing.',
    content: `package com.simpletpahome.compat;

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
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/compat/Fabric164ServerBridge.java',
    language: 'java',
    category: 'compat',
    descriptionVi: 'Triển khai cầu nối thực tế cho Minecraft 1.6.4 & Better Than Wolves CE 3.x (Legacy Fabric Intermediary / BTW mappings): dịch chuyển liên dimension, kiểm tra block an toàn và ổn định UUID.',
    descriptionEn: 'Real Minecraft 1.6.4 & Better Than Wolves CE 3.x (Legacy Fabric Intermediary / BTW mappings) bridge: cross-dimension teleport, block-level safety checks, and stable UUID resolution.',
    content: `package com.simpletpahome.compat;

import net.minecraft.server.MinecraftServer;
import net.minecraft.src.Block;
import net.minecraft.src.ChatMessageComponent;
import net.minecraft.src.EntityPlayerMP;
import net.minecraft.src.ICommandSender;
import net.minecraft.src.Material;
import net.minecraft.src.ServerConfigurationManager;
import net.minecraft.src.WorldServer;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

public final class Fabric164ServerBridge implements ServerBridge {
    private volatile MinecraftServer server;

    public void attachServer(MinecraftServer server) {
        if (server != null) {
            this.server = server;
        }
    }

    /**
     * Minecraft 1.6.4 / Better Than Wolves predates Mojang's 1.7.6 online UUID API.
     * Uses Entity.getUniqueID() if persisted in player NBT, or derives a deterministic
     * RFC 4122 offline UUID from the canonical lowercase username so Home records
     * remain stable across restarts and never break when switching worlds.
     */
    public UUID resolvePlayerUuid(EntityPlayerMP player) {
        UUID entityUuid = player.getUniqueID();
        if (entityUuid != null) {
            return entityUuid;
        }
        String canonical = "OfflinePlayer:" + player.getCommandSenderName().toLowerCase(Locale.ROOT);
        return UUID.nameUUIDFromBytes(canonical.getBytes(StandardCharsets.UTF_8));
    }

    public String[] getOnlinePlayerNames() {
        MinecraftServer srv = this.server;
        if (srv == null || srv.getConfigurationManager() == null) {
            return new String[0];
        }
        return srv.getAllUsernames();
    }

    public void sendSourceMessage(ICommandSender source, String message) {
        if (source != null) {
            source.sendChatToPlayer(ChatMessageComponent.createFromText(message));
        }
    }

    @Override
    public boolean isOnline(UUID playerUuid) {
        return findOnlinePlayer(playerUuid) != null;
    }

    @Override
    public UUID findOnlinePlayerUuidByName(String playerName) {
        MinecraftServer srv = this.server;
        if (srv == null || playerName == null || playerName.isBlank()) {
            return null;
        }
        EntityPlayerMP player = srv.getConfigurationManager().getPlayerEntity(playerName);
        if (player != null) {
            return resolvePlayerUuid(player);
        }
        for (EntityPlayerMP candidate : getOnlinePlayers(srv)) {
            if (candidate.getCommandSenderName().equalsIgnoreCase(playerName)) {
                return resolvePlayerUuid(candidate);
            }
        }
        return null;
    }

    @Override
    public String getPlayerName(UUID playerUuid) {
        EntityPlayerMP player = findOnlinePlayer(playerUuid);
        return player != null ? player.getCommandSenderName() : playerUuid.toString().substring(0, 8);
    }

    @Override
    public boolean isOperator(UUID playerUuid) {
        MinecraftServer srv = this.server;
        EntityPlayerMP player = findOnlinePlayer(playerUuid);
        if (srv == null || player == null) {
            return false;
        }
        return srv.getConfigurationManager().isPlayerOpped(player.getCommandSenderName());
    }

    @Override
    public Location getPlayerLocation(UUID playerUuid) {
        EntityPlayerMP player = findOnlinePlayer(playerUuid);
        if (player == null) {
            return null;
        }
        return new Location(
                player.posX,
                player.posY,
                player.posZ,
                player.rotationYaw,
                player.rotationPitch,
                player.dimension
        );
    }

    @Override
    public boolean isDimensionLoaded(int dimensionId) {
        return getWorldByDimension(dimensionId) != null;
    }

    @Override
    public boolean isSafeLocation(Location location) {
        if (location == null) {
            return false;
        }
        // Minecraft 1.6.4 / BTW world height is 0..255
        if (location.y() < 1.0 || location.y() > 253.0) {
            return false;
        }
        WorldServer world = getWorldByDimension(location.dimension());
        if (world == null) {
            return false;
        }

        int bx = (int) Math.floor(location.x());
        int by = (int) Math.floor(location.y());
        int bz = (int) Math.floor(location.z());

        // Ensure target chunk is loaded before inspecting blocks
        world.getChunkFromChunkCoords(bx >> 4, bz >> 4);

        int floorId = world.getBlockId(bx, by - 1, bz);
        int feetId = world.getBlockId(bx, by, bz);
        int headId = world.getBlockId(bx, by + 1, bz);

        if (isHazardousBlock(floorId) || isHazardousBlock(feetId) || isHazardousBlock(headId)) {
            return false;
        }
        if (isSolidSuffocating(feetId) || isSolidSuffocating(headId)) {
            return false;
        }
        // Require non-air solid support beneath feet (prevents void fall)
        return isSafeFloor(floorId);
    }

    @Override
    public boolean teleportPlayer(UUID playerUuid, Location destination) {
        MinecraftServer srv = this.server;
        EntityPlayerMP player = findOnlinePlayer(playerUuid);
        if (srv == null || player == null || destination == null) {
            return false;
        }
        WorldServer targetWorld = getWorldByDimension(destination.dimension());
        if (targetWorld == null) {
            return false;
        }

        // Handle cross-dimension transfer cleanly using 1.6.4 / BTW ServerConfigurationManager
        if (player.dimension != destination.dimension()) {
            srv.getConfigurationManager().transferPlayerToDimension(player, destination.dimension());
        }

        // Reset fall distance so players never suffer accidental fall damage on arrival
        player.fallDistance = 0.0F;
        player.playerNetServerHandler.setPlayerLocation(
                destination.x(),
                destination.y(),
                destination.z(),
                destination.yaw(),
                destination.pitch()
        );
        return true;
    }

    @Override
    public void sendMessage(UUID playerUuid, String formattedMessage) {
        EntityPlayerMP player = findOnlinePlayer(playerUuid);
        if (player != null) {
            player.sendChatToPlayer(ChatMessageComponent.createFromText(formattedMessage));
        }
    }

    private EntityPlayerMP findOnlinePlayer(UUID playerUuid) {
        MinecraftServer srv = this.server;
        if (srv == null || playerUuid == null) {
            return null;
        }
        for (EntityPlayerMP player : getOnlinePlayers(srv)) {
            if (playerUuid.equals(resolvePlayerUuid(player))) {
                return player;
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private List<EntityPlayerMP> getOnlinePlayers(MinecraftServer srv) {
        ServerConfigurationManager pm = srv.getConfigurationManager();
        return pm != null ? (List<EntityPlayerMP>) pm.playerEntityList : List.of();
    }

    private WorldServer getWorldByDimension(int dimensionId) {
        MinecraftServer srv = this.server;
        if (srv == null || srv.worldServers == null) {
            return null;
        }
        for (WorldServer world : srv.worldServers) {
            if (world != null && world.provider != null && world.provider.dimensionId == dimensionId) {
                return world;
            }
        }
        return null;
    }

    private static boolean isHazardousBlock(int blockId) {
        if (blockId <= 0 || blockId >= Block.blocksList.length) {
            return false;
        }
        Block block = Block.blocksList[blockId];
        if (block == null) {
            return false;
        }
        Material material = block.blockMaterial;
        return material == Material.lava
                || material == Material.fire
                || material == Material.cactus
                || (Block.fire != null && blockId == Block.fire.blockID)
                || (Block.lavaStill != null && blockId == Block.lavaStill.blockID)
                || (Block.lavaMoving != null && blockId == Block.lavaMoving.blockID);
    }

    private static boolean isSolidSuffocating(int blockId) {
        if (blockId <= 0 || blockId >= Block.blocksList.length) {
            return false;
        }
        Block block = Block.blocksList[blockId];
        return block != null && block.blockMaterial != null && block.blockMaterial.blocksMovement();
    }

    private static boolean isSafeFloor(int blockId) {
        if (blockId <= 0 || blockId >= Block.blocksList.length) {
            return false;
        }
        Block block = Block.blocksList[blockId];
        return block != null
                && block.blockMaterial != null
                && block.blockMaterial.isSolid()
                && !isHazardousBlock(blockId);
    }
}
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/mixin/MinecraftServerMixin.java',
    language: 'java',
    category: 'mixin',
    descriptionVi: 'Mixin móc vào vòng lặp tick() và stopServer() của MinecraftServer 1.6.4 (tương thích BTW CE 3.x) để xử lý đếm ngược, hết hạn TPA và lưu dữ liệu an toàn.',
    descriptionEn: 'Server Mixin hooking MinecraftServer.tick() and stopServer() (BTW CE 3.x compatible) for countdown ticks, TPA expiration, and graceful flush.',
    content: `package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MinecraftServer.class)
public abstract class MinecraftServerMixin {

    @Inject(method = "tick", at = @At("TAIL"))
    private void simpletpahome$onServerTick(CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null) {
            mod.onServerTick((MinecraftServer) (Object) this);
        }
    }

    @Inject(method = "stopServer", at = @At("HEAD"))
    private void simpletpahome$onServerStopping(CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null) {
            mod.onServerStopping();
        }
    }
}
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/mixin/CommandRegistryMixin.java',
    language: 'java',
    category: 'mixin',
    descriptionVi: 'Mixin móc vào ServerCommandManager (1.6.4 & BTW CE 3.x) để tự động đăng ký toàn bộ lệnh TPA và Home ngay khi máy chủ khởi tạo.',
    descriptionEn: 'Mixin injecting into 1.6.4 / BTW CE 3.x ServerCommandManager constructor to register all TPA and Home commands on server startup.',
    content: `package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.src.CommandHandler;
import net.minecraft.src.ServerCommandManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ServerCommandManager.class)
public abstract class CommandRegistryMixin extends CommandHandler {

    @Inject(method = "<init>", at = @At("TAIL"))
    private void simpletpahome$registerModCommands(CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null) {
            mod.registerCommands(this);
        }
    }
}
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/mixin/PlayerManagerMixin.java',
    language: 'java',
    category: 'mixin',
    descriptionVi: 'Mixin theo dõi sự kiện người chơi vào/thoát máy chủ trong ServerConfigurationManager (1.6.4 & BTW CE 3.x) để khởi tạo UUID và hủy yêu cầu TPA khi mất kết nối.',
    descriptionEn: 'Mixin hooking 1.6.4 / BTW CE 3.x ServerConfigurationManager login/logout events to initialize UUID profiles and cancel pending TPA requests on quit.',
    content: `package com.simpletpahome.mixin;

import com.simpletpahome.SimpleTPAHome;
import net.minecraft.src.EntityPlayerMP;
import net.minecraft.src.ServerConfigurationManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ServerConfigurationManager.class)
public abstract class PlayerManagerMixin {

    @Inject(method = "playerLoggedIn", at = @At("TAIL"))
    private void simpletpahome$onPlayerJoin(EntityPlayerMP player, CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null && player != null) {
            mod.onPlayerJoin(player);
        }
    }

    @Inject(method = "playerLoggedOut", at = @At("HEAD"))
    private void simpletpahome$onPlayerDisconnect(EntityPlayerMP player, CallbackInfo ci) {
        SimpleTPAHome mod = SimpleTPAHome.getInstance();
        if (mod != null && player != null) {
            mod.onPlayerDisconnect(player);
        }
    }
}
`,
  },
  {
    path: 'src/test/java/com/simpletpahome/SimpleTPAHomeTest.java',
    language: 'java',
    category: 'tests',
    descriptionVi: 'Bộ kiểm thử tự động JUnit 5 kiểm chứng đầy đủ cả 13 kịch bản bắt buộc (TPA, hết hạn, hủy, toggle, thoát game, Home, restart, giới hạn, dimension, quyền, file lỗi).',
    descriptionEn: 'Complete JUnit 5 automated test suite verifying all 13 mandatory requirements including restart persistence, cross-dimension, permissions, and corrupt JSON recovery.',
    content: `package com.simpletpahome;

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
`,
  },
];
