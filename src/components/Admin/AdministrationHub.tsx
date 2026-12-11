import { useState, useEffect, useCallback } from "react";
import {
  Shield,
  Users,
  History,
  Settings,
  RotateCcw,
  UserPlus,
  Download,
  Edit,
  Trash2,
  Key,
  Activity,
  Search,
  CheckCircle2,
  XCircle,
  Monitor,
  Smartphone,
  Tablet,
  Globe,
  Wifi,
  RefreshCw,
  Building2,
  BookOpen,
  DollarSign,
  Bell,
  Lock,
  Save,
  AlertTriangle,
  Database,
  Power,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Permission } from "@/types";
import { SystemUser } from "@/components/Users/UsersList";
import { CreateUserModal } from "@/components/Users/CreateUserModal";
import { UserCredentialsModal } from "@/components/shared/UserCredentialsModal";
import { UserAccessHistoryModal } from "@/components/shared/UserAccessHistoryModal";
import userService, {
  AccessLog,
  AccessLogStats,
  DemoAccessSummary,
  RolePermissionRule,
} from "@/services/userService";
import { GeneralSettings, useSettingsData } from "@/hooks/useSettingsData";

export type AdminHubTab = "users" | "permissions" | "audit" | "settings" | "reversal";
type SettingsSection = "institution" | "academic" | "finance" | "communication" | "security";

interface AdministrationHubProps {
  users: SystemUser[];
  permissions: Permission;
  currentUserRole?: "admin" | "academic_admin";
  currentUserId?: number;
  initialTab?: AdminHubTab;
  onCreateUser: (userData: Partial<SystemUser>) => Promise<void> | void;
  onUpdateUser: (userId: number, userData: Partial<SystemUser>) => Promise<void> | void;
  onDeleteUser: (userId: number, permanent?: boolean) => Promise<void> | void;
  onRefreshUsers?: () => Promise<void> | void;
  onDemoReset?: () => Promise<void> | void;
}

const ROLE_META: Record<
  SystemUser["role"],
  { label: string; badgeClass: string; avatarClass: string }
> = {
  admin: {
    label: "Super Admin",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
    avatarClass: "bg-red-100 text-red-700",
  },
  academic_admin: {
    label: "Academic Admin",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    avatarClass: "bg-indigo-100 text-indigo-700",
  },
  teacher: {
    label: "Docente",
    badgeClass: "bg-blue-50 text-[#004B87] border-blue-200",
    avatarClass: "bg-blue-100 text-[#004B87]",
  },
  student: {
    label: "Estudante",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    avatarClass: "bg-slate-100 text-slate-700",
  },
};

const ACTION_LABELS: Record<string, string> = {
  login: "Início de Sessão",
  logout: "Fim de Sessão",
  login_failed: "Falha de Autenticação",
  permissions_updated: "Permissões Alteradas",
  settings_updated: "Definições Alteradas",
  demo_reset: "Reversão de Dados",
};

