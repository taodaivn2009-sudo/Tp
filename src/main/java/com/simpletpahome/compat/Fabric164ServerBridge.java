package com.simpletpahome.compat;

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
