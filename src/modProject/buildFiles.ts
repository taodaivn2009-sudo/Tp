import type { ModSourceFile } from './types';

export const BUILD_AND_META_FILES: ModSourceFile[] = [
  {
    path: 'settings.gradle',
    language: 'groovy',
    category: 'build',
    descriptionVi: 'Cấu hình Gradle plugin repositories cho Fabric Loom và Legacy Fabric (tương thích Better Than Wolves CE 3.x trên Minecraft 1.6.4).',
    descriptionEn: 'Gradle plugin repositories for Fabric Loom and Legacy Fabric (compatible with Better Than Wolves CE 3.x on Minecraft 1.6.4).',
    content: `pluginManagement {
    repositories {
        maven {
            name = 'Fabric'
            url = 'https://maven.fabricmc.net/'
        }
        maven {
            name = 'Legacy Fabric'
            url = 'https://maven.legacyfabric.net/'
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

rootProject.name = 'SimpleTPAHome'
`,
  },
  {
    path: 'gradle.properties',
    language: 'properties',
    category: 'build',
    descriptionVi: 'Khai báo phiên bản mục tiêu cố định: Minecraft 1.6.4, Legacy Fabric Loader, BTW Community Mappings 1.0.3 và Java 17.',
    descriptionEn: 'Locked target environment versions: Minecraft 1.6.4, Legacy Fabric Loader, BTW Community Mappings 1.0.3, and Java 17.',
    content: `# Gradle JVM Configuration
org.gradle.jvmargs=-Xmx2G
org.gradle.parallel=true

# Target Environment (DO NOT UPGRADE)
# Compatible with Legacy Fabric 1.6.4 & Better Than Wolves CE 3.0.x / 3.1.x
minecraft_version=1.6.4
loader_version=0.16.9
btw_mappings_version=1.0.3

# Libraries
gson_version=2.10.1
junit_version=5.10.3

# Mod Artifact Identity -> SimpleTPAHome-1.0.0.jar
mod_version=1.0.0
maven_group=com.simpletpahome
archives_base_name=SimpleTPAHome
`,
  },
  {
    path: 'build.gradle',
    language: 'groovy',
    category: 'build',
    descriptionVi: 'Build script Gradle biên dịch Java 17 trên Fabric Loom 1.6.12 + Legacy Looming 1.6.4 + BTW Mappings 1.0.3 cho 1.6.4 và xuất file SimpleTPAHome-1.0.0.jar.',
    descriptionEn: 'Gradle build script compiling Java 17 with Fabric Loom 1.6.12 + Legacy Looming 1.6.4 + BTW Mappings 1.0.3 for 1.6.4 and outputting SimpleTPAHome-1.0.0.jar.',
    content: `plugins {
    id 'java'
    id 'fabric-loom' version '1.6.12'
    id 'legacy-looming' version '1.6.4'
}

version = project.mod_version
group = project.maven_group

base {
    archivesName = project.archives_base_name
}

repositories {
    maven {
        name = 'BTW Community'
        url = 'https://btw-community.github.io/btw-mvn/'
    }
    maven {
        name = 'Fabric'
        url = 'https://maven.fabricmc.net/'
    }
    mavenCentral()
}

dependencies {
    minecraft "com.mojang:minecraft:\${project.minecraft_version}"
    mappings "btw.community:mappings:\${project.btw_mappings_version}"

    modImplementation "net.fabricmc:fabric-loader:\${project.loader_version}"

    // Minecraft 1.6.4 & BTW CE already ship Gson at runtime; keep on compile/test classpath
    implementation "com.google.code.gson:gson:\${project.gson_version}"

    // JUnit 5 for automated unit and integration tests
    testImplementation "org.junit.jupiter:junit-jupiter:\${project.junit_version}"
    testRuntimeOnly "org.junit.platform:junit-platform-launcher"
}

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(17)
    }
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
    withSourcesJar()
}

tasks.withType(JavaCompile).configureEach {
    it.options.encoding = 'UTF-8'
    it.options.release = 17
}

processResources {
    inputs.property 'version', project.version
    filesMatching('fabric.mod.json') {
        expand 'version': project.version
    }
}

tasks.named('test', Test) {
    useJUnitPlatform()
    testLogging {
        events 'passed', 'skipped', 'failed'
        exceptionFormat = 'full'
    }
}

jar {
    from('LICENSE') {
        rename { "\${it}_\${project.base.archivesName.get()}" }
    }
}

remapJar {
    archiveBaseName.set('SimpleTPAHome')
    archiveVersion.set(project.mod_version.toString())
    archiveClassifier.set('')
}
`,
  },
  {
    path: 'src/main/resources/fabric.mod.json',
    language: 'json',
    category: 'resources',
    descriptionVi: 'Metadata Fabric Mod khai báo environment: server, Minecraft 1.6.4, Java >=17, tương thích Better Than Wolves CE 3.x và Mixin config.',
    descriptionEn: 'Fabric mod metadata declaring server-only environment, Minecraft 1.6.4, Java >=17, Better Than Wolves CE 3.x compatibility, and Mixin config.',
    content: `{
  "schemaVersion": 1,
  "id": "simpletpahome",
  "version": "\${version}",
  "name": "SimpleTPAHome",
  "description": "Production-grade TPA and Home teleportation system designed for Legacy Fabric Dedicated Server 1.6.4 and Better Than Wolves CE 3.x on Java 17.",
  "authors": [
    "SimpleTPAHome Maintainers"
  ],
  "license": "MIT",
  "environment": "server",
  "entrypoints": {
    "server": [
      "com.simpletpahome.SimpleTPAHome"
    ],
    "main": [
      "com.simpletpahome.SimpleTPAHome"
    ]
  },
  "mixins": [
    "simpletpahome.mixins.json"
  ],
  "depends": {
    "fabricloader": ">=0.14.19",
    "minecraft": "1.6.4",
    "java": ">=17"
  },
  "suggests": {
    "btw": ">=3.0.0"
  }
}
`,
  },
  {
    path: 'src/main/resources/simpletpahome.mixins.json',
    language: 'json',
    category: 'resources',
    descriptionVi: 'Đăng ký 3 Mixin máy chủ 1.6.4 (tương thích BTW CE 3.x): tick/shutdown server, đăng ký lệnh (ServerCommandManager), và sự kiện vào/thoát người chơi.',
    descriptionEn: 'Registers 3 server-side 1.6.4 Mixins (BTW CE 3.x compatible): server tick/shutdown, ServerCommandManager registration, and player login/logout hooks.',
    content: `{
  "required": true,
  "minVersion": "0.8",
  "package": "com.simpletpahome.mixin",
  "compatibilityLevel": "JAVA_17",
  "server": [
    "MinecraftServerMixin",
    "CommandRegistryMixin",
    "PlayerManagerMixin"
  ],
  "injectors": {
    "defaultRequire": 1
  }
}
`,
  },
  {
    path: 'gradle/wrapper/gradle-wrapper.properties',
    language: 'properties',
    category: 'build',
    descriptionVi: 'Cấu hình Gradle Wrapper (Gradle 8.8) tương thích Java 17, Fabric Loom 1.6.12 và Legacy Looming 1.6.4 (BTW CE 3.x).',
    descriptionEn: 'Gradle Wrapper configuration (Gradle 8.8) compatible with Java 17, Fabric Loom 1.6.12, and Legacy Looming 1.6.4 (BTW CE 3.x).',
    content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.8-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
  },
  {
    path: '.github/workflows/build.yml',
    language: 'yaml',
    category: 'ci',
    descriptionVi: 'Workflow GitHub Actions hoàn chỉnh: Java 17 + Gradle Wrapper & Cache, tự động build, kiểm tra 6 tiêu chí JAR (fabric.mod.json, class, 1.6.4), upload Artifacts và tự tạo GitHub Release khi tạo tag v*.',
    descriptionEn: 'Complete GitHub Actions workflow: Java 17 + Gradle Wrapper & Cache, automated build, 6-point JAR verification gate, artifact upload, and gated GitHub Release on v* tags.',
    content: `name: Build & Release SimpleTPAHome (Fabric 1.6.4)

on:
  push:
  pull_request:
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-and-verify:
    name: Build, Test & Verify JAR (Java 17 / Fabric 1.6.4)
    runs-on: ubuntu-latest

    steps:
      - name: 1. Checkout latest source code
        uses: actions/checkout@v4

      - name: 2. Setup Java 17 (Temurin)
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: 3. Setup Gradle & enable Gradle Cache
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.8'
          cache-read-only: false

      - name: 4. Resolve Gradle Wrapper or provisioned Gradle
        id: gradle_cmd
        shell: bash
        run: |
          if [ -f "./gradlew" ] && [ -f "./gradle/wrapper/gradle-wrapper.jar" ]; then
            chmod +x ./gradlew
            echo "cmd=./gradlew" >> "$GITHUB_OUTPUT"
            echo "Using repository Gradle Wrapper (./gradlew)"
          else
            echo "cmd=gradle" >> "$GITHUB_OUTPUT"
            echo "Using Gradle 8.8 provisioned by gradle/actions/setup-gradle (no local setup needed)"
          fi

      - name: 5. Compile, run JUnit 5 tests & build JAR
        run: \${{ steps.gradle_cmd.outputs.cmd }} test build --no-daemon --stacktrace

      - name: 6. Verify built JAR integrity, classes & Fabric 1.6.4 metadata
        shell: bash
        run: |
          set -euo pipefail
          JAR_PATH="build/libs/SimpleTPAHome-1.0.0.jar"

          echo "=== [1/6] Checking JAR exists in build/libs/ ==="
          if [ ! -f "$JAR_PATH" ]; then
            echo "::error::Expected output JAR not found at $JAR_PATH"
            ls -la build/libs/ || true
            exit 1
          fi

          echo "=== [2/6] Checking JAR is non-empty and valid archive ==="
          FILE_SIZE=$(stat -c%s "$JAR_PATH")
          echo "JAR size: \${FILE_SIZE} bytes"
          if [ "$FILE_SIZE" -lt 10240 ]; then
            echo "::error::JAR file is suspiciously small (\${FILE_SIZE} bytes) or empty!"
            exit 1
          fi
          jar tf "$JAR_PATH" > /tmp/jar_contents.txt

          echo "=== [3/6] Checking fabric.mod.json & mixin/lang resources ==="
          for required_res in "fabric.mod.json" "simpletpahome.mixins.json" "lang/vi_vn.json" "lang/en_us.json"; do
            if ! grep -qx "$required_res" /tmp/jar_contents.txt; then
              echo "::error::Missing required resource inside JAR: $required_res"
              exit 1
            fi
          done

          echo "=== [4/6] Validating fabric.mod.json metadata & Minecraft 1.6.4 / Java 17 depends ==="
          unzip -p "$JAR_PATH" fabric.mod.json > /tmp/fabric.mod.json
          python3 - <<'PY'
          import json
          with open('/tmp/fabric.mod.json', 'r', encoding='utf-8') as f:
              meta = json.load(f)
          assert meta.get('id') == 'simpletpahome', f"Unexpected mod id: {meta.get('id')}"
          assert meta.get('version') == '1.0.0', f"Unexpected version: {meta.get('version')}"
          assert meta.get('environment') == 'server', f"Expected server environment, got: {meta.get('environment')}"
          depends = meta.get('depends', {})
          assert depends.get('minecraft') == '1.6.4', f"Target Minecraft must be 1.6.4, got: {depends.get('minecraft')}"
          assert 'fabricloader' in depends, "Missing fabricloader dependency"
          assert depends.get('java') == '>=17', f"Target Java must be >=17, got: {depends.get('java')}"
          assert 'simpletpahome.mixins.json' in meta.get('mixins', []), "Missing mixin declaration"
          print("Verified fabric.mod.json:", json.dumps(meta, indent=2))
          PY

          echo "=== [5/6] Checking compiled Java classes inside JAR ==="
          CLASS_COUNT=$(grep -c '\\.class$' /tmp/jar_contents.txt || true)
          echo "Compiled .class entries in JAR: \${CLASS_COUNT}"
          if [ "$CLASS_COUNT" -lt 15 ]; then
            echo "::error::Too few compiled classes (\${CLASS_COUNT}); JAR appears incomplete!"
            exit 1
          fi
          REQUIRED_CLASSES=(
            "com/simpletpahome/SimpleTPAHome.class"
            "com/simpletpahome/commands/TPACommands.class"
            "com/simpletpahome/commands/HomeCommands.class"
            "com/simpletpahome/managers/TPAManager.class"
            "com/simpletpahome/managers/HomeManager.class"
            "com/simpletpahome/managers/TeleportManager.class"
            "com/simpletpahome/managers/CooldownManager.class"
            "com/simpletpahome/storage/DataStorage.class"
            "com/simpletpahome/config/ConfigManager.class"
            "com/simpletpahome/permissions/PermissionManager.class"
            "com/simpletpahome/language/LanguageManager.class"
            "com/simpletpahome/mixin/MinecraftServerMixin.class"
          )
          for required_cls in "\${REQUIRED_CLASSES[@]}"; do
            if ! grep -qx "$required_cls" /tmp/jar_contents.txt; then
              echo "::error::Missing compiled class in JAR: $required_cls"
              exit 1
            fi
          done

          echo "=== [6/6] Verifying Java 17 bytecode compatibility ==="
          MAJOR_VER=$(javap -v -cp "$JAR_PATH" com.simpletpahome.SimpleTPAHome | awk '/major version:/ {print $3; exit}')
          echo "SimpleTPAHome.class bytecode major version: \${MAJOR_VER} (Java 17 = 61)"
          if [ -z "$MAJOR_VER" ] || [ "$MAJOR_VER" -gt 61 ]; then
            echo "::error::Incompatible class bytecode version: \${MAJOR_VER} (must be <= 61 for Java 17)"
            exit 1
          fi
          echo "ALL 6 JAR VERIFICATION CHECKS PASSED!"

      - name: 7. Upload verified SimpleTPAHome-1.0.0.jar to GitHub Actions Artifacts
        if: success()
        uses: actions/upload-artifact@v4
        with:
          name: SimpleTPAHome-1.0.0.jar
          path: build/libs/SimpleTPAHome-1.0.0.jar
          if-no-files-found: error
          retention-days: 90

      - name: Upload build & test diagnostic logs on failure
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: build-failure-diagnostics
          path: |
            build/reports/
            build/test-results/
          if-no-files-found: ignore
          retention-days: 14

  publish-release:
    name: Publish GitHub Release (Tag v*)
    needs: build-and-verify
    if: success() && startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest

    steps:
      - name: Download verified JAR artifact
        uses: actions/download-artifact@v4
        with:
          name: SimpleTPAHome-1.0.0.jar
          path: release-dist

      - name: Create GitHub Release & attach SimpleTPAHome-1.0.0.jar
        uses: softprops/action-gh-release@v2
        with:
          name: "SimpleTPAHome \${{ github.ref_name }} (Fabric 1.6.4 / BTW CE 3.x)"
          body: |
            ## SimpleTPAHome \${{ github.ref_name }}
            - **Minecraft:** 1.6.4 (Dedicated Server — Server-Side Only)
            - **Mod Loader:** Legacy Fabric Loader >= 0.14.19
            - **Compatibility:** Compatible with **Better Than Wolves: Community Edition (CE 3.x)** and vanilla Legacy Fabric 1.6.4
            - **Java Runtime:** Java 17
            - **Artifact:** \`SimpleTPAHome-1.0.0.jar\` (verified automatically by GitHub Actions)

            ### Installation (with Better Than Wolves CE 3.x)
            1. Download \`SimpleTPAHome-1.0.0.jar\` below.
            2. Place both \`btwce-3.x.x.jar\` (from Modrinth) and \`SimpleTPAHome-1.0.0.jar\` into your Legacy Fabric Server 1.6.4 \`mods/\` folder.
            3. Start the server with Java 17 (\`java -Xmx2G -jar fabric-server-launch.jar nogui\`).
            4. Players do NOT need to install \`SimpleTPAHome\` on their client (server-only mod).
          generate_release_notes: true
          fail_on_unmatched_files: true
          files: |
            release-dist/SimpleTPAHome-1.0.0.jar
`,
  },
  {
    path: 'README.md',
    language: 'markdown',
    category: 'docs',
    descriptionVi: 'Tài liệu bàn giao đầy đủ: Tự động build JAR trên GitHub Actions, cài đặt chung với Better Than Wolves CE 3.x trên Fabric Server 1.6.4 (Java 17), sử dụng lệnh và chỉnh sửa config.',
    descriptionEn: 'Complete delivery documentation: automated GitHub Actions JAR build, Better Than Wolves CE 3.x + Legacy Fabric Server 1.6.4 (Java 17) installation, command reference, and config guide.',
    content: `# SimpleTPAHome — Legacy Fabric Server 1.6.4 & Better Than Wolves CE 3.x (Java 17)

Mod Minecraft Server nhẹ, ổn định và không chặn luồng chính (Server Main Thread) dành riêng cho **Minecraft 1.6.4 + Legacy Fabric Server + Better Than Wolves: Community Edition (CE 3.x) + Java 17**.

## 1. Môi trường mục tiêu (Cố định)
- **Minecraft:** 1.6.4
- **Mod Loader:** Legacy Fabric Loader >= 0.14.19 (Legacy Fabric Intermediary 1.6.4 + BTW Community Mappings \`1.0.3\`)
- **Tương thích:** Chạy chung hoàn hảo với **Better Than Wolves: Community Edition (BTW CE 3.0.x / 3.1.x)** và cả Legacy Fabric Server 1.6.4 thuần
- **Java Runtime:** Java 17
- **Nền tảng:** Dedicated Server (\`"environment": "server"\` — chỉ cài trên Server, Client không cần cài)
- **File phát hành:** \`SimpleTPAHome-1.0.0.jar\`

## 2. Tự động biên dịch file JAR trên GitHub (Không cần cài Java / Gradle trên máy)
Toàn bộ quá trình biên dịch diễn ra tự động trên **GitHub Actions** (\`.github/workflows/build.yml\`):
1. Đẩy mã nguồn dự án lên nhánh \`main\` trên GitHub.
2. GitHub Actions tự động kích hoạt, thiết lập **Java 17 + Gradle 8.8 (có Cache)**, biên dịch trên **Legacy Fabric 1.6.4 + BTW Mappings** và chạy 13 bài kiểm thử JUnit 5.
3. Trước khi xuất bản, workflow tự động kiểm tra 6 tiêu chí của \`build/libs/SimpleTPAHome-1.0.0.jar\`: tồn tại file, dung lượng hợp lệ, chứa \`fabric.mod.json\`, đúng metadata & phụ thuộc \`minecraft: 1.6.4\` / \`java: >=17\`, đủ class đã biên dịch và bytecode chuẩn Java 17.
4. Vào tab **Actions** → chọn lượt chạy màu xanh mới nhất → tải trực tiếp **SimpleTPAHome-1.0.0.jar** trong mục **Artifacts**.
5. Để phát hành chính thức: trên giao diện web GitHub tạo **Tag/Release** dạng \`v1.0.0\` — workflow sẽ tự động tạo **GitHub Release** và đính kèm sẵn \`SimpleTPAHome-1.0.0.jar\`.

## 3. Hướng dẫn cài đặt chung với Better Than Wolves CE 3.x trên Server 1.6.4 (Java 17)
1. **Cài Java 17:** Đảm bảo máy chủ đã cài **Java 17** (Eclipse Temurin / Adoptium JDK 17). Kiểm tra bằng lệnh \`java -version\`.
2. **Cài Legacy Fabric Server 1.6.4:**
   - Tải **Legacy Fabric Installer** tại \`https://legacyfabric.net/\`.
   - Chọn tab **Server**, Minecraft Version = **1.6.4**, Loader Version >= \`0.14.19\` (khuyến nghị bản mới nhất \`0.16.x\`).
   - Chọn thư mục máy chủ, bấm **Install** rồi bấm **Download Server Jar** (tạo ra \`fabric-server-launch.jar\` và \`server.jar\`).
3. **Cài Better Than Wolves CE 3.x + SimpleTPAHome vào thư mục \`mods/\`:**
   - Tải **Better Than Wolves: Community Edition** bản 1.6.4 Legacy Fabric (ví dụ \`btwce-3.1.1.jar\`) từ Modrinth (\`https://modrinth.com/mod/btwce\`).
   - Tải **\`SimpleTPAHome-1.0.0.jar\`** từ GitHub Actions Artifacts hoặc GitHub Releases.
   - Chép cả 2 file vào thư mục \`mods/\` của server:
     - \`mods/btwce-3.1.1.jar\`
     - \`mods/SimpleTPAHome-1.0.0.jar\`
   - *(Lưu ý: \`SimpleTPAHome\` là mod **Server-Only** — người chơi trên máy Client chỉ cần cài Better Than Wolves CE 3.x, KHÔNG cần cài thêm \`SimpleTPAHome\`).*
4. **Khởi động Server bằng Java 17:**
   - Windows (\`start.bat\`): \`java -Xmx2G -jar fabric-server-launch.jar nogui\`
   - Linux (\`start.sh\`): \`java -Xmx2G -jar fabric-server-launch.jar nogui\`
   - *(Nếu máy cài nhiều bản Java, trỏ đường dẫn đầy đủ tới \`java.exe\` của JDK 17).*
5. **Kiểm tra khởi chạy thành công:**
   - Trong console server sẽ hiển thị: \`[SimpleTPAHome] Initialized v1.0.0 for Legacy Fabric Server 1.6.4 (Java 17, BetterThanWolves=true).\`
   - Mod sẽ tự động tạo:
     - \`config/simpletpahome.json\` — File cấu hình chính
     - \`config/simpletpahome/lang/vi_vn.json\` — Ngôn ngữ Tiếng Việt
     - \`config/simpletpahome/lang/en_us.json\` — Ngôn ngữ Tiếng Anh
     - \`config/simpletpahome/playerdata/<uuid>.json\` — Dữ liệu Home & trạng thái người chơi theo UUID
     - \`config/simpletpahome/backups/\` — Bản sao lưu tự động

## 4. Hướng dẫn sử dụng lệnh

### Hệ thống Simple TPA
| Lệnh | Quyền | Chức năng |
| --- | --- | --- |
| \`/tpa <player>\` | \`simpletpahome.tpa\` | Gửi yêu cầu dịch chuyển đến người chơi |
| \`/tpahere <player>\` | \`simpletpahome.tpahere\` | Yêu cầu người chơi dịch chuyển đến bạn |
| \`/tpaccept\` | \`simpletpahome.tpa\` | Chấp nhận yêu cầu TPA đang chờ |
| \`/tpdeny\` | \`simpletpahome.tpa\` | Từ chối yêu cầu TPA đang chờ |
| \`/tpcancel\` | \`simpletpahome.tpa\` | Hủy yêu cầu TPA bạn đã gửi |
| \`/tpatoggle\` | \`simpletpahome.tpa\` | Bật/tắt nhận yêu cầu TPA |
| \`/tpa\` | \`simpletpahome.tpa\` | Hiển thị hướng dẫn các lệnh TPA |

### Hệ thống Home
| Lệnh | Quyền | Chức năng |
| --- | --- | --- |
| \`/sethome\` | \`simpletpahome.sethome\` | Tạo Home mặc định (\`home\`) |
| \`/sethome <name>\` | \`simpletpahome.sethome\` | Tạo Home theo tên |
| \`/home\` | \`simpletpahome.home\` | Dịch chuyển về Home mặc định |
| \`/home <name>\` | \`simpletpahome.home\` | Dịch chuyển đến Home theo tên |
| \`/delhome <name>\` | \`simpletpahome.delhome\` | Xóa Home theo tên |
| \`/homes\` | \`simpletpahome.home\` | Xem danh sách tất cả Home |
| \`/renamehome <old> <new>\` | \`simpletpahome.sethome\` | Đổi tên Home |

## 5. Chỉnh sửa cấu hình & Ngôn ngữ
Mở \`config/simpletpahome.json\`:
- \`defaultHomeLimit\`: Giới hạn Home mặc định (mặc định \`3\`).
- \`tpaExpirationSeconds\`: Thời gian hết hạn yêu cầu TPA (mặc định \`60\`).
- \`teleportDelaySeconds\`: Thời gian đếm ngược dịch chuyển (mặc định \`3\`).
- \`tpaCooldownSeconds\` / \`homeCooldownSeconds\`: Thời gian hồi lệnh (mặc định \`30\`).
- \`cancelTeleportOnMove\`: Hủy dịch chuyển nếu người chơi di chuyển trong khi đếm ngược (\`true\`).
- \`safeLocationCheck\`: Kiểm tra vị trí an toàn trước khi dịch chuyển (\`true\`).
- \`commands\`: Bật/tắt độc lập từng lệnh.
- \`adminUuids\`: Danh sách UUID quản trị viên bỏ qua giới hạn Home và Cooldown.
- \`defaultLanguage\`: Chọn \`"vi_vn"\` hoặc \`"en_us"\`. Có thể sửa trực tiếp các câu thông báo trong \`config/simpletpahome/lang/\` mà không cần biên dịch lại mod.
`,
  },
];
