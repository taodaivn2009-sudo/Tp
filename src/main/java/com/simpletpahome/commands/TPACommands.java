package com.simpletpahome.commands;

import com.simpletpahome.compat.Fabric164ServerBridge;
import com.simpletpahome.language.LanguageManager;
import com.simpletpahome.managers.TPAManager;
import com.simpletpahome.managers.TPAManager.RequestType;
import net.minecraft.server.command.AbstractCommand;
import net.minecraft.server.command.Command;
import net.minecraft.server.command.handler.CommandRegistry;
import net.minecraft.server.command.source.CommandSource;
import net.minecraft.server.entity.living.player.ServerPlayerEntity;

import java.util.List;
import java.util.UUID;

public final class TPACommands {
    private TPACommands() {}

    public static void registerAll(
            CommandRegistry registry,
            TPAManager tpaManager,
            Fabric164ServerBridge bridge,
            LanguageManager languageManager
    ) {
        registry.register(new TpaCommand(tpaManager, bridge, languageManager));
        registry.register(new TpaHereCommand(tpaManager, bridge, languageManager));
        registry.register(new TpAcceptCommand(tpaManager, bridge, languageManager));
        registry.register(new TpDenyCommand(tpaManager, bridge, languageManager));
        registry.register(new TpCancelCommand(tpaManager, bridge, languageManager));
        registry.register(new TpaToggleCommand(tpaManager, bridge, languageManager));
    }

    private abstract static class BasePlayerCommand extends AbstractCommand {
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
        public boolean canUse(CommandSource source) {
            return true;
        }

        @Override
        public void run(CommandSource source, String[] args) {
            if (!(source instanceof ServerPlayerEntity player)) {
                bridge.sendSourceMessage(source, languageManager.format("error.player_only"));
                return;
            }
            UUID playerUuid = bridge.resolvePlayerUuid(player);
            executePlayer(playerUuid, args);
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

    private static final class TpaCommand extends BasePlayerCommand {
        TpaCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getName() {
            return "tpa";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public List getSuggestions(CommandSource source, String[] args) {
            return args.length == 1 ? suggestMatching(args, bridge.getOnlinePlayerNames()) : null;
        }
    }

    private static final class TpaHereCommand extends BasePlayerCommand {
        TpaHereCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getName() {
            return "tpahere";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public List getSuggestions(CommandSource source, String[] args) {
            return args.length == 1 ? suggestMatching(args, bridge.getOnlinePlayerNames()) : null;
        }
    }

    private static final class TpAcceptCommand extends BasePlayerCommand {
        TpAcceptCommand(TPAManager m, Fabric164ServerBridge b, LanguageManager l) {
            super(m, b, l);
        }

        @Override
        public String getName() {
            return "tpaccept";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public String getName() {
            return "tpdeny";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public String getName() {
            return "tpcancel";
        }

        @Override
        public String getUsage(CommandSource source) {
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
        public String getName() {
            return "tpatoggle";
        }

        @Override
        public String getUsage(CommandSource source) {
            return "/tpatoggle";
        }

        @Override
        protected void executePlayer(UUID playerUuid, String[] args) {
            tpaManager.toggleTpa(playerUuid);
        }
    }
}
