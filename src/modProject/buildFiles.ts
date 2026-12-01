import type { ModSourceFile } from './types';

export const BUILD_AND_META_FILES: ModSourceFile[] = [
  {
    path: 'settings.gradle',
    language: 'groovy',
    category: 'build',
    descriptionVi: 'Cấu hình Gradle plugin repositories cho Fabric Loom và Ornithe Ploceus (Minecraft 1.6.4).',
    descriptionEn: 'Gradle plugin repositories for Fabric Loom and Ornithe Ploceus (Minecraft 1.6.4).',
    content: `pluginManagement {
    repositories {
        maven {
            name = 'Fabric'
            url = 'https://maven.fabricmc.net/'
        }
        maven {
            name = 'Ornithe Releases'
            url = 'https://maven.ornithemc.net/releases'
        }
        maven {
            name = 'Ornithe Snapshots'
            url = 'https://maven.ornithemc.net/snapshots'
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
    descriptionVi: 'Khai báo phiên bản mục tiêu cố định: Minecraft 1.6.4, Fabric Loader, Ornithe Feather Gen 2 và Java 17.',
    descriptionEn: 'Locked target environment versions: Minecraft 1.6.4, Fabric Loader, Ornithe Feather Gen 2, and Java 17.',
    content: `# Gradle JVM Configuration
org.gradle.jvmargs=-Xmx2G
org.gradle.parallel=true

# Target Environment (DO NOT UPGRADE)
minecraft_version=1.6.4
loader_version=0.16.9
loom_version=1.8.12
ploceus_version=1.8.3

# OrnitheMC 1.6.4 Toolchain (Gen 2 Intermediary + Feather Mappings)
intermediary_generation=2
feather_build=28
nests_build=1.6.4+build.2
raven_build=1.6.4+build.1
sparrow_build=1.6.4+build.1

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
    descriptionVi: 'Build script Gradle biên dịch Java 17 trên Fabric Loom + Ploceus cho 1.6.4 và xuất file SimpleTPAHome-1.0.0.jar.',
    descriptionEn: 'Gradle build script compiling Java 17 with Fabric Loom + Ploceus for 1.6.4 and outputting SimpleTPAHome-1.0.0.jar.',
    content: `plugins {
    id 'java'
    id 'fabric-loom' version "\${loom_version}"
    id 'ploceus' version "\${ploceus_version}"
}

version = project.mod_version
group = project.maven_group

base {
    archivesName = project.archives_base_name
}

repositories {
    maven {
        name = 'Ornithe Releases'
        url = 'https://maven.ornithemc.net/releases'
    }
    maven {
        name = 'Fabric'
        url = 'https://maven.fabricmc.net/'
    }
    mavenCentral()
}

ploceus {
    setIntermediaryGeneration(project.intermediary_generation.toInteger())
}

loom {
    // Dedicated server target for Minecraft 1.6.4
    serverOnlyMinecraftJar()
}

dependencies {
    minecraft "com.mojang:minecraft:\${project.minecraft_version}"
    mappings ploceus.featherMappings(project.feather_build)

    modImplementation "net.fabricmc:fabric-loader:\${project.loader_version}"

    // Ornithe bytecode restoration patches for 1.6.4
    nests "net.ornithemc:nests:\${project.nests_build}"
    exceptions "net.ornithemc:raven:\${project.raven_build}"
    signatures "net.ornithemc:sparrow:\${project.sparrow_build}"

    // Bundle Gson into the mod jar since Minecraft 1.6.4 predates Gson inclusion in vanilla server jars
    implementation "com.google.code.gson:gson:\${project.gson_version}"
    include "com.google.code.gson:gson:\${project.gson_version}"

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
    archiveVersion.set(project.mod_version)
    archiveClassifier.set('')
}
`,
  },
  {
    path: 'src/main/resources/fabric.mod.json',
    language: 'json',
    category: 'resources',
    descriptionVi: 'Metadata Fabric Mod khai báo environment: server, Minecraft 1.6.4, Java >=17 và Mixin config.',
    descriptionEn: 'Fabric mod metadata declaring server-only environment, Minecraft 1.6.4, Java >=17, and Mixin config.',
    content: `{
  "schemaVersion": 1,
  "id": "simpletpahome",
  "version": "\${version}",
  "name": "SimpleTPAHome",
  "description": "Production-grade TPA and Home teleportation system designed specifically for Fabric Dedicated Server 1.6.4 on Java 17.",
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
    "fabricloader": ">=0.15.0",
    "minecraft": "1.6.4",
    "java": ">=17"
  }
}
`,
  },
  {
    path: 'src/main/resources/simpletpahome.mixins.json',
    language: 'json',
    category: 'resources',
    descriptionVi: 'Đăng ký 3 Mixin máy chủ 1.6.4: tick/shutdown server, đăng ký lệnh cũ (AbstractCommand), và sự kiện kết nối/ngắt kết nối người chơi.',
    descriptionEn: 'Registers 3 server-side 1.6.4 Mixins: server tick/shutdown, legacy command registration, and player join/disconnect hooks.',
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
    descriptionVi: 'Cấu hình Gradle Wrapper (Gradle 8.10.2) tương thích Java 17 và Fabric Loom / Ploceus 1.6.4.',
    descriptionEn: 'Gradle Wrapper configuration (Gradle 8.10.2) compatible with Java 17 and Fabric Loom / Ploceus 1.6.4.',
    content: `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.10.2-bin.zip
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
    branches: [ main, master ]
    tags:
      - 'v*'
  pull_request:
    branches: [ main, master ]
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
          gradle-version: '8.10.2'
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
            echo "Using Gradle 8.10.2 provisioned by gradle/actions/setup-gradle (no local setup needed)"
          fi

      - name: 5. Compile, run JUnit 5 tests & build JAR
        run: \${{ steps.gradle_cmd.outputs.cmd }} test build --no-daemon --stacktrace --info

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
          for required_cls in \
            "com/simpletpahome/SimpleTPAHome.class" \
            "com/simpletpahome/commands/TPACommands.class" \
            "com/simpletpahome/commands/HomeCommands.class" \
            "com/simpletpahome/managers/TPAManager.class" \
            "com/simpletpahome/managers/HomeManager.class" \
            "com/simpletpahome/managers/TeleportManager.class" \
            "com/simpletpahome/managers/CooldownManager.class" \
            "com/simpletpahome/storage/DataStorage.class" \
            "com/simpletpahome/config/ConfigManager.class" \
            "com/simpletpahome/permissions/PermissionManager.class" \
            "com/simpletpahome/language/LanguageManager.class" \
            "com/simpletpahome/mixin/MinecraftServerMixin.class"; do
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
          name: "SimpleTPAHome \${{ github.ref_name }} (Fabric Server 1.6.4)"
          body: |
            ## SimpleTPAHome \${{ github.ref_name }}
            - **Minecraft:** 1.6.4 (Dedicated Server)
            - **Mod Loader:** Fabric Loader >= 0.15.0 (Ornithe 1.6.4)
            - **Java Runtime:** Java 17
            - **Artifact:** \`SimpleTPAHome-1.0.0.jar\` (verified automatically by GitHub Actions)

            ### Installation
            1. Download \`SimpleTPAHome-1.0.0.jar\` below.
            2. Place it into your Fabric Server 1.6.4 \`mods/\` folder.
            3. Start the server with Java 17.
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
    descriptionVi: 'Tài liệu bàn giao đầy đủ: Tự động build JAR trên GitHub Actions (không cần cài Java/Gradle trên máy), cài đặt, sử dụng lệnh và chỉnh sửa config.',
    descriptionEn: 'Complete delivery documentation: automated GitHub Actions JAR compilation (zero local Java/Gradle needed), installation, command reference, and config guide.',
    content: `# SimpleTPAHome — Fabric Dedicated Server 1.6.4 (Java 17)

Mod Minecraft Server nhẹ, ổn định và không chặn luồng chính (Server Main Thread) dành riêng cho **Minecraft 1.6.4 + Fabric Server (Ornithe/Legacy Fabric) + Java 17**.

## 1. Môi trường mục tiêu (Cố định)
- **Minecraft:** 1.6.4
- **Mod Loader:** Fabric Loader >= 0.15.0 (Ornithe 1.6.4 / Ploceus + Feather mappings Gen 2)
- **Java Runtime:** Java 17
- **Nền tảng:** Dedicated Server (\`"environment": "server"\`)
- **File phát hành:** \`SimpleTPAHome-1.0.0.jar\`

## 2. Tự động biên dịch file JAR trên GitHub (Không cần cài Java / Gradle trên máy)
Toàn bộ quá trình biên dịch diễn ra tự động trên **GitHub Actions** (\`.github/workflows/build.yml\`):
1. Tạo repository mới trên GitHub và đẩy toàn bộ mã nguồn dự án lên nhánh \`main\`.
2. GitHub Actions tự động kích hoạt, thiết lập **Java 17 + Gradle (có Cache)**, biên dịch và chạy 13 bài kiểm thử JUnit 5.
3. Trước khi xuất bản, workflow tự động kiểm tra 6 tiêu chí của \`build/libs/SimpleTPAHome-1.0.0.jar\`: tồn tại file, dung lượng hợp lệ, chứa \`fabric.mod.json\`, đúng metadata & phụ thuộc \`minecraft: 1.6.4\` / \`java: >=17\`, đủ class đã biên dịch và bytecode chuẩn Java 17.
4. Vào tab **Actions** → chọn lượt chạy màu xanh mới nhất → tải trực tiếp **SimpleTPAHome-1.0.0.jar** trong mục **Artifacts**.
5. Để phát hành chính thức: trên giao diện web GitHub tạo **Tag/Release** dạng \`v1.0.0\` — workflow sẽ tự động tạo **GitHub Release** và đính kèm sẵn \`SimpleTPAHome-1.0.0.jar\`.

## 3. Hướng dẫn cài đặt vào Fabric Server 1.6.4
1. Đảm bảo máy chủ đang chạy **Fabric Server 1.6.4** trên **Java 17**.
2. Tải \`SimpleTPAHome-1.0.0.jar\` từ GitHub Actions Artifacts hoặc GitHub Releases.
3. Sao chép \`SimpleTPAHome-1.0.0.jar\` vào thư mục \`mods/\` của Fabric Server 1.6.4.
4. Khởi động máy chủ. Mod sẽ tự động tạo:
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
