package com.simpletpahome.commands;

import com.simpletpahome.compat.Fabric164ServerBridge;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.managers.HomeManager;
import net.minecraft.server.command.AbstractCommand;
import net.minecraft.server.command.Command;
import net.minecraft.server.command.handler.CommandRegistry;
import net.minecraft.server.command.source.CommandSource;
import net.minecraft.server.entity.living.player.ServerPlayerEntity;

import java.util.UUID;

public final class HomeCommands {
    private HomeCommands() {}

    public static void registerAll(
            CommandRegistry registry,
            HomeManager homeManager,
            Fabric164ServerBridge bridge,
            LanguageManager languageManager
    ) {
        registry.register(new SetHomeCommand(homeManager, bridge, languageManager));
        registry.register(new HomeCommand(homeManager, bridge, languageManager));
        registry.register(new DelHomeCommand(homeManager, bridge, languageManager));
        registry.register(new HomesCommand(homeManager, bridge, languageManager));
        registry.register(new RenameHomeCommand(homeManager, bridge, languageManager));
    }

    private abstract static class BaseHomeCommand extends AbstractCommand {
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
        public boolean canUse(CommandSource source) {
            return true;
        }

        @Override
        public void run(CommandSource source, String[] args) {
            if (!(source instanceof ServerPlayerEntity player)) {
                bridge.sendSourceMessage(source, languageManager.format("error.player_only"));
                return;
            }
            executePlayer(bridge.resolvePlayerUuid(player), args);
        }

        @Override
        public int compareTo(Object other) {
            if (other instanceof Command cmd) {
                return this.getName().compareTo(cmd.getName());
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
        public String getName() {
            return "sethome";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public String getName() {
            return "home";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public String getName() {
            return "delhome";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public String getName() {
            return "homes";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public String getName() {
            return "renamehome";
        }

        @Override
        public String getUsage(CommandSource source) {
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
