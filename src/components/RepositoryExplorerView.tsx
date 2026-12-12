import { useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen } from 'lucide-react';
import { ProjectFileItem } from '../types/finance';
import { downloadRepositoryZip, downloadTextFile } from '../utils/formatters';

export function RepositoryExplorerView({
  files,
}: {
  files: ProjectFileItem[];
}) {
  const [selectedPath, setSelectedPath] = useState<string>('README.md');
  const [copied, setCopied] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const folders = Array.from(new Set(files.map((f) => f.folder)));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some contexts; download remains available
    }
  };

  const handleDownloadZip = async () => {
    setExportingZip(true);
    try {
      await downloadRepositoryZip(files);
    } finally {
      setExportingZip(false);
    }
  };

  const previewText =
    selectedFile.language === 'csv'
      ? selectedFile.content.split('\n').slice(0, 60).join('\n') +
        `\n\n# ... (${selectedFile.content.split('\n').length - 1} total rows — click Download File for complete CSV)`
      : selectedFile.content;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            GitHub Repository &amp; Portfolio Deliverables
          </h1>
          <p className="text-sm text-slate-600">
            Browse, copy, or export all {files.length} generated files across Python, Oracle SQL, PL/SQL, Power BI DAX, datasets, and documentation.
          </p>
        </div>

        <button
          onClick={handleDownloadZip}
          disabled={exportingZip}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          {exportingZip ? 'Building ZIP...' : 'Download Full Repository (.zip)'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* File Tree */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-4 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 text-xs font-semibold text-slate-900">
            <FolderOpen className="h-4 w-4 text-teal-700" />
            Personal-Expense-Tracker/
          </div>

          <div className="space-y-4 max-h-[580px] overflow-y-auto pr-1">
            {folders.map((folder) => (
              <div key={folder} className="space-y-1">
                {folder !== 'root' && (
                  <div className="px-2 text-[11px] font-semibold text-slate-500">
                    {folder}/
                  </div>
                )}
                {files
                  .filter((f) => f.folder === folder)
                  .map((f) => {
                    const active = f.path === selectedFile.path;
                    return (
                      <button
                        key={f.path}
                        onClick={() => setSelectedPath(f.path)}
                        className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white font-medium'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span className="truncate font-mono text-[11.5px]">{f.name}</span>
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
        </div>

        {/* File Viewer */}
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden lg:col-span-8 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                {selectedFile.path}
              </div>
              <div className="text-xs text-slate-500 truncate">{selectedFile.description}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                onClick={() => downloadTextFile(selectedFile.name, selectedFile.content)}
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download File
              </button>
            </div>
          </div>

          {selectedFile.language === 'svg' ? (
            <div className="p-4 bg-white overflow-auto max-h-[600px]">
              <div
                className="min-w-[740px]"
                dangerouslySetInnerHTML={{ __html: selectedFile.content }}
              />
            </div>
          ) : (
            <pre className="flex-1 max-h-[600px] overflow-auto bg-slate-900 p-5 font-mono text-xs leading-relaxed text-slate-100 whitespace-pre-wrap">
              {previewText}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
