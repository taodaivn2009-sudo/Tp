import type { ModSourceFile } from './types';

export const COMMAND_AND_ENTRYPOINT_JAVA_FILES: ModSourceFile[] = [
  {
    path: 'src/main/java/com/simpletpahome/SimpleTPAHome.java',
    language: 'java',
    category: 'entrypoint',
    descriptionVi: 'Điểm khởi chạy chính của mod (DedicatedServerModInitializer & ModInitializer), khởi tạo toàn bộ manager và lifecycle Fabric Server 1.6.4.',
    descriptionEn: 'Main mod entrypoint (DedicatedServerModInitializer & ModInitializer) wiring managers and Minecraft 1.6.4 server lifecycle hooks.',
    content: `package com.simpletpahome;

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
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/commands/TPACommands.java',
    language: 'java',
    category: 'commands',
    descriptionVi: 'Đăng ký 6 lệnh TPA theo API CommandBase thực tế của Minecraft 1.6.4 & Better Than Wolves CE 3.x (không dùng Brigadier của phiên bản mới).',
    descriptionEn: 'Registers all 6 TPA commands using Minecraft 1.6.4 / Better Than Wolves CE 3.x native CommandBase API (no modern Brigadier APIs).',
    content: `package com.simpletpahome.commands;

import com.simpletpahome.compat.Fabric164ServerBridge;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.managers.TPAManager;
import com.simpletpahome.managers.TPAManager.RequestType;
import net.minecraft.src.CommandBase;
import net.minecraft.src.CommandHandler;
import net.minecraft.src.EntityPlayerMP;
import net.minecraft.src.ICommand;
import net.minecraft.src.ICommandSender;

import java.util.List;
import java.util.UUID;

public final class TPACommands {
    private TPACommands() {}

    public static void registerAll(
            CommandHandler registry,
            TPAManager tpaManager,
            Fabric164ServerBridge bridge,
            LanguageManager languageManager
    ) {
        registry.registerCommand(new TpaCommand(tpaManager, bridge, languageManager));
        registry.registerCommand(new TpaHereCommand(tpaManager, bridge, languageManager));
        registry.registerCommand(new TpAcceptCommand(tpaManager, bridge, languageManager));
        registry.registerCommand(new TpDenyCommand(tpaManager, bridge, languageManager));
        registry.registerCommand(new TpCancelCommand(tpaManager, bridge, languageManager));
        registry.registerCommand(new TpaToggleCommand(tpaManager, bridge, languageManager));
    }

    private abstract static class BasePlayerCommand extends CommandBase {
        protected final TPAManager tpaManager;
        protected final Fabric164ServerBridge bridge;
        protected final LanguageManager languageManager;

        protected BasePlayerCommand(TPAManager tpaManager, Fabric164ServerBridge bridge, LanguageManager languageManager) {
            this.tpaManager = tpaManager;
            this.bridge = bridge;
            this.languageManager = languageManager;
        }

        @Override
        public int getRequiredPermissionLevel() {
            // Allow all players to invoke command; fine-grained checks are enforced by PermissionManager
            return 0;
        }

        @Override
        public boolean canCommandSenderUseCommand(ICommandSender source) {
            return true;
        }

        @Override
        public void processCommand(ICommandSender source, String[] args) {
            if (!(source instanceof EntityPlayerMP player)) {
                bridge.sendSourceMessage(source, languageManager.format("error.player_only"));
                return;
            }
            UUID playerUuid = bridge.resolvePlayerUuid(player);
            executePlayer(playerUuid, args);
        }

        @Override
        public int compareTo(Object other) {
            if (other instanceof ICommand cmd) {
                return this.getCommandName().compareTo(cmd.getCommandName());
            }
            return 0;
        }

        protected abstract void executePlayer(UUID playerUuid, String[] args);
    }

    private static final class TpaCommand extends BasePlayerCommand {
        TpaCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getCommandName() {
            return "tpa";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/tpa [player]";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            if (args == null || args.length == 0) {
                tpaManager.sendHelp(playerUuid);
                return;
            }
            tpaManager.sendRequest(playerUuid, args[0], RequestType.TPA);
        }

        @Override
        @SuppressWarnings("rawtypes")
        public List addTabCompletionOptions(ICommandSender source, String[] args) {
            return args.length == 1 ? getListOfStringsMatchingLastWord(args, bridge.getOnlinePlayerNames()) : null;
        }
    }

    private static final class TpaHereCommand extends BasePlayerCommand {
        TpaHereCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getCommandName() {
            return "tpahere";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/tpahere <player>";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            if (args == null || args.length == 0) {
                tpaManager.sendHelp(playerUuid);
                return;
            }
            tpaManager.sendRequest(playerUuid, args[0], RequestType.TPA_HERE);
        }

        @Override
        @SuppressWarnings("rawtypes")
        public List addTabCompletionOptions(ICommandSender source, String[] args) {
            return args.length == 1 ? getListOfStringsMatchingLastWord(args, bridge.getOnlinePlayerNames()) : null;
        }
    }

    private static final class TpAcceptCommand extends BasePlayerCommand {
        TpAcceptCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getCommandName() {
            return "tpaccept";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/tpaccept";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            tpaManager.acceptRequest(playerUuid);
        }
    }

    private static final class TpDenyCommand extends BasePlayerCommand {
        TpDenyCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getCommandName() {
            return "tpdeny";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/tpdeny";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            tpaManager.denyRequest(playerUuid);
        }
    }

    private static final class TpCancelCommand extends BasePlayerCommand {
        TpCancelCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getCommandName() {
            return "tpcancel";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/tpcancel";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            tpaManager.cancelOutgoing(playerUuid);
        }
    }

    private static final class TpaToggleCommand extends BasePlayerCommand {
        TpaToggleCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getCommandName() {
            return "tpatoggle";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/tpatoggle";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            tpaManager.toggleTpa(playerUuid);
        }
    }
}
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/commands/HomeCommands.java',
    language: 'java',
    category: 'commands',
    descriptionVi: 'Đăng ký 5 lệnh Home (/sethome, /home, /delhome, /homes, /renamehome) theo CommandBase của Minecraft 1.6.4 & Better Than Wolves CE 3.x.',
    descriptionEn: 'Registers all 5 Home commands (/sethome, /home, /delhome, /homes, /renamehome) on Minecraft 1.6.4 / Better Than Wolves CE 3.x CommandBase.',
    content: `package com.simpletpahome.commands;

import com.simpletpahome.compat.Fabric164ServerBridge;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.managers.HomeManager;
import net.minecraft.src.CommandBase;
import net.minecraft.src.CommandHandler;
import net.minecraft.src.EntityPlayerMP;
import net.minecraft.src.ICommand;
import net.minecraft.src.ICommandSender;

import java.util.UUID;

public final class HomeCommands {
    private HomeCommands() {}

    public static void registerAll(
            CommandHandler registry,
            HomeManager homeManager,
            Fabric164ServerBridge bridge,
            LanguageManager languageManager
    ) {
        registry.registerCommand(new SetHomeCommand(homeManager, bridge, languageManager));
        registry.registerCommand(new HomeCommand(homeManager, bridge, languageManager));
        registry.registerCommand(new DelHomeCommand(homeManager, bridge, languageManager));
        registry.registerCommand(new HomesCommand(homeManager, bridge, languageManager));
        registry.registerCommand(new RenameHomeCommand(homeManager, bridge, languageManager));
    }

    private abstract static class BaseHomeCommand extends CommandBase {
        protected final HomeManager homeManager;
        protected final Fabric164ServerBridge bridge;
        protected final LanguageManager languageManager;

        protected BaseHomeCommand(HomeManager homeManager, Fabric164ServerBridge bridge, LanguageManager languageManager) {
            this.homeManager = homeManager;
            this.bridge = bridge;
            this.languageManager = languageManager;
        }

        @Override
        public int getRequiredPermissionLevel() {
            return 0;
        }

        @Override
        public boolean canCommandSenderUseCommand(ICommandSender source) {
            return true;
        }

        @Override
        public void processCommand(ICommandSender source, String[] args) {
            if (!(source instanceof EntityPlayerMP player)) {
                bridge.sendSourceMessage(source, languageManager.format("error.player_only"));
                return;
            }
            executePlayer(bridge.resolvePlayerUuid(player), args);
        }

        @Override
        public int compareTo(Object other) {
            if (other instanceof ICommand cmd) {
                return this.getCommandName().compareTo(cmd.getCommandName());
            }
            return 0;
        }

        protected abstract void executePlayer(UUID playerUuid, String[] args);
    }

    private static final class SetHomeCommand extends BaseHomeCommand {
        SetHomeCommand(HomeManager h, Fabric164ServerBridge b, LanguageManager l) {
            super(h, b, l);
        }

        @Override
        public String getCommandName() {
            return "sethome";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/sethome [name]";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            String name = (args != null && args.length >= 1) ? args[0] : HomeManager.DEFAULT_HOME_NAME;
            homeManager.setHome(playerUuid, name);
        }
    }

    private static final class HomeCommand extends BaseHomeCommand {
        HomeCommand(HomeManager h, Fabric164ServerBridge b, LanguageManager l) {
            super(h, b, l);
        }

        @Override
        public String getCommandName() {
            return "home";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/home [name]";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            String name = (args != null && args.length >= 1) ? args[0] : HomeManager.DEFAULT_HOME_NAME;
            homeManager.teleportHome(playerUuid, name);
        }
    }

    private static final class DelHomeCommand extends BaseHomeCommand {
        DelHomeCommand(HomeManager h, Fabric164ServerBridge b, LanguageManager l) {
            super(h, b, l);
        }

        @Override
        public String getCommandName() {
            return "delhome";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/delhome <name>";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            String name = (args != null && args.length >= 1) ? args[0] : null;
            homeManager.deleteHome(playerUuid, name);
        }
    }

    private static final class HomesCommand extends BaseHomeCommand {
        HomesCommand(HomeManager h, Fabric164ServerBridge b, LanguageManager l) {
            super(h, b, l);
        }

        @Override
        public String getCommandName() {
            return "homes";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/homes";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            homeManager.listHomes(playerUuid);
        }
    }

    private static final class RenameHomeCommand extends BaseHomeCommand {
        RenameHomeCommand(HomeManager h, Fabric164ServerBridge b, LanguageManager l) {
            super(h, b, l);
        }

        @Override
        public String getCommandName() {
            return "renamehome";
        }

        @Override
        public String getCommandUsage(ICommandSender source) {
            return "/renamehome <old> <new>";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            if (args == null || args.length < 2) {
                homeManager.renameHome(playerUuid, null, null);
                return;
            }
            homeManager.renameHome(playerUuid, args[0], args[1]);
        }
    }
}
`,
  },
];
