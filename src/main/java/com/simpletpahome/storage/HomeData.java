package com.simpletpahome.storage;

import java.util.Objects;
import java.util.UUID;

public final class HomeData {
    private String name;
    private String ownerUuid;
    private double x;
    private double y;
    private double z;
    private float yaw;
    private float pitch;
    private int dimension;
    private long createdAt;

    public HomeData() {
        // Required for Gson deserialization
    }

    public HomeData(
            String name,
            UUID ownerUuid,
            double x,
            double y,
            double z,
            float yaw,
            float pitch,
            int dimension,
            long createdAt
    ) {
        this.name = Objects.requireNonNull(name, "name");
        this.ownerUuid = Objects.requireNonNull(ownerUuid, "ownerUuid").toString();
        this.x = x;
        this.y = y;
        this.z = z;
        this.yaw = yaw;
        this.pitch = pitch;
        this.dimension = dimension;
        this.createdAt = createdAt;
    }

    public String getName() {
        return name;
    }

    public UUID getOwnerUuid() {
        return UUID.fromString(ownerUuid);
    }

    public double getX() {
        return x;
    }

    public double getY() {
        return y;
    }

    public double getZ() {
        return z;
    }

    public float getYaw() {
        return yaw;
    }

    public float getPitch() {
        return pitch;
    }

    public int getDimension() {
        return dimension;
    }

    public long getCreatedAt() {
        return createdAt;
    }

    public HomeData withRenamed(String newName) {
        return new HomeData(
                newName,
                getOwnerUuid(),
                this.x,
                this.y,
                this.z,
                this.yaw,
                this.pitch,
                this.dimension,
                this.createdAt
        );
    }

    public String getDimensionLabel() {
        return switch (dimension) {
            case 0 -> "Overworld (0)";
            case -1 -> "Nether (-1)";
            case 1 -> "The End (1)";
            default -> "Dimension " + dimension;
        };
    }

    public boolean isStructurallyValid() {
        if (name == null || name.isBlank() || ownerUuid == null || ownerUuid.isBlank()) {
            return false;
        }
        try {
            UUID.fromString(ownerUuid);
        } catch (IllegalArgumentException ex) {
            return false;
        }
        return Double.isFinite(x) && Double.isFinite(y) && Double.isFinite(z)
                && Float.isFinite(yaw) && Float.isFinite(pitch);
    }
}
