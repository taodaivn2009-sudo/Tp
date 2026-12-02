package com.simpletpahome;

import com.simpletpahome.commands.HomeCommands;
import com.simpletpahome.commands.TPACommands;
import com.simpletpahome.compat.Fabric164ServerBridge;
import com.simpletpahome.config.ConfigManager;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.managers.CooldownManager;
import com.simpletpahome.managers.HomeManager;
import com.simpletpahome.managers.TPAManager;
import com.simpletpahome.managers.TeleportManager;
import com.simpletpahome.permissions.PermissionManager;
import com.simpletpahome.storage.DataStorage;
import net.fabricmc.api.DedicatedServerModInitializer;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.server.MinecraftServer;
import net.minecraft.src.CommandHandler;
import net.minecraft.src.EntityPlayerMP;

import java.nio.file.Path;
import java.util.UUID;

public final class SimpleTPAHome implements DedicatedServerModInitializer, ModInitializer {
    public static final String MOD_ID = "simpletpahome";
    public static final String MOD_VERSION = "1.0.0";

    private static volatile SimpleTPAHome instance;
    private static volatile boolean initialized = false;

    private ConfigManager configManager;
    private LanguageManager languageManager;
    private DataStorage dataStorage;
    private Fabric164ServerBridge serverBridge;
    private PermissionManager permissionManager;
    private CooldownManager cooldownManager;
    private TeleportManager teleportManager;
    private TPAManager tpaManager;
    private HomeManager homeManager;

    private long tickCounter = 0L;

    @Override
    public void onInitialize() {
        bootstrap();
    }

    @Override
    public void onInitializeServer() {
        bootstrap();
    }

    private synchronized void bootstrap() {
        if (initialized) {
            return;
        }
        instance = this;
        Path configDir = FabricLoader.getInstance().getConfigDir();
        Path modDir = configDir.resolve(MOD_ID);

        this.configManager = new ConfigManager(configDir);
        this.configManager.load();

        this.languageManager = new LanguageManager(modDir);
        this.languageManager.load(this.configManager.getConfig().defaultLanguage);

        this.dataStorage = new DataStorage(
                modDir,
                this.configManager.getConfig().autoSaveIntervalSeconds,
                this.configManager.getConfig().maxBackupsPerPlayer
        );

        this.serverBridge = new Fabric164ServerBridge();
        this.permissionManager = new PermissionManager(this.configManager, this.serverBridge);
        this.cooldownManager = new CooldownManager(this.permissionManager);
        this.teleportManager = new TeleportManager(this.serverBridge, this.configManager, this.languageManager);
        this.tpaManager = new TPAManager(
                this.serverBridge,
                this.configManager,
                this.languageManager,
                this.permissionManager,
                this.cooldownManager,
                this.teleportManager,
                this.dataStorage
        );
        this.homeManager = new HomeManager(
                this.serverBridge,
                this.configManager,
                this.languageManager,
                this.permissionManager,
                this.cooldownManager,
                this.teleportManager,
                this.dataStorage
        );

        initialized = true;
        boolean btwLoaded = FabricLoader.getInstance().isModLoaded("btw");
        System.out.println("[SimpleTPAHome] Initialized v" + MOD_VERSION
                + " for Legacy Fabric Server 1.6.4 (Java 17, BetterThanWolves=" + btwLoaded + ").");
    }

    public static SimpleTPAHome getInstance() {
        return instance;
    }

    public void attachServer(MinecraftServer server) {
        this.serverBridge.attachServer(server);
    }

    public void registerCommands(CommandHandler registry) {
        TPACommands.registerAll(registry, this.tpaManager, this.serverBridge, this.languageManager);
        HomeCommands.registerAll(registry, this.homeManager, this.serverBridge, this.languageManager);
        System.out.println("[SimpleTPAHome] Registered TPA and Home commands into Minecraft 1.6.4 CommandHandler.");
    }

    public void onServerTick(MinecraftServer server) {
        this.serverBridge.attachServer(server);
        this.tickCounter++;

        // Run teleport movement/countdown checks every 5 ticks (4 times/sec) to minimize main-thread overhead
        if (this.tickCounter % 5L == 0L) {
            this.teleportManager.tick();
        }
        // Check TPA request expirations and cooldown cleanup once per second (20 ticks)
        if (this.tickCounter % 20L == 0L) {
            this.tpaManager.tickExpirations();
            this.cooldownManager.cleanupExpired();
        }
    }

    public void onPlayerJoin(EntityPlayerMP player) {
        UUID uuid = this.serverBridge.resolvePlayerUuid(player);
        this.dataStorage.getOrCreate(uuid, player.getCommandSenderName());
    }

    public void onPlayerDisconnect(EntityPlayerMP player) {
        UUID uuid = this.serverBridge.resolvePlayerUuid(player);
        String name = player.getCommandSenderName();
        this.tpaManager.onPlayerDisconnect(uuid, name);
        this.dataStorage.saveAsync(uuid);
    }

    public void onServerStopping() {
        System.out.println("[SimpleTPAHome] Flushing player data before server shutdown...");
        this.dataStorage.shutdown();
    }

    public ConfigManager getConfigManager() {
        return configManager;
    }

    public LanguageManager getLanguageManager() {
        return languageManager;
    }

    public DataStorage getDataStorage() {
        return dataStorage;
    }

    public PermissionManager getPermissionManager() {
        return permissionManager;
    }

    public TPAManager getTpaManager() {
        return tpaManager;
    }

    public HomeManager getHomeManager() {
        return homeManager;
    }
}
