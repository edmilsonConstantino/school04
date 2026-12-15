import { useState, useEffect } from "react";
import { useAuthStore } from "@/store/authStore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BookOpen,
  Users,
  FileText,
  Upload,
  Calendar,
  LogOut,
  GraduationCap,
  BarChart3,
  Bell,
  Plus,
  CheckSquare,
  TrendingUp,
  Settings,
  Lock,
  Loader2,
  Send,
  Mail,
  Trash2,
  ExternalLink,
  ChevronDown
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { StudentList } from "@/components/Students/StudentList";
import { ClassModal } from "@/components/shared/CreateClassModal";
import { StudentModal } from "@/components/Students/StudentModal";
import { StudentProfileModal } from "@/components/Students/StudentProfileModal";
import { CreateAssignmentModal } from "@/components/shared/CreateAssignmentModal";
import { AttendanceModal } from "@/components/shared/AttendanceModal";
import { AnnouncementModal } from "@/components/shared/AnnouncementModal";
import { UploadMaterialModal } from "@/components/shared/UploadMaterialModal";
import { GradeManagementModal } from "@/components/shared/GradeManagementModal";
import { ChangePasswordModal } from "@/components/shared/ChangePasswordModal";
import { ClassList } from "@/components/Classes/ClassList";
import { useAssignmentData } from "@/hooks/useData";
import { Class, Student, Permission, Assignment, Announcement, Material } from "@/types";
import classService, { Class as ServiceClass } from "@/services/classService";
import gradeService from "@/services/gradeService";
import { toast } from "sonner";

interface TeacherDashboardProps {
  onLogout?: () => void;
}

