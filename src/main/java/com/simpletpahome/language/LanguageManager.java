package com.simpletpahome.language;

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
