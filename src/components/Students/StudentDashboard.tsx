// src/components/Students/StudentDashboard.tsx
import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Home, BookOpen, DollarSign, User, Users,
  LogOut, Bell, GraduationCap, Trophy, Clock,
  Star, HelpCircle, Settings, AlertTriangle,
  CheckCircle, ChevronRight, Calendar, Loader2,
  CreditCard, Receipt, Phone, MapPin, Mic, Eye,
  BookMarked, MessageCircle, BarChart3, Shield,
  TrendingUp, Zap, ChevronDown,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { useStudentData } from "@/hooks/useData";
import { usePaymentData } from "@/hooks/usePaymentData";
import { StudentFinanceModal } from "@/components/Students/StudentFinanceModal";
import { useAuthStore } from "@/store/authStore";
import classService, { Class as ServiceClass } from "@/services/classService";
import gradeService, { StudentGrade } from "@/services/gradeService";
import registrationService from "@/services/registrationService";
import { StudentSettingsModal } from "@/components/Students/StudentSettingsModal";

type Tab = "home" | "grades" | "class" | "finance" | "profile";

interface StudentDashboardProps {
  onLogout?: () => void;
}

export function StudentDashboard({ onLogout }: StudentDashboardProps) {
  const user    = useAuthStore((s) => s.user);
  const logout  = useAuthStore((s) => s.logout);

  const currentStudentId = user?.id ?? undefined;
  const { getStudentById }              = useStudentData();
  const { getStudentReadOnlyInfo }      = usePaymentData();

  const [activeTab, setActiveTab]           = useState<Tab>("home");
  const [paymentModal, setPaymentModal]     = useState(false);
  const [settingsModal, setSettingsModal]   = useState(false);
  const [settingsTab, setSettingsTab]       = useState<"perfil" | "academico" | "seguranca">("perfil");
  const [studentClass, setStudentClass]     = useState<ServiceClass | null>(null);
  const [studentGrades, setStudentGrades]   = useState<StudentGrade[]>([]);
  const [gradesLoading, setGradesLoading]   = useState(false);
  const [monthlyFee, setMonthlyFee]         = useState<number>(0);
  const [courseNames, setCourseNames]       = useState<string[]>([]);
  const [expandedPeriod, setExpandedPeriod] = useState<number | null>(null);

  // ── Load data ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentStudentId) return;
    classService.getByStudent(currentStudentId).then((classes) => {
      if (classes.length > 0) setStudentClass(classes[0]);
    });
    registrationService.getByStudent(currentStudentId).then((regs) => {
      const active = regs.find((r) => r.status === "active");
      if (active) setMonthlyFee(Number(active.monthly_fee || 0));
      const names = regs
        .filter((r) => r.status === "active" && r.course_name)
        .map((r) => r.course_name as string);
      if (names.length > 0) setCourseNames(names);
    }).catch(() => {});
  }, [currentStudentId]);

  useEffect(() => {
    if (!studentClass?.id || !currentStudentId) return;
    setGradesLoading(true);
    gradeService
      .getByStudent(studentClass.id, currentStudentId)
      .then((data) => {
        setStudentGrades(data);
        if (data.length > 0) {
          setExpandedPeriod(Math.max(...data.map((g) => g.period_number)));
        }
      })
      .finally(() => setGradesLoading(false));
  }, [studentClass?.id, currentStudentId]);

  // ── Derived values ────────────────────────────────────────────────────────────
  const studentData = currentStudentId ? getStudentById(currentStudentId) : null;

  const firstName  = user ? (user.nome || "").trim().split(/\s+/)[0] || user.username || "Estudante" : "Visitante";
  const fullName   = user ? (user.nome || "").trim() || user.username || "Estudante" : "Visitante";

  const paymentInfo = getStudentReadOnlyInfo(currentStudentId ?? 0, fullName, "—");
  const hasOverdue  = paymentInfo.overduePayments.length > 0;

  const gradesWithFinal = studentGrades.filter((g) => g.final_grade !== null);
  const averageGrade    = gradesWithFinal.length
    ? (gradesWithFinal.reduce((s, g) => s + Number(g.final_grade), 0) / gradesWithFinal.length).toFixed(1)
    : null;

  // ── Helpers ───────────────────────────────────────────────────────────────────
  const fmt = (n: number) =>
    new Intl.NumberFormat("pt-MZ", { style: "currency", currency: "MZN" }).format(n);

  const gradeColor = (v: number) =>
    v >= 9 ? "text-emerald-600" : v >= 7 ? "text-blue-600" : v >= 5 ? "text-yellow-600" : "text-red-600";

  const gradeBarColor = (v: number) =>
    v >= 7 ? "bg-emerald-500" : v >= 5 ? "bg-[#FDA803]" : "bg-red-500";

  const scheduleLabel = (s?: string) =>
    s === "manha" ? "Manhã" : s === "tarde" ? "Tarde" : s === "noite" ? "Noite" : s ?? "—";

  const statusBadge = (status: string | null | undefined) => {
    if (!status) return null;
    const map: Record<string, { label: string; cls: string }> = {
      passed:   { label: "Aprovado",    cls: "bg-emerald-100 text-emerald-700 border-emerald-200" },
      recovery: { label: "Recuperação", cls: "bg-yellow-100 text-yellow-700 border-yellow-200"     },
      failed:   { label: "Reprovado",   cls: "bg-red-100 text-red-700 border-red-200"             },
    };
    return map[status] ?? null;
  };

  const PERIOD_LABEL: Record<number, string> = {
    1: "1º Período", 2: "2º Período", 3: "3º Período", 4: "4º Período", 5: "Final",
  };

  const openSettings = (tab: "perfil" | "academico" | "seguranca" = "perfil") => {
    setSettingsTab(tab);
    setSettingsModal(true);
  };

  // ── Bottom nav tabs ───────────────────────────────────────────────────────────
  const NAV: { id: Tab; icon: typeof Home; label: string }[] = [
    { id: "home",    icon: Home,       label: "Início"  },
    { id: "grades",  icon: Trophy,     label: "Notas"   },
    { id: "class",   icon: Users,      label: "Turma"   },
    { id: "finance", icon: DollarSign, label: "Finanças"},
    { id: "profile", icon: User,       label: "Perfil"  },
  ];

  // ══════════════════════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">

      {/* ── Top Bar ──────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-2xl mx-auto px-4 flex items-center justify-between gap-3 h-14 sm:h-16">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl border border-slate-200/80 bg-white flex items-center justify-center overflow-hidden shadow-xs shrink-0">
              <img src="/logo-mark.png" alt="Bright Minds" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-[#004B87] tracking-tight leading-none truncate">
                Bright Minds
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium leading-none mt-1 truncate">
                Portal do Estudante
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("finance")}
              aria-label="Notificações financeiras"
              title="Finanças e notificações"
              className="relative h-9 w-9 rounded-xl border border-slate-200/90 bg-slate-50/70 hover:bg-slate-100 text-slate-600 hover:text-[#004B87] flex items-center justify-center transition-colors"
            >
              <Bell className="h-4 w-4" />
              {hasOverdue && (
                <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 bg-red-600 rounded-full text-[9px] text-white flex items-center justify-center font-bold tabular-nums ring-2 ring-white">
                  {paymentInfo.overduePayments.length}
                </span>
              )}
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Menu da conta"
                  className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white hover:bg-slate-50 pl-1 pr-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004B87]/30"
                >
                  <span className="h-7 w-7 rounded-full bg-[#004B87] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {firstName.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden sm:flex flex-col items-start text-left max-w-[120px]">
                    <span className="text-xs font-semibold text-slate-800 leading-tight truncate w-full">
                      {firstName}
                    </span>
                    <span className="text-[10px] text-slate-500 leading-tight">Estudante</span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="py-2">
                  <p className="text-xs font-bold text-slate-800 truncate">{fullName}</p>
                  <p className="text-[11px] font-normal text-slate-500 truncate">
                    {user?.email || "Portal do Estudante"}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setActiveTab("profile")} className="cursor-pointer gap-2 text-xs">
                  <User className="h-3.5 w-3.5 text-[#004B87]" />
                  <span>Meu Perfil</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openSettings("seguranca")} className="cursor-pointer gap-2 text-xs">
                  <Shield className="h-3.5 w-3.5 text-slate-600" />
                  <span>Alterar Senha</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={async () => {
                    try {
                      await logout();
                      if (onLogout) onLogout();
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  className="cursor-pointer gap-2 text-xs text-red-600 focus:text-red-600 focus:bg-red-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Terminar Sessão</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* ── Main Content ─────────────────────────────────────────────────────── */}
      <main className="flex-1 pb-20 max-w-2xl mx-auto w-full">

        {/* ══ HOME ══════════════════════════════════════════════════════════════ */}
        {activeTab === "home" && (
          <div className="space-y-4 p-4">

            {/* Welcome card — estilo original */}
            <div className="bg-gradient-to-r from-[#3B5998] via-[#5B7BB8] to-[#E07B5F] rounded-2xl p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white mb-1">
                  Bem-vindo, {firstName}!
                </h2>
                <div className="flex flex-col gap-1 mt-1">
                  {courseNames.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <GraduationCap className="h-4 w-4 text-[#8A5E00] flex-shrink-0" />
                      <span className="text-white/90 text-sm">
                        {courseNames.length === 1 ? "Curso" : "Cursos"}:{" "}
                        <span className="font-semibold">{courseNames.join(" · ")}</span>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    <Star className="h-4 w-4 text-[#8A5E00] flex-shrink-0" />
                    <span className="text-white/90 text-sm">
                      Turma: <span className="font-semibold">{studentClass?.name ?? "—"}</span>
                    </span>
                    {studentClass?.schedule && (
                      <span className="text-white/70 text-xs px-2 py-0.5 bg-white/15 rounded-full">
                        {scheduleLabel(studentClass.schedule)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="sm:w-56 flex-shrink-0">
                <div className="flex justify-between text-xs text-white/80 mb-1.5">
                  <span>Progresso Geral</span>
                  <span className="font-semibold text-white">{studentData?.grade != null ? Math.round(Number(studentData.grade) * 10) : 0}%</span>
                </div>
                <div className="w-full bg-white/20 rounded-full h-2.5">
                  <div
                    className="bg-gradient-to-r from-[#FDA803] to-[#FFC24D] h-2.5 rounded-full transition-all"
                    style={{ width: `${studentData?.grade != null ? Math.round(Number(studentData.grade) * 10) : 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Overdue alert */}
            {hasOverdue && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3">
                <div className="h-10 w-10 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-red-800 text-sm">Pagamentos em atraso</p>
                  <p className="text-xs text-red-600 mt-0.5">
                    {paymentInfo.overduePayments.length} pagamento(s) —{" "}
                    {fmt(paymentInfo.overduePayments.reduce((s, p) => s + p.amount, 0))}
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("finance")}
                  className="h-8 px-3 bg-red-600 text-white text-xs font-semibold rounded-xl hover:bg-red-700 transition-colors flex-shrink-0"
                >
                  Ver
                </button>
              </div>
            )}

            {/* Quick actions */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1 mb-3">Ações Rápidas</p>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Financeiro", icon: DollarSign, color: "text-emerald-600", bg: "bg-emerald-50", action: () => setActiveTab("finance") },
                  { label: "Suporte",    icon: HelpCircle, color: "text-purple-600",  bg: "bg-purple-50",  action: () => window.open("https://wa.me/258840000000", "_blank") },
                  { label: "Perfil",     icon: Settings,   color: "text-[#004B87]",   bg: "bg-blue-50",    action: () => openSettings("perfil") },
                ].map((a) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.label}
                      onClick={a.action}
                      className="flex flex-col items-center gap-2 p-4 bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md active:scale-95 transition-all"
                    >
                      <div className={`h-10 w-10 ${a.bg} rounded-xl flex items-center justify-center`}>
                        <Icon className={`h-5 w-5 ${a.color}`} />
                      </div>
                      <span className="text-xs font-semibold text-slate-700">{a.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recent grades preview */}
            {studentGrades.length > 0 && (
              <div>
                <div className="flex items-center justify-between px-1 mb-3">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Últimas Notas</p>
                  <button onClick={() => setActiveTab("grades")} className="text-xs text-[#004B87] font-semibold flex items-center gap-1">
                    Ver todas <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="space-y-2">
                  {studentGrades
                    .slice()
                    .sort((a, b) => b.period_number - a.period_number)
                    .slice(0, 2)
                    .map((g) => {
                      const fg = Number(g.final_grade ?? 0);
                      const sb = statusBadge(g.status);
                      return (
                        <div
                          key={g.period_number}
                          className="bg-white rounded-xl border border-slate-100 p-4 flex items-center gap-4"
                        >
                          <div className={`h-12 w-12 rounded-xl flex items-center justify-center font-bold text-lg flex-shrink-0 ${
                            fg >= 7 ? "bg-emerald-50" : fg >= 5 ? "bg-yellow-50" : "bg-red-50"
                          }`}>
                            <span className={gradeColor(fg)}>
                              {g.final_grade !== null ? Number(g.final_grade).toFixed(1) : "—"}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-slate-800 text-sm">
                              {PERIOD_LABEL[g.period_number] ?? `Período ${g.period_number}`}
                            </p>
                            {g.components_grade != null && g.skills_grade != null && (
                              <p className="text-xs text-slate-400 mt-0.5">
                                Avaliações: {Number(g.components_grade).toFixed(1)} · Skills: {Number(g.skills_grade).toFixed(1)}
                              </p>
                            )}
                          </div>
                          {sb && (
                            <Badge className={`${sb.cls} border text-[10px] flex-shrink-0`}>{sb.label}</Badge>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Academic summary */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="h-7 w-7 bg-[#004B87] rounded-lg flex items-center justify-center">
                  <GraduationCap className="h-3.5 w-3.5 text-white" />
                </div>
                <p className="font-semibold text-slate-800 text-sm">Resumo Académico</p>
              </div>
              <div className="space-y-2">
                {[
                  { label: "Turno",        value: scheduleLabel(studentClass?.schedule) },
                  { label: "Presença",     value: `${studentData?.attendance ?? "—"}%`  },
                  { label: "Média",        value: averageGrade ?? "—"                   },
                  { label: "Mensalidade",  value: fmt(monthlyFee)                       },
                ].map((row) => (
                  <div key={row.label} className="flex justify-between py-1.5 border-b border-slate-50 last:border-0">
                    <span className="text-xs text-slate-500">{row.label}</span>
                    <span className="text-xs font-bold text-slate-700">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══ GRADES ════════════════════════════════════════════════════════════ */}
        {activeTab === "grades" && (
          <div className="space-y-4 p-4">

            {/* Header */}
            <div className="bg-gradient-to-r from-[#FDA803] to-[#FFC24D] rounded-2xl p-5 text-[#0B2B60] shadow-lg">
              <div className="flex items-center gap-2 mb-1">
                <Trophy className="h-5 w-5" />
                <h2 className="text-lg font-bold">Minhas Notas</h2>
              </div>
              <p className="text-yellow-100 text-sm">{studentClass?.name ?? "Sem turma atribuída"}</p>
              {averageGrade && (
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold">{averageGrade}</span>
                  <span className="text-yellow-200 text-sm">/ 10</span>
                  <Badge className={`ml-2 border text-xs ${
                    Number(averageGrade) >= 7 ? "bg-emerald-500/30 text-white border-emerald-300" :
                    Number(averageGrade) >= 5 ? "bg-[#FDA803]/30 text-[#0B2B60] border-yellow-300" :
                    "bg-red-500/30 text-white border-red-300"
                  }`}>
                    {Number(averageGrade) >= 7 ? "Aprovado" : Number(averageGrade) >= 5 ? "Recuperação" : "Reprovado"}
                  </Badge>
                </div>
              )}
            </div>

            {/* No class */}
            {!studentClass && (
              <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
                <Trophy className="h-10 w-10 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-500 font-medium text-sm">Sem turma atribuída</p>
                <p className="text-xs text-slate-400 mt-1">As suas notas aparecem quando for matriculado numa turma</p>
              </div>
            )}

            {/* Loading */}
            {studentClass && gradesLoading && (
              <div className="flex justify-center py-12">
                <Loader2 className="h-7 w-7 text-yellow-500 animate-spin" />
              </div>
            )}

            {/* No grades */}
            {studentClass && !gradesLoading && studentGrades.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
                <BarChart3 className="h-10 w-10 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-500 font-medium text-sm">Ainda sem notas registadas</p>
                <p className="text-xs text-slate-400 mt-1">As suas notas serão publicadas pelo professor</p>
              </div>
            )}

            {/* Grade cards — collapsible per period */}
            {!gradesLoading && studentGrades.length > 0 && (
              <div className="space-y-3">
                {studentGrades
                  .slice()
                  .sort((a, b) => a.period_number - b.period_number)
                  .map((g) => {
                    const fg      = Number(g.final_grade ?? 0);
                    const isExp   = expandedPeriod === g.period_number;
                    const sb      = statusBadge(g.status);
                    const hasComp = g.grade_participation != null || g.grade_homework != null || g.grade_tests != null || g.grade_projects != null;
                    const hasSkil = g.grade_listening != null || g.grade_speaking != null || g.grade_reading != null || g.grade_writing != null;

                    return (
                      <div key={g.period_number} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">

                        {/* Collapsible header */}
                        <button
                          onClick={() => setExpandedPeriod(isExp ? null : g.period_number)}
                          className="w-full flex items-center gap-4 p-4 hover:bg-slate-50 active:bg-slate-100 transition-colors"
                        >
                          <div className={`h-14 w-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                            fg >= 7 ? "bg-emerald-100" : fg >= 5 ? "bg-yellow-100" : "bg-red-100"
                          }`}>
                            <span className={`text-xl font-bold ${gradeColor(fg)}`}>
                              {g.final_grade !== null ? Number(g.final_grade).toFixed(1) : "—"}
                            </span>
                          </div>

                          <div className="flex-1 min-w-0 text-left">
                            <p className="font-semibold text-slate-800 text-sm">
                              {PERIOD_LABEL[g.period_number] ?? `Período ${g.period_number}`}
                            </p>
                            {g.components_grade != null && g.skills_grade != null && (
                              <p className="text-xs text-slate-400 mt-0.5">
                                Avaliações {Number(g.components_grade).toFixed(1)} · Skills {Number(g.skills_grade).toFixed(1)}
                              </p>
                            )}
                            {sb && (
                              <Badge className={`${sb.cls} border text-[10px] mt-1.5 inline-flex`}>{sb.label}</Badge>
                            )}
                          </div>

                          <ChevronRight className={`h-4 w-4 text-slate-400 flex-shrink-0 transition-transform duration-200 ${isExp ? "rotate-90" : ""}`} />
                        </button>

                        {/* Expanded detail */}
                        {isExp && (
                          <div className="border-t border-slate-100 p-4 space-y-5">

                            {/* Assessment components */}
                            {hasComp && (
                              <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                                  Avaliações <span className="text-slate-300 font-normal">(60%)</span>
                                </p>
                                <div className="space-y-3">
                                  {([
                                    { label: "Participação", value: g.grade_participation, weight: "20%", icon: MessageCircle },
                                    { label: "Lição de casa", value: g.grade_homework,     weight: "20%", icon: BookOpen      },
                                    { label: "Provas",        value: g.grade_tests,         weight: "40%", icon: BookMarked   },
                                    { label: "Projetos",      value: g.grade_projects,      weight: "20%", icon: Star         },
                                  ] as { label: string; value: number | null | undefined; weight: string; icon: typeof MessageCircle }[])
                                    .filter((i) => i.value != null)
                                    .map((item) => {
                                      const v    = Number(item.value);
                                      const Icon = item.icon;
                                      return (
                                        <div key={item.label} className="flex items-center gap-2.5">
                                          <Icon className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                                          <span className="text-xs text-slate-600 w-24 flex-shrink-0">{item.label}</span>
                                          <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                                            <div
                                              className={`h-full rounded-full transition-all ${gradeBarColor(v)}`}
                                              style={{ width: `${(v / 10) * 100}%` }}
                                            />
                                          </div>
                                          <span className={`text-xs font-bold w-8 text-right flex-shrink-0 ${gradeColor(v)}`}>
                                            {v.toFixed(1)}
                                          </span>
                                          <span className="text-[10px] text-slate-400 w-7 flex-shrink-0">{item.weight}</span>
                                        </div>
                                      );
                                    })}
                                </div>
                              </div>
                            )}

                            {/* Language skills */}
                            {hasSkil && (
                              <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                                  Habilidades Linguísticas <span className="text-slate-300 font-normal">(40%)</span>
                                </p>
                                <div className="space-y-3">
                                  {([
                                    { label: "Listening",     value: g.grade_listening,     icon: Mic         },
                                    { label: "Speaking",      value: g.grade_speaking,      icon: MessageCircle },
                                    { label: "Reading",       value: g.grade_reading,       icon: Eye         },
                                    { label: "Writing",       value: g.grade_writing,       icon: BookOpen    },
                                    { label: "Grammar",       value: g.grade_grammar,       icon: BookMarked  },
                                    { label: "Vocabulary",    value: g.grade_vocabulary,    icon: Star        },
                                    { label: "Pronunciation", value: g.grade_pronunciation, icon: Mic         },
                                  ] as { label: string; value: number | null | undefined; icon: typeof Mic }[])
                                    .filter((i) => i.value != null)
                                    .map((item) => {
                                      const v    = Number(item.value);
                                      const Icon = item.icon;
                                      return (
                                        <div key={item.label} className="flex items-center gap-2.5">
                                          <Icon className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                                          <span className="text-xs text-slate-600 w-24 flex-shrink-0">{item.label}</span>
                                          <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                                            <div
                                              className={`h-full rounded-full transition-all ${gradeBarColor(v)}`}
                                              style={{ width: `${(v / 10) * 100}%` }}
                                            />
                                          </div>
                                          <span className={`text-xs font-bold w-8 text-right flex-shrink-0 ${gradeColor(v)}`}>
                                            {v.toFixed(1)}
                                          </span>
                                        </div>
                                      );
                                    })}
                                </div>
                              </div>
                            )}

                            {/* Attendance */}
                            {g.attendance != null && (
                              <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Frequência</p>
                                <div className="flex items-center gap-3">
                                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                  <div className="flex-1 bg-slate-100 rounded-full h-2.5 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${Number(g.attendance) >= 75 ? "bg-emerald-500" : "bg-red-500"}`}
                                      style={{ width: `${Math.min(Number(g.attendance), 100)}%` }}
                                    />
                                  </div>
                                  <span className={`text-sm font-bold w-10 text-right flex-shrink-0 ${Number(g.attendance) >= 75 ? "text-emerald-600" : "text-red-600"}`}>
                                    {Number(g.attendance).toFixed(0)}%
                                  </span>
                                </div>
                                {Number(g.attendance) < 75 && (
                                  <p className="text-[10px] text-red-500 mt-1 flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3" /> Frequência abaixo do mínimo (75%)
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Teacher feedback */}
                            {(g.strengths || g.improvements) && (
                              <div className="space-y-2">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Feedback do Professor</p>
                                {g.strengths && (
                                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                                    <p className="text-[10px] font-bold text-emerald-600 uppercase mb-1">Pontos Fortes</p>
                                    <p className="text-xs text-slate-700">{g.strengths}</p>
                                  </div>
                                )}
                                {g.improvements && (
                                  <div className="p-3 bg-yellow-50 rounded-xl border border-yellow-100">
                                    <p className="text-[10px] font-bold text-yellow-600 uppercase mb-1">A Melhorar</p>
                                    <p className="text-xs text-slate-700">{g.improvements}</p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* ══ CLASS ═════════════════════════════════════════════════════════════ */}
        {activeTab === "class" && (
          <div className="space-y-4 p-4">

            {/* Header */}
            <div className="bg-gradient-to-r from-[#004B87] to-[#5B7BB8] rounded-2xl p-5 text-white shadow-lg">
              <div className="flex items-center gap-2 mb-1">
                <Users className="h-5 w-5" />
                <h2 className="text-lg font-bold">Minha Turma</h2>
              </div>
              <p className="text-blue-200 text-sm">Horários e informações da turma</p>
            </div>

            {!studentClass ? (
              <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
                <Users className="h-10 w-10 text-slate-200 mx-auto mb-3" />
                <p className="text-slate-500 font-medium text-sm">Sem turma atribuída</p>
                <p className="text-xs text-slate-400 mt-1">Contacte a secretaria para mais informações</p>
              </div>
            ) : (
              <>
                {/* Class card */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <h3 className="text-xl font-bold text-slate-800">{studentClass.name}</h3>
                      {studentClass.curso && (
                        <p className="text-sm text-slate-500 mt-0.5 flex items-center gap-1.5">
                          <GraduationCap className="h-3.5 w-3.5" />
                          {studentClass.curso}
                        </p>
                      )}
                    </div>
                    <Badge className="bg-emerald-100 text-emerald-700 border border-emerald-200 flex-shrink-0">
                      Activa
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    {([
                      { icon: Clock,    label: "Turno",      value: scheduleLabel(studentClass.schedule)           },
                      { icon: Calendar, label: "Dias",       value: studentClass.schedule_days ?? "—"              },
                      { icon: Clock,    label: "Horário",    value: studentClass.start_time && studentClass.end_time
                          ? `${studentClass.start_time} – ${studentClass.end_time}`
                          : studentClass.start_time ?? "—"                                                          },
                      { icon: Users,    label: "Alunos",     value: studentClass.students
                          ? `${studentClass.students} alunos`
                          : "—"                                                                                      },
                      { icon: TrendingUp, label: "Professor", value: studentClass.teacher_name ?? "A atribuir"     },
                    ] as { icon: typeof Clock; label: string; value: string }[]).map((row) => {
                      const Icon = row.icon;
                      return (
                        <div key={row.label} className="flex items-center gap-3 py-2.5 border-b border-slate-50 last:border-0">
                          <div className="h-8 w-8 bg-slate-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Icon className="h-4 w-4 text-slate-500" />
                          </div>
                          <span className="text-sm text-slate-500 flex-1">{row.label}</span>
                          <span className="text-sm font-semibold text-slate-800 text-right max-w-[55%] truncate">{row.value}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Schedule visual */}
                {studentClass.schedule_days && (
                  <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Horário Semanal</p>
                    <div className="flex gap-2 flex-wrap">
                      {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day) => {
                        const active = studentClass.schedule_days?.toLowerCase().includes(day.toLowerCase()) ||
                          (day === "Seg" && /segunda|seg\b/i.test(studentClass.schedule_days ?? "")) ||
                          (day === "Ter" && /terça|ter\b/i.test(studentClass.schedule_days ?? "")) ||
                          (day === "Qua" && /quarta|qua\b/i.test(studentClass.schedule_days ?? "")) ||
                          (day === "Qui" && /quinta|qui\b/i.test(studentClass.schedule_days ?? "")) ||
                          (day === "Sex" && /sexta|sex\b/i.test(studentClass.schedule_days ?? "")) ||
                          (day === "Sáb" && /sábado|sab\b/i.test(studentClass.schedule_days ?? ""));
                        return (
                          <div key={day} className={`h-10 w-12 rounded-xl flex items-center justify-center text-xs font-semibold transition-colors ${
                            active ? "bg-[#004B87] text-white shadow-sm" : "bg-slate-100 text-slate-400"
                          }`}>
                            {day}
                          </div>
                        );
                      })}
                    </div>
                    {studentClass.start_time && (
                      <p className="text-xs text-slate-500 mt-3 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        {studentClass.start_time}{studentClass.end_time ? ` – ${studentClass.end_time}` : ""}
                        {" · "}{scheduleLabel(studentClass.schedule)}
                      </p>
                    )}
                  </div>
                )}

                {/* Contact */}
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1 mb-3">Contactos</p>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => window.open("https://wa.me/258840000000", "_blank")}
                      className="flex items-center gap-3 p-4 bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md active:scale-95 transition-all text-left"
                    >
                      <div className="h-10 w-10 bg-green-50 rounded-xl flex items-center justify-center flex-shrink-0">
                        <Phone className="h-5 w-5 text-green-600" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-700">Secretaria</p>
                        <p className="text-[10px] text-slate-400">WhatsApp</p>
                      </div>
                    </button>
                    <button
                      onClick={() => openSettings("perfil")}
                      className="flex items-center gap-3 p-4 bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md active:scale-95 transition-all text-left"
                    >
                      <div className="h-10 w-10 bg-blue-50 rounded-xl flex items-center justify-center flex-shrink-0">
                        <Settings className="h-5 w-5 text-[#004B87]" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-700">Configurações</p>
                        <p className="text-[10px] text-slate-400">Perfil e senha</p>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ══ FINANCE ═══════════════════════════════════════════════════════════ */}
        {activeTab === "finance" && (
          <div className="space-y-4 p-4">

            {/* Header */}
            <div className={`rounded-2xl p-5 text-white shadow-lg ${
              hasOverdue ? "bg-gradient-to-r from-red-500 to-red-600" : "bg-gradient-to-r from-emerald-500 to-teal-500"
            }`}>
              <div className="flex items-center gap-2 mb-1">
                <DollarSign className="h-5 w-5" />
                <h2 className="text-lg font-bold">Situação Financeira</h2>
              </div>
              <p className={`text-sm ${hasOverdue ? "text-red-100" : "text-emerald-100"}`}>
                {hasOverdue
                  ? `${paymentInfo.overduePayments.length} pagamento(s) em atraso`
                  : "Tudo em dia! Conta regularizada."}
              </p>
              <div className="mt-3">
                <span className="text-3xl font-bold">{fmt(Math.abs(paymentInfo.currentBalance))}</span>
                <span className={`text-xs ml-2 ${hasOverdue ? "text-red-200" : "text-emerald-200"}`}>
                  {paymentInfo.currentBalance >= 0 ? "crédito disponível" : "em débito"}
                </span>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="h-8 w-8 bg-emerald-50 rounded-xl flex items-center justify-center">
                    <CheckCircle className="h-4 w-4 text-emerald-600" />
                  </div>
                  <span className="text-xs text-slate-500">Total Pago</span>
                </div>
                <p className="text-lg font-bold text-slate-800">{fmt(paymentInfo.totalPaid)}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="h-8 w-8 bg-blue-50 rounded-xl flex items-center justify-center">
                    <CreditCard className="h-4 w-4 text-blue-600" />
                  </div>
                  <span className="text-xs text-slate-500">Mensalidade</span>
                </div>
                <p className="text-lg font-bold text-slate-800">{fmt(monthlyFee)}</p>
              </div>
            </div>

            {/* Payment history */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-slate-500" />
                  <h3 className="font-semibold text-slate-800 text-sm">Histórico de Pagamentos</h3>
                </div>
              </div>
              <div className="divide-y divide-slate-50">
                {paymentInfo.paymentHistory.length === 0 ? (
                  <p className="text-center text-sm text-slate-400 py-8">Nenhum pagamento registado</p>
                ) : (
                  paymentInfo.paymentHistory.slice(0, 5).map((payment) => (
                    <div key={payment.id} className="flex items-center gap-3 px-4 py-3">
                      <div className={`h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        payment.status === "paid" ? "bg-emerald-50" :
                        payment.status === "overdue" ? "bg-red-50" : "bg-yellow-50"
                      }`}>
                        {payment.status === "paid"
                          ? <CheckCircle className="h-4 w-4 text-emerald-600" />
                          : payment.status === "overdue"
                          ? <AlertTriangle className="h-4 w-4 text-red-600" />
                          : <Clock className="h-4 w-4 text-yellow-600" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-700 truncate">{payment.monthReference}</p>
                        <p className="text-xs text-slate-400 truncate">{payment.description}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-sm font-bold text-slate-800">{fmt(payment.amount)}</p>
                        <p className={`text-[10px] font-medium ${
                          payment.status === "paid" ? "text-emerald-600" :
                          payment.status === "overdue" ? "text-red-600" : "text-yellow-600"
                        }`}>
                          {payment.status === "paid" ? "Pago" : payment.status === "overdue" ? "Atrasado" : "Pendente"}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="p-4">
                <button
                  onClick={() => setPaymentModal(true)}
                  className="w-full py-3 rounded-xl border-2 border-[#004B87]/20 text-[#004B87] text-sm font-semibold hover:bg-[#004B87] hover:text-white transition-all"
                >
                  Ver Histórico Completo
                </button>
              </div>
            </div>

            {/* Payment methods */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Como Pagar</p>
              <div className="space-y-2">
                {[
                  { icon: Phone,      label: "M-Pesa / E-Mola",       desc: "Carteira móvel",            color: "text-green-600", bg: "bg-green-50"  },
                  { icon: CreditCard, label: "Transferência Bancária", desc: "Para conta Bright Minds",           color: "text-blue-600",  bg: "bg-blue-50"   },
                  { icon: MapPin,     label: "Pagamento Presencial",   desc: "Na secretaria da escola",   color: "text-purple-600",bg: "bg-purple-50" },
                ].map((m) => {
                  const Icon = m.icon;
                  return (
                    <div key={m.label} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
                      <div className={`h-8 w-8 ${m.bg} rounded-lg flex items-center justify-center flex-shrink-0`}>
                        <Icon className={`h-4 w-4 ${m.color}`} />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-700">{m.label}</p>
                        <p className="text-xs text-slate-400">{m.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ══ PROFILE ═══════════════════════════════════════════════════════════ */}
        {activeTab === "profile" && (
          <div className="space-y-4 p-4">

            {/* Avatar card */}
            <div className="bg-gradient-to-br from-[#004B87] to-[#0066B3] rounded-2xl p-5 text-white shadow-lg">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 bg-white/20 rounded-2xl flex items-center justify-center text-2xl font-bold flex-shrink-0 shadow-inner">
                  {firstName.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg font-bold truncate">{fullName}</h2>
                  <p className="text-blue-200 text-sm font-mono">@{user?.username ?? "—"}</p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <Badge className="bg-white/20 text-white border-white/30 border text-[10px]">
                      <GraduationCap className="h-3 w-3 mr-1" /> Estudante
                    </Badge>
                    {courseNames[0] && (
                      <Badge className="bg-white/20 text-white border-white/30 border text-[10px]">
                        {courseNames[0]}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Academic info */}
            {(courseNames.length > 0 || studentClass) && (
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Informação Académica</p>
                <div className="space-y-1">
                  {courseNames.map((name, i) => (
                    <div key={i} className="flex items-center gap-3 py-2.5 border-b border-slate-50">
                      <div className="h-8 w-8 bg-blue-50 rounded-lg flex items-center justify-center flex-shrink-0">
                        <GraduationCap className="h-4 w-4 text-[#004B87]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-slate-400">Curso</p>
                        <p className="text-sm font-semibold text-slate-700 truncate">{name}</p>
                      </div>
                    </div>
                  ))}
                  {studentClass && (
                    <div className="flex items-center gap-3 py-2.5">
                      <div className="h-8 w-8 bg-slate-100 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Users className="h-4 w-4 text-slate-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-slate-400">Turma</p>
                        <p className="text-sm font-semibold text-slate-700">{studentClass.name}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Settings menu */}
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1 mb-3">Conta & Configurações</p>
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                {[
                  { icon: User,          label: "Meu Perfil", desc: "Ver e editar dados pessoais", color: "text-[#004B87]",   bg: "bg-blue-50",   action: () => openSettings("perfil")                              },
                  { icon: Shield,        label: "Segurança",  desc: "Alterar senha da conta",      color: "text-yellow-600",  bg: "bg-yellow-50",  action: () => openSettings("seguranca")                           },
                  { icon: GraduationCap, label: "Académico",  desc: "Níveis e progressão",         color: "text-purple-600", bg: "bg-purple-50", action: () => openSettings("academico")                           },
                  { icon: HelpCircle,    label: "Suporte",    desc: "Falar com a secretaria",      color: "text-green-600",  bg: "bg-green-50",  action: () => window.open("https://wa.me/258840000000", "_blank") },
                ].map((item, idx, arr) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      onClick={item.action}
                      className={`w-full flex items-center gap-4 px-4 py-4 hover:bg-slate-50 active:bg-slate-100 transition-colors text-left ${
                        idx < arr.length - 1 ? "border-b border-slate-100" : ""
                      }`}
                    >
                      <div className={`h-10 w-10 ${item.bg} rounded-xl flex items-center justify-center flex-shrink-0`}>
                        <Icon className={`h-5 w-5 ${item.color}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-700">{item.label}</p>
                        <p className="text-xs text-slate-400">{item.desc}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-300 flex-shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* App info */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 bg-white rounded-xl flex items-center justify-center overflow-hidden">
                  <img src="/logo-mark.png" alt="Bright Minds" className="h-full w-full object-contain" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-700">Bright Minds Portal</p>
                  <p className="text-xs text-slate-400">Versão 2.0 · 2026</p>
                </div>
              </div>
              <Zap className="h-4 w-4 text-slate-300" />
            </div>

            {/* Logout */}
            <button
              onClick={async () => { try { await logout(); if (onLogout) onLogout(); } catch (e) { console.error(e); } }}
              className="w-full flex items-center justify-center gap-2 py-4 bg-red-50 border border-red-200 rounded-2xl text-red-600 font-semibold text-sm hover:bg-red-100 active:bg-red-200 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Terminar Sessão
            </button>

            <div className="h-2" />
          </div>
        )}

      </main>

      {/* ── Bottom Navigation ─────────────────────────────────────────────────── */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-sm border-t border-slate-200 shadow-2xl">
        <div className="max-w-2xl mx-auto">
          <div className="flex">
            {NAV.map((tab) => {
              const Icon     = tab.icon;
              const isActive = activeTab === tab.id;
              const hasAlert = tab.id === "finance" && hasOverdue;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 flex flex-col items-center justify-center gap-1 py-3 px-1 relative transition-colors ${
                    isActive ? "text-[#004B87]" : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  {hasAlert && (
                    <span className="absolute top-2.5 right-[calc(50%-10px)] h-2 w-2 bg-red-500 rounded-full ring-2 ring-white" />
                  )}
                  <Icon className={`h-5 w-5 transition-transform ${isActive ? "scale-110" : ""}`} strokeWidth={isActive ? 2.5 : 1.5} />
                  <span className={`text-[10px] transition-all ${isActive ? "font-bold text-[#004B87]" : "font-medium"}`}>
                    {tab.label}
                  </span>
                  {isActive && (
                    <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-[#004B87] rounded-full" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* ── Modals ────────────────────────────────────────────────────────────── */}
      <StudentFinanceModal
        isOpen={paymentModal}
        onClose={() => setPaymentModal(false)}
        studentPaymentInfo={paymentInfo}
      />
      <StudentSettingsModal
        isOpen={settingsModal}
        initialTab={settingsTab}
        onClose={() => { setSettingsModal(false); setSettingsTab("perfil"); }}
      />
    </div>
  );
}
