import {
  ArrowRight,
  Check,
  Download,
  FileCode2,
  FolderTree,
  Play,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { ModConfig, ModSourceFile } from '../modProject/types';

interface OverviewSectionProps {
  uiLang: 'vi' | 'en';
  files: ModSourceFile[];
  config: ModConfig;
  onNavigate: (tab: 'overview' | 'simulator' | 'source' | 'config' | 'tests' | 'docs') => void;
  onDownloadZip: () => void;
}

export function OverviewSection({
  uiLang,
  files,
  config,
  onNavigate,
  onDownloadZip,
}: OverviewSectionProps) {
  const vi = uiLang === 'vi';
  const javaCount = files.filter((f) => f.language === 'java').length;

  const envRows = [
    { label: 'Minecraft', value: '1.6.4 (Legacy Dedicated Server)', note: vi ? 'Cố định, không nâng cấp phiên bản' : 'Locked target version' },
    { label: 'Mod Loader', value: 'Fabric Loader >= 0.15.0 (Ornithe 1.6.4)', note: vi ? 'Ploceus + Feather Gen 2 Mappings' : 'Ploceus + Feather Gen 2 Mappings' },
    { label: 'Java Runtime', value: 'Java 17 (Temurin / OpenJDK 17)', note: vi ? 'Biên dịch & chạy chuẩn Java 17' : 'Compiled & executed on Java 17' },
    { label: vi ? 'API Lệnh 1.6.4' : '1.6.4 Command API', value: 'AbstractCommand + CommandRegistryMixin', note: vi ? 'Không dùng Brigadier của bản mới' : 'Native 1.6.4 commands, zero Brigadier' },
    { label: vi ? 'File phát hành' : 'Output Artifact', value: 'SimpleTPAHome-1.0.0.jar', note: vi ? 'Tự động đóng gói Gson & Mixin' : 'Bundles Gson + server Mixins' },
    { label: vi ? 'Lưu trữ dữ liệu' : 'Data Persistence', value: 'Async JSON theo UUID + Rolling Backups', note: vi ? 'Không chặn Server Main Thread' : 'Non-blocking background IO thread' },
  ];

  const modules = [
    {
      pkg: 'SimpleTPAHome.java',
      role: vi ? 'Điểm khởi chạy DedicatedServerModInitializer & vòng đời server' : 'Main DedicatedServerModInitializer & server lifecycle',
    },
    {
      pkg: 'commands/',
      role: vi ? 'TPACommands.java (6 lệnh), HomeCommands.java (5 lệnh) trên AbstractCommand 1.6.4' : 'TPACommands.java (6 commands), HomeCommands.java (5 commands) on 1.6.4 AbstractCommand',
    },
    {
      pkg: 'managers/',
      role: vi ? 'TPAManager, HomeManager, TeleportManager (đếm ngược 3s), CooldownManager (30s)' : 'TPAManager, HomeManager, TeleportManager (3s warmup), CooldownManager (30s)',
    },
    {
      pkg: 'storage/',
      role: vi ? 'PlayerData, HomeData, DataStorage (UUID JSON, dirty-flag, backup xoay vòng, phục hồi lỗi)' : 'PlayerData, HomeData, DataStorage (UUID JSON, dirty-flag, rolling backups, corrupt recovery)',
    },
    {
      pkg: 'config/ & language/',
      role: vi ? 'ConfigManager (config/simpletpahome.json) & LanguageManager (vi_vn.json / en_us.json)' : 'ConfigManager (config/simpletpahome.json) & LanguageManager (vi_vn.json / en_us.json)',
    },
    {
      pkg: 'permissions/',
      role: vi ? 'PermissionManager: 8 node quyền + reflection Fabric API + fallback UUID & Admin/OP' : 'PermissionManager: 8 nodes + Fabric API reflection + UUID/Admin/OP fallback',
    },
    {
      pkg: 'compat/ & mixin/',
      role: vi ? 'Fabric164ServerBridge (an toàn block Y 1..254, liên dimension) + 3 Mixin 1.6.4' : 'Fabric164ServerBridge (Y 1..254 safety, cross-dimension) + 3 1.6.4 Mixins',
    },
    {
      pkg: '.github/ & test/',
      role: vi ? 'Workflow CI/CD build + 13 bài kiểm thử JUnit 5 + Release SimpleTPAHome-1.0.0.jar' : 'GitHub Actions CI/CD + 13 JUnit 5 tests + Release SimpleTPAHome-1.0.0.jar',
    },
  ];

  const deliverables = [
    vi ? 'Source code Java 17 hoàn chỉnh không stub' : 'Complete un-stubbed Java 17 source code',
    vi ? 'File cấu hình mẫu config/simpletpahome.json' : 'Sample config/simpletpahome.json',
    vi ? 'File ngôn ngữ Tiếng Việt (vi_vn) & Tiếng Anh (en_us)' : 'Vietnamese (vi_vn) & English (en_us) language files',
    vi ? 'GitHub Actions tự động build, test & release JAR' : 'GitHub Actions automated build, test & release workflow',
    vi ? 'Cấu hình Gradle xuất đúng SimpleTPAHome-1.0.0.jar' : 'Gradle remapJar outputting exact SimpleTPAHome-1.0.0.jar',
    vi ? 'Bộ kiểm thử tự động 13 kịch bản bắt buộc' : 'Automated test suite covering all 13 mandatory cases',
    vi ? 'Hướng dẫn cài đặt, sử dụng lệnh & chỉnh sửa config' : 'Installation, command usage & configuration guides',
    vi ? 'Trình giả lập Server 1.6.4 tương tác trực tiếp' : 'Interactive 1.6.4 server simulator & state inspector',
  ];

  return (
    <div className="space-y-8">
      {/* Hero Summary Row */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>Minecraft 1.6.4</span>
              <span aria-hidden="true">·</span>
              <span>Fabric Server (Ornithe)</span>
              <span aria-hidden="true">·</span>
              <span>Java 17</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700">v1.0.0</span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
              {vi
                ? 'SimpleTPAHome — Mod TPA & Home cho Fabric Server 1.6.4'
                : 'SimpleTPAHome — TPA & Home Mod for Fabric Server 1.6.4'}
            </h1>
            <p className="text-sm lg:text-base text-slate-600 leading-relaxed">
              {vi
                ? 'Dự án Java 17 hoàn chỉnh cho Dedicated Server Minecraft 1.6.4 chạy Fabric Loader. Sử dụng API AbstractCommand nguyên bản của 1.6.4 thông qua Mixin, lưu trữ JSON bất đồng bộ theo UUID có backup xoay vòng, và đi kèm workflow GitHub Actions tự biên dịch file SimpleTPAHome-1.0.0.jar.'
                : 'Complete Java 17 project targeting Minecraft 1.6.4 Dedicated Server on Fabric Loader. Uses native 1.6.4 AbstractCommand via server Mixins, non-blocking UUID JSON persistence with rolling backups, and a GitHub Actions workflow compiling SimpleTPAHome-1.0.0.jar.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onDownloadZip}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {vi ? 'Tải toàn bộ dự án (.zip)' : 'Download Full Project (.zip)'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('simulator')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Terminal className="w-4 h-4 text-slate-500" />
              {vi ? 'Chạy thử trên Console 1.6.4' : 'Launch 1.6.4 Simulator'}
            </button>
          </div>
        </div>

        {/* Clean Metrics Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-8 pt-6 border-t border-slate-200">
          <div>
            <div className="text-xs text-slate-500">{vi ? 'Tệp nguồn & cấu hình' : 'Source & Config Files'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">{files.length}</div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {javaCount} {vi ? 'lớp Java 17' : 'Java 17 classes'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{vi ? 'Lệnh TPA & Home' : 'TPA & Home Commands'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">11</div>
            <div className="mt-0.5 text-xs text-slate-500">
              {vi ? '6 lệnh TPA · 5 lệnh Home' : '6 TPA · 5 Home commands'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{vi ? 'Giới hạn / Cooldown mặc định' : 'Default Limit / Cooldown'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {config.defaultHomeLimit} / {config.tpaCooldownSeconds}s
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {vi ? `Đếm ngược ${config.teleportDelaySeconds}s · Hết hạn ${config.tpaExpirationSeconds}s` : `Warmup ${config.teleportDelaySeconds}s · Expire ${config.tpaExpirationSeconds}s`}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{vi ? 'Kịch bản kiểm thử' : 'Verification Cases'}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">13 / 13</div>
            <div className="mt-0.5 text-xs text-slate-500">
              {vi ? 'JUnit 5 + Kiểm thử trực tiếp' : 'JUnit 5 + Live Engine'}
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Main Grid: Target Env + Architecture */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Target Environment & JAR Build Note */}
        <div className="xl:col-span-6 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {vi ? '01. Phân tích & Khóa môi trường Fabric 1.6.4' : '01. Target Fabric 1.6.4 Environment Matrix'}
              </h2>
              <span className="text-xs font-mono text-slate-500">Dedicated Server</span>
            </div>
            <div className="divide-y divide-slate-100">
              {envRows.map((row) => (
                <div key={row.label} className="px-6 py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-baseline">
                  <div className="sm:col-span-4 text-xs font-medium text-slate-500">{row.label}</div>
                  <div className="sm:col-span-8">
                    <div className="text-sm font-medium text-slate-900 font-mono">{row.value}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{row.note}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Automated GitHub Actions JAR Pipeline (Zero local Java/Gradle required) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {vi
                    ? 'Tự động biên dịch SimpleTPAHome-1.0.0.jar trên GitHub Actions'
                    : 'Automated GitHub Actions JAR Build (Zero Local Setup)'}
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {vi
                    ? 'Không cần cài Java hay Gradle trên máy cá nhân. Khi đẩy mã nguồn lên GitHub (hoặc merge Pull Request / tạo tag v1.0.0), workflow .github/workflows/build.yml tự động chạy Java 17 + Gradle Cache, kiểm chứng 6 tiêu chí của file JAR (fabric.mod.json, class đã biên dịch, Minecraft 1.6.4) rồi tải sẵn SimpleTPAHome-1.0.0.jar lên Artifacts và GitHub Releases.'
                    : 'No local Java or Gradle required. Pushing code, merging a PR, or tagging v1.0.0 triggers .github/workflows/build.yml on GitHub Actions with Java 17 + Gradle Cache, runs a strict 6-point JAR verification gate (fabric.mod.json, compiled classes, Minecraft 1.6.4 metadata), and publishes SimpleTPAHome-1.0.0.jar directly to Artifacts and Releases.'}
                </p>
              </div>
            </div>

            <div className="bg-slate-900 text-slate-100 rounded-lg p-4 font-mono text-xs space-y-1.5 overflow-x-auto">
              <div className="text-slate-400">
                {vi ? 'Quy trình tự động trên GitHub (.github/workflows/build.yml):' : 'Automated GitHub Pipeline (.github/workflows/build.yml):'}
              </div>
              <div>1. Push / Merge PR / Tag v1.0.0  →  Checkout + Java 17 + Gradle Cache</div>
              <div>2. Compile &amp; Test (13 JUnit 5)   →  build/libs/SimpleTPAHome-1.0.0.jar</div>
              <div>3. 6-Point JAR Integrity Gate    →  fabric.mod.json · 1.6.4 · Java 17 · Classes</div>
              <div className="text-emerald-400">4. Upload Artifact &amp; Auto Release →  Download SimpleTPAHome-1.0.0.jar</div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('docs')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {vi ? 'Xem quy trình GitHub Actions & 6 bước kiểm tra JAR' : 'Inspect GitHub Actions & 6-point JAR checks'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => onNavigate('source')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {vi ? 'Mở .github/workflows/build.yml' : 'Inspect .github/workflows/build.yml'}
              </button>
            </div>
          </section>
        </div>

        {/* Right: Modular Architecture & Delivery Checklist */}
        <div className="xl:col-span-6 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {vi ? '02. Cấu trúc Module mã nguồn' : '02. Modular Source Architecture'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('source')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderTree className="w-3.5 h-3.5" />
                {vi ? 'Mở trình xem code' : 'Open Explorer'}
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {modules.map((mod) => (
                <div key={mod.pkg} className="px-6 py-3 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
                  <code className="text-xs font-semibold text-slate-900 sm:w-44 shrink-0">{mod.pkg}</code>
                  <span className="text-xs text-slate-600 leading-relaxed">{mod.role}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                {vi ? '03. Danh mục bàn giao đầy đủ' : '03. Complete Delivery Checklist'}
              </h2>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
              {deliverables.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
