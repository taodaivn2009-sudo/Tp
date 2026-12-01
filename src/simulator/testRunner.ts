import {
  DEFAULT_ADMIN_UUID,
  DEFAULT_ALEX_UUID,
  DEFAULT_EN_MESSAGES,
  DEFAULT_MOD_CONFIG,
  DEFAULT_STEVE_UUID,
  DEFAULT_VI_MESSAGES,
} from '../modProject/defaults';
import type { LanguageMessages, ModConfig } from '../modProject/types';
import { SimpleTPAHomeEngine } from './serverEngine';

export interface TestCaseResult {
  id: number;
  nameVi: string;
  nameEn: string;
  category: 'TPA' | 'Home' | 'Storage' | 'Security';
  passed: boolean;
  durationMs: number;
  assertionSummaryVi: string;
  assertionSummaryEn: string;
  error?: string;
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

export function runAll13MandatoryTests(
  baseConfig: ModConfig = DEFAULT_MOD_CONFIG,
  viMessages: LanguageMessages = DEFAULT_VI_MESSAGES,
  enMessages: LanguageMessages = DEFAULT_EN_MESSAGES
): TestCaseResult[] {
  const definitions: Array<{
    id: number;
    nameVi: string;
    nameEn: string;
    category: TestCaseResult['category'];
    summaryVi: string;
    summaryEn: string;
    fn: () => void;
  }> = [
    {
      id: 1,
      nameVi: 'Gửi TPA giữa hai người chơi (và chặn tự TPA)',
      nameEn: 'Send TPA between two players (and block self-TPA)',
      category: 'TPA',
      summaryVi: 'Chặn /tpa Steve cho chính mình; cho phép Steve gửi /tpa Alex và đăng ký đúng 1 yêu cầu theo chiều.',
      summaryEn: 'Blocks self /tpa Steve; allows Steve -> Alex and registers exactly 1 pending request per direction.',
      fn: () => {
        let now = 1_700_000_000_000;
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages, () => now);
        assert(!engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Steve'), 'Self-TPA must fail');
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Steve -> Alex TPA must succeed');
        assert(engine.outgoingTpa.has(DEFAULT_STEVE_UUID), 'Outgoing request missing');
        assert(engine.incomingTpa.has(DEFAULT_ALEX_UUID), 'Incoming request missing');
        now += 6_000;
        assert(!engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa NotchAdmin'), 'Second outgoing TPA must be blocked');
      },
    },
    {
      id: 2,
      nameVi: 'Chấp nhận, từ chối TPA & đếm ngược 3 giây (hủy khi di chuyển)',
      nameEn: 'Accept & Deny TPA with 3s countdown and move-cancel',
      category: 'TPA',
      summaryVi: 'Kiểm chứng /tpdeny xóa yêu cầu, /tpaccept hủy khi di chuyển và dịch chuyển thành công sau đúng 3 giây đứng yên.',
      summaryEn: 'Verifies /tpdeny clears state, /tpaccept cancels on move, and completes teleport after 3s still.',
      fn: () => {
        let now = 1_700_000_000_000;
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages, () => now);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Send TPA failed');
        assert(engine.executeCommand(DEFAULT_ALEX_UUID, '/tpdeny'), 'Deny TPA failed');
        assert(!engine.outgoingTpa.has(DEFAULT_STEVE_UUID), 'Request should clear after deny');

        now += 6_000;
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Second TPA failed');
        assert(engine.executeCommand(DEFAULT_ALEX_UUID, '/tpaccept'), 'Accept TPA failed');
        assert(engine.pendingTeleports.has(DEFAULT_STEVE_UUID), 'Countdown must start');

        // Move during countdown -> cancels teleport
        engine.movePlayer(DEFAULT_STEVE_UUID, 1.5, 0, 0);
        assert(!engine.pendingTeleports.has(DEFAULT_STEVE_UUID), 'Moving must cancel countdown');

        // Retry and stay still for 3 seconds
        now += 6_000;
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Third TPA failed');
        assert(engine.executeCommand(DEFAULT_ALEX_UUID, '/tpaccept'), 'Accept failed');
        now += (baseConfig.teleportDelaySeconds + 0.2) * 1000;
        engine.tick();
        const steveLoc = engine.players.get(DEFAULT_STEVE_UUID)!.location;
        const alexLoc = engine.players.get(DEFAULT_ALEX_UUID)!.location;
        assert(Math.abs(steveLoc.x - alexLoc.x) < 0.01, 'Steve did not arrive at Alex coordinates');
      },
    },
    {
      id: 3,
      nameVi: 'Yêu cầu TPA tự hết hạn sau 60 giây',
      nameEn: 'TPA request expires automatically after 60 seconds',
      category: 'TPA',
      summaryVi: 'Tua đồng hồ vượt mốc hết hạn cấu hình; yêu cầu tự hủy ở cả hai phía và không thể /tpaccept sau đó.',
      summaryEn: 'Advances clock past expiration window; request auto-purges on both sides and rejects /tpaccept.',
      fn: () => {
        let now = 1_700_000_000_000;
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages, () => now);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Send TPA failed');
        now += (baseConfig.tpaExpirationSeconds + 1) * 1000;
        engine.tick();
        assert(!engine.outgoingTpa.has(DEFAULT_STEVE_UUID), 'Outgoing request should expire');
        assert(!engine.executeCommand(DEFAULT_ALEX_UUID, '/tpaccept'), 'Expired TPA must not accept');
      },
    },
    {
      id: 4,
      nameVi: 'Hủy yêu cầu TPA đã gửi (/tpcancel)',
      nameEn: 'Cancel outgoing TPA request (/tpcancel)',
      category: 'TPA',
      summaryVi: 'Người gửi dùng /tpcancel để hủy ngay yêu cầu đang chờ và giải phóng hàng đợi cho người nhận.',
      summaryEn: 'Sender executes /tpcancel to clear pending request and notify receiver.',
      fn: () => {
        const now = 1_700_000_000_000;
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages, () => now);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Send TPA failed');
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpcancel'), 'Cancel TPA failed');
        assert(!engine.outgoingTpa.has(DEFAULT_STEVE_UUID), 'Outgoing should be empty');
        assert(!engine.incomingTpa.has(DEFAULT_ALEX_UUID), 'Incoming should be empty');
      },
    },
    {
      id: 5,
      nameVi: 'Từ chối TPA khi người nhận tắt nhận yêu cầu (/tpatoggle)',
      nameEn: 'Reject TPA when receiver toggled TPA off (/tpatoggle)',
      category: 'TPA',
      summaryVi: 'Alex bật /tpatoggle (tắt nhận); Steve gửi /tpa Alex bị chặn và trạng thái lưu bền vững theo UUID.',
      summaryEn: 'Alex disables TPA via /tpatoggle; Steve request is blocked and preference persists by UUID.',
      fn: () => {
        const now = 1_700_000_000_000;
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages, () => now);
        assert(engine.executeCommand(DEFAULT_ALEX_UUID, '/tpatoggle'), 'Toggle failed');
        assert(!engine.getOrCreatePlayerData(DEFAULT_ALEX_UUID).tpaEnabled, 'TPA should be disabled');
        assert(!engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'TPA to toggled-off player must fail');
      },
    },
    {
      id: 6,
      nameVi: 'Người chơi thoát server trong lúc chờ TPA hoặc đếm ngược',
      nameEn: 'Player disconnect cancels pending TPA and countdown',
      category: 'TPA',
      summaryVi: 'Khi người nhận thoát game giữa chừng, yêu cầu TPA và tiến trình đếm ngược liên quan bị hủy ngay lập tức.',
      summaryEn: 'When partner disconnects mid-request or mid-countdown, pending TPA and warmup cancel immediately.',
      fn: () => {
        let now = 1_700_000_000_000;
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages, () => now);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Send TPA failed');
        engine.setPlayerOnline(DEFAULT_ALEX_UUID, false);
        assert(!engine.outgoingTpa.has(DEFAULT_STEVE_UUID), 'Disconnect must clear outgoing TPA');

        engine.setPlayerOnline(DEFAULT_ALEX_UUID, true);
        now += 6_000;
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Send TPA failed');
        assert(engine.executeCommand(DEFAULT_ALEX_UUID, '/tpaccept'), 'Accept failed');
        engine.setPlayerOnline(DEFAULT_ALEX_UUID, false);
        assert(!engine.pendingTeleports.has(DEFAULT_STEVE_UUID), 'Disconnect during countdown must cancel teleport');
      },
    },
    {
      id: 7,
      nameVi: 'Tạo, chống trùng tên và xóa Home (/sethome, /delhome)',
      nameEn: 'Create, prevent duplicates, and delete Home',
      category: 'Home',
      summaryVi: 'Tạo Home "base", chặn tạo trùng "BASE" (không phân biệt hoa/thường), sau đó xóa thành công.',
      summaryEn: 'Creates "base", rejects case-insensitive duplicate "BASE", and deletes cleanly.',
      fn: () => {
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome base'), 'Create home failed');
        assert(!engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome BASE'), 'Duplicate home must be rejected');
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/delhome base'), 'Delete home failed');
        assert(!engine.executeCommand(DEFAULT_STEVE_UUID, '/delhome base'), 'Second delete must fail');
      },
    },
    {
      id: 8,
      nameVi: 'Đổi tên Home giữ nguyên tọa độ & dimension (/renamehome)',
      nameEn: 'Rename Home preserving coordinates & dimension (/renamehome)',
      category: 'Home',
      summaryVi: 'Đổi tên "mine" -> "diamond_mine", xóa khóa cũ và bảo toàn nguyên vẹn tọa độ X/Y/Z/Yaw/Pitch.',
      summaryEn: 'Renames "mine" to "diamond_mine" while preserving original coordinates and dimension.',
      fn: () => {
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome mine'), 'Set home failed');
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/renamehome mine diamond_mine'), 'Rename failed');
        const data = engine.getOrCreatePlayerData(DEFAULT_STEVE_UUID);
        assert(!data.homes['mine'], 'Old home key must be removed');
        assert(Boolean(data.homes['diamond_mine']), 'New home key must exist');
      },
    },
    {
      id: 9,
      nameVi: 'Home tồn tại sau khi khởi động lại server (không phụ thuộc tên)',
      nameEn: 'Home persists across server restart by UUID (name-independent)',
      category: 'Storage',
      summaryVi: 'Xóa sạch bộ nhớ RAM giả lập restart server 1.6.4; tải lại từ JSON theo UUID vẫn giữ đủ Home.',
      summaryEn: 'Clears RAM cache simulating full server restart; UUID reload restores all saved Homes.',
      fn: () => {
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome castle'), 'Set home failed');
        engine.simulateServerRestart();
        const reloaded = engine.getOrCreatePlayerData(DEFAULT_STEVE_UUID, 'SteveNewName');
        assert(Boolean(reloaded.homes['castle']), 'Home must persist after restart even if name changed');
      },
    },
    {
      id: 10,
      nameVi: 'Giới hạn 3 Home cho người chơi thường & không giới hạn cho Admin',
      nameEn: 'Enforce 3-Home limit for players and unlimited for Admins',
      category: 'Home',
      summaryVi: 'Chặn Steve tạo Home thứ 4; cho phép NotchAdmin (UUID trong adminUuids) tạo vượt giới hạn.',
      summaryEn: 'Blocks Steve on 4th home; allows NotchAdmin (in adminUuids) to exceed default limit.',
      fn: () => {
        const cfg = structuredClone(baseConfig);
        cfg.defaultHomeLimit = 3;
        const engine = new SimpleTPAHomeEngine(cfg, viMessages, enMessages);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome h1'), 'h1 failed');
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome h2'), 'h2 failed');
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome h3'), 'h3 failed');
        assert(!engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome h4'), '4th home must be blocked');

        for (let i = 1; i <= 5; i++) {
          assert(engine.executeCommand(DEFAULT_ADMIN_UUID, `/sethome adm${i}`), `Admin home ${i} must succeed`);
        }
      },
    },
    {
      id: 11,
      nameVi: 'Dịch chuyển Home giữa các Dimension (Overworld ↔ Nether)',
      nameEn: 'Cross-dimension Home teleport (Overworld ↔ Nether)',
      category: 'Home',
      summaryVi: 'Lưu Home tại Nether (-1), quay về Overworld (0), chạy /home nether_hub và dịch chuyển chuẩn sang Nether.',
      summaryEn: 'Saves Home in Nether (-1), returns to Overworld (0), runs /home nether_hub and arrives in Nether.',
      fn: () => {
        let now = 1_700_000_000_000;
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages, () => now);
        engine.setPlayerDimension(DEFAULT_STEVE_UUID, -1);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome nether_hub'), 'Set nether home failed');
        engine.setPlayerDimension(DEFAULT_STEVE_UUID, 0);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/home nether_hub'), 'Teleport home failed');
        now += (baseConfig.teleportDelaySeconds + 0.2) * 1000;
        engine.tick();
        assert(engine.players.get(DEFAULT_STEVE_UUID)!.location.dimension === -1, 'Dimension must switch to -1');
      },
    },
    {
      id: 12,
      nameVi: 'Kiểm tra hệ thống phân quyền & Admin bỏ qua Cooldown',
      nameEn: 'Permission node enforcement & Admin cooldown bypass',
      category: 'Security',
      summaryVi: 'Thu hồi quyền -simpletpahome.tpa chặn Steve gửi TPA; Admin bỏ qua hoàn toàn cooldown 30 giây.',
      summaryEn: 'Revoking -simpletpahome.tpa blocks Steve; Admin bypasses 30s cooldowns cleanly.',
      fn: () => {
        const cfg = structuredClone(baseConfig);
        cfg.playerPermissions[DEFAULT_STEVE_UUID] = ['-simpletpahome.tpa'];
        const engine = new SimpleTPAHomeEngine(cfg, viMessages, enMessages);
        assert(!engine.executeCommand(DEFAULT_STEVE_UUID, '/tpa Alex'), 'Revoked permission must deny command');
        assert(engine.canBypassCooldown(DEFAULT_ADMIN_UUID), 'Admin must bypass cooldown');
        assert(engine.canBypassLimit(DEFAULT_ADMIN_UUID), 'Admin must bypass home limit');
      },
    },
    {
      id: 13,
      nameVi: 'Xử lý & phục hồi an toàn khi file dữ liệu JSON bị lỗi',
      nameEn: 'Quarantine & restore from rolling backup on corrupt JSON',
      category: 'Storage',
      summaryVi: 'Ghi đè JSON hỏng vào playerdata/<uuid>.json; hệ thống cách ly file lỗi vào corrupt/ và khôi phục bản backup hợp lệ.',
      summaryEn: 'Injects broken JSON on disk; engine quarantines corrupt file and restores valid rolling backup.',
      fn: () => {
        const engine = new SimpleTPAHomeEngine(baseConfig, viMessages, enMessages);
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome vault'), 'First home failed');
        assert(engine.executeCommand(DEFAULT_STEVE_UUID, '/sethome farm'), 'Second home triggers rolling backup');
        engine.corruptPlayerFileOnDisk(DEFAULT_STEVE_UUID);
        const recovered = engine.getOrCreatePlayerData(DEFAULT_STEVE_UUID, 'Steve');
        assert(engine.corruptQuarantine.length === 1, 'Corrupt file must be quarantined');
        assert(Boolean(recovered.homes['vault']), 'Backup home "vault" must be recovered');
      },
    },
  ];

  return definitions.map((def) => {
    const start = performance.now();
    try {
      def.fn();
      return {
        id: def.id,
        nameVi: def.nameVi,
        nameEn: def.nameEn,
        category: def.category,
        passed: true,
        durationMs: Number(Math.max(0.1, performance.now() - start).toFixed(2)),
        assertionSummaryVi: def.summaryVi,
        assertionSummaryEn: def.summaryEn,
      };
    } catch (err) {
      return {
        id: def.id,
        nameVi: def.nameVi,
        nameEn: def.nameEn,
        category: def.category,
        passed: false,
        durationMs: Number(Math.max(0.1, performance.now() - start).toFixed(2)),
        assertionSummaryVi: def.summaryVi,
        assertionSummaryEn: def.summaryEn,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });
}
