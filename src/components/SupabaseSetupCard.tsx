import { useState } from 'react';
import { Check, Copy, Database, Download, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SUPABASE_SCHEMA_SQL } from '../data/supabaseSchemaSql';
import { SUPABASE_PROJECT_URL } from '../lib/supabase';

export function SupabaseSetupCard({
  compact = false,
  onVerified,
  onToast,
}: {
  compact?: boolean;
  onVerified?: () => Promise<void> | void;
  onToast?: (msg: string) => void;
}) {
  const { user, supabaseStatus, refreshSupabaseStatus } = useAuth();
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopied(true);
      onToast?.('Copied supabase/schema.sql to clipboard.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onToast?.('Could not copy automatically. Use Download schema.sql instead.');
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([SUPABASE_SCHEMA_SQL], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'supabase_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleVerify = async () => {
    setChecking(true);
    try {
      const next = await refreshSupabaseStatus();
      if (next.schemaReady) {
        onToast?.('Supabase tables verified! Your ledger is now syncing with PostgreSQL.');
        await onVerified?.();
      } else {
        onToast?.(next.statusMessage);
      }
    } finally {
      setChecking(false);
    }
  };

  const isSupabaseUser = user?.authProvider === 'supabase';
  const showSqlActions = !supabaseStatus.schemaReady || !compact;

  return (
    <div
      className={`rounded-xl border p-5 ${
        supabaseStatus.schemaReady
          ? 'border-emerald-200 bg-emerald-50/40'
          : 'border-amber-200 bg-amber-50/50'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 rounded-lg p-2 ${
              supabaseStatus.schemaReady
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            <Database className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Supabase Connection &amp; PostgreSQL Storage
              </h2>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  supabaseStatus.schemaReady
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {supabaseStatus.schemaReady ? 'TABLES READY' : 'SCHEMA SETUP REQUIRED'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">{supabaseStatus.statusMessage}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Project: <span className="font-mono">{SUPABASE_PROJECT_URL || 'Not configured'}</span>
              {' · '}
              Active session mode:{' '}
              <strong className="text-slate-700">
                {isSupabaseUser ? 'Supabase Auth + Cloud Postgres' : 'Local Sample Portfolio Mode'}
              </strong>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleVerify}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking...' : 'Verify Supabase Tables'}
        </button>
      </div>

      {showSqlActions && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
          <div className="text-xs text-slate-700">
            {supabaseStatus.schemaReady
              ? 'Need to re-apply or inspect the schema & RLS policies?'
              : 'Open your Supabase Dashboard -> SQL Editor -> New query, paste this SQL, click Run, then click Verify Supabase Tables.'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied SQL' : 'Copy SQL Schema'}
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download schema.sql
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
