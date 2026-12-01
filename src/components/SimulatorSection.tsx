import {
  AlertTriangle,
  Footprints,
  Power,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_STEVE_UUID } from '../modProject/defaults';
import type { LanguageMessages, ModConfig } from '../modProject/types';
import {
  formatDimensionLabel,
  SimpleTPAHomeEngine,
  stripMinecraftCodes,
} from '../simulator/serverEngine';

interface SimulatorSectionProps {
  uiLang: 'vi' | 'en';
  config: ModConfig;
  viMessages: LanguageMessages;
  enMessages: LanguageMessages;
}

export function SimulatorSection({
  uiLang,
  config,
  viMessages,
  enMessages,
}: SimulatorSectionProps) {
  const vi = uiLang === 'vi';
  const engineRef = useRef<SimpleTPAHomeEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new SimpleTPAHomeEngine(config, viMessages, enMessages);
  }
  const engine = engineRef.current;

  const [activePlayerUuid, setActivePlayerUuid] = useState<string>(DEFAULT_STEVE_UUID);
  const [commandInput, setCommandInput] = useState<string>('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [, setTickVersion] = useState<number>(0);
  const consoleEndRef = useRef<HTMLDivElement | null>(null);

  // Sync config & language edits into live engine
  useEffect(() => {
    engine.updateConfigAndLang(config, viMessages, enMessages);
    setTickVersion((v) => v + 1);
  }, [engine, config, viMessages, enMessages]);

  // 250ms tick loop matching 5-tick cadence on Minecraft 1.6.4 server
  useEffect(() => {
    const id = window.setInterval(() => {
      engine.tick();
      setTickVersion((v) => v + 1);
    }, 250);
    return () => window.clearInterval(id);
  }, [engine]);

  // Scroll console to bottom when new logs arrive
  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [engine.logs.length]);

  const players = Array.from(engine.players.values());
  const activePlayer = engine.players.get(activePlayerUuid) ?? players[0];
  const activeProfile = engine.getOrCreatePlayerData(activePlayer.uuid, activePlayer.name);
  const activeHomes = Object.values(activeProfile.homes);
  const tpaCooldown = engine.getCooldownRemaining(activePlayer.uuid, 'tpa');
  const homeCooldown = engine.getCooldownRemaining(activePlayer.uuid, 'home');
  const pendingTp = engine.pendingTeleports.get(activePlayer.uuid);
  const outgoingReq = engine.outgoingTpa.get(activePlayer.uuid);
  const incomingReq = engine.incomingTpa.get(activePlayer.uuid);

  const runCmd = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    engine.executeCommand(activePlayer.uuid, cmd);
    setHistory((prev) => [cmd, ...prev.slice(0, 29)]);
    setHistoryIdx(-1);
    setCommandInput('');
    setTickVersion((v) => v + 1);
  };

  const quickCommands = [
    { label: '/tpa', cmd: '/tpa' },
    { label: '/tpa Alex', cmd: '/tpa Alex' },
    { label: '/tpahere Steve', cmd: '/tpahere Steve' },
    { label: '/tpaccept', cmd: '/tpaccept' },
    { label: '/tpdeny', cmd: '/tpdeny' },
    { label: '/tpcancel', cmd: '/tpcancel' },
    { label: '/tpatoggle', cmd: '/tpatoggle' },
    { label: '/sethome', cmd: '/sethome' },
    { label: '/sethome base', cmd: '/sethome base' },
    { label: '/home base', cmd: '/home base' },
    { label: '/homes', cmd: '/homes' },
    { label: '/renamehome base camp', cmd: '/renamehome base camp' },
    { label: '/delhome camp', cmd: '/delhome camp' },
  ];

  const now = Date.now();
  const pendingSecondsLeft = pendingTp ? Math.max(0, Math.ceil((pendingTp.executeAt - now) / 1000)) : 0;
  const incomingSecondsLeft = incomingReq ? Math.max(0, Math.ceil((incomingReq.expiresAt - now) / 1000)) : 0;
  const outgoingSecondsLeft = outgoingReq ? Math.max(0, Math.ceil((outgoingReq.expiresAt - now) / 1000)) : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Column: Players, World Actions, UUID Data Inspector */}
      <div className="xl:col-span-5 space-y-6">
        {/* Active Player Switcher */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {vi ? 'Người chơi trên Server 1.6.4' : 'Server 1.6.4 Players'}
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {players.filter((p) => p.online).length}/{players.length} online
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {players.map((p) => {
              const isSelected = p.uuid === activePlayer.uuid;
              const isAdmin = engine.isAdmin(p.uuid);
              const hasIncoming = engine.incomingTpa.has(p.uuid);
              const hasWarmup = engine.pendingTeleports.has(p.uuid);
              return (
                <div
                  key={p.uuid}
                  className={`px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActivePlayerUuid(p.uuid)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>{p.name}</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {isAdmin ? 'Admin' : 'Player'}
                      </span>
                      {hasIncoming && (
                        <span className="text-[11px] font-medium text-amber-700">
                          · {vi ? 'Có TPA chờ' : 'TPA Pending'}
                        </span>
                      )}
                      {hasWarmup && (
                        <span className="text-[11px] font-medium text-emerald-700">
                          · {vi ? 'Đang dịch chuyển' : 'Warming up'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums truncate mt-0.5">
                      {formatDimensionLabel(p.location.dimension)} · ({p.location.x.toFixed(1)},{' '}
                      {p.location.y.toFixed(1)}, {p.location.z.toFixed(1)})
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      engine.setPlayerOnline(p.uuid, !p.online);
                      setTickVersion((v) => v + 1);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      p.online
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-white'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {p.online ? 'Online' : 'Offline'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Active Player Physical Controls & Fault Injection */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {vi ? `Thao tác môi trường (${activePlayer.name})` : `Environment Controls (${activePlayer.name})`}
            </h2>
            <span className="text-[11px] font-mono text-slate-500">
              UUID: {activePlayer.uuid.slice(0, 8)}...
            </span>
          </div>

          {/* Dimension selector */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-600">
              {vi ? 'Chuyển Dimension hiện tại' : 'Current Dimension'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 0, label: 'Overworld (0)' },
                { id: -1, label: 'Nether (-1)' },
                { id: 1, label: 'The End (1)' },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    engine.setPlayerDimension(activePlayer.uuid, d.id);
                    setTickVersion((v) => v + 1);
                  }}
                  className={`px-2.5 py-2 text-xs font-mono rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    activePlayer.location.dimension === d.id
                      ? 'bg-emerald-600 text-white border-emerald-600 font-semibold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Real-world edge case triggers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                engine.movePlayer(activePlayer.uuid, 1.5, 0, 0.5);
                setTickVersion((v) => v + 1);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Footprints className="w-3.5 h-3.5" />
              {vi ? 'Di chuyển (+1.5 block)' : 'Move Player (+1.5m)'}
            </button>

            <button
              type="button"
              onClick={() => {
                engine.simulateServerRestart();
                setTickVersion((v) => v + 1);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {vi ? 'Giả lập Restart Server' : 'Simulate Server Restart'}
            </button>

            <button
              type="button"
              onClick={() => {
                const loc = activePlayer.location;
                const currentlyUnsafe = !engine.isSafeLocation(loc);
                engine.setLocationUnsafe(loc, !currentlyUnsafe);
                setTickVersion((v) => v + 1);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {engine.isSafeLocation(activePlayer.location)
                ? vi ? 'Đặt dung nham tại tọa độ' : 'Mark Current Spot Unsafe'
                : vi ? 'Khôi phục tọa độ an toàn' : 'Restore Safe Ground'}
            </button>

            <button
              type="button"
              onClick={() => {
                engine.corruptPlayerFileOnDisk(activePlayer.uuid);
                engine.getOrCreatePlayerData(activePlayer.uuid, activePlayer.name);
                setTickVersion((v) => v + 1);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              {vi ? 'Thử làm lỗi JSON & Phục hồi' : 'Test Corrupt JSON Recovery'}
            </button>
          </div>
        </section>

        {/* Live UUID Storage JSON Preview */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-slate-800 truncate">
              playerdata/{activePlayer.uuid.slice(0, 13)}....json
            </span>
            <span className="text-slate-500 font-mono tabular-nums shrink-0">
              {activeHomes.length} homes · {(engine.backupFiles.get(activePlayer.uuid) ?? []).length} backups
            </span>
          </div>
          <pre className="p-4 bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed overflow-auto max-h-60">
            {JSON.stringify(activeProfile, null, 2)}
          </pre>
        </section>
      </div>

      {/* Right Column: Live Console, Timers, Quick Commands */}
      <div className="xl:col-span-7 space-y-4">
        {/* Live State Strip for Active Player */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">{vi ? 'Nhận TPA' : 'TPA Accept'}</div>
            <div className="mt-0.5 font-semibold text-slate-900">
              {activeProfile.tpaEnabled ? (vi ? 'Đang bật' : 'Enabled') : (vi ? 'Đã tắt' : 'Disabled')}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{vi ? 'Cooldown TPA / Home' : 'TPA / Home Cooldown'}</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
              {engine.canBypassCooldown(activePlayer.uuid)
                ? 'Bypass (Admin)'
                : `${tpaCooldown}s / ${homeCooldown}s`}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{vi ? 'Yêu cầu TPA' : 'Pending TPA'}</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 truncate">
              {incomingReq
                ? `In (${incomingSecondsLeft}s)`
                : outgoingReq
                  ? `Out (${outgoingSecondsLeft}s)`
                  : vi ? 'Không có' : 'None'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{vi ? 'Đếm ngược dịch chuyển' : 'Teleport Warmup'}</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-emerald-700">
              {pendingTp ? `${pendingSecondsLeft}s (${pendingTp.label})` : vi ? 'Rảnh' : 'Idle'}
            </div>
          </div>
        </div>

        {/* Dedicated Server 1.6.4 Chat/Console Output */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-900">
                {vi ? 'Console Fabric Dedicated Server 1.6.4' : 'Fabric Dedicated Server 1.6.4 Console'}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-slate-500">
                {vi ? `Đang điều khiển: ${activePlayer.name}` : `Acting as: ${activePlayer.name}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                engine.logs = [];
                setTickVersion((v) => v + 1);
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {vi ? 'Xóa log' : 'Clear'}
            </button>
          </div>

          <div className="bg-slate-950 text-slate-100 p-4 font-mono text-xs h-[360px] overflow-y-auto space-y-1.5">
            {engine.logs.length === 0 ? (
              <div className="text-slate-400 py-8 text-center">
                {vi
                  ? 'Gõ lệnh bên dưới (ví dụ /tpa Alex hoặc /sethome base) hoặc bấm nút lệnh nhanh để thử nghiệm trực tiếp.'
                  : 'Type a command below (e.g. /tpa Alex or /sethome base) or click a quick command button.'}
              </div>
            ) : (
              engine.logs.map((entry) => {
                const colorClass =
                  entry.kind === 'command'
                    ? 'text-sky-300'
                    : entry.kind === 'success'
                      ? 'text-emerald-400'
                      : entry.kind === 'warning'
                        ? 'text-amber-300'
                        : entry.kind === 'error'
                          ? 'text-rose-400'
                          : 'text-slate-200';
                return (
                  <div key={entry.id} className="leading-relaxed break-words">
                    <span className="text-slate-500 tabular-nums mr-2">[{entry.timestamp}]</span>
                    <span className="text-slate-400 mr-2">[{entry.target}]</span>
                    <span className={colorClass}>{stripMinecraftCodes(entry.rawText)}</span>
                  </div>
                );
              })
            )}
            <div ref={consoleEndRef} />
          </div>

          {/* Command Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCmd(commandInput);
            }}
            className="p-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2"
          >
            <span className="text-xs font-mono font-semibold text-slate-600 pl-1 shrink-0">
              {activePlayer.name} &gt;
            </span>
            <input
              type="text"
              value={commandInput}
              disabled={!activePlayer.online}
              onChange={(e) => setCommandInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp' && history.length > 0) {
                  e.preventDefault();
                  const nextIdx = Math.min(history.length - 1, historyIdx + 1);
                  setHistoryIdx(nextIdx);
                  setCommandInput(history[nextIdx]);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  if (historyIdx <= 0) {
                    setHistoryIdx(-1);
                    setCommandInput('');
                  } else {
                    const nextIdx = historyIdx - 1;
                    setHistoryIdx(nextIdx);
                    setCommandInput(history[nextIdx]);
                  }
                }
              }}
              placeholder={
                activePlayer.online
                  ? vi
                    ? 'Nhập lệnh: /tpa Alex, /sethome base, /home base, /homes...'
                    : 'Enter command: /tpa Alex, /sethome base, /home base, /homes...'
                  : vi
                    ? 'Người chơi đang offline — hãy bật Online trước.'
                    : 'Player is offline — toggle Online first.'
              }
              className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-400"
            />
            <button
              type="submit"
              disabled={!activePlayer.online || !commandInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {vi ? 'Thực thi' : 'Run'}
            </button>
          </form>
        </section>

        {/* Quick Command Buttons */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-700">
            {vi ? 'Lệnh thử nhanh (thực thi dưới tên người chơi đang chọn)' : 'Quick Commands (executed as selected player)'}
          </div>
          <div className="flex flex-wrap gap-2">
            {quickCommands.map((qc) => (
              <button
                key={qc.cmd}
                type="button"
                disabled={!activePlayer.online}
                onClick={() => runCmd(qc.cmd)}
                className="px-2.5 py-1.5 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 rounded-md transition-colors disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                {qc.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
