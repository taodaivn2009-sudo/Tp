import {
  BookOpen,
  CheckCircle2,
  Download,
  FileCode2,
  FlaskConical,
  LayoutDashboard,
  Menu,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfigLangSection } from './components/ConfigLangSection';
import { OverviewSection } from './components/OverviewSection';
import { SimulatorSection } from './components/SimulatorSection';
import { SourceExplorerSection } from './components/SourceExplorerSection';
import { DocsSection, TestsSection } from './components/TestsAndDocsSection';
import {
  DEFAULT_EN_MESSAGES,
  DEFAULT_MOD_CONFIG,
  DEFAULT_VI_MESSAGES,
} from './modProject/defaults';
import { buildAllProjectFiles, downloadModProjectZip } from './modProject/index';
import type { LanguageMessages, ModConfig } from './modProject/types';

type NavTab = 'overview' | 'simulator' | 'source' | 'config' | 'tests' | 'docs';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [uiLang, setUiLang] = useState<'vi' | 'en'>('vi');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'exporting' | 'done'>('idle');

  const [config, setConfig] = useState<ModConfig>(() => structuredClone(DEFAULT_MOD_CONFIG));
  const [viMessages, setViMessages] = useState<LanguageMessages>(() => ({ ...DEFAULT_VI_MESSAGES }));
  const [enMessages, setEnMessages] = useState<LanguageMessages>(() => ({ ...DEFAULT_EN_MESSAGES }));

  const files = useMemo(
    () => buildAllProjectFiles(config, viMessages, enMessages),
    [config, viMessages, enMessages]
  );

  const vi = uiLang === 'vi';

  const navItems: Array<{
    id: NavTab;
    labelVi: string;
    labelEn: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'overview', labelVi: 'Tổng quan & Kiến trúc', labelEn: 'Overview & Build', icon: LayoutDashboard },
    { id: 'simulator', labelVi: 'Giả lập Server 1.6.4', labelEn: '1.6.4 Server Console', icon: Terminal },
    { id: 'source', labelVi: 'Mã nguồn Java 17', labelEn: 'Java 17 Source', icon: FileCode2 },
    { id: 'config', labelVi: 'Cấu hình & Ngôn ngữ', labelEn: 'Config & Language', icon: SlidersHorizontal },
    { id: 'tests', labelVi: 'Kiểm thử tự động (13)', labelEn: 'Automated Tests (13)', icon: FlaskConical },
    { id: 'docs', labelVi: 'Tài liệu & CI/CD', labelEn: 'Docs & GitHub CI', icon: BookOpen },
  ];

  const activeNavItem = navItems.find((item) => item.id === activeTab) ?? navItems[0];

  const handleDownloadZip = async () => {
    if (exportStatus === 'exporting') return;
    setExportStatus('exporting');
    try {
      await downloadModProjectZip(config, viMessages, enMessages);
      setExportStatus('done');
      window.setTimeout(() => setExportStatus('idle'), 2200);
    } catch {
      setExportStatus('idle');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            SimpleTPAHome
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-50 text-emerald-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span className="truncate">{vi ? item.labelVi : item.labelEn}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Environment Specification Block (zero pills, zero decorative dots) */}
        <div className="p-5 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
          <div className="font-semibold text-slate-800">Fabric Server 1.6.4</div>
          <div className="font-mono text-[11px] leading-relaxed">
            Java 17 · Ornithe Ploceus
            <br />
            SimpleTPAHome-1.0.0.jar
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-900">SimpleTPAHome</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                      active
                        ? 'bg-emerald-50 text-emerald-900 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{vi ? item.labelVi : item.labelEn}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left — Language Toggle & 1 Primary Action Right */}
        <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">SimpleTPAHome</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {vi ? activeNavItem.labelVi : activeNavItem.labelEn}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setUiLang('vi')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  uiLang === 'vi' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setUiLang('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  uiLang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {exportStatus === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {exportStatus === 'done'
                ? vi ? 'Đã tải gói .zip' : 'ZIP Exported'
                : vi ? 'Tải gói Mod (.zip)' : 'Download Mod (.zip)'}
            </button>
          </div>
        </header>

        {/* Active Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1320px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewSection
              uiLang={uiLang}
              files={files}
              config={config}
              onNavigate={setActiveTab}
              onDownloadZip={handleDownloadZip}
            />
          )}
          {activeTab === 'simulator' && (
            <SimulatorSection
              uiLang={uiLang}
              config={config}
              viMessages={viMessages}
              enMessages={enMessages}
            />
          )}
          {activeTab === 'source' && <SourceExplorerSection uiLang={uiLang} files={files} />}
          {activeTab === 'config' && (
            <ConfigLangSection
              uiLang={uiLang}
              config={config}
              viMessages={viMessages}
              enMessages={enMessages}
              onChangeConfig={setConfig}
              onChangeViMessages={setViMessages}
              onChangeEnMessages={setEnMessages}
            />
          )}
          {activeTab === 'tests' && (
            <TestsSection
              uiLang={uiLang}
              config={config}
              viMessages={viMessages}
              enMessages={enMessages}
            />
          )}
          {activeTab === 'docs' && <DocsSection uiLang={uiLang} />}
        </main>
      </div>
    </div>
  );
}
