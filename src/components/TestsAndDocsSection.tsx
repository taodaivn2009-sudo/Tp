import { CheckCircle2, Play, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PERMISSION_NODES } from '../modProject/defaults';
import type { LanguageMessages, ModConfig } from '../modProject/types';
import { runAll13MandatoryTests, type TestCaseResult } from '../simulator/testRunner';

interface TestsSectionProps {
  uiLang: 'vi' | 'en';
  config: ModConfig;
  viMessages: LanguageMessages;
  enMessages: LanguageMessages;
}

export function TestsSection({
  uiLang,
  config,
  viMessages,
  enMessages,
}: TestsSectionProps) {
  const vi = uiLang === 'vi';
  const [results, setResults] = useState<TestCaseResult[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'TPA' | 'Home' | 'Storage' | 'Security'>('ALL');

  const executeSuite = () => {
    setResults(runAll13MandatoryTests(config, viMessages, enMessages));
  };

  useEffect(() => {
    executeSuite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, viMessages, enMessages]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return results;
    return results.filter((r) => r.category === filter);
  }, [results, filter]);

  const passedCount = results.filter((r) => r.passed).length;
  const totalTime = results.reduce((sum, r) => sum + r.durationMs, 0);

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {vi
              ? 'Bộ kiểm thử tự động 13 kịch bản bắt buộc'
              : 'Automated Verification Suite (All 13 Mandatory Cases)'}
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            {vi
              ? 'Chạy trực tiếp toàn bộ 13 kịch bản kiểm thử khớp 1:1 với lớp JUnit 5 SimpleTPAHomeTest.java trên cấu hình hiện tại của bạn.'
              : 'Executes all 13 verification scenarios mirroring SimpleTPAHomeTest.java against your current live configuration.'}
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div className="text-xs text-slate-500">{vi ? 'Kết quả' : 'Pass Rate'}</div>
            <div className="text-lg font-bold font-mono tabular-nums text-emerald-700">
              {passedCount} / {results.length}
              <span className="text-xs font-normal text-slate-400 ml-2">
                ({totalTime.toFixed(1)} ms)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={executeSuite}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {vi ? 'Chạy lại kiểm thử' : 'Re-run Suite'}
          </button>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(['ALL', 'TPA', 'Home', 'Storage', 'Security'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filter === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat === 'ALL' ? (vi ? 'Tất cả (13)' : 'All (13)') : cat}
          </button>
        ))}
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="py-3 px-4 w-12">#</th>
                <th className="py-3 px-4">{vi ? 'Kịch bản kiểm thử' : 'Test Case'}</th>
                <th className="py-3 px-4 w-24">{vi ? 'Nhóm' : 'Module'}</th>
                <th className="py-3 px-4 w-28">{vi ? 'Trạng thái' : 'Status'}</th>
                <th className="py-3 px-4 w-24 text-right">{vi ? 'Thời gian' : 'Time'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono text-slate-400 tabular-nums align-top">
                    {String(item.id).padStart(2, '0')}
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <div className="font-semibold text-slate-900">
                      {vi ? item.nameVi : item.nameEn}
                    </div>
                    <div className="text-slate-500 mt-0.5 leading-relaxed">
                      {vi ? item.assertionSummaryVi : item.assertionSummaryEn}
                    </div>
                    {item.error && (
                      <div className="mt-1 font-mono text-red-600">Error: {item.error}</div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-600 align-top">
                    {item.category}
                  </td>
                  <td className="py-3.5 px-4 align-top whitespace-nowrap">
                    {item.passed ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-red-600">
                        <XCircle className="w-3.5 h-3.5" />
                        FAIL
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-right text-slate-500 tabular-nums align-top whitespace-nowrap">
                    {item.durationMs.toFixed(2)} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface DocsSectionProps {
  uiLang: 'vi' | 'en';
}

export function DocsSection({ uiLang }: DocsSectionProps) {
  const vi = uiLang === 'vi';

  const tpaCommands = [
    { cmd: '/tpa <player>', perm: 'simpletpahome.tpa', descVi: 'Gửi yêu cầu dịch chuyển đến người chơi (hết hạn 60s)', descEn: 'Send teleport request to player (60s expiration)' },
    { cmd: '/tpahere <player>', perm: 'simpletpahome.tpahere', descVi: 'Yêu cầu người chơi khác dịch chuyển đến vị trí bạn', descEn: 'Request target player to teleport to your location' },
    { cmd: '/tpaccept', perm: 'simpletpahome.tpa', descVi: 'Chấp nhận yêu cầu TPA đang chờ và bắt đầu đếm ngược 3s', descEn: 'Accept pending incoming TPA and start 3s warmup' },
    { cmd: '/tpdeny', perm: 'simpletpahome.tpa', descVi: 'Từ chối yêu cầu TPA đang chờ', descEn: 'Deny pending incoming TPA request' },
    { cmd: '/tpcancel', perm: 'simpletpahome.tpa', descVi: 'Hủy yêu cầu TPA bạn đã gửi', descEn: 'Cancel your pending outgoing TPA request' },
    { cmd: '/tpatoggle', perm: 'simpletpahome.tpa', descVi: 'Bật/tắt nhận yêu cầu TPA (lưu theo UUID)', descEn: 'Toggle receiving TPA requests (persisted by UUID)' },
    { cmd: '/tpa', perm: 'simpletpahome.tpa', descVi: 'Hiển thị hướng dẫn sử dụng TPA', descEn: 'Display TPA command guide' },
  ];

  const homeCommands = [
    { cmd: '/sethome', perm: 'simpletpahome.sethome', descVi: 'Tạo Home mặc định tên "home"', descEn: 'Create default Home named "home"' },
    { cmd: '/sethome <name>', perm: 'simpletpahome.sethome', descVi: 'Tạo Home theo tên (không cho phép trùng tên)', descEn: 'Create named Home (duplicates rejected)' },
    { cmd: '/home', perm: 'simpletpahome.home', descVi: 'Dịch chuyển về Home mặc định', descEn: 'Teleport to default Home' },
    { cmd: '/home <name>', perm: 'simpletpahome.home', descVi: 'Dịch chuyển đến Home theo tên (kiểm tra dimension & an toàn)', descEn: 'Teleport to named Home (checks dimension & safety)' },
    { cmd: '/delhome <name>', perm: 'simpletpahome.delhome', descVi: 'Xóa Home theo tên', descEn: 'Delete named Home' },
    { cmd: '/homes', perm: 'simpletpahome.home', descVi: 'Xem danh sách toàn bộ Home kèm dimension và tọa độ', descEn: 'List all Homes with dimension and coordinates' },
    { cmd: '/renamehome <old> <new>', perm: 'simpletpahome.sethome', descVi: 'Đổi tên Home mà không mất dữ liệu tọa độ', descEn: 'Rename an existing Home preserving coordinates' },
  ];

  const jarChecks = [
    {
      step: '01',
      titleVi: 'Kiểm tra tồn tại file JAR đầu ra',
      titleEn: 'Verify output JAR exists in build/libs/',
      detailVi: 'Xác minh Gradle xuất đúng build/libs/SimpleTPAHome-1.0.0.jar, không chấp nhận file thiếu hoặc sai tên.',
      detailEn: 'Confirms Gradle produced exact build/libs/SimpleTPAHome-1.0.0.jar with no renaming hacks.',
    },
    {
      step: '02',
      titleVi: 'Kiểm tra dung lượng & tính toàn vẹn kho lưu trữ',
      titleEn: 'Verify non-empty size & valid ZIP/JAR archive',
      detailVi: 'Chặn file rỗng hoặc lỗi (< 10 KB) và chạy jar tf kiểm tra cấu trúc archive hợp lệ.',
      detailEn: 'Rejects empty or truncated files (< 10 KB) and validates entries via jar tf.',
    },
    {
      step: '03',
      titleVi: 'Kiểm tra fabric.mod.json, Mixin & gói ngôn ngữ',
      titleEn: 'Verify fabric.mod.json, Mixins & localization',
      detailVi: 'Xác nhận JAR có đủ fabric.mod.json, simpletpahome.mixins.json, lang/vi_vn.json và lang/en_us.json.',
      detailEn: 'Ensures fabric.mod.json, simpletpahome.mixins.json, lang/vi_vn.json, and lang/en_us.json are packaged.',
    },
    {
      step: '04',
      titleVi: 'Kiểm tra metadata & phiên bản Minecraft 1.6.4 / Java 17',
      titleEn: 'Validate metadata & Minecraft 1.6.4 / Java 17 depends',
      detailVi: 'Đọc JSON xác thực id="simpletpahome", environment="server", minecraft="1.6.4", fabricloader và java=">=17".',
      detailEn: 'Parses JSON asserting id="simpletpahome", environment="server", minecraft="1.6.4", fabricloader, and java=">=17".',
    },
    {
      step: '05',
      titleVi: 'Kiểm tra đầy đủ các lớp .class đã biên dịch',
      titleEn: 'Verify all compiled .class modules',
      detailVi: 'Kiểm tra trực tiếp SimpleTPAHome, TPACommands, HomeCommands, 4 Manager, DataStorage, Config, Permission và Mixin.',
      detailEn: 'Verifies compiled bytecode entries for entrypoint, commands, managers, storage, config, permissions, and mixins.',
    },
    {
      step: '06',
      titleVi: 'Kiểm tra tương thích bytecode Java 17 (major <= 61)',
      titleEn: 'Verify Java 17 bytecode version (major <= 61)',
      detailVi: 'Dùng javap -v đảm bảo không vượt quá chuẩn Java 17; nếu lỗi sẽ dừng ngay và không tạo Release.',
      detailEn: 'Uses javap -v to confirm Java 17 compatibility; any failure aborts Artifact upload and blocks Release creation.',
    },
  ];

  const pipelineStages = [
    vi ? 'Push code / Merge PR vào main / Tạo Tag v1.0.0' : 'Push code / Merge PR to main / Create Tag v1.0.0',
    vi ? 'GitHub Actions tự chạy (không cần Java/Gradle trên máy)' : 'GitHub Actions triggers (zero local Java/Gradle)',
    vi ? 'Thiết lập Java 17 (Temurin) + Gradle Wrapper & Cache' : 'Setup Java 17 (Temurin) + Gradle Wrapper & Cache',
    vi ? 'Biên dịch source code & chạy 13 bài kiểm thử JUnit 5' : 'Compile source & run all 13 JUnit 5 tests',
    vi ? 'Kiểm tra 6 tiêu chí file build/libs/SimpleTPAHome-1.0.0.jar' : 'Run 6-point verification on build/libs/SimpleTPAHome-1.0.0.jar',
    vi ? 'Upload JAR lên Artifacts & tự tạo Release khi có Tag v*' : 'Upload JAR Artifact & auto-publish Release on v* tags',
    vi ? 'Tải SimpleTPAHome-1.0.0.jar và chép vào mods/ Fabric 1.6.4' : 'Download SimpleTPAHome-1.0.0.jar into Fabric 1.6.4 mods/',
  ];

  return (
    <div className="space-y-8">
      {/* 1. Automated GitHub Actions JAR Build (Zero Local Java/Gradle) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {vi
                ? '01. Tự động biên dịch file JAR trên GitHub Actions (Không cần cài Java/Gradle)'
                : '01. Automated GitHub Actions JAR Compilation (Zero Local Setup)'}
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              {vi
                ? 'File .github/workflows/build.yml tự động cấp quyền contents: write (không cần tạo Secret thủ công), hỗ trợ Gradle Wrapper + Gradle Cache và chỉ xuất bản khi toàn bộ bước kiểm tra đạt.'
                : 'Configured in .github/workflows/build.yml with automatic contents: write permissions (no manual secrets), Gradle Wrapper + Cache optimization, and strict gated releases.'}
            </p>
          </div>
          <code className="text-xs font-mono text-emerald-700 whitespace-nowrap shrink-0">
            .github/workflows/build.yml
          </code>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Flow Diagram Column */}
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              {vi ? 'Luồng tự động hóa đầu-cuối' : 'End-to-End Automated Flow'}
            </div>
            <ol className="space-y-2">
              {pipelineStages.map((stage, idx) => (
                <li
                  key={stage}
                  className="flex items-start gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                >
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="leading-relaxed">{stage}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* 6-Point Post-Build JAR Verification Gate */}
          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              {vi ? '6 bước kiểm tra file JAR trước khi upload & xuất bản Release' : '6-Point Post-Build JAR Verification Gate'}
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {jarChecks.map((chk) => (
                <div key={chk.step} className="px-4 py-3 flex items-start gap-3 bg-white">
                  <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums mt-0.5 shrink-0">
                    {chk.step}
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {vi ? chk.titleVi : chk.titleEn}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      {vi ? chk.detailVi : chk.detailEn}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Step-by-step GitHub Web Instructions & Auto-Run Troubleshooting */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-700 space-y-2.5">
          <div className="font-semibold text-slate-900">
            {vi
              ? 'Kiểm tra nhanh nếu GitHub Actions chưa tự chạy:'
              : 'Quick Checklist if GitHub Actions Did Not Auto-Trigger:'}
          </div>
          <ul className="list-disc list-inside space-y-1 leading-relaxed">
            <li>
              {vi
                ? 'Đúng đường dẫn gốc: File workflow BẮT BUỘC nằm tại .github/workflows/build.yml ngay thư mục gốc repository (không nằm trong thư mục con). Gói .zip và repo hiện tại đã đặt sẵn file đúng vị trí gốc.'
                : 'Exact root path: Workflow MUST live at .github/workflows/build.yml in repository root (never inside a subfolder). Both the exported ZIP and workspace root now place it at the exact root.'}
            </li>
            <li>
              {vi
                ? 'Nếu upload bằng trình duyệt web GitHub: Thư mục .github thường bị ẩn trên máy tính. Hãy kiểm tra trên GitHub đã thấy thư mục .github/workflows/build.yml chưa — nếu chưa, bấm Add file → Create new file, gõ tên .github/workflows/build.yml rồi dán nội dung workflow từ mục Mã nguồn Java 17.'
                : 'If uploading via GitHub Web UI: Hidden folders starting with a dot (.github) can be skipped by file pickers. Confirm .github/workflows/build.yml appears in your repo root; if missing, create it via Add file -> Create new file.'}
            </li>
            <li>
              {vi
                ? 'Bật quyền Actions của Repo: Vào Settings → Actions → General → chọn "Allow all actions and reusable workflows" và bật "Read and write permissions" ở mục Workflow permissions.'
                : 'Enable Repo Actions: Go to Settings -> Actions -> General -> select "Allow all actions and reusable workflows" and enable "Read and write permissions".'}
            </li>
            <li>
              {vi
                ? 'Chạy ngay lập tức: Mở tab Actions → chọn "Build & Release SimpleTPAHome (Fabric 1.6.4)" → bấm nút "Run workflow" (nhờ trigger workflow_dispatch).'
                : 'Trigger immediately: Open Actions tab -> select "Build & Release SimpleTPAHome (Fabric 1.6.4)" -> click "Run workflow" (enabled via workflow_dispatch).'}
            </li>
          </ul>
        </div>
      </section>

      {/* 2. Installation on Legacy Fabric Server 1.6.4 with Better Than Wolves CE 3.x */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          {vi
            ? '02. Hướng dẫn cài đặt chung với Better Than Wolves CE 3.x trên Server 1.6.4 (Java 17)'
            : '02. Server Installation Guide: Better Than Wolves CE 3.x + SimpleTPAHome (1.6.4 / Java 17)'}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          {vi
            ? 'SimpleTPAHome được biên dịch trên Legacy Fabric Intermediary 1.6.4 + BTW Community Mappings (1.0.3), tương thích trực tiếp với Better Than Wolves: Community Edition (CE 3.0.x / 3.1.x). Mod chạy hoàn toàn phía Server (environment: server) nên người chơi không cần cài thêm SimpleTPAHome ở Client.'
            : 'SimpleTPAHome is compiled against Legacy Fabric Intermediary 1.6.4 + BTW Community Mappings (1.0.3) for native compatibility with Better Than Wolves: Community Edition (CE 3.0.x / 3.1.x). Because it is server-side only, clients only need BTW CE installed.'}
        </p>
        <ol className="list-decimal list-inside space-y-2.5 text-sm text-slate-700 leading-relaxed">
          <li>
            {vi
              ? 'Cài Java 17 (Temurin / Adoptium JDK 17) trên máy chủ và kiểm tra bằng lệnh java -version.'
              : 'Install Java 17 (Temurin / Adoptium JDK 17) on the server host and verify with java -version.'}
          </li>
          <li>
            {vi
              ? 'Tải Legacy Fabric Installer tại legacyfabric.net → chọn tab Server → Minecraft 1.6.4, Loader >= 0.14.19 (khuyến nghị 0.16.x) → bấm Install và Download Server Jar.'
              : 'Download Legacy Fabric Installer from legacyfabric.net -> Server tab -> Minecraft 1.6.4, Loader >= 0.14.19 (recommended 0.16.x) -> click Install and Download Server Jar.'}
          </li>
          <li>
            {vi
              ? 'Tải Better Than Wolves CE bản 1.6.4 Legacy Fabric (ví dụ btwce-3.1.1.jar trên Modrinth) và tải SimpleTPAHome-1.0.0.jar từ GitHub Actions Artifacts hoặc Releases.'
              : 'Download Better Than Wolves CE for 1.6.4 Legacy Fabric (e.g., btwce-3.1.1.jar from Modrinth) and SimpleTPAHome-1.0.0.jar from GitHub Actions Artifacts or Releases.'}
          </li>
          <li>
            {vi
              ? 'Đặt cả 2 file btwce-3.1.1.jar và SimpleTPAHome-1.0.0.jar vào thư mục mods/ của server.'
              : 'Place both btwce-3.1.1.jar and SimpleTPAHome-1.0.0.jar inside the server mods/ directory.'}
          </li>
          <li>
            {vi
              ? 'Chạy server bằng Java 17 với lệnh: java -Xmx2G -jar fabric-server-launch.jar nogui. Console sẽ hiện dòng BetterThanWolves=true và tự tạo config/simpletpahome.json cùng thư mục ngôn ngữ & dữ liệu người chơi.'
              : 'Launch with Java 17: java -Xmx2G -jar fabric-server-launch.jar nogui. The console will log BetterThanWolves=true and auto-generate config/simpletpahome.json, lang files, and UUID playerdata.'}
          </li>
        </ol>
        <div className="bg-slate-950 text-slate-100 rounded-lg p-4 font-mono text-xs overflow-x-auto space-y-1">
          <div className="text-slate-400">
            {vi ? '# Lệnh khởi động Legacy Fabric Server 1.6.4 (Windows start.bat / Linux start.sh)' : '# Legacy Fabric Server 1.6.4 startup command (Windows start.bat / Linux start.sh)'}
          </div>
          <div>java -Xmx2G -Xms1G -jar fabric-server-launch.jar nogui</div>
        </div>
      </section>

      {/* 3. Command Reference Tables */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">
            {vi ? '03. Danh sách lệnh TPA & Home' : '03. Complete TPA & Home Command Reference'}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div>
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Simple TPA
            </div>
            <div className="divide-y divide-slate-100">
              {tpaCommands.map((c) => (
                <div key={c.cmd} className="px-6 py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs font-semibold text-slate-900">{c.cmd}</code>
                    <code className="text-[11px] text-slate-500">{c.perm}</code>
                  </div>
                  <p className="text-xs text-slate-600">{vi ? c.descVi : c.descEn}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Home System
            </div>
            <div className="divide-y divide-slate-100">
              {homeCommands.map((c) => (
                <div key={c.cmd} className="px-6 py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs font-semibold text-slate-900">{c.cmd}</code>
                    <code className="text-[11px] text-slate-500">{c.perm}</code>
                  </div>
                  <p className="text-xs text-slate-600">{vi ? c.descVi : c.descEn}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Permissions & Config Tips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">
              {vi ? '04. Hệ thống 8 node phân quyền' : '04. 8-Node Permission Matrix'}
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {PERMISSION_NODES.map((p) => (
              <div key={p.node} className="px-6 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <div>
                  <code className="text-xs font-semibold text-slate-900">{p.node}</code>
                  <p className="text-xs text-slate-600 mt-0.5">{vi ? p.descVi : p.descEn}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                  {p.defaultForPlayer ? (vi ? 'Mặc định: Người chơi' : 'Default: Player') : (vi ? 'Mặc định: Admin/OP' : 'Default: Admin/OP')}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {vi ? '05. Quản lý Config & Chống mất dữ liệu' : '05. Config & Data Safety Reference'}
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            {vi
              ? 'Mọi tùy chọn trong config/simpletpahome.json (giới hạn Home, cooldown, thời gian đếm ngược, bật/tắt từng lệnh, danh sách Admin UUID, ngôn ngữ mặc định) đều được tự động kiểm tra hợp lệ khi tải. Nếu file JSON bị sửa sai cú pháp, hệ thống tự cách ly file lỗi và khôi phục bản cấu hình an toàn.'
              : 'Every option in config/simpletpahome.json (home limit, cooldowns, warmup delay, command toggles, admin UUIDs, default language) is sanitized on load. Malformed JSON files are automatically quarantined and safely restored.'}
          </p>
          <div className="bg-slate-950 text-slate-100 rounded-lg p-4 font-mono text-xs space-y-1.5">
            <div className="text-slate-400">
              {vi ? '# Cấu trúc thư mục runtime trên Legacy Fabric Server 1.6.4 + BTW CE 3.x' : '# Runtime directory layout on Legacy Fabric Server 1.6.4 + BTW CE 3.x'}
            </div>
            <div>fabric-server-launch.jar</div>
            <div>mods/btwce-3.1.1.jar</div>
            <div>mods/SimpleTPAHome-1.0.0.jar</div>
            <div>config/simpletpahome.json</div>
            <div>config/simpletpahome/lang/vi_vn.json</div>
            <div>config/simpletpahome/lang/en_us.json</div>
            <div>config/simpletpahome/playerdata/&lt;uuid&gt;.json</div>
            <div>config/simpletpahome/backups/</div>
          </div>
        </section>
      </div>
    </div>
  );
}
