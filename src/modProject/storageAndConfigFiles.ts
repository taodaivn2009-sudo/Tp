import type { ModSourceFile } from './types';

export const STORAGE_AND_CONFIG_JAVA_FILES: ModSourceFile[] = [
  {
    path: 'src/main/java/com/simpletpahome/config/ConfigManager.java',
    language: 'java',
    category: 'config',
    descriptionVi: 'Đọc, xác thực và tự động tạo config/simpletpahome.json kèm xử lý phục hồi khi file cấu hình bị lỗi cú pháp.',
    descriptionEn: 'Loads, validates, and auto-generates config/simpletpahome.json with corrupt-file quarantine and safe defaults.',
    content: `package com.simpletpahome.config;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParseException;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public final class ConfigManager {
    private static final Gson GSON = new GsonBuilder()
            .setPrettyPrinting()
            .disableHtmlEscaping()
            .create();

    private final Path configFile;
    private volatile ModConfig config;
    private volatile Set<UUID> adminUuidSet = Collections.emptySet();

    public ConfigManager(Path configDir) {
        this.configFile = configDir.resolve("simpletpahome.json");
        this.config = new ModConfig();
    }

    public synchronized void load() {
        try {
            Files.createDirectories(configFile.getParent());
            if (!Files.exists(configFile)) {
                this.config = new ModConfig();
                save();
                rebuildIndexes();
                return;
            }
            try (Reader reader = Files.newBufferedReader(configFile, StandardCharsets.UTF_8)) {
                ModConfig loaded = GSON.fromJson(reader, ModConfig.class);
                if (loaded == null) {
                    throw new JsonParseException("Empty config JSON");
                }
                loaded.sanitize();
                this.config = loaded;
                rebuildIndexes();
            }
        } catch (IOException | JsonParseException ex) {
            quarantineCorruptConfig();
            this.config = new ModConfig();
            save();
            rebuildIndexes();
        }
    }

    public synchronized void save() {
        try {
            Files.createDirectories(configFile.getParent());
            Path tempFile = configFile.resolveSibling(configFile.getFileName() + ".tmp");
            try (Writer writer = Files.newBufferedWriter(tempFile, StandardCharsets.UTF_8)) {
                GSON.toJson(this.config, writer);
            }
            Files.move(tempFile, configFile, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException ignored) {
            try {
                try (Writer writer = Files.newBufferedWriter(configFile, StandardCharsets.UTF_8)) {
                    GSON.toJson(this.config, writer);
                }
            } catch (IOException e) {
                System.err.println("[SimpleTPAHome] Failed to write config/simpletpahome.json: " + e.getMessage());
            }
        }
    }

    private void quarantineCorruptConfig() {
        if (!Files.exists(configFile)) {
            return;
        }
        try {
            Path backup = configFile.resolveSibling("simpletpahome.corrupt-" + System.currentTimeMillis() + ".json");
            Files.move(configFile, backup, StandardCopyOption.REPLACE_EXISTING);
            System.err.println("[SimpleTPAHome] Corrupt config quarantined to: " + backup.getFileName());
        } catch (IOException e) {
            System.err.println("[SimpleTPAHome] Could not quarantine corrupt config: " + e.getMessage());
        }
    }

    private void rebuildIndexes() {
        Set<UUID> parsed = new HashSet<>();
        if (config.adminUuids != null) {
            for (String raw : config.adminUuids) {
                if (raw == null || raw.isBlank()) {
                    continue;
                }
                try {
                    parsed.add(UUID.fromString(raw.trim()));
                } catch (IllegalArgumentException ignored) {
                    System.err.println("[SimpleTPAHome] Skipping invalid admin UUID in config: " + raw);
                }
            }
        }
        this.adminUuidSet = Collections.unmodifiableSet(parsed);
    }

    public ModConfig getConfig() {
        return config;
    }

    public boolean isAdminUuid(UUID uuid) {
        return uuid != null && adminUuidSet.contains(uuid);
    }

    public boolean isCommandEnabled(String commandKey) {
        if (config.commands == null || commandKey == null) {
            return true;
        }
        Boolean enabled = config.commands.get(commandKey.toLowerCase(Locale.ROOT));
        return enabled == null || enabled;
    }

    public static final class ModConfig {
        public int defaultHomeLimit = 3;
        public int tpaExpirationSeconds = 60;
        public int teleportDelaySeconds = 3;
        public int tpaCooldownSeconds = 30;
        public int homeCooldownSeconds = 30;
        public int tpaSpamWindowSeconds = 5;
        public boolean cancelTeleportOnMove = true;
        public double moveCancelThresholdBlocks = 0.25;
        public boolean safeLocationCheck = true;
        public int autoSaveIntervalSeconds = 60;
        public int maxBackupsPerPlayer = 5;
        public String defaultLanguage = "vi_vn";
        public Map<String, Boolean> commands = defaultCommands();
        public List<String> adminUuids = new ArrayList<>();
        public Map<String, List<String>> playerPermissions = new HashMap<>();

        private static Map<String, Boolean> defaultCommands() {
            Map<String, Boolean> map = new HashMap<>();
            map.put("tpa", true);
            map.put("tpahere", true);
            map.put("tpaccept", true);
            map.put("tpdeny", true);
            map.put("tpcancel", true);
            map.put("tpatoggle", true);
            map.put("sethome", true);
            map.put("home", true);
            map.put("delhome", true);
            map.put("homes", true);
            map.put("renamehome", true);
            return map;
        }

        public void sanitize() {
            if (defaultHomeLimit < 0) defaultHomeLimit = 3;
            if (tpaExpirationSeconds < 5) tpaExpirationSeconds = 60;
            if (teleportDelaySeconds < 0) teleportDelaySeconds = 3;
            if (tpaCooldownSeconds < 0) tpaCooldownSeconds = 30;
            if (homeCooldownSeconds < 0) homeCooldownSeconds = 30;
            if (tpaSpamWindowSeconds < 0) tpaSpamWindowSeconds = 5;
            if (moveCancelThresholdBlocks < 0.05) moveCancelThresholdBlocks = 0.25;
            if (autoSaveIntervalSeconds < 10) autoSaveIntervalSeconds = 60;
            if (maxBackupsPerPlayer < 1) maxBackupsPerPlayer = 5;
            if (defaultLanguage == null || defaultLanguage.isBlank()) defaultLanguage = "vi_vn";
            if (commands == null) {
                commands = defaultCommands();
            } else {
                for (Map.Entry<String, Boolean> entry : defaultCommands().entrySet()) {
                    commands.putIfAbsent(entry.getKey(), entry.getValue());
                }
            }
            if (adminUuids == null) adminUuids = new ArrayList<>();
            if (playerPermissions == null) playerPermissions = new HashMap<>();
        }
    }
}
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/language/LanguageManager.java',
    language: 'java',
    category: 'language',
    descriptionVi: 'Quản lý file ngôn ngữ Tiếng Việt (vi_vn.json) và Tiếng Anh (en_us.json) bên ngoài JAR, hỗ trợ reload không cần biên dịch lại.',
    descriptionEn: 'Manages external Vietnamese (vi_vn.json) and English (en_us.json) language files editable without recompiling.',
    content: `package com.simpletpahome.language;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParseException;
import com.google.gson.reflect.TypeToken;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.Reader;
import java.io.Writer;
import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public final class LanguageManager {
    private static final Gson GSON = new GsonBuilder()
            .setPrettyPrinting()
            .disableHtmlEscaping()
            .create();
    private static final Type MAP_TYPE = new TypeToken<LinkedHashMap<String, String>>() {}.getType();

    private final Path langDir;
    private volatile String activeLanguage = "vi_vn";
    private final Map<String, Map<String, String>> bundles = new ConcurrentHashMap<>();

    public LanguageManager(Path modConfigDir) {
        this.langDir = modConfigDir.resolve("lang");
    }

    public synchronized void load(String defaultLanguage) {
        this.activeLanguage = normalizeLang(defaultLanguage);
        try {
            Files.createDirectories(langDir);
            ensureLanguageFile("vi_vn", defaultVietnamese());
            ensureLanguageFile("en_us", defaultEnglish());
            loadBundle("vi_vn", defaultVietnamese());
            loadBundle("en_us", defaultEnglish());
            if (!bundles.containsKey(this.activeLanguage)) {
                loadBundle(this.activeLanguage, defaultEnglish());
            }
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Failed to initialize language files: " + ex.getMessage());
            bundles.put("vi_vn", defaultVietnamese());
            bundles.put("en_us", defaultEnglish());
        }
    }

    public void setActiveLanguage(String language) {
        this.activeLanguage = normalizeLang(language);
    }

    public String getActiveLanguage() {
        return activeLanguage;
    }

    public String format(String key, Map<String, String> placeholders) {
        String prefix = raw("prefix");
        String template = raw(key);
        if (placeholders != null && !placeholders.isEmpty()) {
            for (Map.Entry<String, String> entry : placeholders.entrySet()) {
                template = template.replace("{" + entry.getKey() + "}", String.valueOf(entry.getValue()));
            }
        }
        return key.startsWith("tpa.help.") || key.startsWith("home.list_") ? template : prefix + template;
    }

    public String format(String key) {
        return format(key, Collections.emptyMap());
    }

    public String format(String key, String k1, Object v1) {
        return format(key, Map.of(k1, String.valueOf(v1)));
    }

    public String format(String key, String k1, Object v1, String k2, Object v2) {
        return format(key, Map.of(k1, String.valueOf(v1), k2, String.valueOf(v2)));
    }

    private String raw(String key) {
        Map<String, String> current = bundles.get(activeLanguage);
        if (current != null && current.containsKey(key)) {
            return current.get(key);
        }
        Map<String, String> fallback = bundles.get("en_us");
        if (fallback != null && fallback.containsKey(key)) {
            return fallback.get(key);
        }
        return key;
    }

    private void ensureLanguageFile(String code, Map<String, String> fallbackDefaults) throws IOException {
        Path file = langDir.resolve(code + ".json");
        if (Files.exists(file)) {
            return;
        }
        String resourcePath = "/lang/" + code + ".json";
        try (InputStream is = LanguageManager.class.getResourceAsStream(resourcePath)) {
            if (is != null) {
                Files.copy(is, file);
                return;
            }
        }
        try (Writer writer = Files.newBufferedWriter(file, StandardCharsets.UTF_8)) {
            GSON.toJson(fallbackDefaults, writer);
        }
    }

    private void loadBundle(String code, Map<String, String> fallbackDefaults) {
        Path file = langDir.resolve(code + ".json");
        Map<String, String> merged = new LinkedHashMap<>(fallbackDefaults);
        if (Files.exists(file)) {
            try (Reader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
                Map<String, String> parsed = GSON.fromJson(reader, MAP_TYPE);
                if (parsed != null) {
                    merged.putAll(parsed);
                }
            } catch (IOException | JsonParseException ex) {
                System.err.println("[SimpleTPAHome] Corrupt language file " + file.getFileName() + ", using built-in defaults.");
            }
        }
        bundles.put(code, Collections.unmodifiableMap(merged));
    }

    private static String normalizeLang(String lang) {
        if (lang == null || lang.isBlank()) {
            return "vi_vn";
        }
        return lang.trim().toLowerCase(Locale.ROOT);
    }

    private static Map<String, String> defaultVietnamese() {
        return readClasspathBundle("/lang/vi_vn.json", Map.of(
                "prefix", "§2[SimpleTPAHome] §r",
                "error.no_permission", "§cBạn không có quyền sử dụng lệnh này.",
                "tpa.sent", "§aBạn đã gửi yêu cầu TPA đến §e{player}§a.",
                "tpa.received", "§e{player} §amuốn dịch chuyển đến bạn.",
                "tpa.accepted_receiver", "§aBạn đã chấp nhận yêu cầu từ §e{player}§a.",
                "tpa.expired_sender", "§cYêu cầu TPA đã hết hạn.",
                "teleport.success", "§aBạn đã dịch chuyển thành công.",
                "home.limit_reached", "§cBạn đã đạt giới hạn Home (§e{current}/{limit}§c)."
        ));
    }

    private static Map<String, String> defaultEnglish() {
        return readClasspathBundle("/lang/en_us.json", Map.of(
                "prefix", "§2[SimpleTPAHome] §r",
                "error.no_permission", "§cYou do not have permission to use this command.",
                "tpa.sent", "§aYou have sent a TPA request to §e{player}§a.",
                "tpa.received", "§e{player} §awants to teleport to you.",
                "tpa.accepted_receiver", "§aYou have accepted the request from §e{player}§a.",
                "tpa.expired_sender", "§cYour TPA request has expired.",
                "teleport.success", "§aYou have teleported successfully.",
                "home.limit_reached", "§cYou have reached your Home limit (§e{current}/{limit}§c)."
        ));
    }

    private static Map<String, String> readClasspathBundle(String resourcePath, Map<String, String> minimalFallback) {
        try (InputStream is = LanguageManager.class.getResourceAsStream(resourcePath)) {
            if (is != null) {
                try (Reader reader = new InputStreamReader(is, StandardCharsets.UTF_8)) {
                    Map<String, String> parsed = GSON.fromJson(reader, MAP_TYPE);
                    if (parsed != null && !parsed.isEmpty()) {
                        return parsed;
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall back to minimal embedded map
        }
        return new LinkedHashMap<>(minimalFallback);
    }
}
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/permissions/PermissionManager.java',
    language: 'java',
    category: 'permissions',
    descriptionVi: 'Hệ thống phân quyền 8 node: tương thích reflection với Fabric Permissions API nếu có, fallback theo UUID & danh sách Admin/OP của Server 1.6.4.',
    descriptionEn: '8-node permission system: optional reflection hook for Fabric Permissions API, with native UUID, config admin, and 1.6.4 OP fallback.',
    content: `package com.simpletpahome.permissions;

import com.simpletpahome.compat.ServerBridge;
import com.simpletpahome.config.ConfigManager;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public final class PermissionManager {
    public static final String TPA = "simpletpahome.tpa";
    public static final String TPAHERE = "simpletpahome.tpahere";
    public static final String HOME = "simpletpahome.home";
    public static final String SETHOME = "simpletpahome.sethome";
    public static final String DELHOME = "simpletpahome.delhome";
    public static final String ADMIN = "simpletpahome.admin";
    public static final String BYPASS_COOLDOWN = "simpletpahome.bypass.cooldown";
    public static final String BYPASS_LIMIT = "simpletpahome.bypass.limit";

    private static final Set<String> DEFAULT_PLAYER_PERMISSIONS = Set.of(
            TPA, TPAHERE, HOME, SETHOME, DELHOME
    );

    private final ConfigManager configManager;
    private final ServerBridge serverBridge;
    private final Method externalPermissionCheck;

    public PermissionManager(ConfigManager configManager, ServerBridge serverBridge) {
        this.configManager = configManager;
        this.serverBridge = serverBridge;
        this.externalPermissionCheck = detectFabricPermissionsApi();
    }

    public boolean hasPermission(UUID playerUuid, String permission) {
        if (playerUuid == null || permission == null) {
            return false;
        }
        // 1. Admin UUID in config/simpletpahome.json or Minecraft 1.6.4 OP list grants all permissions
        if (isAdmin(playerUuid)) {
            return true;
        }

        // 2. Check optional Fabric Permissions API via reflection (non-fatal if absent on 1.6.4)
        Boolean external = checkExternalPermission(playerUuid, permission);
        if (external != null) {
            return external;
        }

        // 3. Per-UUID overrides in config/simpletpahome.json
        MapCheckResult override = checkConfigOverride(playerUuid, permission);
        if (override == MapCheckResult.ALLOW) {
            return true;
        }
        if (override == MapCheckResult.DENY) {
            return false;
        }

        // 4. Default player permissions (basic TPA & Home nodes enabled; admin & bypass nodes denied)
        return DEFAULT_PLAYER_PERMISSIONS.contains(permission);
    }

    public boolean isAdmin(UUID playerUuid) {
        if (playerUuid == null) {
            return false;
        }
        if (configManager.isAdminUuid(playerUuid)) {
            return true;
        }
        if (checkConfigOverride(playerUuid, ADMIN) == MapCheckResult.ALLOW) {
            return true;
        }
        return serverBridge.isOperator(playerUuid);
    }

    public boolean canBypassCooldown(UUID playerUuid) {
        return hasPermission(playerUuid, BYPASS_COOLDOWN) || isAdmin(playerUuid);
    }

    public boolean canBypassHomeLimit(UUID playerUuid) {
        return hasPermission(playerUuid, BYPASS_LIMIT) || isAdmin(playerUuid);
    }

    private MapCheckResult checkConfigOverride(UUID playerUuid, String permission) {
        var map = configManager.getConfig().playerPermissions;
        if (map == null || map.isEmpty()) {
            return MapCheckResult.UNSET;
        }
        List<String> granted = map.get(playerUuid.toString());
        if (granted == null) {
            return MapCheckResult.UNSET;
        }
        if (granted.contains("-" + permission)) {
            return MapCheckResult.DENY;
        }
        if (granted.contains(permission) || granted.contains("simpletpahome.*")) {
            return MapCheckResult.ALLOW;
        }
        return MapCheckResult.UNSET;
    }

    private Method detectFabricPermissionsApi() {
        try {
            Class<?> apiClass = Class.forName("me.lucko.fabric.api.permissions.v0.Permissions");
            return apiClass.getMethod("check", UUID.class, String.class);
        } catch (Throwable ignored) {
            // Expected on vanilla Fabric 1.6.4 where modern fabric-permissions-api is unavailable
            return null;
        }
    }

    private Boolean checkExternalPermission(UUID playerUuid, String permission) {
        if (externalPermissionCheck == null) {
            return null;
        }
        try {
            Object result = externalPermissionCheck.invoke(null, playerUuid, permission);
            if (result instanceof Boolean b) {
                return b;
            }
        } catch (Throwable ignored) {
            return null;
        }
        return null;
    }

    private enum MapCheckResult {
        ALLOW,
        DENY,
        UNSET
    }
}
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/storage/HomeData.java',
    language: 'java',
    category: 'storage',
    descriptionVi: 'Model lưu trữ từng Home: tên, UUID chủ sở hữu, tọa độ X/Y/Z, hướng nhìn Yaw/Pitch, Dimension ID và thời điểm tạo.',
    descriptionEn: 'Immutable data model for a player Home storing name, owner UUID, X/Y/Z, Yaw/Pitch, 1.6.4 dimension ID, and creation timestamp.',
    content: `package com.simpletpahome.storage;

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
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/storage/PlayerData.java',
    language: 'java',
    category: 'storage',
    descriptionVi: 'Dữ liệu người chơi lưu theo UUID: danh sách Home, trạng thái bật/tắt nhận TPA và thời điểm cập nhật cuối.',
    descriptionEn: 'UUID-keyed player profile holding Homes, TPA toggle preference, and modification metadata.',
    content: `package com.simpletpahome.storage;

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
`,
  },
  {
    path: 'src/main/java/com/simpletpahome/storage/DataStorage.java',
    language: 'java',
    category: 'storage',
    descriptionVi: 'Hệ thống lưu trữ JSON bất đồng bộ theo UUID: dirty-flag tránh ghi dư thừa, atomic write, backup xoay vòng và phục hồi file lỗi.',
    descriptionEn: 'Asynchronous UUID-based JSON storage with dirty-flag batching, atomic file replacement, rolling backups, and corrupt-file recovery.',
    content: `package com.simpletpahome.storage;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParseException;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

public final class DataStorage {
    private static final Gson GSON = new GsonBuilder()
            .setPrettyPrinting()
            .disableHtmlEscaping()
            .create();

    private final Path dataDir;
    private final Path backupDir;
    private final Path corruptDir;
    private final int maxBackupsPerPlayer;

    private final Map<UUID, PlayerData> cache = new ConcurrentHashMap<>();
    private final Set<UUID> dirtyPlayers = ConcurrentHashMap.newKeySet();
    private final ScheduledExecutorService ioExecutor;

    public DataStorage(Path modConfigDir, int autoSaveIntervalSeconds, int maxBackupsPerPlayer) {
        this.dataDir = modConfigDir.resolve("playerdata");
        this.backupDir = modConfigDir.resolve("backups");
        this.corruptDir = modConfigDir.resolve("corrupt");
        this.maxBackupsPerPlayer = Math.max(1, maxBackupsPerPlayer);
        this.ioExecutor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread thread = new Thread(r, "SimpleTPAHome-IO");
            thread.setDaemon(true);
            return thread;
        });

        try {
            Files.createDirectories(dataDir);
            Files.createDirectories(backupDir);
            Files.createDirectories(corruptDir);
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Could not create storage directories: " + ex.getMessage());
        }

        long interval = Math.max(10L, autoSaveIntervalSeconds);
        this.ioExecutor.scheduleAtFixedRate(this::flushDirtyInternal, interval, interval, TimeUnit.SECONDS);
    }

    public PlayerData getOrCreate(UUID uuid, String lastKnownName) {
        PlayerData existing = cache.get(uuid);
        if (existing != null) {
            if (lastKnownName != null && !lastKnownName.equals(existing.getLastKnownName())) {
                existing.setLastKnownName(lastKnownName);
                markDirty(uuid);
            }
            return existing;
        }
        return cache.computeIfAbsent(uuid, id -> loadFromDiskOrCreate(id, lastKnownName));
    }

    public void markDirty(UUID uuid) {
        if (uuid != null && cache.containsKey(uuid)) {
            dirtyPlayers.add(uuid);
        }
    }

    public void saveAsync(UUID uuid) {
        PlayerData data = cache.get(uuid);
        if (data == null) {
            return;
        }
        dirtyPlayers.remove(uuid);
        PlayerData snapshot = data.deepCopy();
        ioExecutor.execute(() -> writePlayerSnapshot(uuid, snapshot));
    }

    public void flushAllSync() {
        if (!ioExecutor.isShutdown()) {
            try {
                ioExecutor.submit(() -> {}).get(5, TimeUnit.SECONDS);
            } catch (Exception ex) {
                if (ex instanceof InterruptedException) {
                    Thread.currentThread().interrupt();
                }
            }
        }
        for (UUID uuid : dirtyPlayers.toArray(new UUID[0])) {
            dirtyPlayers.remove(uuid);
            PlayerData data = cache.get(uuid);
            if (data != null) {
                writePlayerSnapshot(uuid, data.deepCopy());
            }
        }
    }

    public void shutdown() {
        flushAllSync();
        ioExecutor.shutdown();
        try {
            if (!ioExecutor.awaitTermination(5, TimeUnit.SECONDS)) {
                ioExecutor.shutdownNow();
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            ioExecutor.shutdownNow();
        }
    }

    public void clearCacheForTesting() {
        cache.clear();
        dirtyPlayers.clear();
    }

    public Path getPlayerFile(UUID uuid) {
        return dataDir.resolve(uuid.toString() + ".json");
    }

    private void flushDirtyInternal() {
        for (UUID uuid : dirtyPlayers.toArray(new UUID[0])) {
            if (dirtyPlayers.remove(uuid)) {
                PlayerData data = cache.get(uuid);
                if (data != null) {
                    writePlayerSnapshot(uuid, data.deepCopy());
                }
            }
        }
    }

    private PlayerData loadFromDiskOrCreate(UUID uuid, String lastKnownName) {
        Path file = getPlayerFile(uuid);
        if (!Files.exists(file)) {
            PlayerData fresh = new PlayerData(uuid, lastKnownName);
            dirtyPlayers.add(uuid);
            return fresh;
        }

        PlayerData loaded = tryReadFile(file, uuid);
        if (loaded != null) {
            if (lastKnownName != null && !lastKnownName.equals(loaded.getLastKnownName())) {
                loaded.setLastKnownName(lastKnownName);
                dirtyPlayers.add(uuid);
            }
            return loaded;
        }

        // File is corrupted: quarantine and try restoring latest valid backup
        quarantineCorruptFile(file, uuid);
        PlayerData restored = tryRestoreLatestBackup(uuid);
        if (restored != null) {
            System.err.println("[SimpleTPAHome] Restored player data for " + uuid + " from backup.");
            dirtyPlayers.add(uuid);
            return restored;
        }

        System.err.println("[SimpleTPAHome] No valid backup for " + uuid + ". Re-initializing clean profile.");
        PlayerData clean = new PlayerData(uuid, lastKnownName);
        dirtyPlayers.add(uuid);
        return clean;
    }

    private PlayerData tryReadFile(Path file, UUID expectedUuid) {
        try (Reader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
            PlayerData parsed = GSON.fromJson(reader, PlayerData.class);
            if (parsed == null) {
                return null;
            }
            parsed.sanitize(expectedUuid);
            return parsed;
        } catch (IOException | JsonParseException | IllegalArgumentException ex) {
            System.err.println("[SimpleTPAHome] Corrupt JSON detected in " + file.getFileName() + ": " + ex.getMessage());
            return null;
        }
    }

    private void quarantineCorruptFile(Path file, UUID uuid) {
        try {
            Files.createDirectories(corruptDir);
            Path target = corruptDir.resolve(uuid + "-" + System.currentTimeMillis() + ".corrupt.json");
            Files.move(file, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Failed to quarantine corrupt file: " + ex.getMessage());
        }
    }

    private PlayerData tryRestoreLatestBackup(UUID uuid) {
        String prefix = uuid.toString() + "-";
        try (Stream<Path> stream = Files.list(backupDir)) {
            List<Path> backups = stream
                    .filter(p -> p.getFileName().toString().startsWith(prefix) && p.getFileName().toString().endsWith(".json"))
                    .sorted(Comparator.comparing(Path::getFileName).reversed())
                    .toList();
            for (Path backup : backups) {
                PlayerData candidate = tryReadFile(backup, uuid);
                if (candidate != null) {
                    return candidate;
                }
            }
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Could not inspect backup directory: " + ex.getMessage());
        }
        return null;
    }

    private synchronized void writePlayerSnapshot(UUID uuid, PlayerData snapshot) {
        Path file = getPlayerFile(uuid);
        try {
            Files.createDirectories(dataDir);
            if (Files.exists(file)) {
                createRollingBackup(uuid, file);
            }
            Path tempFile = dataDir.resolve(uuid + ".json.tmp");
            try (Writer writer = Files.newBufferedWriter(tempFile, StandardCharsets.UTF_8)) {
                GSON.toJson(snapshot, writer);
            }
            try {
                Files.move(tempFile, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException atomicUnsupported) {
                Files.move(tempFile, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Failed to save player data for " + uuid + ": " + ex.getMessage());
        }
    }

    private void createRollingBackup(UUID uuid, Path currentFile) {
        try {
            Files.createDirectories(backupDir);
            Path backupFile = backupDir.resolve(uuid + "-" + System.currentTimeMillis() + ".json");
            Files.copy(currentFile, backupFile, StandardCopyOption.REPLACE_EXISTING);

            String prefix = uuid.toString() + "-";
            try (Stream<Path> stream = Files.list(backupDir)) {
                List<Path> backups = stream
                        .filter(p -> p.getFileName().toString().startsWith(prefix) && p.getFileName().toString().endsWith(".json"))
                        .sorted(Comparator.comparing(Path::getFileName).reversed())
                        .toList();
                for (int i = maxBackupsPerPlayer; i < backups.size(); i++) {
                    Files.deleteIfExists(backups.get(i));
                }
            }
        } catch (IOException ex) {
            System.err.println("[SimpleTPAHome] Failed to write rolling backup for " + uuid + ": " + ex.getMessage());
        }
    }
}
`,
  },
];
