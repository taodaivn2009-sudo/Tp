package com.simpletpahome.compat;

import net.minecraft.block.Block;
import net.minecraft.block.material.Material;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.PlayerManager;
import net.minecraft.server.command.source.CommandSource;
import net.minecraft.server.entity.living.player.ServerPlayerEntity;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.text.Text;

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
     * Minecraft 1.6.4 predates Mojang's 1.7.6 online UUID API.
     * Uses Entity.getUuid() if persisted in player NBT, or derives a deterministic
     * RFC 4122 offline UUID from the canonical lowercase username so Home records
     * remain stable across restarts and never break when switching worlds.
     */
    public UUID resolvePlayerUuid(ServerPlayerEntity player) {
        UUID entityUuid = player.getUuid();
        if (entityUuid != null) {
            return entityUuid;
        }
        String canonical = "OfflinePlayer:" + player.getCommandSourceName().toLowerCase(Locale.ROOT);
        return UUID.nameUUIDFromBytes(canonical.getBytes(StandardCharsets.UTF_8));
    }

    public String[] getOnlinePlayerNames() {
        MinecraftServer srv = this.server;
        if (srv == null || srv.getPlayerManager() == null) {
            return new String[0];
        }
        return srv.getPlayerNames();
    }

    public void sendSourceMessage(CommandSource source, String message) {
        if (source != null) {
            source.sendMessage(Text.literal(message));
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
        ServerPlayerEntity player = srv.getPlayerManager().get(playerName);
        if (player != null) {
            return resolvePlayerUuid(player);
        }
        for (ServerPlayerEntity candidate : getOnlinePlayers(srv)) {
            if (candidate.getCommandSourceName().equalsIgnoreCase(playerName)) {
                return resolvePlayerUuid(candidate);
            }
        }
        return null;
    }

    @Override
    public String getPlayerName(UUID playerUuid) {
        ServerPlayerEntity player = findOnlinePlayer(playerUuid);
        return player != null ? player.getCommandSourceName() : playerUuid.toString().substring(0, 8);
    }

    @Override
    public boolean isOperator(UUID playerUuid) {
        MinecraftServer srv = this.server;
        ServerPlayerEntity player = findOnlinePlayer(playerUuid);
        if (srv == null || player == null) {
            return false;
        }
        return srv.getPlayerManager().isOp(player.getCommandSourceName());
    }

    @Override
    public Location getPlayerLocation(UUID playerUuid) {
        ServerPlayerEntity player = findOnlinePlayer(playerUuid);
        if (player == null) {
            return null;
        }
        return new Location(
                player.x,
                player.y,
                player.z,
                player.yaw,
                player.pitch,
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
        // Minecraft 1.6.4 world height is 0..255
        if (location.y() < 1.0 || location.y() > 253.0) {
            return false;
        }
        ServerWorld world = getWorldByDimension(location.dimension());
        if (world == null) {
            return false;
        }

        int bx = (int) Math.floor(location.x());
        int by = (int) Math.floor(location.y());
        int bz = (int) Math.floor(location.z());

        // Ensure target chunk is loaded before inspecting blocks
        world.getChunk(bx >> 4, bz >> 4);

        int floorId = world.getBlock(bx, by - 1, bz);
        int feetId = world.getBlock(bx, by, bz);
        int headId = world.getBlock(bx, by + 1, bz);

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
        ServerPlayerEntity player = findOnlinePlayer(playerUuid);
        if (srv == null || player == null || destination == null) {
            return false;
        }
        ServerWorld targetWorld = getWorldByDimension(destination.dimension());
        if (targetWorld == null) {
            return false;
        }

        // Handle cross-dimension transfer cleanly using 1.6.4 PlayerManager.changeDimension
        if (player.dimension != destination.dimension()) {
            srv.getPlayerManager().changeDimension(player, destination.dimension());
        }

        // Reset fall distance so players never suffer accidental fall damage on arrival
        player.fallDistance = 0.0F;
        player.networkHandler.teleport(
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
        ServerPlayerEntity player = findOnlinePlayer(playerUuid);
        if (player != null) {
            player.sendMessage(Text.literal(formattedMessage));
        }
    }

    private ServerPlayerEntity findOnlinePlayer(UUID playerUuid) {
        MinecraftServer srv = this.server;
        if (srv == null || playerUuid == null) {
            return null;
        }
        for (ServerPlayerEntity player : getOnlinePlayers(srv)) {
            if (playerUuid.equals(resolvePlayerUuid(player))) {
                return player;
            }
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private List<ServerPlayerEntity> getOnlinePlayers(MinecraftServer srv) {
        PlayerManager pm = srv.getPlayerManager();
        return pm != null ? (List<ServerPlayerEntity>) pm.players : List.of();
    }

    private ServerWorld getWorldByDimension(int dimensionId) {
        MinecraftServer srv = this.server;
        if (srv == null || srv.worlds == null) {
            return null;
        }
        for (ServerWorld world : srv.worlds) {
            if (world != null && world.dimension != null && world.dimension.id == dimensionId) {
                return world;
            }
        }
        return null;
    }

    private static boolean isHazardousBlock(int blockId) {
        if (blockId <= 0 || blockId >= Block.BY_ID.length) {
            return false;
        }
        Block block = Block.BY_ID[blockId];
        if (block == null) {
            return false;
        }
        Material material = block.material;
        return material == Material.LAVA
                || material == Material.FIRE
                || material == Material.CACTUS
                || blockId == Block.FIRE.id
                || blockId == Block.LAVA.id
                || blockId == Block.FLOWING_LAVA.id;
    }

    private static boolean isSolidSuffocating(int blockId) {
        if (blockId <= 0 || blockId >= Block.BY_ID.length) {
            return false;
        }
        Block block = Block.BY_ID[blockId];
        return block != null && block.material != null && block.material.blocksMovement();
    }

    private static boolean isSafeFloor(int blockId) {
        if (blockId <= 0 || blockId >= Block.BY_ID.length) {
            return false;
        }
        Block block = Block.BY_ID[blockId];
        return block != null
                && block.material != null
                && block.material.isSolid()
                && !isHazardousBlock(blockId);
    }
}
