import { Check, Copy, Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ModSourceFile } from '../modProject/types';

interface SourceExplorerSectionProps {
  uiLang: 'vi' | 'en';
  files: ModSourceFile[];
}

const CATEGORY_GROUPS: Array<{ id: string; labelVi: string; labelEn: string }> = [
  { id: 'all', labelVi: 'Tất cả', labelEn: 'All Files' },
  { id: 'core', labelVi: 'Java Core', labelEn: 'Java Core' },
  { id: 'mixin', labelVi: '1.6.4 Compat & Mixin', labelEn: '1.6.4 Compat & Mixin' },
  { id: 'config', labelVi: 'Config & Lang', labelEn: 'Config & Lang' },
  { id: 'build', labelVi: 'Gradle, CI & Test', labelEn: 'Gradle, CI & Tests' },
];

export function SourceExplorerSection({ uiLang, files }: SourceExplorerSectionProps) {
  const vi = uiLang === 'vi';
  const [selectedPath, setSelectedPath] = useState<string>(
    'src/main/java/com/simpletpahome/SimpleTPAHome.java'
  );
  const [group, setGroup] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      const matchesGroup =
        group === 'all' ||
        (group === 'core' &&
          ['entrypoint', 'commands', 'managers', 'storage', 'permissions'].includes(f.category)) ||
        (group === 'mixin' && ['compat', 'mixin'].includes(f.category)) ||
        (group === 'config' && ['config', 'language', 'resources'].includes(f.category)) ||
        (group === 'build' && ['build', 'ci', 'tests', 'docs'].includes(f.category));
      if (!matchesGroup) return false;
      if (!q) return true;
      return (
        f.path.toLowerCase().includes(q) ||
        f.descriptionVi.toLowerCase().includes(q) ||
        f.descriptionEn.toLowerCase().includes(q)
      );
    });
  }, [files, group, query]);

  const activeFile = useMemo(() => {
    return files.find((f) => f.path === selectedPath) ?? filteredFiles[0] ?? files[0];
  }, [files, filteredFiles, selectedPath]);

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() ?? 'file.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {CATEGORY_GROUPS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setGroup(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                group === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {vi ? item.labelVi : item.labelEn}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={vi ? 'Tìm file theo tên hoặc mô tả...' : 'Filter files by path or role...'}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </div>
      </div>

      {/* Split Explorer + Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* File Tree List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[680px]">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-800">
              {vi ? 'Cây thư mục dự án' : 'Repository Tree'}
            </span>
            <span className="font-mono tabular-nums">{filteredFiles.length} files</span>
          </div>

          <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
            {filteredFiles.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {vi ? 'Không có file nào khớp bộ lọc.' : 'No files match your filter.'}
              </div>
            ) : (
              filteredFiles.map((file) => {
                const active = file.path === activeFile.path;
                const fileName = file.path.split('/').pop() ?? file.path;
                const dirPath = file.path.includes('/')
                  ? file.path.slice(0, file.path.lastIndexOf('/'))
                  : 'root';
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-emerald-50/70 text-emerald-950' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold truncate">{fileName}</span>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0 uppercase">
                        {file.language}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {dirPath}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[680px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-mono font-semibold text-slate-900 truncate">
                {activeFile.path}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {vi ? activeFile.descriptionVi : activeFile.descriptionEn}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono text-slate-400 tabular-nums mr-1">
                {lines.length} {vi ? 'dòng' : 'lines'}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? (vi ? 'Đã chép' : 'Copied') : (vi ? 'Sao chép' : 'Copy')}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {vi ? 'Tải file' : 'Download'}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-slate-950 text-slate-100 p-4 font-mono text-xs leading-relaxed">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index} className="hover:bg-slate-900/70">
                    <td className="select-none text-right pr-4 text-slate-600 tabular-nums align-top w-10">
                      {index + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