export function AdministrationHub({
  users,
  permissions,
  currentUserRole = "admin",
  currentUserId,
  initialTab = "users",
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onRefreshUsers,
  onDemoReset,
}: AdministrationHubProps) {
  const [activeTab, setActiveTab] = useState<AdminHubTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // ─── USERS TAB STATE ──────────────────────────────────────────────────────
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editUserState, setEditUserState] = useState<{ isOpen: boolean; user: SystemUser | null }>({
    isOpen: false,
    user: null,
  });
  const [credentialsState, setCredentialsState] = useState<{ isOpen: boolean; user: SystemUser | null }>({
    isOpen: false,
    user: null,
  });
  const [historyState, setHistoryState] = useState<{ isOpen: boolean; user: SystemUser | null }>({
    isOpen: false,
    user: null,
  });
  const [deleteDialogUser, setDeleteDialogUser] = useState<SystemUser | null>(null);

  // ─── PERMISSIONS TAB STATE ────────────────────────────────────────────────
  const [selectedRoleTab, setSelectedRoleTab] = useState<"admin" | "academic_admin" | "teacher" | "student">(
    "academic_admin"
  );
  const [roleRules, setRoleRules] = useState<RolePermissionRule[]>([]);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [permissionSearch, setPermissionSearch] = useState("");
  const [savingRuleKey, setSavingRuleKey] = useState<string | null>(null);

  // ─── AUDIT TAB STATE ──────────────────────────────────────────────────────
  const [auditLogs, setAuditLogs] = useState<AccessLog[]>([]);
  const [auditStats, setAuditStats] = useState<AccessLogStats>({
    total_access: 0,
    successful: 0,
    failed: 0,
    unique_ips: 0,
  });
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditRoleFilter, setAuditRoleFilter] = useState<string>("all");
  const [auditActionFilter, setAuditActionFilter] = useState<string>("all");
  const [auditStatusFilter, setAuditStatusFilter] = useState<string>("all");

  // ─── SETTINGS TAB STATE ───────────────────────────────────────────────────
  const {
    settings: storedSettings,
    saveSettings,
    resetSettings,
    validateSettings,
    exportSettings,
  } = useSettingsData();
  const [draftSettings, setDraftSettings] = useState<GeneralSettings>(storedSettings);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("institution");
  const [hasSettingsChanges, setHasSettingsChanges] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDraftSettings(storedSettings);
    setHasSettingsChanges(false);
  }, [storedSettings]);

  // ─── DEMO REVERSAL STATE ──────────────────────────────────────────────────
  const [demoSummary, setDemoSummary] = useState<DemoAccessSummary | null>(null);
  const [loadingDemoSummary, setLoadingDemoSummary] = useState(false);
  const [resetConfirmScope, setResetConfirmScope] = useState<
    "all" | "access_logs" | "permissions" | "settings" | null
  >(null);
  const [isResettingDemo, setIsResettingDemo] = useState(false);

  // ─── DATA LOADERS ─────────────────────────────────────────────────────────
  const loadAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const response = await userService.getAccessLogs({
        user_type: auditRoleFilter !== "all" ? auditRoleFilter : undefined,
        action: auditActionFilter !== "all" ? auditActionFilter : undefined,
        status: auditStatusFilter !== "all" ? auditStatusFilter : undefined,
        search: auditSearch.trim() || undefined,
        limit: 100,
      });
      setAuditLogs(response.data || []);
      setAuditStats(
        response.stats || { total_access: 0, successful: 0, failed: 0, unique_ips: 0 }
      );
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar auditoria");
    } finally {
      setLoadingAudit(false);
    }
  }, [auditRoleFilter, auditActionFilter, auditStatusFilter, auditSearch]);

  const loadPermissions = useCallback(async () => {
    setLoadingPermissions(true);
    try {
      const rows = await userService.getPermissions();
      setRoleRules(rows);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar permissões");
    } finally {
      setLoadingPermissions(false);
    }
  }, []);

  const loadDemoStatus = useCallback(async () => {
    setLoadingDemoSummary(true);
    try {
      const summary = await userService.getDemoStatus();
      setDemoSummary(summary);
    } catch {
      // Silencioso caso ainda não autenticado
    } finally {
      setLoadingDemoSummary(false);
    }
  }, []);

  useEffect(() => {
    loadAuditLogs();
    loadDemoStatus();
  }, [loadAuditLogs, loadDemoStatus]);

  useEffect(() => {
    if (activeTab === "permissions") {
      loadPermissions();
    } else if (activeTab === "audit") {
      loadAuditLogs();
    } else if (activeTab === "reversal") {
      loadDemoStatus();
    }
  }, [activeTab, loadPermissions, loadAuditLogs, loadDemoStatus]);

  // ─── DERIVED USERS DATA ───────────────────────────────────────────────────
  const visibleUsers =
    currentUserRole === "admin" ? users : users.filter((u) => u.role !== "admin");

  const filteredUsers = visibleUsers.filter((user) => {
    const q = userSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      user.name.toLowerCase().includes(q) ||
      (user.email || "").toLowerCase().includes(q) ||
      (user.username || "").toLowerCase().includes(q);
    const matchesRole = roleFilter === "all" || user.role === roleFilter;
    const matchesStatus = statusFilter === "all" || user.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  // ─── HANDLERS ─────────────────────────────────────────────────────────────
  const handleTogglePermission = async (
    rule: RolePermissionRule,
    field: "can_view" | "can_create" | "can_edit" | "can_delete" | "can_export",
    checked: boolean
  ) => {
    if (currentUserRole !== "admin") {
      toast.error("Apenas Super Admin pode alterar a matriz de permissões");
      return;
    }
    if (rule.role === "admin") {
      toast.info("O perfil Super Admin mantém todas as permissões ativas por segurança");
      return;
    }
    const key = `${rule.role}:${rule.module}:${field}`;
    setSavingRuleKey(key);
    try {
      const updated = await userService.updatePermission({
        role: rule.role,
        module: rule.module,
        [field]: checked,
      });
      setRoleRules((prev) =>
        prev.map((r) => (r.role === rule.role && r.module === rule.module ? updated : r))
      );
      toast.success(`Permissão de "${rule.label}" atualizada`);
      loadAuditLogs();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao atualizar permissão");
    } finally {
      setSavingRuleKey(null);
    }
  };

  const handleSimulateAuditEvent = async () => {
    const sampleActions = [
      { action: "login", status: "success" as const, details: "Sessão demo verificada via painel de auditoria", user_type: "admin" },
      { action: "login_failed", status: "failed" as const, details: "Tentativa demo bloqueada (palavra-passe expirada)", user_type: "student" },
      { action: "logout", status: "success" as const, details: "Sessão demo encerrada manualmente", user_type: "teacher" },
    ];
    const pick = sampleActions[Math.floor(Math.random() * sampleActions.length)];
    await userService.recordAuditEvent(pick);
    await loadAuditLogs();
    await loadDemoStatus();
    toast.success("Novo evento demo registado no rastreio de auditoria");
  };

  const handleSettingsChange = <K extends keyof GeneralSettings>(
    field: K,
    value: GeneralSettings[K]
  ) => {
    setDraftSettings((prev) => ({ ...prev, [field]: value }));
    setHasSettingsChanges(true);
  };

  const handleSaveDraftSettings = async () => {
    const errors = validateSettings(draftSettings);
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }
    setSavingSettings(true);
    try {
      const ok = await saveSettings(draftSettings);
      if (ok) {
        setHasSettingsChanges(false);
        toast.success("Definições guardadas e sincronizadas");
        loadAuditLogs();
      } else {
        toast.error("Não foi possível guardar as definições");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportUsersCsv = () => {
    const rows = [
      ["ID", "Nome", "Username", "Email", "Grupo", "Estado", "Último Acesso"],
      ...filteredUsers.map((u) => [
        String(u.id),
        `"${u.name.replace(/"/g, '""')}"`,
        u.username || "",
        u.email || "",
        ROLE_META[u.role]?.label || u.role,
        u.status === "active" ? "Activo" : "Inactivo",
        u.lastLogin ? new Date(u.lastLogin).toLocaleString("pt-PT") : "Nunca",
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `utilizadores_demo_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const handleExportAuditCsv = () => {
    const rows = [
      ["ID", "Data/Hora", "Utilizador", "Perfil", "Ação", "Estado", "IP", "Dispositivo", "Navegador", "Detalhes"],
      ...auditLogs.map((l) => [
        String(l.id),
        new Date(l.created_at).toLocaleString("pt-PT"),
        `"${(l.user_name || "Sistema").replace(/"/g, '""')}"`,
        l.user_type,
        l.action,
        l.status,
        l.ip_address || "",
        l.device || "",
        l.browser || "",
        `"${(l.details || "").replace(/"/g, '""')}"`,
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `auditoria_demo_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const handleConfirmDemoReset = async () => {
    if (!resetConfirmScope) return;
    setIsResettingDemo(true);
    try {
      const summary = await userService.resetDemoData(resetConfirmScope);
      setDemoSummary(summary);
      if (resetConfirmScope === "settings" || resetConfirmScope === "all") {
        await resetSettings();
      }
      if (resetConfirmScope === "permissions" || resetConfirmScope === "all") {
        await loadPermissions();
      }
      await loadAuditLogs();
      if (onRefreshUsers) await onRefreshUsers();
      if (onDemoReset) await onDemoReset();
      toast.success("Base de dados demo reposta com sucesso");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao executar reversão demo");
    } finally {
      setIsResettingDemo(false);
      setResetConfirmScope(null);
    }
  };

  const formatDateTimeShort = (iso?: string) => {
    if (!iso) return "Nunca";
    return new Date(iso).toLocaleString("pt-PT", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-MZ", { style: "currency", currency: "MZN" }).format(val);

  const moduleTabs: { id: AdminHubTab; label: string; icon: typeof Users }[] = [
    { id: "users", label: "Utilizadores", icon: Users },
    { id: "permissions", label: "Permissões", icon: Shield },
    { id: "audit", label: "Rastreio & Auditoria", icon: History },
    { id: "settings", label: "Definições do Sistema", icon: Settings },
    { id: "reversal", label: "Reversão de Dados", icon: RotateCcw },
  ];

  const currentRoleRules = roleRules.filter(
    (r) =>
      r.role === selectedRoleTab &&
      (!permissionSearch.trim() ||
        r.label.toLowerCase().includes(permissionSearch.trim().toLowerCase()) ||
        r.description.toLowerCase().includes(permissionSearch.trim().toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* ─── GRADIENT HEADER BANNER (inspirado no layout de referência) ──── */}
      <div
        className="relative overflow-hidden rounded-2xl px-6 py-5 text-white shadow-sm border border-[#003366]/30"
        style={{
          backgroundImage:
            "repeating-linear-gradient(110deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 48px), linear-gradient(135deg, #002855 0%, #004B87 55%, #02569B 100%)",
        }}
      >
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Shield className="h-6 w-6 text-[#FFC24D]" />
            </div>
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-white">Administração</h1>
                <span className="text-sm font-medium text-blue-100/80">
                  Sistema & Permissões
                </span>
              </div>
              <p className="text-xs sm:text-sm text-blue-100/90 mt-1 tabular-nums">
                {visibleUsers.length} utilizadores · {auditStats.total_access} eventos de auditoria · Base Demo Activa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-white whitespace-nowrap">
              <Database className="h-3.5 w-3.5 text-[#FFC24D]" />
              Modo Demo Local
            </span>
          </div>
        </div>
      </div>

      {/* ─── 2-COLUMN DYNAMIC MODULE SELECTOR GRID ──────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {moduleTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-11 px-4 rounded-xl border text-sm font-semibold transition-all flex items-center justify-center gap-2.5 whitespace-nowrap ${
                isActive
                  ? "bg-[#004B87] text-white border-[#004B87] shadow-sm"
                  : "bg-white text-slate-700 border-slate-200 hover:border-[#004B87]/40 hover:text-[#004B87] hover:bg-slate-50"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[#FFC24D]" : "text-slate-500"}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ─── PANEL 1: UTILIZADORES ──────────────────────────────────────── */}
      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-800 tabular-nums">
                {filteredUsers.length} utilizador{filteredUsers.length !== 1 ? "es" : ""} registado
                {filteredUsers.length !== 1 ? "s" : ""}
              </h2>
              <p className="text-xs text-slate-500">
                Gerencie credenciais, perfis de acesso e estado de contas da instituição
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {permissions.canExportData && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleExportUsersCsv}
                  className="h-9 border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Exportar CSV
                </Button>
              )}
              {permissions.canAdd && currentUserRole === "admin" && (
                <Button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className="h-9 bg-[#004B87] hover:bg-[#003868] text-white font-semibold whitespace-nowrap shrink-0"
                >
                  <UserPlus className="h-4 w-4 mr-2" />
                  Novo Utilizador
                </Button>
              )}
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Pesquisar por nome, username ou email..."
                className="pl-9 h-9 border-slate-200 text-sm"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:border-[#004B87] focus:outline-none"
            >
              <option value="all">Todos os Grupos</option>
              {currentUserRole === "admin" && <option value="admin">Super Admin</option>}
              <option value="academic_admin">Academic Admin</option>
              <option value="teacher">Docente</option>
              <option value="student">Estudante</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:border-[#004B87] focus:outline-none"
            >
              <option value="all">Todos os Estados</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
            </select>
          </div>

          {/* Users Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70">
                    <th className="py-3 px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Utilizador
                    </th>
                    <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Username
                    </th>
                    <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Grupo
                    </th>
                    <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Estado
                    </th>
                    <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Último Acesso
                    </th>
                    <th className="py-3 px-5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Acções
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                        Nenhum utilizador encontrado para os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const meta = ROLE_META[u.role] || ROLE_META.student;
                      const isActive = u.status === "active";
                      const isSelf = currentUserId === u.id;

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              <div
                                className={`h-9 w-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                                  isActive ? meta.avatarClass : "bg-slate-100 text-slate-400"
                                }`}
                              >
                                {u.name.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800 truncate">
                                  {u.name}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {u.email || "Sem e-mail registado"}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-mono text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded">
                              {u.username || "—"}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${
                                isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isActive ? "bg-emerald-500" : "bg-slate-400"
                                }`}
                              />
                              {isActive ? "Activo" : "Inactivo"}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDateTimeShort(u.lastLogin)}
                          </td>

                          <td className="py-3.5 px-5">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setHistoryState({ isOpen: true, user: u })}
                                className="h-8 w-8 rounded-lg text-slate-500 hover:text-[#004B87] hover:bg-blue-50 flex items-center justify-center transition-colors"
                                title="Histórico de Acessos"
                              >
                                <Activity className="h-4 w-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setCredentialsState({ isOpen: true, user: u })}
                                className="h-8 w-8 rounded-lg text-slate-500 hover:text-[#8A5E00] hover:bg-amber-50 flex items-center justify-center transition-colors"
                                title="Credenciais / Resetar Senha"
                              >
                                <Key className="h-4 w-4" />
                              </button>

                              {permissions.canEdit && currentUserRole === "admin" && (
                                <button
                                  type="button"
                                  onClick={() => setEditUserState({ isOpen: true, user: u })}
                                  className="h-8 w-8 rounded-lg text-slate-500 hover:text-[#004B87] hover:bg-blue-50 flex items-center justify-center transition-colors"
                                  title="Editar Utilizador"
                                >
                                  <Edit className="h-4 w-4" />
                                </button>
                              )}

                              {permissions.canEdit && currentUserRole === "admin" && !isSelf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateUser(u.id, {
                                      name: u.name,
                                      email: u.email,
                                      role: u.role,
                                      status: isActive ? "inactive" : "active",
                                    })
                                  }
                                  className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors ${
                                    isActive
                                      ? "text-slate-500 hover:text-amber-700 hover:bg-amber-50"
                                      : "text-emerald-600 hover:bg-emerald-50"
                                  }`}
                                  title={isActive ? "Suspender Conta" : "Reativar Conta"}
                                >
                                  <Power className="h-4 w-4" />
                                </button>
                              )}

                              {permissions.canDelete &&
                                currentUserRole === "admin" &&
                                !isSelf &&
                                u.role !== "admin" && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteDialogUser(u)}
                                    className="h-8 w-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                                    title="Remover Utilizador"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── PANEL 2: PERMISSÕES ────────────────────────────────────────── */}
      {activeTab === "permissions" && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-800">
                Matriz de Permissões por Perfil
              </h2>
              <p className="text-xs text-slate-500">
                Controle granular de visualização, criação, edição, remoção e exportação por módulo
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
              {(
                [
                  { id: "admin", label: "Super Admin" },
                  { id: "academic_admin", label: "Academic Admin" },
                  { id: "teacher", label: "Docente" },
                  { id: "student", label: "Estudante" },
                ] as const
              ).map((roleItem) => (
                <button
                  key={roleItem.id}
                  type="button"
                  onClick={() => setSelectedRoleTab(roleItem.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedRoleTab === roleItem.id
                      ? "bg-[#004B87] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {roleItem.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={permissionSearch}
                onChange={(e) => setPermissionSearch(e.target.value)}
                placeholder="Filtrar módulos..."
                className="pl-9 h-9 border-slate-200 text-sm"
              />
            </div>

            <p className="text-xs text-slate-500">
              {selectedRoleTab === "admin"
                ? "Super Admin possui privilégios totais protegidos por política."
                : currentUserRole === "admin"
                ? "Alterações aplicadas imediatamente na base demo."
                : "Modo leitura — apenas Super Admin pode editar permissões."}
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            {loadingPermissions ? (
              <div className="py-14 flex flex-col items-center justify-center text-slate-500 text-sm gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-[#004B87]" />
                <span>A carregar matriz de permissões...</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70">
                      <th className="py-3 px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Módulo / Área Funcional
                      </th>
                      <th className="py-3 px-4 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Ver
                      </th>
                      <th className="py-3 px-4 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Criar
                      </th>
                      <th className="py-3 px-4 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Editar
                      </th>
                      <th className="py-3 px-4 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Remover
                      </th>
                      <th className="py-3 px-4 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Exportar
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentRoleRules.map((rule) => {
                      const disabled = currentUserRole !== "admin" || rule.role === "admin";
                      const fields: Array<"can_view" | "can_create" | "can_edit" | "can_delete" | "can_export"> = [
                        "can_view",
                        "can_create",
                        "can_edit",
                        "can_delete",
                        "can_export",
                      ];

                      return (
                        <tr key={`${rule.role}-${rule.module}`} className="hover:bg-slate-50/60">
                          <td className="py-3.5 px-5">
                            <p className="text-sm font-semibold text-slate-800">{rule.label}</p>
                            <p className="text-xs text-slate-500">{rule.description}</p>
                          </td>
                          {fields.map((field) => {
                            const saving = savingRuleKey === `${rule.role}:${rule.module}:${field}`;
                            return (
                              <td key={field} className="py-3.5 px-4 text-center">
                                <div className="inline-flex items-center justify-center">
                                  <Switch
                                    checked={rule[field]}
                                    disabled={disabled || saving}
                                    onCheckedChange={(checked) =>
                                      handleTogglePermission(rule, field, checked)
                                    }
                                  />
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── PANEL 3: RASTREIO & AUDITORIA ──────────────────────────────── */}
      {activeTab === "audit" && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Total de Eventos</span>
                <Activity className="h-4 w-4 text-[#004B87]" />
              </div>
              <p className="text-2xl font-bold text-slate-800 mt-1.5 tabular-nums">
                {auditStats.total_access}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Sessões Válidas</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-emerald-700 mt-1.5 tabular-nums">
                {auditStats.successful}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Falhas / Bloqueios</span>
                <XCircle className="h-4 w-4 text-red-600" />
              </div>
              <p className="text-2xl font-bold text-red-600 mt-1.5 tabular-nums">
                {auditStats.failed}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Endereços IP Únicos</span>
                <Wifi className="h-4 w-4 text-[#8A5E00]" />
              </div>
              <p className="text-2xl font-bold text-slate-800 mt-1.5 tabular-nums">
                {auditStats.unique_ips}
              </p>
            </div>
          </div>

          {/* Audit Filters & Actions */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Pesquisar utilizador, IP, navegador ou detalhe..."
                className="pl-9 h-9 border-slate-200 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={auditRoleFilter}
                onChange={(e) => setAuditRoleFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700"
              >
                <option value="all">Todos os Perfis</option>
                <option value="admin">Super Admin</option>
                <option value="academic_admin">Academic Admin</option>
                <option value="teacher">Docente</option>
                <option value="student">Estudante</option>
              </select>

              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700"
              >
                <option value="all">Todas as Acções</option>
                <option value="login">Login</option>
                <option value="logout">Logout</option>
                <option value="login_failed">Falha de Login</option>
                <option value="permissions_updated">Permissões</option>
                <option value="settings_updated">Definições</option>
                <option value="demo_reset">Reversão Demo</option>
              </select>

              <select
                value={auditStatusFilter}
                onChange={(e) => setAuditStatusFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-700"
              >
                <option value="all">Todos Estados</option>
                <option value="success">Sucesso</option>
                <option value="failed">Falha</option>
              </select>

              <Button
                type="button"
                variant="outline"
                onClick={handleSimulateAuditEvent}
                className="h-9 border-slate-200 text-[#004B87] hover:bg-blue-50 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4 mr-1.5 text-[#FDA803]" />
                Simular Evento
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={handleExportAuditCsv}
                className="h-9 border-slate-200 text-slate-700 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4 mr-1.5" />
                CSV
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={loadAuditLogs}
                className="h-9 px-2.5 border-slate-200 text-slate-600"
                title="Atualizar registos"
              >
                <RefreshCw className={`h-4 w-4 ${loadingAudit ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          {/* Audit Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            {loadingAudit && auditLogs.length === 0 ? (
              <div className="py-14 flex flex-col items-center justify-center text-slate-500 text-sm gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-[#004B87]" />
                <span>A carregar histórico de auditoria...</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70">
                      <th className="py-3 px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Utilizador / Origem
                      </th>
                      <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Acção & Detalhe
                      </th>
                      <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Dispositivo & IP
                      </th>
                      <th className="py-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Estado
                      </th>
                      <th className="py-3 px-5 text-right text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Data / Hora
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-sm text-slate-500">
                          Sem eventos de auditoria correspondentes aos filtros.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => {
                        const DeviceIcon =
                          log.device?.toLowerCase() === "mobile"
                            ? Smartphone
                            : log.device?.toLowerCase() === "tablet"
                            ? Tablet
                            : Monitor;
                        const isSuccess = log.status === "success";

                        return (
                          <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-5">
                              <p className="text-sm font-semibold text-slate-800">
                                {log.user_name || "Sistema / Anónimo"}
                              </p>
                              <p className="text-xs text-slate-500 font-mono">
                                {log.username ? `${log.username} · ` : ""}
                                {log.user_type}
                              </p>
                            </td>

                            <td className="py-3 px-4">
                              <p className="text-xs font-bold text-slate-700">
                                {ACTION_LABELS[log.action] || log.action}
                              </p>
                              <p className="text-xs text-slate-500 max-w-md truncate">
                                {log.details || "Registo automático do sistema"}
                              </p>
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3 text-xs text-slate-600">
                                <span className="inline-flex items-center gap-1">
                                  <DeviceIcon className="h-3.5 w-3.5 text-slate-400" />
                                  {log.device || "Desktop"}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                                  {log.browser || "Browser"}
                                </span>
                                <span className="font-mono text-slate-500">{log.ip_address}</span>
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${
                                  isSuccess
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-red-50 text-red-700"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isSuccess ? "bg-emerald-500" : "bg-red-500"
                                  }`}
                                />
                                {isSuccess ? "Sucesso" : "Falhou"}
                              </span>
                            </td>

                            <td className="py-3 px-5 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                              {formatDateTimeShort(log.created_at)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── PANEL 4: DEFINIÇÕES DO SISTEMA ─────────────────────────────── */}
      {activeTab === "settings" && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-800">
                Definições Gerais da Instituição
              </h2>
              <p className="text-xs text-slate-500">
                Configure identidade, calendário académico, taxas de matrícula, comunicações e políticas de segurança
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const json = exportSettings();
                  const blob = new Blob([json], { type: "application/json" });
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(blob);
                  link.download = `definicoes_brightminds_${new Date().toISOString().slice(0, 10)}.json`;
                  link.click();
                }}
                className="h-9 border-slate-200 text-slate-700 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4 mr-1.5" />
                Exportar JSON
              </Button>

              <Button
                type="button"
                onClick={handleSaveDraftSettings}
                disabled={!hasSettingsChanges || savingSettings}
                className="h-9 bg-[#004B87] hover:bg-[#003868] text-white font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {savingSettings ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Guardar Definições
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Sub-navigation */}
            <div className="lg:col-span-3 space-y-1.5 bg-white rounded-xl border border-slate-200 p-3 h-fit">
              {(
                [
                  { id: "institution", label: "Instituição", icon: Building2 },
                  { id: "academic", label: "Acadêmico", icon: BookOpen },
                  { id: "finance", label: "Financeiro & Taxas", icon: DollarSign },
                  { id: "communication", label: "Comunicação", icon: Bell },
                  { id: "security", label: "Sistema & Segurança", icon: Lock },
                ] as const
              ).map((sec) => {
                const Icon = sec.icon;
                const active = settingsSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSettingsSection(sec.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                      active
                        ? "bg-[#004B87] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#FFC24D]" : "text-slate-400"}`} />
                    <span>{sec.label}</span>
                  </button>
                );
              })}

              <div className="pt-3 mt-3 border-t border-slate-100 px-1">
                <div className="flex items-center gap-2 text-xs">
                  {hasSettingsChanges ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                      <span className="text-amber-700 font-medium">Alterações pendentes</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span className="text-slate-500">Tudo sincronizado</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Settings Content */}
            <div className="lg:col-span-9 bg-white rounded-xl border border-slate-200 p-6 space-y-6">
              {settingsSection === "institution" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Dados da Instituição</h3>
                    <p className="text-xs text-slate-500">
                      Informação exibida em recibos, pautas e comunicações oficiais
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="instName">Nome da Instituição *</Label>
                      <Input
                        id="instName"
                        value={draftSettings.institutionName}
                        onChange={(e) => handleSettingsChange("institutionName", e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="instEmail">Email Institucional *</Label>
                      <Input
                        id="instEmail"
                        type="email"
                        value={draftSettings.institutionEmail}
                        onChange={(e) => handleSettingsChange("institutionEmail", e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="instPhone">Telefone *</Label>
                      <Input
                        id="instPhone"
                        value={draftSettings.institutionPhone}
                        onChange={(e) => handleSettingsChange("institutionPhone", e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="instSite">Website</Label>
                      <Input
                        id="instSite"
                        value={draftSettings.institutionWebsite || ""}
                        onChange={(e) => handleSettingsChange("institutionWebsite", e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="instAddr">Endereço</Label>
                    <Input
                      id="instAddr"
                      value={draftSettings.institutionAddress}
                      onChange={(e) => handleSettingsChange("institutionAddress", e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="instDesc">Descrição Institucional</Label>
                    <Textarea
                      id="instDesc"
                      rows={3}
                      value={draftSettings.institutionDescription || ""}
                      onChange={(e) => handleSettingsChange("institutionDescription", e.target.value)}
                    />
                  </div>
                </div>
              )}

              {settingsSection === "academic" && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Parâmetros Académicos</h3>
                    <p className="text-xs text-slate-500">
                      Ano letivo, janela semestral, horários e regras de turma
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="acadYear">Ano Letivo</Label>
                      <Input
                        id="acadYear"
                        value={draftSettings.academicYear}
                        onChange={(e) => handleSettingsChange("academicYear", e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="semStart">Início do Semestre</Label>
                      <Input
                        id="semStart"
                        type="date"
                        value={draftSettings.semesterStart}
                        onChange={(e) => handleSettingsChange("semesterStart", e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="semEnd">Fim do Semestre</Label>
                      <Input
                        id="semEnd"
                        type="date"
                        value={draftSettings.semesterEnd}
                        onChange={(e) => handleSettingsChange("semesterEnd", e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="minStu">Mín. Estudantes / Turma</Label>
                      <Input
                        id="minStu"
                        type="number"
                        min={1}
                        max={20}
                        value={draftSettings.minStudentsPerClass}
                        onChange={(e) =>
                          handleSettingsChange("minStudentsPerClass", Number(e.target.value) || 1)
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="maxStu">Máx. Estudantes / Turma</Label>
                      <Input
                        id="maxStu"
                        type="number"
                        min={1}
                        max={50}
                        value={draftSettings.maxStudentsPerClass}
                        onChange={(e) =>
                          handleSettingsChange("maxStudentsPerClass", Number(e.target.value) || 15)
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="lessonDur">Duração da Aula (min)</Label>
                      <Input
                        id="lessonDur"
                        type="number"
                        min={30}
                        max={240}
                        step={15}
                        value={draftSettings.lessonDuration}
                        onChange={(e) =>
                          handleSettingsChange("lessonDuration", Number(e.target.value) || 90)
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                    <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200">
                      <div>
                        <p className="text-sm font-medium text-slate-800">Presenças</p>
                        <p className="text-xs text-slate-500">Registo de assiduidade</p>
                      </div>
                      <Switch
                        checked={draftSettings.enableAttendanceTracking}
                        onCheckedChange={(c) => handleSettingsChange("enableAttendanceTracking", c)}
                      />
                    </div>
                    <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200">
                      <div>
                        <p className="text-sm font-medium text-slate-800">Pautas & Notas</p>
                        <p className="text-xs text-slate-500">Lançamento de avaliações</p>
                      </div>
                      <Switch
                        checked={draftSettings.enableGradeSystem}
                        onCheckedChange={(c) => handleSettingsChange("enableGradeSystem", c)}
                      />
                    </div>
                    <div className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200">
                      <div>
                        <p className="text-sm font-medium text-slate-800">Relatórios</p>
                        <p className="text-xs text-slate-500">Exportação académica</p>
                      </div>
                      <Switch
                        checked={draftSettings.enableReports}
                        onCheckedChange={(c) => handleSettingsChange("enableReports", c)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {settingsSection === "finance" && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Financeiro, Taxas & Multas</h3>
                    <p className="text-xs text-slate-500">
                      Valores padrão em Meticais (MZN), regras de atraso e políticas de inscrição
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="defMonthly">Mensalidade Padrão (MZN)</Label>
                      <Input
                        id="defMonthly"
                        type="number"
                        min={0}
                        value={draftSettings.defaultMonthlyFee}
                        onChange={(e) =>
                          handleSettingsChange("defaultMonthlyFee", Number(e.target.value) || 0)
                        }
                      />
                      <p className="text-xs text-emerald-700 font-medium">
                        {formatCurrency(draftSettings.defaultMonthlyFee)}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dueDays">Dia Limite de Pagamento</Label>
                      <Input
                        id="dueDays"
                        type="number"
                        min={1}
                        max={28}
                        value={draftSettings.paymentDueDays}
                        onChange={(e) =>
                          handleSettingsChange("paymentDueDays", Number(e.target.value) || 10)
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="advDisc">Desconto Antecipado (%)</Label>
                      <Input
                        id="advDisc"
                        type="number"
                        min={0}
                        max={50}
                        value={draftSettings.advancePaymentDiscount}
                        onChange={(e) =>
                          handleSettingsChange("advancePaymentDiscount", Number(e.target.value) || 0)
                        }
                      />
                    </div>
                  </div>

                  {/* Taxa Global de Matrícula */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-4 bg-slate-50/60">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Taxa Global de Matrícula
                        </p>
                        <p className="text-xs text-slate-500">
                          Sobrepõe os valores individuais dos cursos durante novas matrículas
                        </p>
                      </div>
                      <Switch
                        checked={draftSettings.registrationFeeGlobalEnabled}
                        onCheckedChange={(c) =>
                          handleSettingsChange("registrationFeeGlobalEnabled", c)
                        }
                      />
                    </div>

                    {draftSettings.registrationFeeGlobalEnabled && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                        <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-slate-200">
                          <div>
                            <p className="text-sm font-medium text-slate-800">Isenção Total</p>
                            <p className="text-xs text-slate-500">Taxa de matrícula a 0 MZN</p>
                          </div>
                          <Switch
                            checked={draftSettings.registrationFeeIsento}
                            onCheckedChange={(c) =>
                              handleSettingsChange("registrationFeeIsento", c)
                            }
                          />
                        </div>

                        {!draftSettings.registrationFeeIsento && (
                          <div className="space-y-1.5">
                            <Label htmlFor="regFeeGlobal">Valor Global (MZN)</Label>
                            <Input
                              id="regFeeGlobal"
                              type="number"
                              min={0}
                              value={draftSettings.registrationFee}
                              onChange={(e) =>
                                handleSettingsChange("registrationFee", Number(e.target.value) || 0)
                              }
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Taxa de Inscrição & Multas */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">Inscrição Paga</p>
                          <p className="text-xs text-slate-500">Exigir taxa no ato de inscrição</p>
                        </div>
                        <Switch
                          checked={draftSettings.inscriptionIsPaid}
                          onCheckedChange={(c) => handleSettingsChange("inscriptionIsPaid", c)}
                        />
                      </div>
                      {draftSettings.inscriptionIsPaid && (
                        <div className="space-y-1.5">
                          <Label htmlFor="inscFee">Valor da Inscrição (MZN)</Label>
                          <Input
                            id="inscFee"
                            type="number"
                            min={0}
                            value={draftSettings.inscriptionFee}
                            onChange={(e) =>
                              handleSettingsChange("inscriptionFee", Number(e.target.value) || 0)
                            }
                          />
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">Multas por Atraso</p>
                          <p className="text-xs text-slate-500">Aplicar agravamento após dia limite</p>
                        </div>
                        <Switch
                          checked={draftSettings.penaltyEnabled}
                          onCheckedChange={(c) => handleSettingsChange("penaltyEnabled", c)}
                        />
                      </div>
                      {draftSettings.penaltyEnabled && (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label htmlFor="pen1" className="text-xs">1ª Multa (%)</Label>
                            <Input
                              id="pen1"
                              type="number"
                              min={0}
                              max={50}
                              value={draftSettings.firstPenaltyPercentage}
                              onChange={(e) =>
                                handleSettingsChange(
                                  "firstPenaltyPercentage",
                                  Number(e.target.value) || 0
                                )
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="pen2" className="text-xs">2ª Multa (%)</Label>
                            <Input
                              id="pen2"
                              type="number"
                              min={0}
                              max={50}
                              value={draftSettings.secondPenaltyPercentage}
                              onChange={(e) =>
                                handleSettingsChange(
                                  "secondPenaltyPercentage",
                                  Number(e.target.value) || 0
                                )
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {settingsSection === "communication" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Notificações & Lembretes</h3>
                    <p className="text-xs text-slate-500">
                      Canais de alerta para propinas, matrículas e avisos académicos
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Notificações por Email</p>
                        <p className="text-xs text-slate-500">Enviar recibos e alertas via correio eletrónico</p>
                      </div>
                      <Switch
                        checked={draftSettings.enableEmailNotifications}
                        onCheckedChange={(c) => handleSettingsChange("enableEmailNotifications", c)}
                      />
                    </div>
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Notificações por SMS</p>
                        <p className="text-xs text-slate-500">Alertas rápidos para encarregados e estudantes</p>
                      </div>
                      <Switch
                        checked={draftSettings.enableSMSNotifications}
                        onCheckedChange={(c) => handleSettingsChange("enableSMSNotifications", c)}
                      />
                    </div>
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Lembretes Automáticos de Propina</p>
                        <p className="text-xs text-slate-500">Avisar antes do vencimento mensal</p>
                      </div>
                      <Switch
                        checked={draftSettings.autoPaymentReminders}
                        onCheckedChange={(c) => handleSettingsChange("autoPaymentReminders", c)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="remBefore">Dias antes do vencimento</Label>
                      <Input
                        id="remBefore"
                        type="number"
                        min={1}
                        max={30}
                        value={draftSettings.reminderDaysBefore}
                        onChange={(e) =>
                          handleSettingsChange("reminderDaysBefore", Number(e.target.value) || 5)
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="overNotif">Notificar atraso após (dias)</Label>
                      <Input
                        id="overNotif"
                        type="number"
                        min={1}
                        max={30}
                        value={draftSettings.overdueNotificationDays}
                        onChange={(e) =>
                          handleSettingsChange("overdueNotificationDays", Number(e.target.value) || 3)
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              {settingsSection === "security" && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-800">Sistema, Segurança & Backup</h3>
                    <p className="text-xs text-slate-500">
                      Políticas de palavra-passe, sessão ativa e retenção de snapshots
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="sysLang">Idioma</Label>
                      <select
                        id="sysLang"
                        value={draftSettings.systemLanguage}
                        onChange={(e) => handleSettingsChange("systemLanguage", e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                      >
                        <option value="pt-MZ">Português (Moçambique)</option>
                        <option value="pt-PT">Português (Portugal)</option>
                        <option value="en-US">English (US)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="pwdLen">Comprimento Mín. Senha</Label>
                      <Input
                        id="pwdLen"
                        type="number"
                        min={6}
                        max={20}
                        value={draftSettings.passwordMinLength}
                        onChange={(e) =>
                          handleSettingsChange("passwordMinLength", Number(e.target.value) || 8)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="sessTimeout">Timeout Sessão (min)</Label>
                      <Input
                        id="sessTimeout"
                        type="number"
                        min={15}
                        max={480}
                        step={15}
                        value={draftSettings.sessionTimeout}
                        onChange={(e) =>
                          handleSettingsChange("sessionTimeout", Number(e.target.value) || 60)
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Exigir Troca Periódica de Senha
                        </p>
                        <p className="text-xs text-slate-500">
                          Obrigar renovação a cada {draftSettings.passwordChangeInterval} dias
                        </p>
                      </div>
                      <Switch
                        checked={draftSettings.requirePasswordChange}
                        onCheckedChange={(c) => handleSettingsChange("requirePasswordChange", c)}
                      />
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Autenticação de Dois Fatores (2FA)
                        </p>
                        <p className="text-xs text-slate-500">
                          Camada adicional para administradores do sistema
                        </p>
                      </div>
                      <Switch
                        checked={draftSettings.enableTwoFactor}
                        onCheckedChange={(c) => handleSettingsChange("enableTwoFactor", c)}
                      />
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">Backup Automático Demo</p>
                        <p className="text-xs text-slate-500">
                          Frequência {draftSettings.backupFrequency} · retenção de{" "}
                          {draftSettings.backupRetention} dias
                        </p>
                      </div>
                      <Switch
                        checked={draftSettings.autoBackupEnabled}
                        onCheckedChange={(c) => handleSettingsChange("autoBackupEnabled", c)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {hasSettingsChanges && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                  <span className="text-xs text-amber-700 font-medium">
                    Existem alterações por guardar nesta secção.
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setDraftSettings(storedSettings);
                        setHasSettingsChanges(false);
                      }}
                    >
                      Descartar
                    </Button>
                    <Button
                      type="button"
                      onClick={handleSaveDraftSettings}
                      disabled={savingSettings}
                      className="bg-[#004B87] hover:bg-[#003868] text-white"
                    >
                      Guardar Alterações
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── PANEL 5: REVERSÃO DE DADOS (BASE DEMO) ─────────────────────── */}
      {activeTab === "reversal" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-800">
                Base de Dados Demo & Reversão de Estado
              </h2>
              <p className="text-xs text-slate-500">
                Ambiente em memória isolado — reponha registos de auditoria, permissões ou toda a base de demonstração a qualquer momento
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={loadDemoStatus}
              className="h-9 border-slate-200 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${loadingDemoSummary ? "animate-spin" : ""}`} />
              Atualizar Contagens
            </Button>
          </div>

          {demoSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: "Utilizadores", value: demoSummary.counts.users },
                { label: "Eventos Auditoria", value: demoSummary.counts.access_logs },
                { label: "Estudantes", value: demoSummary.counts.students },
                { label: "Docentes", value: demoSummary.counts.teachers },
                { label: "Turmas", value: demoSummary.counts.classes },
                { label: "Reversões Feitas", value: demoSummary.meta.reset_count },
              ].map((stat) => (
                <div key={stat.label} className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">{stat.label}</p>
                  <p className="text-2xl font-bold text-[#004B87] mt-1 tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                scope: "access_logs" as const,
                title: "Repor Logs de Auditoria",
                desc: "Restaura os 16 eventos iniciais de demonstração (logins, logouts e tentativas falhadas).",
                btnLabel: "Repor Auditoria",
                danger: false,
              },
              {
                scope: "permissions" as const,
                title: "Repor Matriz de Permissões",
                desc: "Restaura as regras padrão de acesso por perfil (Super Admin, Academic Admin, Docente e Estudante).",
                btnLabel: "Repor Permissões",
                danger: false,
              },
              {
                scope: "settings" as const,
                title: "Repor Definições do Sistema",
                desc: "Restaura os parâmetros institucionais, prazos académicos, multas e políticas de segurança originais.",
                btnLabel: "Repor Definições",
                danger: false,
              },
              {
                scope: "all" as const,
                title: "Reiniciar Base Demo Completa",
                desc: "Repõe utilizadores, estudantes, docentes, turmas, pagamentos, recibos, permissões e auditoria para o estado inicial.",
                btnLabel: "Reiniciar Tudo",
                danger: true,
              },
            ].map((item) => (
              <div
                key={item.scope}
                className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-800">{item.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant={item.danger ? "destructive" : "outline"}
                    disabled={currentUserRole !== "admin"}
                    onClick={() => setResetConfirmScope(item.scope)}
                    className="h-9 whitespace-nowrap"
                  >
                    <RotateCcw className="h-4 w-4 mr-2" />
                    {item.btnLabel}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {currentUserRole !== "admin" && (
            <p className="text-xs text-slate-500">
              Nota: A execução de reversão de dados está reservada ao perfil Super Admin.
            </p>
          )}
        </div>
      )}

      {/* ─── MODAIS DE UTILIZADORES ─────────────────────────────────────── */}
      <CreateUserModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSave={async (userData) => {
          await onCreateUser(userData);
          setCreateModalOpen(false);
          loadAuditLogs();
          loadDemoStatus();
        }}
        isEditing={false}
        currentUserRole={currentUserRole}
      />

      <CreateUserModal
        isOpen={editUserState.isOpen}
        onClose={() => setEditUserState({ isOpen: false, user: null })}
        onSave={async (userData) => {
          if (editUserState.user) {
            await onUpdateUser(editUserState.user.id, userData);
          }
          setEditUserState({ isOpen: false, user: null });
          loadAuditLogs();
        }}
        userData={editUserState.user}
        isEditing={true}
        currentUserRole={currentUserRole}
      />

      <UserCredentialsModal
        isOpen={credentialsState.isOpen}
        onClose={() => setCredentialsState({ isOpen: false, user: null })}
        user={credentialsState.user}
      />

      <UserAccessHistoryModal
        isOpen={historyState.isOpen}
        onClose={() => setHistoryState({ isOpen: false, user: null })}
        user={historyState.user}
      />

      {/* Confirmação de remoção / desativação */}
      <AlertDialog
        open={!!deleteDialogUser}
        onOpenChange={(open) => {
          if (!open) setDeleteDialogUser(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover Utilizador</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover <strong>{deleteDialogUser?.name}</strong> (
              <span className="font-mono">{deleteDialogUser?.username || deleteDialogUser?.email}</span>) da base demo?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={async () => {
                if (deleteDialogUser) {
                  await onDeleteUser(deleteDialogUser.id, true);
                  setDeleteDialogUser(null);
                  loadAuditLogs();
                  loadDemoStatus();
                }
              }}
            >
              Remover Utilizador
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação de reversão de dados demo */}
      <AlertDialog
        open={!!resetConfirmScope}
        onOpenChange={(open) => {
          if (!open) setResetConfirmScope(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Reversão de Dados Demo</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação irá restaurar o módulo selecionado para os valores iniciais de demonstração. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResettingDemo}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={isResettingDemo}
              onClick={handleConfirmDemoReset}
              className="bg-[#004B87] hover:bg-[#003868] text-white"
            >
              {isResettingDemo ? "A repor..." : "Confirmar Reversão"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
export default AdministrationHub;