export function TeacherDashboard({ onLogout }: TeacherDashboardProps) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  
  const displayName = user
    ? (user.nome || '').trim() ||
      `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
      user.username || 'Docente'
    : 'Docente';
  const firstName = displayName.split(/\s+/)[0];
  
  const teacherId = user?.id ?? 0;

  const { assignments, addAssignment } = useAssignmentData();

  // Dados reais da API
  const [teacherClasses, setTeacherClasses] = useState<ServiceClass[]>([]);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [isLoadingClasses, setIsLoadingClasses] = useState(false);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [changePasswordModal, setChangePasswordModal] = useState(false);

  const [activeTab, setActiveTab] = useState("dashboard");

  // Carregar turmas do professor da API
  useEffect(() => {
    if (!teacherId) return;
    const loadTeacherClasses = async () => {
      setIsLoadingClasses(true);
      try {
        const classes = await classService.getByTeacher(teacherId);
        setTeacherClasses(classes);

        // Carregar estudantes de todas as turmas
        setIsLoadingStudents(true);
        const studentsMap: Student[] = [];
        for (const cls of classes) {
          if (!cls.id) continue;
          try {
            const classStudents = await classService.getClassStudents(cls.id);
            classStudents.forEach((s: Record<string, unknown>) => {
              if (!studentsMap.find(st => st.id === (s.id as number))) {
                studentsMap.push({
                  id: s.id as number,
                  name: (s.nome || s.name || '') as string,
                  email: (s.email || '') as string,
                  phone: (s.telefone || s.phone || '') as string,
                  classId: cls.id!,
                  className: cls.name,
                  grade: Number(s.nota_final) || 0,
                  attendance: Number(s.frequencia) || 0,
                  status: ((s.status as string) === 'ativo' ? 'active' : 'inactive') as Student['status'],
                  enrollmentDate: (s.data_matricula || '') as string
                });
              }
            });
          } catch {
            // Silently skip classes with no students
          }
        }
        setAllStudents(studentsMap);
      } catch (error) {
        console.error('Erro ao carregar turmas:', error);
      } finally {
        setIsLoadingClasses(false);
        setIsLoadingStudents(false);
      }
    };
    loadTeacherClasses();
  }, [teacherId]);
  
  const [studentModal, setStudentModal] = useState({
    isOpen: false,
    className: "",
    classId: 0,
    students: [] as Student[]
  });
  
  const [classModal, setClassModal] = useState({
    isOpen: false,
    classData: null as Class | null,
    isCreating: false
  });
  
  const [createAssignmentModal, setCreateAssignmentModal] = useState(false);
  const [attendanceModal, setAttendanceModal] = useState(false);
  const [announcementModal, setAnnouncementModal] = useState(false);
  const [uploadMaterialModal, setUploadMaterialModal] = useState(false);
  const [gradeModal, setGradeModal] = useState({
    isOpen: false,
    classData: null as Class | null,
    students: [] as Student[]
  });

  const [selectedStudentProfile, setSelectedStudentProfile] = useState<Student | null>(null);
  const [isStudentProfileOpen, setIsStudentProfileOpen] = useState(false);

  const [messageModal, setMessageModal] = useState<{
    isOpen: boolean;
    recipient: Student | null;
    subject: string;
    body: string;
  }>({
    isOpen: false,
    recipient: null,
    subject: '',
    body: '',
  });

  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);

  const [announcements, setAnnouncements] = useState<Announcement[]>(() => {
    try {
      const saved = localStorage.getItem(`bm_teacher_announcements_${teacherId}`);
      return saved ? (JSON.parse(saved) as Announcement[]) : [];
    } catch {
      return [];
    }
  });

  const [materials, setMaterials] = useState<Material[]>(() => {
    try {
      const saved = localStorage.getItem(`bm_teacher_materials_${teacherId}`);
      return saved ? (JSON.parse(saved) as Material[]) : [];
    } catch {
      return [];
    }
  });

  const teacherPermissions: Permission = {
    canEdit: true,
    canDelete: false,
    canAdd: true,
    canViewDetails: true
  };

  const avgAttendance = allStudents.length > 0
    ? Math.round(allStudents.reduce((sum, s) => sum + (s.attendance || 0), 0) / allStudents.length)
    : 0;

  const dashboardStats = {
    totalClasses: teacherClasses.length,
    totalStudents: allStudents.length,
    pendingAssignments: assignments.reduce((sum, a) => sum + (a.total - a.submissions), 0),
    nextClass: teacherClasses.length > 0 ? teacherClasses[0].name : "Nenhuma"
  };

  const mapApiStudents = (apiStudents: Record<string, unknown>[], classItem: Class): Student[] =>
    apiStudents.map((s) => ({
      id: Number(s.id),
      name: String(s.nome || s.name || ''),
      email: String(s.email || ''),
      phone: String(s.telefone || s.phone || ''),
      classId: classItem.id,
      className: classItem.name,
      grade: Number(s.nota_final) || 0,
      attendance: Number(s.frequencia) || 0,
      status: (String(s.status) === 'ativo' ? 'active' : 'inactive') as Student['status'],
      enrollmentDate: String(s.data_matricula || ''),
    }));

  const handleViewStudents = async (classItem: Class) => {
    try {
      const apiStudents = await classService.getClassStudents(classItem.id);
      const mappedStudents = mapApiStudents(apiStudents as Record<string, unknown>[], classItem);
      setStudentModal({
        isOpen: true,
        className: classItem.name,
        classId: classItem.id,
        students: mappedStudents
      });
    } catch {
      toast.error('Erro ao carregar estudantes da turma');
    }
  };

  const handleManageClass = (classItem: Class) => {
    setClassModal({
      isOpen: true,
      classData: classItem,
      isCreating: false
    });
  };

  const handleSaveClass = async (classData: Partial<Class>) => {
    if (classModal.classData?.id) {
      try {
        await classService.update(classModal.classData.id, classData as Partial<ServiceClass>);
        const updated = await classService.getByTeacher(teacherId);
        setTeacherClasses(updated);
        toast.success('Turma atualizada com sucesso!');
      } catch {
        toast.error('Erro ao atualizar turma');
      }
    }
  };

  const handleLaunchGrades = async (classItem: Class) => {
    try {
      const apiStudents = await classService.getClassStudents(classItem.id);
      const mapped = mapApiStudents(apiStudents as Record<string, unknown>[], classItem);
      setGradeModal({
        isOpen: true,
        classData: classItem,
        students: mapped
      });
    } catch {
      toast.error('Erro ao carregar estudantes');
    }
  };

  const handleSaveGrades = async (gradeData: {
    classId: number;
    period: string;
    grades: Array<{ studentId: number; finalGrade: number }>;
  }) => {
    const scoreMap = new Map(gradeData.grades.map((g) => [g.studentId, g.finalGrade]));
    setAllStudents((prev) =>
      prev.map((s) =>
        s.classId === gradeData.classId && scoreMap.has(s.id)
          ? { ...s, grade: scoreMap.get(s.id) ?? s.grade }
          : s
      )
    );
    setStudentModal((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        scoreMap.has(s.id) ? { ...s, grade: scoreMap.get(s.id) ?? s.grade } : s
      ),
    }));
  };

  const handleSendEmailToAll = () => {
    setMessageModal({
      isOpen: true,
      recipient: null,
      subject: '',
      body: '',
    });
  };

  const handleChatWithStudent = (student: Student) => {
    setMessageModal({
      isOpen: true,
      recipient: student,
      subject: '',
      body: '',
    });
  };

  const handleViewStudentProfile = (student: Student) => {
    setSelectedStudentProfile(student);
    setIsStudentProfileOpen(true);
  };

  const handleCreateAssignment = (assignmentData: Omit<Assignment, 'id'>) => {
    addAssignment(assignmentData);
    toast.success(`Trabalho "${assignmentData.title}" criado com sucesso!`);
  };

  const handleSaveAttendance = async (attendanceData: {
    classId: number;
    date: string;
    records: Array<{
      studentId: number;
      studentName: string;
      status: 'present' | 'absent' | 'late';
      notes?: string;
    }>;
  }) => {
    const scoreOf = (status: 'present' | 'absent' | 'late') =>
      status === 'present' ? 100 : status === 'late' ? 75 : 0;

    // Persist local session history
    try {
      const storageKey = `bm_teacher_attendance_${teacherId}`;
      const existing = JSON.parse(localStorage.getItem(storageKey) || '[]') as Array<typeof attendanceData>;
      localStorage.setItem(storageKey, JSON.stringify([attendanceData, ...existing].slice(0, 50)));
    } catch {
      // Ignore storage quota issues
    }

    // Update attendance in grade records without overwriting existing grade components
    try {
      const existingGrades = await gradeService.getByClass(attendanceData.classId, 1);
      await Promise.all(
        attendanceData.records.map((rec) => {
          const current = existingGrades.find((g) => g.student_id === rec.studentId);
          const sessionPct = scoreOf(rec.status);
          const nextAttendance =
            current?.attendance != null
              ? Math.round((Number(current.attendance) + sessionPct) / 2)
              : sessionPct;

          return gradeService.save({
            ...(current ?? {}),
            class_id: attendanceData.classId,
            student_id: rec.studentId,
            period_number: 1,
            attendance: nextAttendance,
          });
        })
      );
    } catch {
      // Keep local state updated even if grade persistence fails
    }

    const recordMap = new Map(attendanceData.records.map((r) => [r.studentId, r]));
    setAllStudents((prev) =>
      prev.map((s) => {
        const rec = recordMap.get(s.id);
        if (!rec || s.classId !== attendanceData.classId) return s;
        const pct = scoreOf(rec.status);
        const updatedPct = s.attendance > 0 ? Math.round((s.attendance + pct) / 2) : pct;
        return { ...s, attendance: updatedPct };
      })
    );

    const presentCount = attendanceData.records.filter((r) => r.status === 'present').length;
    const lateCount = attendanceData.records.filter((r) => r.status === 'late').length;
    const absentCount = attendanceData.records.filter((r) => r.status === 'absent').length;
    toast.success(
      `Presença guardada: ${presentCount} presente(s), ${lateCount} atrasado(s), ${absentCount} ausente(s).`
    );
  };

  const handleCreateAnnouncement = (announcementData: Omit<Announcement, 'id'>) => {
    const created: Announcement = {
      ...announcementData,
      id: Date.now(),
    };
    setAnnouncements((prev) => {
      const next = [created, ...prev];
      try {
        localStorage.setItem(`bm_teacher_announcements_${teacherId}`, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    toast.success(`Aviso "${announcementData.title}" publicado com sucesso!`);
  };

  const handleUploadMaterial = (materialData: Omit<Material, 'id'>) => {
    const created: Material = {
      ...materialData,
      id: Date.now(),
    };
    setMaterials((prev) => {
      const next = [created, ...prev];
      try {
        localStorage.setItem(`bm_teacher_materials_${teacherId}`, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    toast.success(`Material "${materialData.title}" adicionado com sucesso!`);
  };

  const handleRemoveMaterial = (id: number) => {
    setMaterials((prev) => {
      const next = prev.filter((m) => m.id !== id);
      try {
        localStorage.setItem(`bm_teacher_materials_${teacherId}`, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    toast.success("Material removido da lista.");
  };

  const handleSendMessageSubmit = () => {
    if (!messageModal.body.trim()) {
      toast.error("Escreva uma mensagem antes de enviar.");
      return;
    }
    const targetCount = messageModal.recipient ? 1 : allStudents.length;
    const targetLabel = messageModal.recipient
      ? messageModal.recipient.name
      : `${targetCount} estudante(s)`;
    toast.success(`Mensagem enviada para ${targetLabel}!`);
    setMessageModal({ isOpen: false, recipient: null, subject: '', body: '' });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      {/* Header estilizado - Responsivo */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center gap-4 h-14 sm:h-16">
            {/* Logo e Título */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl border border-slate-200/80 bg-white flex items-center justify-center overflow-hidden shadow-xs shrink-0">
                <img src="/logo-mark.png" alt="Bright Minds Logo" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-[#004B87] tracking-tight leading-none truncate">
                  Bright Minds
                </h1>
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium leading-none mt-1 truncate">
                  Portal do Docente
                </p>
              </div>
            </div>

            {/* Ações e Conta */}
            <div className="flex items-center gap-2 shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Menu da conta do docente"
                    className="flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-white hover:bg-slate-50 pl-1 pr-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004B87]/30"
                  >
                    <span className="h-7 w-7 sm:h-8 sm:w-8 bg-[#004B87] rounded-full flex items-center justify-center font-bold text-white text-xs shrink-0">
                      {displayName.charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden sm:flex flex-col items-start text-left max-w-[160px]">
                      <span className="font-semibold text-slate-800 text-xs leading-tight truncate w-full">
                        {displayName}
                      </span>
                      <span className="text-[10px] text-slate-500 leading-tight">
                        Docente
                      </span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="py-2">
                    <p className="text-xs font-bold text-slate-800 truncate">{displayName}</p>
                    <p className="text-[11px] font-normal text-slate-500 truncate">
                      {user?.email || 'Portal do Docente'}
                    </p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setActiveTab('settings')} className="cursor-pointer gap-2 text-xs">
                    <Settings className="h-3.5 w-3.5 text-[#004B87]" />
                    <span>Definições da Conta</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setChangePasswordModal(true)} className="cursor-pointer gap-2 text-xs">
                    <Lock className="h-3.5 w-3.5 text-slate-600" />
                    <span>Alterar Senha</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={async () => {
                      try {
                        await logout();
                        if (onLogout) onLogout();
                      } catch (e) {
                        console.error('Logout falhou', e);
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
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-8 pb-20 lg:pb-8">
        {/* Welcome Section — desktop */}
        <div className="hidden lg:block mb-8 bg-gradient-to-r from-[#3B5998] via-[#5B7BB8] to-[#E07B5F] rounded-2xl p-8 shadow-lg">
          <h2 className="text-3xl font-bold text-white mb-2">
            Painel Do {displayName}!
          </h2>
          <p className="text-white/90 text-sm">
            Gerencie estudantes, turmas e atividades de forma eficiente.
          </p>
        </div>

        {/* Welcome Section — mobile (compact, same style as student portal) */}
        <div className="lg:hidden mb-4 bg-gradient-to-r from-[#3B5998] via-[#5B7BB8] to-[#E07B5F] rounded-2xl p-5 shadow-lg flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white leading-tight">
              Olá, {firstName}!
            </h2>
            <p className="text-white/80 text-xs mt-0.5 flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-[#8A5E00]" />
              {dashboardStats.totalClasses} turma(s) · {dashboardStats.totalStudents} estudante(s)
            </p>
          </div>
          <div className="flex-shrink-0">
            <div className="h-12 w-12 bg-white/20 rounded-2xl flex items-center justify-center text-xl font-bold text-white shadow-inner">
              {displayName.charAt(0).toUpperCase()}
            </div>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          {/* Desktop Tabs */}
          <TabsList className="hidden lg:grid w-full grid-cols-6 h-auto p-1">
            <TabsTrigger value="dashboard" className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              <span>Dashboard</span>
            </TabsTrigger>
            <TabsTrigger value="classes" className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              <span>Turmas</span>
            </TabsTrigger>
            <TabsTrigger value="students" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              <span>Estudantes</span>
            </TabsTrigger>
            <TabsTrigger value="assignments" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              <span>Trabalhos</span>
            </TabsTrigger>
            <TabsTrigger value="materials" className="flex items-center gap-2">
              <Upload className="h-4 w-4" />
              <span>Materiais</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              <span>Definições</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-4 lg:space-y-6">

            {/* Mobile: gradient section header */}
            <div className="lg:hidden bg-gradient-to-r from-[#004B87] to-[#0066B3] rounded-2xl p-5 text-white shadow-lg">
              <div className="flex items-center gap-2 mb-1">
                <BarChart3 className="h-5 w-5" />
                <h2 className="text-lg font-bold">Início</h2>
              </div>
              <p className="text-blue-200 text-sm">Visão geral das suas actividades</p>
            </div>

            {/* Stats — 2 cols on mobile, 4 on desktop */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-6">
              {[
                { icon: BookOpen,  label: "Turmas Ativas",     value: dashboardStats.totalClasses,  sub: "Turmas a leccionar", color: "text-[#004B87]",   bg: "bg-blue-50",    border: "border-l-[#004B87]"  },
                { icon: Users,     label: "Total Estudantes",  value: dashboardStats.totalStudents, sub: "Matriculados",       color: "text-[#8A5E00]",   bg: "bg-yellow-50",  border: "border-l-[#FDA803]"  },
                { icon: FileText,  label: "Trabalhos",         value: assignments.length,           sub: "Criados",            color: "text-yellow-600",   bg: "bg-yellow-50",   border: "border-l-yellow-500"  },
                { icon: Calendar,  label: "Próxima Aula",      value: dashboardStats.nextClass,     sub: "Turma agendada",     color: "text-emerald-600", bg: "bg-emerald-50", border: "border-l-emerald-500" },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className={`bg-white rounded-2xl border border-slate-100 border-l-4 ${stat.border} shadow-sm p-4 lg:p-5`}>
                    <div className={`h-8 w-8 ${stat.bg} rounded-xl flex items-center justify-center mb-3 lg:hidden`}>
                      <Icon className={`h-4 w-4 ${stat.color}`} />
                    </div>
                    <div className={`hidden lg:flex items-center gap-2 mb-2 text-base font-semibold`}>
                      <Icon className={`h-5 w-5 ${stat.color}`} />
                      {stat.label}
                    </div>
                    <div className={`text-2xl lg:text-3xl font-bold ${stat.color}`}>{stat.value}</div>
                    <p className="text-xs text-slate-500 mt-0.5">{stat.sub}</p>
                    <p className="text-[10px] text-slate-400 lg:hidden mt-0.5">{stat.label}</p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
              {/* Resumo da semana */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 lg:p-5">
                <div className="flex items-center gap-2 mb-4">
                  <div className="h-7 w-7 bg-[#004B87] rounded-lg flex items-center justify-center">
                    <TrendingUp className="h-3.5 w-3.5 text-white" />
                  </div>
                  <p className="font-semibold text-slate-800 text-sm lg:text-base">Resumo da Semana</p>
                </div>
                <div className="space-y-3">
                  {[
                    { label: "Turmas atribuídas",  value: String(teacherClasses.length), color: "text-[#004B87]"   },
                    { label: "Trabalhos criados",  value: String(assignments.length),    color: "text-emerald-600" },
                    { label: "Presença média",     value: avgAttendance > 0 ? `${avgAttendance}%` : "—", color: "text-[#004B87]" },
                    { label: "Materiais enviados", value: String(materials.length),      color: "text-[#8A5E00]"   },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between items-center py-1.5 border-b border-slate-50 last:border-0">
                      <span className="text-sm text-slate-500">{row.label}</span>
                      <span className={`text-sm font-bold tabular-nums ${row.color}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Ações Rápidas */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 lg:p-5">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Ações Rápidas</p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Criar Trabalho",   Icon: Plus,        color: "text-[#004B87]", bg: "bg-blue-50",    action: () => setCreateAssignmentModal(true) },
                    { label: "Marcar Presença",  Icon: CheckSquare, color: "text-emerald-600",bg: "bg-emerald-50",action: () => setAttendanceModal(true) },
                    { label: "Criar Aviso",       Icon: Bell,        color: "text-[#8A5E00]", bg: "bg-yellow-50",  action: () => setAnnouncementModal(true) },
                    { label: "Upload Material",  Icon: Upload,      color: "text-purple-600", bg: "bg-purple-50",  action: () => setUploadMaterialModal(true) },
                  ].map((a) => (
                    <button
                      key={a.label}
                      onClick={a.action}
                      className="flex flex-col items-center gap-2 p-3 bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md active:scale-95 transition-all"
                    >
                      <div className={`h-10 w-10 ${a.bg} rounded-xl flex items-center justify-center`}>
                        <a.Icon className={`h-5 w-5 ${a.color}`} />
                      </div>
                      <span className="text-xs font-semibold text-slate-700 text-center leading-tight">{a.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {announcements.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 lg:p-5">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Avisos Publicados</p>
                  <span className="text-xs text-slate-400">{announcements.length} aviso(s)</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {announcements.slice(0, 4).map((ann) => (
                    <div key={ann.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 truncate">{ann.title}</p>
                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{ann.content}</p>
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        {new Date(ann.date).toLocaleDateString('pt-PT')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="classes" className="space-y-4 lg:space-y-6">
            {/* Mobile: gradient section header */}
            <div className="lg:hidden bg-gradient-to-r from-[#004B87] to-[#0066B3] rounded-2xl p-5 text-white shadow-lg">
              <div className="flex items-center gap-2 mb-1">
                <BookOpen className="h-5 w-5" />
                <h2 className="text-lg font-bold">Minhas Turmas</h2>
              </div>
              <p className="text-blue-200 text-sm">{dashboardStats.totalClasses} turma(s) atribuída(s)</p>
            </div>

            {isLoadingClasses ? (
              <div className="flex flex-col items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-[#004B87] mb-3" />
                <p className="text-slate-500">Carregando turmas...</p>
              </div>
            ) : teacherClasses.length === 0 ? (
              <Card className="shadow-elegant">
                <CardContent className="flex flex-col items-center justify-center py-16">
                  <BookOpen className="h-12 w-12 text-slate-300 mb-4" />
                  <h3 className="text-lg font-semibold text-slate-600 mb-1">Nenhuma turma atribuída</h3>
                  <p className="text-sm text-slate-400">Você ainda não possui turmas associadas ao seu perfil.</p>
                </CardContent>
              </Card>
            ) : (
              <ClassList
                classes={teacherClasses as unknown as Class[]}
                permissions={teacherPermissions}
                currentUserRole="teacher"
                onViewStudents={handleViewStudents}
                onManageClass={handleManageClass}
                onCreateClass={() => {}}
                onAddStudentToClass={() => {}}
                onLaunchGrades={handleLaunchGrades}
              />
            )}
          </TabsContent>

          <TabsContent value="students" className="space-y-4 lg:space-y-6">
            {/* Mobile: gradient section header */}
            <div className="lg:hidden bg-gradient-to-r from-[#004B87] to-[#0066B3] rounded-2xl p-5 text-white shadow-lg">
              <div className="flex items-center gap-2 mb-1">
                <Users className="h-5 w-5" />
                <h2 className="text-lg font-bold">Estudantes</h2>
              </div>
              <p className="text-blue-200 text-sm">{dashboardStats.totalStudents} estudante(s) nas suas turmas</p>
            </div>

            {isLoadingStudents ? (
              <div className="flex flex-col items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-[#004B87] mb-3" />
                <p className="text-slate-500">Carregando estudantes...</p>
              </div>
            ) : (
              <StudentList
                students={allStudents}
                permissions={teacherPermissions}
                currentUserRole="teacher"
                showClassInfo={true}
                onSendEmailToAll={handleSendEmailToAll}
                onViewStudentProfile={handleViewStudentProfile}
              />
            )}
          </TabsContent>

          <TabsContent value="assignments" className="space-y-4 lg:space-y-6">

            {/* Mobile: gradient section header + create button */}
            <div className="lg:hidden bg-gradient-to-r from-[#FDA803] to-[#FDA803] rounded-2xl p-5 text-[#0B2B60] shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <FileText className="h-5 w-5" />
                    <h2 className="text-lg font-bold">Trabalhos</h2>
                  </div>
                  <p className="text-yellow-100 text-sm">{assignments.length} trabalho(s) criado(s)</p>
                </div>
                <button
                  onClick={() => setCreateAssignmentModal(true)}
                  className="h-10 w-10 bg-white/20 hover:bg-white/30 rounded-xl flex items-center justify-center transition-colors flex-shrink-0"
                >
                  <Plus className="h-5 w-5 text-white" />
                </button>
              </div>
            </div>

            {/* Desktop: header + button */}
            <div className="hidden lg:flex justify-between items-center">
              <h3 className="text-lg font-semibold">Trabalhos e Atividades</h3>
              <Button
                variant="outline"
                onClick={() => setCreateAssignmentModal(true)}
                className="bg-[#004B87] hover:bg-[#003868] text-white border-0"
              >
                <FileText className="h-4 w-4 mr-2" />
                Criar Trabalho
              </Button>
            </div>

            {/* Assignment cards */}
            <div className="space-y-3">
              {assignments.map((assignment) => {
                const pct = assignment.total > 0 ? Math.round((assignment.submissions / assignment.total) * 100) : 0;
                return (
                  <div key={assignment.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                    {/* Card header */}
                    <div className="px-4 pt-4 pb-3 border-b border-slate-50">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-slate-800 text-sm truncate">{assignment.title}</p>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">{assignment.class}</p>
                        </div>
                        <span className="flex-shrink-0 text-[10px] font-semibold px-2 py-1 bg-yellow-50 text-yellow-700 border border-yellow-100 rounded-full">
                          Prazo: {new Date(assignment.dueDate).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    </div>
                    {/* Stats row */}
                    <div className="px-4 py-3 flex items-center gap-4">
                      <div className="flex items-center gap-4 flex-1">
                        <div className="text-center">
                          <p className="text-xl font-bold text-[#004B87]">{assignment.submissions}</p>
                          <p className="text-[10px] text-slate-400">Entregues</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xl font-bold text-slate-400">{assignment.total}</p>
                          <p className="text-[10px] text-slate-400">Total</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xl font-bold text-[#8A5E00]">{assignment.total - assignment.submissions}</p>
                          <p className="text-[10px] text-slate-400">Pendentes</p>
                        </div>
                        {/* Progress bar */}
                        <div className="flex-1 hidden sm:block">
                          <div className="w-full bg-slate-100 rounded-full h-2">
                            <div
                              className="bg-gradient-to-r from-[#004B87] to-[#FDA803] h-2 rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5 text-right">{pct}% entregues</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedAssignment(assignment)}
                        className="flex-shrink-0 px-3 py-2 rounded-xl border-2 border-[#004B87]/20 text-[#004B87] text-xs font-semibold hover:bg-[#004B87] hover:text-white transition-all"
                      >
                        Ver Entregas
                      </button>
                    </div>
                  </div>
                );
              })}

              {assignments.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
                  <FileText className="h-10 w-10 text-slate-200 mx-auto mb-3" />
                  <p className="text-slate-500 font-medium text-sm">Sem trabalhos criados</p>
                  <button
                    onClick={() => setCreateAssignmentModal(true)}
                    className="mt-4 px-4 py-2 bg-gradient-to-r from-[#004B87] to-[#0066B3] text-white text-sm font-semibold rounded-xl hover:opacity-90 transition-opacity"
                  >
                    Criar primeiro trabalho
                  </button>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="materials" className="space-y-4 lg:space-y-6">

            {/* Mobile: gradient section header */}
            <div className="lg:hidden bg-gradient-to-r from-purple-600 to-[#004B87] rounded-2xl p-5 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Upload className="h-5 w-5" />
                    <h2 className="text-lg font-bold">Materiais</h2>
                  </div>
                  <p className="text-purple-200 text-sm">Envie conteúdos para as suas turmas</p>
                </div>
                <button
                  onClick={() => setUploadMaterialModal(true)}
                  className="h-10 w-10 bg-white/20 hover:bg-white/30 rounded-xl flex items-center justify-center transition-colors flex-shrink-0"
                >
                  <Plus className="h-5 w-5 text-white" />
                </button>
              </div>
            </div>

            {/* Desktop: header + button */}
            <div className="hidden lg:flex justify-between items-center">
              <h3 className="text-lg font-semibold">Materiais de Ensino</h3>
              <Button
                variant="outline"
                onClick={() => setUploadMaterialModal(true)}
                className="bg-[#004B87] hover:bg-[#003868] text-white border-0"
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload Material
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-6">
              {[
                { label: "Upload de Áudio",      desc: "Arquivos de áudio para as turmas",    icon: Upload, color: "text-purple-600", bg: "bg-purple-50" },
                { label: "Upload de Vídeo",      desc: "Vídeos educativos",                   icon: Upload, color: "text-[#004B87]",  bg: "bg-blue-50"   },
                { label: "Upload de Documentos", desc: "PDFs, exercícios e materiais escritos",icon: Upload, color: "text-[#8A5E00]",  bg: "bg-yellow-50" },
              ].map((m) => (
                <button
                  key={m.label}
                  onClick={() => setUploadMaterialModal(true)}
                  className="bg-white rounded-2xl border-2 border-dashed border-slate-200 hover:border-[#004B87] hover:shadow-md active:scale-[0.98] transition-all p-6 flex flex-col items-center gap-3 text-center"
                >
                  <div className={`h-14 w-14 ${m.bg} rounded-2xl flex items-center justify-center`}>
                    <m.icon className={`h-7 w-7 ${m.color}`} />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 text-sm">{m.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{m.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            {materials.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 lg:p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                  <h4 className="text-sm font-bold text-[#004B87]">Materiais Enviados ({materials.length})</h4>
                </div>
                <div className="divide-y divide-slate-100">
                  {materials.map((mat) => (
                    <div key={mat.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 truncate">{mat.title}</p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {[mat.type.toUpperCase(), mat.filename || mat.url].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {mat.type === 'link' && mat.url && (
                          <a
                            href={mat.url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-lg text-[#004B87] hover:bg-blue-50"
                            title="Abrir link"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveMaterial(mat.id)}
                          className="h-8 w-8 text-red-500 hover:bg-red-50"
                          title="Remover material"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="settings" className="space-y-4 lg:space-y-6">

            {/* Mobile: gradient section header */}
            <div className="lg:hidden bg-gradient-to-br from-[#004B87] to-[#0066B3] rounded-2xl p-5 text-white shadow-lg">
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 bg-white/20 rounded-2xl flex items-center justify-center text-2xl font-bold flex-shrink-0">
                  {firstName.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-lg font-bold">{displayName}</p>
                  <p className="text-blue-200 text-xs font-mono">@{user?.username}</p>
                  <span className="mt-1 inline-block text-[10px] font-semibold px-2 py-0.5 bg-white/20 rounded-full border border-white/30">
                    Docente
                  </span>
                </div>
              </div>
            </div>

            <div className="max-w-2xl">
              {/* Desktop: title */}
              <h3 className="hidden lg:flex items-center gap-2 text-lg font-semibold mb-4">
                <Settings className="h-5 w-5 text-[#004B87]" />
                Definições da Conta
              </h3>

              {/* Perfil */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 mb-3">
                <div className="flex items-center gap-2 mb-4">
                  <div className="h-7 w-7 bg-[#004B87] rounded-lg flex items-center justify-center">
                    <GraduationCap className="h-3.5 w-3.5 text-white" />
                  </div>
                  <p className="font-semibold text-slate-800 text-sm">Informações do Perfil</p>
                </div>
                <div className="space-y-1">
                  {[
                    { label: "Nome",     value: displayName },
                    { label: "Email",    value: user?.email || 'N/A' },
                    { label: "Username", value: user?.username || 'N/A' },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between py-2.5 border-b border-slate-50 last:border-0">
                      <span className="text-xs text-slate-500 font-medium uppercase tracking-wide">{row.label}</span>
                      <span className="text-xs font-semibold text-slate-800 text-right max-w-[60%] truncate">{row.value}</span>
                    </div>
                  ))}
                  <div className="flex justify-between py-2.5">
                    <span className="text-xs text-slate-500 font-medium uppercase tracking-wide">Perfil</span>
                    <Badge className="bg-[#004B87]/10 text-[#004B87] border-[#004B87]/20 text-[10px]">Docente</Badge>
                  </div>
                </div>
              </div>

              {/* Segurança */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
                <div className="flex items-center gap-2 mb-4">
                  <div className="h-7 w-7 bg-yellow-50 rounded-lg flex items-center justify-center">
                    <Lock className="h-3.5 w-3.5 text-[#8A5E00]" />
                  </div>
                  <p className="font-semibold text-slate-800 text-sm">Segurança</p>
                </div>
                <div className="flex items-center justify-between gap-4 p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">Alterar Senha</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Recomendamos alterar a senha periodicamente
                    </p>
                  </div>
                  <button
                    onClick={() => setChangePasswordModal(true)}
                    className="flex-shrink-0 flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#004B87] to-[#0066B3] text-white text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] transition-all"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Alterar
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await logout();
                    if (onLogout) onLogout();
                  } catch (e) {
                    console.error('Logout falhou', e);
                  }
                }}
                className="mt-3 w-full flex items-center justify-center gap-2 py-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-600 font-semibold text-sm hover:bg-red-100 active:bg-red-200 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Terminar Sessão
              </button>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Modais */}
      <StudentModal
        isOpen={studentModal.isOpen}
        onClose={() => setStudentModal({ ...studentModal, isOpen: false })}
        students={studentModal.students}
        className={studentModal.className}
        classId={studentModal.classId}
        permissions={teacherPermissions}
        currentUserRole="teacher"
        onSendEmailToAll={handleSendEmailToAll}
        onChatWithStudent={handleChatWithStudent}
        onViewStudentProfile={handleViewStudentProfile}
      />
      
      <ClassModal
        isOpen={classModal.isOpen}
        onClose={() => setClassModal({ ...classModal, isOpen: false })}
        classData={classModal.classData}
        permissions={teacherPermissions}
        currentUserRole="teacher"
        onSave={handleSaveClass}
        isCreating={false}
      />
      
      <CreateAssignmentModal
        isOpen={createAssignmentModal}
        onClose={() => setCreateAssignmentModal(false)}
        onSave={handleCreateAssignment}
        availableClasses={teacherClasses as unknown as Class[]}
        teacherId={teacherId}
      />

      <AttendanceModal
        isOpen={attendanceModal}
        onClose={() => setAttendanceModal(false)}
        onSave={handleSaveAttendance}
        availableClasses={teacherClasses as unknown as Class[]}
        getStudentsByClass={(classId: number) => allStudents.filter(s => s.classId === classId)}
      />

      <AnnouncementModal
        isOpen={announcementModal}
        onClose={() => setAnnouncementModal(false)}
        onSave={handleCreateAnnouncement}
        availableClasses={teacherClasses as unknown as Class[]}
        teacherId={teacherId}
      />

      <UploadMaterialModal
        isOpen={uploadMaterialModal}
        onClose={() => setUploadMaterialModal(false)}
        onSave={handleUploadMaterial}
        availableClasses={teacherClasses as unknown as Class[]}
        teacherId={teacherId}
      />

      <ChangePasswordModal
        isOpen={changePasswordModal}
        onClose={() => setChangePasswordModal(false)}
      />
      
      {gradeModal.classData && (
        <GradeManagementModal
          isOpen={gradeModal.isOpen}
          onClose={() => setGradeModal({ ...gradeModal, isOpen: false })}
          onSave={handleSaveGrades}
          classData={gradeModal.classData}
          students={gradeModal.students}
        />
      )}

      <StudentProfileModal
        isOpen={isStudentProfileOpen}
        onClose={() => {
          setIsStudentProfileOpen(false);
          setSelectedStudentProfile(null);
        }}
        student={selectedStudentProfile}
        currentUserRole="teacher"
        onSave={() => {}}
      />

      {/* Modal de Mensagem / Email */}
      <Dialog
        open={messageModal.isOpen}
        onOpenChange={(open) => {
          if (!open) setMessageModal({ isOpen: false, recipient: null, subject: '', body: '' });
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#004B87]">
              <Mail className="h-5 w-5" />
              {messageModal.recipient
                ? `Mensagem para ${messageModal.recipient.name}`
                : 'Enviar Comunicado aos Estudantes'}
            </DialogTitle>
            <DialogDescription>
              {messageModal.recipient
                ? `Destinatário: ${messageModal.recipient.email}`
                : `Será enviado para ${allStudents.length} estudante(s) das suas turmas.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="msg-subject" className="text-xs font-semibold text-slate-600">
                Assunto
              </Label>
              <Input
                id="msg-subject"
                value={messageModal.subject}
                onChange={(e) => setMessageModal((prev) => ({ ...prev, subject: e.target.value }))}
                placeholder="Ex: Informação sobre próxima avaliação"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="msg-body" className="text-xs font-semibold text-slate-600">
                Mensagem *
              </Label>
              <Textarea
                id="msg-body"
                rows={4}
                value={messageModal.body}
                onChange={(e) => setMessageModal((prev) => ({ ...prev, body: e.target.value }))}
                placeholder="Escreva a mensagem..."
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              variant="outline"
              onClick={() => setMessageModal({ isOpen: false, recipient: null, subject: '', body: '' })}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSendMessageSubmit}
              className="bg-[#004B87] hover:bg-[#003868] text-white"
            >
              <Send className="h-4 w-4 mr-1.5" />
              Enviar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Detalhes de Entregas do Trabalho */}
      <Dialog
        open={Boolean(selectedAssignment)}
        onOpenChange={(open) => {
          if (!open) setSelectedAssignment(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-[#004B87]">
              {selectedAssignment?.title || 'Entregas do Trabalho'}
            </DialogTitle>
            <DialogDescription>
              {selectedAssignment?.class} · Prazo:{' '}
              {selectedAssignment?.dueDate
                ? new Date(selectedAssignment.dueDate).toLocaleDateString('pt-PT')
                : '—'}
            </DialogDescription>
          </DialogHeader>
          {selectedAssignment && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/70 text-center py-3">
                <div>
                  <p className="text-lg font-bold text-[#004B87] tabular-nums">
                    {selectedAssignment.submissions}
                  </p>
                  <p className="text-[11px] text-slate-500">Entregues</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-[#8A5E00] tabular-nums">
                    {Math.max(0, selectedAssignment.total - selectedAssignment.submissions)}
                  </p>
                  <p className="text-[11px] text-slate-500">Pendentes</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-slate-700 tabular-nums">
                    {selectedAssignment.total}
                  </p>
                  <p className="text-[11px] text-slate-500">Total</p>
                </div>
              </div>
              {selectedAssignment.description && (
                <p className="text-sm text-slate-600">{selectedAssignment.description}</p>
              )}
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {allStudents.filter((s) => s.classId === selectedAssignment.classId).length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    Nenhum estudante associado nesta turma.
                  </p>
                ) : (
                  allStudents
                    .filter((s) => s.classId === selectedAssignment.classId)
                    .map((s) => (
                      <div key={s.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                        <span className="font-medium text-slate-800">{s.name}</span>
                        <span className="text-xs text-slate-500">{s.email}</span>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Bottom Navigation (mobile only) ─────────────────────────────────── */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-sm border-t border-slate-200 shadow-2xl">
        <div className="flex">
          {([
            { id: "dashboard",   Icon: BarChart3,  label: "Início"      },
            { id: "classes",     Icon: BookOpen,   label: "Turmas"      },
            { id: "students",    Icon: Users,      label: "Estudantes"  },
            { id: "assignments", Icon: FileText,   label: "Trabalhos"   },
            { id: "settings",    Icon: Settings,   label: "Definições"  },
          ] as { id: string; Icon: React.ElementType; label: string }[]).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 flex flex-col items-center justify-center gap-1 py-3 px-1 relative transition-colors ${
                  isActive ? "text-[#004B87]" : "text-slate-400 hover:text-slate-600"
                }`}
              >
                <tab.Icon
                  className={`h-5 w-5 transition-transform ${isActive ? "scale-110" : ""}`}
                  strokeWidth={isActive ? 2.5 : 1.5}
                />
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
      </nav>
    </div>
  );
}