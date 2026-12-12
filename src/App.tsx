/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  Search,
  Settings,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { api } from './services/api';
import type {
  BudgetAlertRecord,
  BudgetEvaluationRow,
  RecurringTransaction,
  SavingsGoal,
  TransactionRecord,
} from './types/finance';
import { AuthPage } from './pages/AuthPage';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { AnalyticsHubPage } from './pages/AnalyticsHubPage';
import { PredictionPage } from './pages/PredictionPage';
import { SavingsGoalsPage } from './pages/SavingsGoalsPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionModal } from './components/TransactionModal';
import { SupabaseSetupCard } from './components/SupabaseSetupCard';
import { SupabaseSchemaNotReadyError } from './services/supabaseData';

type SidebarPageId =
  | 'dashboard'
  | 'transactions'
  | 'budgets'
  | 'analytics'
  | 'prediction'
  | 'savings'
  | 'ai'
  | 'reports'
  | 'settings';

const SIDEBAR_ITEMS: Array<{
  id: SidebarPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: CreditCard },
  { id: 'budgets', label: 'Budgets', icon: Wallet },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'prediction', label: 'Expense Prediction', icon: TrendingUp },
  { id: 'savings', label: 'Savings Goals', icon: PiggyBank },
  { id: 'ai', label: 'AI Financial Assistant', icon: Bot },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function AuthenticatedWorkspace() {
  const { user, logout, supabaseStatus, refreshSupabaseStatus } = useAuth();
  const [activePage, setActivePage] = useState<SidebarPageId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<number>(12);
  const [selectedYear] = useState<number>(2026);

  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [evaluations, setEvaluations] = useState<BudgetEvaluationRow[]>([]);
  const [notifications, setNotifications] = useState<BudgetAlertRecord[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [globalSearch, setGlobalSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'manual' | 'receipt'>('manual');
  const [editingTxn, setEditingTxn] = useState<TransactionRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchAllUserData = useCallback(async () => {
    if (user?.authProvider === 'supabase' && !supabaseStatus.schemaReady) {
      const latest = await refreshSupabaseStatus();
      if (!latest.schemaReady) {
        setLoadingData(false);
        return;
      }
    }
    try {
      const [txnRes, budgetRes, notifRes, savingsRes, recRes] = await Promise.all([
        api.getTransactions(),
        api.getBudgets(selectedMonth, selectedYear),
        api.getNotifications(),
        api.getSavingsGoals(),
        api.getRecurring(),
      ]);
      setTransactions(txnRes.transactions);
      setEvaluations(budgetRes.evaluations);
      setNotifications(notifRes.notifications);
      setSavingsGoals(savingsRes.goals);
      setRecurring(recRes.recurring);
      setRefreshTick((v) => v + 1);
    } catch (err) {
      if (err instanceof SupabaseSchemaNotReadyError) {
        await refreshSupabaseStatus();
      } else {
        showToast(err instanceof Error ? err.message : 'Failed to load financial records.');
      }
    } finally {
      setLoadingData(false);
    }
  }, [
    selectedMonth,
    selectedYear,
    showToast,
    user?.authProvider,
    supabaseStatus.schemaReady,
    refreshSupabaseStatus,
  ]);

  useEffect(() => {
    fetchAllUserData();
  }, [fetchAllUserData]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActivePage('transactions');
  };

  const renderSidebar = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-200">
      <div>
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white truncate">
                FinLedger
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Smart Finance &amp; AI
              </div>
            </div>
          )}
          {!isMobile && (
            <button
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
          {isMobile && (
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close sidebar"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="p-2.5 space-y-1">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActivePage(item.id);
                  setMobileMenuOpen(false);
                }}
                title={sidebarCollapsed && !isMobile ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(!sidebarCollapsed || isMobile) && (
                  <span className="truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800 p-2.5">
        <button
          onClick={logout}
          title={sidebarCollapsed && !isMobile ? 'Logout' : undefined}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-red-950/60 hover:text-red-300 transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block lg:shrink-0 lg:sticky lg:top-0 lg:h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-[70px]' : 'lg:w-60'
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full">
            {renderSidebar(true)}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={handleGlobalSearchSubmit} className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search transactions, merchants..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              aria-label="Current month selector"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m} {selectedYear}
                </option>
              ))}
            </select>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Budget notifications"
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg z-40">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">
                      Smart Budget Alerts ({notifications.length})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={async () => {
                          await api.markAllNotificationsRead();
                          await fetchAllUserData();
                        }}
                        className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        No budget alerts triggered.
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <div
                          key={n.alertId}
                          className={`rounded-lg p-2.5 text-xs ${
                            n.isRead ? 'bg-slate-50 text-slate-600' : 'bg-red-50/60 text-slate-900'
                          }`}
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span>{n.category}</span>
                            <span
                              className={`font-mono text-[10px] ${
                                n.alertStatus === 'EXCEEDED' || n.alertStatus === 'LIMIT REACHED'
                                  ? 'text-red-600'
                                  : 'text-amber-600'
                              }`}
                            >
                              {n.alertStatus}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px]">{n.alertMessage}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Add Transaction */}
            <button
              onClick={() => {
                setEditingTxn(null);
                setModalMode('manual');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Quick Add</span>
            </button>

            {/* User Profile Avatar */}
            <button
              onClick={() => setActivePage('settings')}
              title={user?.fullName || 'Profile'}
              className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100 cursor-pointer"
            >
              {!avatarFailed ? (
                <img
                  src="/src/assets/images/avatar_finance_analyst_1797047051353.jpg"
                  alt={user?.fullName || 'User profile'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-8 w-8 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                  {(user?.fullName || 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
            </button>
          </div>
        </header>

        {/* Toast Banner */}
        {toast && (
          <div className="mx-4 mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900 sm:mx-6">
            {toast}
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {user?.authProvider === 'supabase' && !supabaseStatus.schemaReady && (
            <SupabaseSetupCard
              compact
              onVerified={fetchAllUserData}
              onToast={showToast}
            />
          )}
          {loadingData ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-xs text-slate-500">
              Loading your encrypted account workspace...
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && (
                <DashboardOverviewPage
                  transactions={transactions}
                  evaluations={evaluations}
                  savingsGoals={savingsGoals}
                  selectedMonth={selectedMonth}
                  onQuickAdd={() => {
                    setEditingTxn(null);
                    setModalMode('manual');
                    setModalOpen(true);
                  }}
                  onNavigate={(p) => setActivePage(p as SidebarPageId)}
                  onSeedSample={async () => {
                    const res = await api.seedSampleTransactions();
                    await fetchAllUserData();
                    showToast(`Loaded ${res.importedCount} realistic 2026 transactions.`);
                  }}
                />
              )}

              {activePage === 'transactions' && (
                <TransactionsPage
                  transactions={transactions}
                  initialSearch={globalSearch}
                  onAddNew={() => {
                    setEditingTxn(null);
                    setModalMode('manual');
                    setModalOpen(true);
                  }}
                  onScanReceipt={() => {
                    setEditingTxn(null);
                    setModalMode('receipt');
                    setModalOpen(true);
                  }}
                  onEdit={(txn) => {
                    setEditingTxn(txn);
                    setModalMode('manual');
                    setModalOpen(true);
                  }}
                  onRefresh={fetchAllUserData}
                  onToast={showToast}
                />
              )}

              {activePage === 'budgets' && (
                <BudgetsPage
                  month={selectedMonth}
                  year={selectedYear}
                  evaluations={evaluations}
                  notifications={notifications}
                  onRefreshBudgets={fetchAllUserData}
                  onToast={showToast}
                />
              )}

              {activePage === 'analytics' && (
                <AnalyticsHubPage
                  transactions={transactions}
                  selectedMonth={selectedMonth}
                  evaluations={evaluations}
                  alerts={notifications}
                  onToast={showToast}
                />
              )}

              {activePage === 'prediction' && (
                <PredictionPage refreshTrigger={refreshTick} />
              )}

              {activePage === 'savings' && (
                <SavingsGoalsPage
                  goals={savingsGoals}
                  onRefresh={fetchAllUserData}
                  onToast={showToast}
                />
              )}

              {activePage === 'ai' && <AiAssistantPage />}

              {activePage === 'reports' && (
                <ReportsPage defaultMonth={selectedMonth} />
              )}

              {activePage === 'settings' && (
                <SettingsPage
                  recurring={recurring}
                  onRefresh={fetchAllUserData}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Add / Edit / Receipt OCR Modal */}
      {modalOpen && (
        <TransactionModal
          editingTxn={editingTxn}
          initialMode={modalMode}
          onClose={() => setModalOpen(false)}
          onSaved={async (msg) => {
            await fetchAllUserData();
            showToast(msg);
          }}
        />
      )}
    </div>
  );
}

function RootShell() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <AuthenticatedWorkspace /> : <AuthPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <RootShell />
    </AuthProvider>
  );
}
