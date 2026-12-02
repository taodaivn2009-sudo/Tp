package com.simpletpahome.commands;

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
