package com.simpletpahome.storage;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

public final class PlayerData {
    private String uuid;
    private String lastKnownName;
    private boolean tpaEnabled = true;
    private Map<String, HomeData> homes = new LinkedHashMap<>();
    private long updatedAt;

    public PlayerData() {
        // Required for Gson deserialization
    }

    public PlayerData(UUID uuid, String lastKnownName) {
        this.uuid = uuid.toString();
        this.lastKnownName = lastKnownName;
        this.tpaEnabled = true;
        this.homes = new LinkedHashMap<>();
        this.updatedAt = System.currentTimeMillis();
    }

    public UUID getUuid() {
        return UUID.fromString(uuid);
    }

    public String getLastKnownName() {
        return lastKnownName;
    }

    public void setLastKnownName(String lastKnownName) {
        this.lastKnownName = lastKnownName;
        touch();
    }

    public boolean isTpaEnabled() {
        return tpaEnabled;
    }

    public void setTpaEnabled(boolean tpaEnabled) {
        this.tpaEnabled = tpaEnabled;
        touch();
    }

    public synchronized boolean hasHome(String name) {
        return homes.containsKey(normalizeKey(name));
    }

    public synchronized HomeData getHome(String name) {
        return homes.get(normalizeKey(name));
    }

    public synchronized void putHome(HomeData home) {
        homes.put(normalizeKey(home.getName()), home);
        touch();
    }

    public synchronized HomeData removeHome(String name) {
        HomeData removed = homes.remove(normalizeKey(name));
        if (removed != null) {
            touch();
        }
        return removed;
    }

    public synchronized int getHomeCount() {
        return homes.size();
    }

    public synchronized Collection<HomeData> getHomes() {
        return Collections.unmodifiableCollection(new LinkedHashMap<>(homes).values());
    }

    public synchronized PlayerData deepCopy() {
        PlayerData copy = new PlayerData();
        copy.uuid = this.uuid;
        copy.lastKnownName = this.lastKnownName;
        copy.tpaEnabled = this.tpaEnabled;
        copy.updatedAt = this.updatedAt;
        copy.homes = new LinkedHashMap<>(this.homes);
        return copy;
    }

    public synchronized void sanitize(UUID expectedUuid) {
        this.uuid = expectedUuid.toString();
        if (this.homes == null) {
            this.homes = new LinkedHashMap<>();
        } else {
            Map<String, HomeData> clean = new LinkedHashMap<>();
            for (Map.Entry<String, HomeData> entry : this.homes.entrySet()) {
                HomeData value = entry.getValue();
                if (value != null && value.isStructurallyValid()) {
                    clean.put(normalizeKey(value.getName()), value);
                }
            }
            this.homes = clean;
        }
        if (this.updatedAt <= 0) {
            this.updatedAt = System.currentTimeMillis();
        }
    }

    public long getUpdatedAt() {
        return updatedAt;
    }

    private void touch() {
        this.updatedAt = System.currentTimeMillis();
    }

    public static String normalizeKey(String name) {
        return name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
    }
}
