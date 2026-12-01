import { Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_EN_MESSAGES,
  DEFAULT_MOD_CONFIG,
  DEFAULT_VI_MESSAGES,
} from '../modProject/defaults';
import type { LanguageMessages, ModCommandToggles, ModConfig } from '../modProject/types';

interface ConfigLangSectionProps {
  uiLang: 'vi' | 'en';
  config: ModConfig;
  viMessages: LanguageMessages;
  enMessages: LanguageMessages;
  onChangeConfig: (next: ModConfig) => void;
  onChangeViMessages: (next: LanguageMessages) => void;
  onChangeEnMessages: (next: LanguageMessages) => void;
}

const COMMAND_KEYS: Array<keyof ModCommandToggles> = [
  'tpa',
  'tpahere',
  'tpaccept',
  'tpdeny',
  'tpcancel',
  'tpatoggle',
  'sethome',
  'home',
  'delhome',
  'homes',
  'renamehome',
];

export function ConfigLangSection({
  uiLang,
  config,
  viMessages,
  enMessages,
  onChangeConfig,
  onChangeViMessages,
  onChangeEnMessages,
}: ConfigLangSectionProps) {
  const vi = uiLang === 'vi';
  const [subTab, setSubTab] = useState<'config' | 'lang'>('config');
  const [newAdminUuid, setNewAdminUuid] = useState('');
  const [uuidError, setUuidError] = useState('');
  const [langSearch, setLangSearch] = useState('');

  const updateNumber = (field: keyof ModConfig, value: string, min = 0) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    onChangeConfig({ ...config, [field]: Math.max(min, parsed) });
  };

  const toggleCommand = (key: keyof ModCommandToggles) => {
    onChangeConfig({
      ...config,
      commands: {
        ...config.commands,
        [key]: !config.commands[key],
      },
    });
  };

  const handleAddAdminUuid = () => {
    const trimmed = newAdminUuid.trim();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(trimmed)) {
      setUuidError(
        vi
          ? 'UUID phải theo chuẩn RFC 4122 (ví dụ: 069a79f4-44e9-4726-a5be-fca90e38aaf5).'
          : 'UUID must match RFC 4122 format (e.g. 069a79f4-44e9-4726-a5be-fca90e38aaf5).'
      );
      return;
    }
    if (config.adminUuids.includes(trimmed)) {
      setUuidError(vi ? 'UUID này đã có trong danh sách Admin.' : 'UUID already exists in admin list.');
      return;
    }
    setUuidError('');
    setNewAdminUuid('');
    onChangeConfig({
      ...config,
      adminUuids: [...config.adminUuids, trimmed],
    });
  };

  const handleRemoveAdminUuid = (uuid: string) => {
    onChangeConfig({
      ...config,
      adminUuids: config.adminUuids.filter((item) => item !== uuid),
    });
  };

  const messageKeys = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    return Object.keys(DEFAULT_VI_MESSAGES).filter((k) => {
      if (!q) return true;
      return (
        k.toLowerCase().includes(q) ||
        (viMessages[k] ?? '').toLowerCase().includes(q) ||
        (enMessages[k] ?? '').toLowerCase().includes(q)
      );
    });
  }, [langSearch, viMessages, enMessages]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('config')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'config'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            config/simpletpahome.json
          </button>
          <button
            type="button"
            onClick={() => setSubTab('lang')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'lang'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {vi ? 'Ngôn ngữ (vi_vn / en_us)' : 'Localization (vi_vn / en_us)'}
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>
            {vi
              ? 'Thay đổi áp dụng ngay vào Trình giả lập và gói ZIP xuất ra.'
              : 'Edits apply live to the Simulator and the exported mod ZIP.'}
          </span>
          <button
            type="button"
            onClick={() => {
              if (subTab === 'config') {
                onChangeConfig(structuredClone(DEFAULT_MOD_CONFIG));
              } else {
                onChangeViMessages({ ...DEFAULT_VI_MESSAGES });
                onChangeEnMessages({ ...DEFAULT_EN_MESSAGES });
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {vi ? 'Khôi phục mặc định' : 'Reset Defaults'}
          </button>
        </div>
      </div>

      {subTab === 'config' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Interactive Form Controls */}
          <div className="xl:col-span-7 space-y-6">
            {/* Numeric & Timing Rules */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <h2 className="text-base font-semibold text-slate-900">
                {vi ? 'Giới hạn, Cooldown & Thời gian chờ' : 'Limits, Cooldowns & Timers'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {vi ? 'Giới hạn Home mặc định' : 'Default Home Limit'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={config.defaultHomeLimit}
                    onChange={(e) => updateNumber('defaultHomeLimit', e.target.value, 1)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {vi ? 'Ngôn ngữ mặc định của Server' : 'Default Server Language'}
                  </span>
                  <select
                    value={config.defaultLanguage}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        defaultLanguage: e.target.value as 'vi_vn' | 'en_us',
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  >
                    <option value="vi_vn">vi_vn (Tiếng Việt)</option>
                    <option value="en_us">en_us (English)</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {vi ? 'Hết hạn yêu cầu TPA (giây)' : 'TPA Expiration (seconds)'}
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={config.tpaExpirationSeconds}
                    onChange={(e) => updateNumber('tpaExpirationSeconds', e.target.value, 5)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {vi ? 'Thời gian đếm ngược dịch chuyển (giây)' : 'Teleport Warmup Delay (seconds)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={config.teleportDelaySeconds}
                    onChange={(e) => updateNumber('teleportDelaySeconds', e.target.value, 0)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {vi ? 'Cooldown TPA (giây)' : 'TPA Cooldown (seconds)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={config.tpaCooldownSeconds}
                    onChange={(e) => updateNumber('tpaCooldownSeconds', e.target.value, 0)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {vi ? 'Cooldown Home (giây)' : 'Home Cooldown (seconds)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={config.homeCooldownSeconds}
                    onChange={(e) => updateNumber('homeCooldownSeconds', e.target.value, 0)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                  />
                </label>
              </div>

              {/* Safety Toggles */}
              <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.cancelTeleportOnMove}
                    onChange={(e) =>
                      onChangeConfig({ ...config, cancelTeleportOnMove: e.target.checked })
                    }
                    className="mt-1 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      {vi ? 'Hủy dịch chuyển khi di chuyển' : 'Cancel Teleport on Move'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {vi
                        ? 'Hủy nếu dịch quá 0.25 block trong lúc đếm ngược.'
                        : 'Cancels warmup if player moves over 0.25 blocks.'}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.safeLocationCheck}
                    onChange={(e) =>
                      onChangeConfig({ ...config, safeLocationCheck: e.target.checked })
                    }
                    className="mt-1 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      {vi ? 'Kiểm tra vị trí an toàn' : 'Safe Location Check'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {vi
                        ? 'Chặn dịch chuyển vào dung nham, lửa, khoảng không hoặc chôn lấp.'
                        : 'Blocks teleporting into lava, fire, void, or solid suffocation blocks.'}
                    </div>
                  </div>
                </label>
              </div>
            </section>

            {/* Individual Command Toggles */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                {vi ? 'Bật / tắt từng lệnh độc lập' : 'Per-Command Enable / Disable'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {COMMAND_KEYS.map((cmdKey) => {
                  const enabled = config.commands[cmdKey];
                  return (
                    <button
                      key={cmdKey}
                      type="button"
                      onClick={() => toggleCommand(cmdKey)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                        enabled
                          ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      <span>/{cmdKey}</span>
                      <span className="font-sans text-[11px] font-semibold">
                        {enabled ? (vi ? 'Bật' : 'On') : (vi ? 'Tắt' : 'Off')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Admin UUID List */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {vi ? 'Danh sách Admin UUID' : 'Admin UUID List'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {vi
                    ? 'Người chơi thuộc danh sách này có toàn quyền simpletpahome.admin, bỏ qua giới hạn Home và Cooldown.'
                    : 'Players listed here receive simpletpahome.admin, unlimited homes, and cooldown bypass.'}
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAdminUuid}
                  onChange={(e) => setNewAdminUuid(e.target.value)}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={handleAddAdminUuid}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {vi ? 'Thêm UUID' : 'Add UUID'}
                </button>
              </div>
              {uuidError && <p className="text-xs text-red-600">{uuidError}</p>}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {config.adminUuids.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-500">
                    {vi ? 'Chưa có Admin UUID nào được cấu hình.' : 'No admin UUIDs configured.'}
                  </div>
                ) : (
                  config.adminUuids.map((uuid) => (
                    <div key={uuid} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <code className="text-xs text-slate-800 truncate">{uuid}</code>
                      <button
                        type="button"
                        onClick={() => handleRemoveAdminUuid(uuid)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Remove UUID"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Live JSON Output Preview */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden sticky top-6">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-slate-900">
                config/simpletpahome.json
              </span>
              <span className="text-xs text-slate-500">{vi ? 'Bản xem trước trực tiếp' : 'Live Output'}</span>
            </div>
            <pre className="p-5 bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed overflow-auto max-h-[620px]">
              {JSON.stringify(config, null, 2)}
            </pre>
          </div>
        </div>
      ) : (
        /* Language Bundle Editor */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {vi
                  ? 'Chỉnh sửa chuỗi thông báo Tiếng Việt & Tiếng Anh'
                  : 'Vietnamese & English Message Bundle Editor'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {vi
                  ? 'Hỗ trợ mã màu Minecraft 1.6.4 (§a, §e, §c, §7) và biến giữ chỗ {player}, {home}, {seconds}, {limit}.'
                  : 'Supports Minecraft 1.6.4 formatting codes (§a, §e, §c, §7) and placeholders {player}, {home}, {seconds}, {limit}.'}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={langSearch}
                onChange={(e) => setLangSearch(e.target.value)}
                placeholder={vi ? 'Tìm khóa thông báo...' : 'Search message keys...'}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                <tr className="text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4 w-52">Key</th>
                  <th className="py-2.5 px-4">vi_vn.json (Tiếng Việt)</th>
                  <th className="py-2.5 px-4">en_us.json (English)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {messageKeys.map((key) => (
                  <tr key={key} className="align-top hover:bg-slate-50/50">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {key}
                    </td>
                    <td className="py-2 px-4">
                      <input
                        type="text"
                        value={viMessages[key] ?? ''}
                        onChange={(e) =>
                          onChangeViMessages({ ...viMessages, [key]: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                      />
                    </td>
                    <td className="py-2 px-4">
                      <input
                        type="text"
                        value={enMessages[key] ?? ''}
                        onChange={(e) =>
                          onChangeEnMessages({ ...enMessages, [key]: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
