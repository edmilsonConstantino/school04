// src/components/shared/normaladmin/NormalAdmin.tsx
// Academic Admin - Usa a mesma navbar/sidebar do SuperAdmin
import { useState, useEffect, useCallback } from "react";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { useAuthStore } from "@/store/authStore";
import studentService, { Student as APIStudent } from "@/services/studentService";
import classService, { Class as APIClass } from "@/services/classService";
import teacherService, { Teacher, CreateTeacherData } from "@/services/teacherService";
import courseService, { Course as APICourse } from "@/services/courseService";
import registrationService from '@/services/registrationService';
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { AccentStatCard } from "@/components/ui/stat-card";
import { GradientButton } from "@/components/ui/gradient-button";
import { RegistrationStudentModal } from "../reusable/RegistrationStudentModal";
import {
  Users, BookOpen, UserPlus, GraduationCap,
  BarChart3, FileText, CheckCircle2, Clock, X
} from "lucide-react";

// Import dos componentes compartilhados
import { ClassList } from "../../Classes/ClassList";
import { StudentList } from "../../Students/StudentList";
import { TeacherList } from "../../Teachers/TeacherList";
import { AdminTopBar } from "../AdminTopBar";
import { ClassModal } from "../CreateClassModal";
import { StudentModal } from "../../Students/StudentModal";
import { CreateStudentModal } from "../../Students/CreateStudentModal";
import { CreateTeacherModal } from "../../Teachers/CreateTeacherModal";
import { SelectStudentModal } from "../SelectStudentModal";
import { ReportsModal } from "../ReportsModal";
import { PaymentManagementModal } from "../../Payments/PaymentManagementModal";
import { GeneralSettingsModal } from "../GeneralSettingsModal";
import { TeacherProfileModal } from "../../Teachers/TeacherProfileModal";
import { StudentProfileModal } from "../../Students/StudentProfileModal";
import CourseProfileModal from '@/components/Courses/CourseProfileModal';
import { CourseList } from "../superadmin/CourseList";
import { RegistrationList, Registration } from "../reusable/RegistrationList";
import type { SystemUser } from "@/components/Users/UsersList";
import { AdministrationHub } from "../../Admin/AdministrationHub";
import userService from "@/services/userService";
import { GradesList, Grade } from "../GradesList";
import { LaunchGradesModal } from "../LaunchGradesModal";
import { LevelTransitionPanel } from "../LevelTransitionPanel";
import { AdminSidebar, AdminView } from "../AdminSidebar";
import { InscriptionList } from "../InscriptionList";
import { PaymentsDashboard } from "../PaymentsDashboard";
import { ClassSettingsModal } from "../../Classes/ClassSettingsModal";
import { AcademicCalendarManager } from "../AcademicCalendarManager";
import { useSettingsData, GeneralSettings } from "@/hooks/useSettingsData";

// Types
import { Class, Student, Permission, PaymentMethod } from "../../../types";

interface NormalAdminProps {
  onLogout?: () => void;
}

export function NormalAdmin({ onLogout }: NormalAdminProps) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const displayName = user ? (user.nome || user.username || 'Utilizador') : 'Utilizador';

  // Estados de navegação
  const [activeView, setActiveView] = useState<AdminView>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Estados de dados
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [teacherStats, setTeacherStats] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [courses, setCourses] = useState<APICourse[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const { settings, saveSettings: persistSettings } = useSettingsData();

  // Estados de loading
  const [isLoadingTeachers, setIsLoadingTeachers] = useState(false);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [isLoadingClasses, setIsLoadingClasses] = useState(false);
  const [isLoadingCourses, setIsLoadingCourses] = useState(false);
  const [isLoadingRegistrations, setIsLoadingRegistrations] = useState(false);

  // Estados de modais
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

  const [classSettingsModal, setClassSettingsModal] = useState({
    isOpen: false,
    classData: null as any
  });

  const [createStudentModal, setCreateStudentModal] = useState({
    isOpen: false,
    preSelectedClassId: 0,
    preSelectedClassName: ""
  });

  const [selectStudentModal, setSelectStudentModal] = useState({
    isOpen: false,
    turmaId: 0,
    cursoId: '',
    turno: ''
  });

  const [createTeacherModal, setCreateTeacherModal] = useState(false);
  const [reportsModal, setReportsModal] = useState(false);
  const [generalSettingsModal, setGeneralSettingsModal] = useState(false);

  const [courseProfileModal, setCourseProfileModal] = useState({
    isOpen: false,
    course: null as APICourse | null,
  });

  const [registrationModal, setRegistrationModal] = useState({
    isOpen: false,
    registrationData: null as Registration | null,
    isEditing: false,
    preSelectedStudentId: null as number | null
  });

  const [paymentModal, setPaymentModal] = useState({
    isOpen: false,
    studentId: 0
  });

  const [selectedTeacher, setSelectedTeacher] = useState<any | null>(null);
  const [isTeacherProfileModalOpen, setIsTeacherProfileModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isStudentProfileModalOpen, setIsStudentProfileModalOpen] = useState(false);

  const [launchGradesModal, setLaunchGradesModal] = useState({
    isOpen: false,
    classInfo: null as { id: number; name: string; course: string } | null
  });

  const [paymentDetailsModal, setPaymentDetailsModal] = useState({
    isOpen: false,
    studentInfo: null as Student | null
  });

  const [showChatModal, setShowChatModal] = useState(false);
  const [chatMessage, setChatMessage] = useState("");

  // Estados para usuários e notas
  const [systemUsers, setSystemUsers] = useState<SystemUser[]>([]);
  const [gradesData, setGradesData] = useState<Grade[]>([]);

  // Verificar autenticação
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '/login';
    }
  }, [isAuthenticated]);

  // Carregar dados reais de utilizadores (base demo/API)
  const loadUsers = useCallback(async () => {
    try {
      const apiUsers = await userService.getAll();
      const mapped: SystemUser[] = apiUsers.map(u => ({
        id: u.id,
        name: u.nome,
        email: u.email || undefined,
        username: u.username || undefined,
        role: u.role,
        status: u.status,
        createdAt: u.created_at,
        lastLogin: u.last_login || undefined,
        avatar: u.avatar || undefined,
        sourceTable: u.source_table,
      }));
      setSystemUsers(mapped);
    } catch (error) {
      console.error('Erro ao carregar usuários:', error);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadUsers();
  }, [isAuthenticated, loadUsers]);

  // Carregar dados da API
  useEffect(() => {
    if (!isAuthenticated) return;

    const loadAllData = async () => {
      try {
        await loadCourses();
        await loadClasses();

        setIsLoadingTeachers(true);
        const teachers = await teacherService.getAll();
        const mappedTeachers = teachers.map((t: Teacher) => ({
          id: t.id,
          name: t.nome,
          email: t.email,
          phone: t.telefone || '',
          genero: t.genero,
          classes: 0,
          students: 0,
          status: t.status === 'ativo' ? 'active' : 'inactive',
          specialization: t.especialidade || '',
          contractType: t.tipo_contrato === 'tempo_integral' ? 'full-time' :
            t.tipo_contrato === 'meio_periodo' ? 'part-time' :
              t.tipo_contrato === 'freelancer' ? 'freelancer' : 'substitute',
          cursos: t.cursos || '',
          turnos: t.turnos || '',
          experience: t.observacoes || '',
          qualifications: t.observacoes || ''
        }));
        setTeacherStats(mappedTeachers);

        setIsLoadingStudents(true);
        const apiStudents = await studentService.getAll();
        const mappedStudents = apiStudents.map((student: APIStudent) => {
          const studentClass = classes.find((c: any) => c.curso === student.curso_id);
          return {
            id: student.id,
            name: student.name || '',
            email: student.email || '',
            phone: student.phone || '',
            className: student.curso || 'Sem curso',
            classId: studentClass?.id || 0,
            grade: 0,
            enrollmentDate: student.birth_date || new Date().toISOString().split('T')[0],
            status: (student.status === 'ativo' ? 'active' : 'inactive') as Student['status'],
            address: student.address || '',
            birthDate: student.birth_date || '',
            level: '',
            parentName: '',
            parentPhone: '',
            emergencyContact: student.emergency_contact_1 || '',
            emergencyPhone: student.emergency_contact_2 || '',
            notes: student.notes || ''
          };
        });
        setStudents(mappedStudents);

        await loadRegistrations();

      } catch (error: any) {
        console.error("Erro ao carregar dados:", error);
        toast.error("Erro ao carregar dados");
      } finally {
        setIsLoadingTeachers(false);
        setIsLoadingStudents(false);
      }
    };

    loadAllData();
  }, [isAuthenticated]);

  // Funções auxiliares
  const addStudent = (student: Omit<Student, 'id'> | Student) => {
    if ('id' in student) {
      setStudents(prev => [...prev, student]);
    } else {
      setStudents(prev => [...prev, { ...student, id: Date.now() }]);
    }
  };

  const updateStudent = (id: number, data: Partial<Student>) => {
    setStudents(prev => prev.map(s => s.id === id ? { ...s, ...data } : s));
  };

  const deleteStudent = (id: number) => {
    setStudents(prev => prev.filter(s => s.id !== id));
  };

  const getStudentsByClass = (classId: number) => {
    return students.filter(s => s.classId === classId);
  };

  // Carregar turmas
  const loadClasses = async () => {
    try {
      setIsLoadingClasses(true);
      const data = await classService.getAll();
      setClasses(data as any);
    } catch (error: any) {
      console.error('Erro ao carregar turmas:', error);
      toast.error('Erro ao carregar turmas');
    } finally {
      setIsLoadingClasses(false);
    }
  };

  // Carregar cursos
  const loadCourses = async () => {
    try {
      setIsLoadingCourses(true);
      const data = await courseService.getAll();
      setCourses(data);
    } catch (error: any) {
      console.error('Erro ao carregar cursos:', error);
      toast.error('Erro ao carregar cursos');
    } finally {
      setIsLoadingCourses(false);
    }
  };

  // Carregar matrículas
  const loadRegistrations = async () => {
    try {
      setIsLoadingRegistrations(true);
      const data = await registrationService.getAll();

      const mappedRegistrations: Registration[] = data.map((reg: any) => {
        const student = students.find(s => s.id === reg.student_id);
        const studentName = student?.name || reg.student_name || 'Estudante não encontrado';
        const course = courses.find(c => c.codigo === reg.course_id);
        const courseName = course?.nome || reg.course_name || 'Curso não encontrado';
        const classItem = classes.find(c => c.id === reg.class_id);
        const className = (classItem as any)?.nome || reg.class_name || '';

        return {
          id: reg.id,
          studentId: reg.student_id,
          studentName: studentName,
          studentCode: reg.username || reg.enrollment_number || '',
          courseId: reg.course_id,
          courseName: courseName,
          classId: reg.class_id,
          className: className,
          period: reg.period || '',
          enrollmentDate: reg.enrollment_date || '',
          status: reg.status || 'active',
          paymentStatus: reg.payment_status || 'pending',
          enrollmentFee: reg.enrollment_fee || 0,
          monthlyFee: reg.monthly_fee || 0,
          username: reg.username || '',
          password: reg.password || '',
          observations: reg.observations
        };
      });

      setRegistrations(mappedRegistrations);
    } catch (error: any) {
      console.error('Erro ao carregar matrículas:', error);
      toast.error('Erro ao carregar matrículas');
    } finally {
      setIsLoadingRegistrations(false);
    }
  };

  // ── Auto-refresh: volta ao tab ou a cada 60s ──────────────────────────
  const refreshAll = useCallback(() => {
    if (!isAuthenticated) return;
    loadCourses();
    loadClasses();
    loadRegistrations();
  }, [isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

  useAutoRefresh(refreshAll, { interval: 60_000 });
  // ─────────────────────────────────────────────────────────────────────

  // Funções de pagamento
  const getStudentPaymentInfo = (studentId: number, name: string, className: string) => {
    return {
      studentId,
      studentName: name,
      className,
      monthlyFee: 2500,
      totalPaid: 0,
      currentBalance: 0,
      overduePayments: [],
      lastPaymentDate: null
    };
  };

  const getPaymentSummary = () => {
    return {
      totalRevenue: 0,
      totalPending: 0,
      totalOverdue: 0,
      totalAdvance: 0,
      studentsInDebt: 0,
      studentsWithAdvance: 0,
      averageMonthlyRevenue: 0,
      collectionRate: 0
    };
  };

  const recordPayment = (_studentId: number, _amount: number, _monthRef: string, _method: PaymentMethod, _desc?: string) => {
    toast.success('Pagamento registrado!');
  };

  const updatePayment = async (paymentId: number, data: any) => {
    try {
      setPayments(prev => prev.map(p =>
        p.id === paymentId ? { ...p, ...data } : p
      ));
      toast.success('Pagamento atualizado!');
    } catch (error: any) {
      console.error('Erro ao atualizar pagamento:', error);
      toast.error('Erro ao atualizar pagamento');
    }
  };

  // Configurações
  const handleSaveSettings = async (newSettings: GeneralSettings) => {
    try {
      await persistSettings(newSettings);
      toast.success('Configurações salvas!');
    } catch (error) {
      console.error("Erro ao salvar configurações:", error);
      toast.error("Erro ao salvar configurações");
    }
  };

  // Permissões
  const academicAdminPermissions: Permission = {
    canEdit: true,
    canDelete: true,
    canAdd: true,
    canViewDetails: true,
    canManageUsers: true,
    canViewReports: true,
    canExportData: true,
    canSendEmails: true
  };

  const academicStats = {
    totalStudents: students.length,
    activeStudents: students.filter((s) => s.status === 'active').length,
    totalTeachers: teacherStats.length,
    activeTeachers: teacherStats.filter((t) => t.status === 'active').length,
    totalClasses: classes.length,
    activeClasses: classes.filter((c) => c.status === 'active' || (c as unknown as { status?: string }).status === 'ativo').length,
    totalCourses: courses.length,
    activeCourses: courses.filter((c) => c.status === 'ativo' || (c as unknown as { status?: string }).status === 'active').length,
    totalRegistrations: registrations.length,
    activeRegistrations: registrations.filter((r) => r.status === 'active').length,
  };

  // ========== HANDLERS ==========

  // Matrículas
  const handleAddRegistration = () => {
    setRegistrationModal({ isOpen: true, registrationData: null, isEditing: false, preSelectedStudentId: null });
  };

  const handleViewRegistration = (registration: Registration) => {
    setRegistrationModal({ isOpen: true, registrationData: registration, isEditing: false, preSelectedStudentId: null });
  };

  const handleEditRegistration = (registration: Registration) => {
    setRegistrationModal({ isOpen: true, registrationData: registration, isEditing: true, preSelectedStudentId: null });
  };

  const handleSaveRegistration = async (registrationData: any) => {
    try {
      if (registrationModal.isEditing && registrationModal.registrationData?.id) {
        await registrationService.update(registrationModal.registrationData.id, registrationData);
        toast.success('Matrícula atualizada com sucesso!');
      } else {
        const result = await registrationService.create(registrationData);

        if (result && result.id) {
          try {
            const token = localStorage.getItem('access_token');
            const API_URL = import.meta.env.VITE_API_URL || '/api-login/api';
            const planResponse = await fetch(`${API_URL}/student-payment-plans/generate.php`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ registration_id: result.id })
            });
            await planResponse.json();
          } catch (planError) {
            console.warn('Erro ao gerar plano de pagamentos:', planError);
          }
        }
      }

      await loadRegistrations();
    } catch (error: any) {
      console.error('Erro ao salvar matrícula:', error);
      toast.error(error.message || 'Erro ao salvar matrícula');
      throw error;
    }
  };

  const handleDeleteRegistration = async (registrationId: number) => {
    if (confirm("Tem certeza que deseja cancelar esta matrícula?")) {
      try {
        await registrationService.cancel(registrationId);
        toast.success("Matrícula cancelada com sucesso!");
        await loadRegistrations();
      } catch (error: any) {
        console.error('Erro ao cancelar matrícula:', error);
        toast.error('Erro ao cancelar matrícula');
      }
    }
  };

  // Professores
  const handleViewTeacherProfile = (teacher: any) => {
    setSelectedTeacher(teacher);
    setIsTeacherProfileModalOpen(true);
  };

  const handleSaveTeacherProfile = async (updatedTeacher: any) => {
    try {
      const updateData: Partial<CreateTeacherData> = {
        nome: updatedTeacher.name,
        email: updatedTeacher.email,
        telefone: updatedTeacher.phone,
        especialidade: updatedTeacher.specialization,
        tipo_contrato: updatedTeacher.contractType === 'full-time' ? 'tempo_integral' :
          updatedTeacher.contractType === 'part-time' ? 'meio_periodo' :
            updatedTeacher.contractType === 'freelance' ? 'freelancer' : 'substituto',
        cursos: updatedTeacher.cursos,
        turnos: updatedTeacher.turnos,
        genero: updatedTeacher.genero,
        observacoes: `${updatedTeacher.qualifications}\n\n${updatedTeacher.experience}`.trim()
      };

      await teacherService.update(updatedTeacher.id, updateData);
      setTeacherStats(prev => prev.map(t => t.id === updatedTeacher.id ? updatedTeacher : t));
      toast.success("Perfil atualizado com sucesso!");
      setIsTeacherProfileModalOpen(false);
      setSelectedTeacher(null);
    } catch (error: any) {
      console.error("Erro ao atualizar professor:", error);
      toast.error(error.message || "Erro ao atualizar perfil");
    }
  };

  const handleCloseTeacherProfileModal = () => {
    setIsTeacherProfileModalOpen(false);
    setSelectedTeacher(null);
  };

  // Estudantes
  const handleViewStudentProfile = (student: Student) => {
    setSelectedStudent(student);
    setIsStudentProfileModalOpen(true);
  };

  const handleSaveStudentProfile = async (updatedStudent: Student) => {
    try {
      const updateData = {
        nome: updatedStudent.name,
        email: updatedStudent.email,
        telefone: updatedStudent.phone,
        data_nascimento: updatedStudent.birthDate,
        endereco: updatedStudent.address,
        status: updatedStudent.status === 'active' ? 'ativo' : 'inativo'
      };

      await studentService.update({ id: updatedStudent.id, ...updateData } as any);
      updateStudent(updatedStudent.id, updatedStudent);
      toast.success("Perfil atualizado com sucesso!");
      setIsStudentProfileModalOpen(false);
      setSelectedStudent(null);
    } catch (error: any) {
      console.error("Erro ao atualizar estudante:", error);
      toast.error(error.message || "Erro ao atualizar perfil");
    }
  };

  const handleCloseStudentProfileModal = () => {
    setIsStudentProfileModalOpen(false);
    setSelectedStudent(null);
  };

  const handleResetStudentPassword = async (studentId: number, newPassword: string) => {
    try {
      await studentService.update({ id: studentId, password: newPassword });
      toast.success("Senha resetada. O estudante será obrigado a definir uma nova senha no próximo acesso.");
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Erro ao resetar senha";
      console.error("Erro ao resetar senha:", error);
      toast.error(msg);
    }
  };

  const handleViewPaymentDetails = (student: Student) => {
    setPaymentDetailsModal({ isOpen: true, studentInfo: student });
  };

  const handleToggleTeacherStatus = (teacherId: number) => {
    setTeacherStats(prev => prev.map(t =>
      t.id === teacherId ? { ...t, status: t.status === "active" ? "inactive" : "active" } : t
    ));
  };

  const handleDeleteTeacher = async (teacherId: number) => {
    if (confirm("Tem certeza que deseja remover este docente?")) {
      try {
        await teacherService.delete(teacherId);
        setTeacherStats(prev => prev.filter(t => t.id !== teacherId));
        toast.success("Professor removido com sucesso!");
      } catch (error: any) {
        console.error("Erro ao deletar professor:", error);
        toast.error(error.message || "Erro ao remover professor");
      }
    }
  };

  // Turmas
  const handleViewStudents = async (classItem: Class) => {
    try {
      const apiStudents = await classService.getClassStudents(classItem.id!);
      const mappedStudents: Student[] = apiStudents.map((s: any) => ({
        id: s.id,
        name: s.nome || s.name || '',
        email: s.email || '',
        phone: s.telefone || s.phone || '',
        classId: classItem.id!,
        className: classItem.name,
        grade: Number(s.nota_final) || 0,
        attendance: Number(s.frequencia) || 0,
        status: (s.status === 'ativo' ? 'active' : 'inactive') as Student['status'],
        enrollmentDate: s.data_matricula || ''
      }));
      setStudentModal({
        isOpen: true,
        className: classItem.name,
        classId: classItem.id!,
        students: mappedStudents
      });
    } catch {
      toast.error('Erro ao carregar estudantes da turma');
    }
  };

  const handleManageClass = (classItem: Class) => {
    setClassSettingsModal({ isOpen: true, classData: classItem });
  };

  const handleCreateClass = () => {
    setClassModal({ isOpen: true, classData: null, isCreating: true });
  };

  const handleDeleteClass = async (classId: number) => {
    if (confirm("Tem certeza que deseja deletar esta turma?")) {
      try {
        await classService.delete(classId);
        toast.success("Turma deletada com sucesso!");
        await loadClasses();
        await loadCourses();
      } catch (error: any) {
        console.error('Erro ao deletar turma:', error);
        toast.error(error.message || "Erro ao deletar turma");
      }
    }
  };

  const handleSaveClass = async (classData: Partial<APIClass>) => {
    try {
      if (classModal.isCreating) {
        await classService.create(classData);
        toast.success("Turma criada com sucesso!");
      } else if (classModal.classData?.id) {
        await classService.update(classModal.classData.id, classData);
        toast.success("Turma atualizada com sucesso!");
      }

      await loadClasses();
      setClassModal({ isOpen: false, classData: null, isCreating: false });
    } catch (error: any) {
      console.error('Erro ao salvar turma:', error);
      toast.error(error.message || "Erro ao salvar turma");
    }
  };

  const handleDeleteStudent = async (studentId: number) => {
    if (confirm("Tem certeza que deseja remover este estudante?")) {
      try {
        await studentService.delete(studentId);
        deleteStudent(studentId);
        toast.success("Estudante removido com sucesso!");
      } catch (error: any) {
        console.error("Erro ao deletar estudante:", error);
        toast.error(error.message || "Erro ao remover estudante");
      }
    }
  };

  const handleSendEmailToAll = () => {};

  const handleCreateStudent = async (studentData: any) => {
    try {
      await studentService.create(studentData);
      toast.success("Estudante cadastrado com sucesso!");

      setIsLoadingStudents(true);
      const apiStudents = await studentService.getAll();
      const mappedStudents = apiStudents.map((student: APIStudent) => {
        const studentClass = classes.find((c: any) => c.curso === student.curso_id);
        return {
          id: student.id,
          name: student.name || '',
          email: student.email || '',
          phone: student.phone || '',
          className: student.curso || 'Sem curso',
          classId: studentClass?.id || 0,
          grade: 0,
          enrollmentDate: student.birth_date || new Date().toISOString().split('T')[0],
          status: (student.status === 'ativo' ? 'active' : 'inactive') as Student['status'],
          address: student.address || '',
          birthDate: student.birth_date || '',
          level: '',
          parentName: '',
          parentPhone: '',
          emergencyContact: student.emergency_contact_1 || '',
          emergencyPhone: student.emergency_contact_2 || '',
          notes: student.notes || ''
        };
      });
      setStudents(mappedStudents);
    } catch (error: any) {
      console.error("Erro ao criar estudante:", error);
      toast.error(error.message || "Erro ao criar estudante");
    } finally {
      setIsLoadingStudents(false);
    }
  };

  const handleCreateTeacher = async (teacherData: any) => {
    try {
      const teachers = await teacherService.getAll();
      const mappedTeachers = teachers.map((t: Teacher) => ({
        id: t.id,
        name: t.nome,
        email: t.email,
        phone: t.telefone || '',
        genero: t.genero,
        classes: 0,
        students: 0,
        status: t.status === 'ativo' ? 'active' : 'inactive',
        specialization: t.especialidade || '',
        contractType: t.tipo_contrato === 'tempo_integral' ? 'full-time' :
          t.tipo_contrato === 'meio_periodo' ? 'part-time' :
            t.tipo_contrato === 'freelancer' ? 'freelancer' : 'substitute',
        cursos: t.cursos || '',
        turnos: t.turnos || '',
        experience: t.observacoes || '',
        qualifications: t.observacoes || ''
      }));
      setTeacherStats(mappedTeachers);
      toast.success("Professor cadastrado com sucesso!");
    } catch (error: any) {
      console.error("Erro ao atualizar lista de professores:", error);
      toast.error("Erro ao atualizar lista");
    }
  };

  const handleDeleteCourse = async (courseId: number) => {
    if (confirm("Tem certeza que deseja desativar este curso?")) {
      try {
        await courseService.delete(courseId);
        toast.success("Curso desativado com sucesso!");
        await loadCourses();
      } catch (error: any) {
        console.error('Erro ao deletar curso:', error);
        toast.error(error.message || "Erro ao deletar curso");
      }
    }
  };

  // Notas
  const handleLaunchGrades = (classItem: Class) => {
    setLaunchGradesModal({
      isOpen: true,
      classInfo: {
        id: classItem.id,
        name: (classItem as any).nome || classItem.name || 'Turma',
        course: (classItem as any).disciplina || (classItem as any).subject || 'Curso'
      }
    });
  };

  const handleCloseLaunchGrades = () => {
    setLaunchGradesModal({ isOpen: false, classInfo: null });
  };

  // Outros
  const handleGenerateReport = (_reportType: string, _filters: any) => {};

  const handleAddStudentToClass = (classItem: Class) => {
    setSelectStudentModal({
      isOpen: true,
      turmaId: classItem.id || 0,
      cursoId: (classItem as any).curso || '',
      turno: (classItem as any).schedule || ''
    });
  };

  const handleOpenCreateStudentModal = () => {
    setCreateStudentModal({ isOpen: true, preSelectedClassId: 0, preSelectedClassName: "" });
  };

  const handleOpenPaymentModal = (studentId: number) => {
    const student = students.find(s => s.id === studentId);
    if (!student) {
      toast.error("Estudante não encontrado");
      return;
    }
    setPaymentModal({ isOpen: true, studentId });
  };

  const handleRecordPayment = (amount: number, method: PaymentMethod, monthReference: string, description?: string) => {
    recordPayment(paymentModal.studentId, amount, monthReference, method, description);
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('pt-MZ', {
      style: 'currency',
      currency: 'MZN'
    }).format(amount);
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 overflow-hidden">
      {/* ========== SIDEBAR LATERAL (mesma do SuperAdmin) ========== */}
      <AdminSidebar
        activeView={activeView}
        setActiveView={setActiveView}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        onOpenSettings={() => setActiveView('settings')}
        userName={displayName}
        userEmail={user?.email}
        userRole={user?.role}
        onLogout={async () => {
          try {
            await logout();
            if (onLogout) onLogout();
          } catch (e) {
            console.error('Logout falhou', e);
          }
        }}
      />

      {/* ========== MAIN CONTENT ========== */}
      <main className="flex-1 overflow-y-auto">
        <AdminTopBar
          activeView={activeView}
          displayName={displayName}
          userRole={user?.role}
          onSendMessage={() => setShowChatModal(true)}
          onOpenSettings={() => setActiveView('settings')}
          onOpenAudit={() => setActiveView('users')}
          onLogout={async () => {
            try {
              await logout();
              if (onLogout) onLogout();
            } catch (e) {
              console.error('Logout falhou', e);
            }
          }}
        />

        {/* Dashboard Content */}
        <div className="p-8">
          <Tabs value={activeView} onValueChange={(v) => setActiveView(v as any)} className="space-y-6">
            <TabsContent value="dashboard" className="space-y-6 mt-0">
              {/* Academic Stats Grid (sem dados financeiros ou contagem de utilizadores) */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <AccentStatCard icon={GraduationCap} label="Estudantes" value={academicStats.totalStudents} subtitle="Total matriculados" color="blue" />
                <AccentStatCard icon={Users} label="Docentes" value={academicStats.totalTeachers} subtitle="Corpo docente" color="purple" />
                <AccentStatCard icon={BookOpen} label="Turmas" value={academicStats.totalClasses} subtitle="Total de turmas" color="orange" />
                <AccentStatCard icon={FileText} label="Matrículas" value={academicStats.totalRegistrations} subtitle="Matrículas registadas" color="cyan" />
              </div>

              {/* Quick Actions */}
              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="text-lg">Ações Rápidas</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    <Button variant="outline" className="w-full justify-start h-12 border-2 hover:border-blue-500 hover:bg-blue-50" onClick={handleOpenCreateStudentModal}>
                      <UserPlus className="h-4 w-4 mr-2" />
                      Cadastrar Estudante
                    </Button>
                    <Button variant="outline" className="w-full justify-start h-12 border-2 hover:border-purple-500 hover:bg-purple-50" onClick={() => setCreateTeacherModal(true)}>
                      <Users className="h-4 w-4 mr-2" />
                      Adicionar Docente
                    </Button>
                    <Button variant="outline" className="w-full justify-start h-12 border-2 hover:border-[#FDA803] hover:bg-yellow-50" onClick={handleCreateClass}>
                      <BookOpen className="h-4 w-4 mr-2" />
                      Criar Turma
                    </Button>
                    <Button variant="outline" className="w-full justify-start h-12 border-2 hover:border-green-500 hover:bg-green-50" onClick={() => setReportsModal(true)}>
                      <BarChart3 className="h-4 w-4 mr-2" />
                      Gerar Relatório
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Academic Summary (substitui Resumo Financeiro / Estatísticas Financeiras) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="shadow-lg">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <GraduationCap className="h-5 w-5 text-[#004B87]" />
                      Resumo Académico
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700">Estudantes Activos</span>
                        <span className="font-bold text-[#004B87] tabular-nums">{academicStats.activeStudents}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-emerald-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700">Matrículas Activas</span>
                        <span className="font-bold text-emerald-700 tabular-nums">{academicStats.activeRegistrations}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-amber-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700">Turmas Activas</span>
                        <span className="font-bold text-amber-700 tabular-nums">{academicStats.activeClasses}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-purple-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700">Cursos Disponíveis</span>
                        <span className="font-bold text-purple-700 tabular-nums">{academicStats.totalCourses}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="shadow-lg">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      Indicadores Pedagógicos
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700">Docentes Activos</span>
                        <span className="font-bold text-slate-800 tabular-nums">{academicStats.activeTeachers}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700">Cursos Activos</span>
                        <span className="font-bold text-[#004B87] tabular-nums">{academicStats.activeCourses}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-cyan-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700">Média Estudantes / Turma</span>
                        <span className="font-bold text-cyan-700 tabular-nums">
                          {academicStats.totalClasses > 0
                            ? (academicStats.totalStudents / academicStats.totalClasses).toFixed(1)
                            : '0.0'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-indigo-50 rounded-lg">
                        <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                          <Clock className="h-4 w-4 text-indigo-600" />
                          Ano Lectivo Corrente
                        </span>
                        <span className="font-bold text-indigo-700 tabular-nums">{new Date().getFullYear()}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="students" className="mt-0">
              <StudentList
                students={students}
                permissions={academicAdminPermissions}
                currentUserRole="academic_admin"
                showClassInfo={true}
                onDeleteStudent={handleDeleteStudent}
                onSendEmailToAll={handleSendEmailToAll}
                onViewStudentProfile={handleViewStudentProfile}
                onAddStudent={handleOpenCreateStudentModal}
              />
            </TabsContent>

            <TabsContent value="teachers" className="mt-0">
              <TeacherList
                teachers={teacherStats}
                permissions={academicAdminPermissions}
                currentUserRole="academic_admin"
                onViewTeacherProfile={handleViewTeacherProfile}
                onDeleteTeacher={handleDeleteTeacher}
                onToggleTeacherStatus={handleToggleTeacherStatus}
                onAddTeacher={() => setCreateTeacherModal(true)}
              />
            </TabsContent>

            <TabsContent value="classes" className="mt-0">
              <ClassList
                classes={classes}
                permissions={academicAdminPermissions}
                currentUserRole="admin"
                onViewStudents={handleViewStudents}
                onManageClass={handleManageClass}
                onCreateClass={handleCreateClass}
                onDeleteClass={handleDeleteClass}
                onAddStudentToClass={handleAddStudentToClass}
                onLaunchGrades={handleLaunchGrades}
              />
            </TabsContent>

            <TabsContent value="courses" className="mt-0">
              <CourseList
                courses={courses}
                isLoading={isLoadingCourses}
                onAddCourse={() => {}}
                onEditCourse={() => {}}
                onDeleteCourse={() => {}}
                readOnly
                onViewCourse={(course) => setCourseProfileModal({ isOpen: true, course })}
              />
            </TabsContent>

            <TabsContent value="registrations" className="mt-0">
              <RegistrationList
                registrations={registrations}
                permissions={academicAdminPermissions}
                currentUserRole="admin"
                onViewRegistration={handleViewRegistration}
                onEditRegistration={handleEditRegistration}
                onDeleteRegistration={handleDeleteRegistration}
                onAddRegistration={handleAddRegistration}
                onViewStudentProfile={(studentId) => {
                  const student = students.find(s => s.id === studentId);
                  if (student) handleViewStudentProfile(student);
                }}
              />
            </TabsContent>

            <TabsContent value="inscriptions" className="mt-0">
              <InscriptionList
                onProceedToRegistration={(studentId) => {
                  setRegistrationModal({
                    isOpen: true,
                    registrationData: null,
                    isEditing: false,
                    preSelectedStudentId: studentId
                  });
                }}
              />
            </TabsContent>

            <TabsContent value="payments" className="mt-0">
              <PaymentsDashboard />
            </TabsContent>

            <TabsContent value="users" className="mt-0">
              <AdministrationHub
                users={systemUsers}
                permissions={academicAdminPermissions}
                currentUserRole="academic_admin"
                currentUserId={user?.id}
                initialTab="users"
                onRefreshUsers={loadUsers}
                onDeleteUser={() => {
                  toast.error("Apenas Super Admin pode remover contas de utilizador");
                }}
                onCreateUser={() => {
                  toast.error("Apenas Super Admin pode criar contas administrativas");
                }}
                onUpdateUser={() => {
                  toast.error("Apenas Super Admin pode editar contas de sistema");
                }}
              />
            </TabsContent>

            <TabsContent value="settings" className="mt-0">
              <AdministrationHub
                users={systemUsers}
                permissions={academicAdminPermissions}
                currentUserRole="academic_admin"
                currentUserId={user?.id}
                initialTab="settings"
                onRefreshUsers={loadUsers}
                onDeleteUser={() => {}}
                onCreateUser={() => {}}
                onUpdateUser={() => {}}
              />
            </TabsContent>

            <TabsContent value="grades" className="mt-0">
              <GradesList grades={gradesData} />
            </TabsContent>

            <TabsContent value="transitions" className="mt-0">
              <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-slate-800">Transições de Nível</h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Gerencie promoções, repetições de nível e aproveitamento dos estudantes.
                  </p>
                </div>
                <LevelTransitionPanel />
              </div>
            </TabsContent>

            <TabsContent value="calendar" className="mt-0">
              <AcademicCalendarManager />
            </TabsContent>
          </Tabs>
        </div>
      </main>

      {/* ========== TODOS OS MODAIS ========== */}
      <StudentModal
        isOpen={studentModal.isOpen}
        onClose={() => setStudentModal({ ...studentModal, isOpen: false })}
        students={studentModal.students}
        className={studentModal.className}
        classId={studentModal.classId}
        permissions={academicAdminPermissions}
        currentUserRole="academic_admin"
        onSendEmailToAll={handleSendEmailToAll}
        onViewStudentProfile={handleViewStudentProfile}
      />

      <ClassModal
        isOpen={classModal.isOpen}
        onClose={() => setClassModal({ ...classModal, isOpen: false })}
        classData={classModal.classData}
        permissions={academicAdminPermissions}
        currentUserRole="admin"
        onSave={handleSaveClass}
        onDelete={handleDeleteClass}
        isCreating={classModal.isCreating}
      />

      <ClassSettingsModal
        isOpen={classSettingsModal.isOpen}
        onClose={() => setClassSettingsModal({ isOpen: false, classData: null })}
        classData={classSettingsModal.classData}
        currentUserRole="academic_admin"
        onClassUpdated={() => {
          loadClasses();
          loadCourses();
        }}
      />

      <SelectStudentModal
        isOpen={selectStudentModal.isOpen}
        onClose={() => setSelectStudentModal({ isOpen: false, turmaId: 0, cursoId: '', turno: '' })}
        turmaId={selectStudentModal.turmaId}
        cursoId={selectStudentModal.cursoId}
        turno={selectStudentModal.turno}
        onStudentsAdded={() => {
          setSelectStudentModal({ isOpen: false, turmaId: 0, cursoId: '', turno: '' });
          toast.success('Estudantes adicionados com sucesso!');
          loadClasses();
        }}
      />

      <CreateStudentModal
        isOpen={createStudentModal.isOpen}
        onClose={() => setCreateStudentModal({ isOpen: false, preSelectedClassId: 0, preSelectedClassName: "" })}
        onSave={handleCreateStudent}
        availableClasses={classes as any}
        preSelectedClassId={createStudentModal.preSelectedClassId}
        preSelectedClassName={createStudentModal.preSelectedClassName}
      />

      <CreateTeacherModal
        isOpen={createTeacherModal}
        onClose={() => setCreateTeacherModal(false)}
        onSave={handleCreateTeacher}
        availableClasses={classes}
      />

      <ReportsModal
        isOpen={reportsModal}
        onClose={() => setReportsModal(false)}
        onGenerateReport={handleGenerateReport}
      />

      {paymentModal.isOpen && paymentModal.studentId > 0 && (
        <PaymentManagementModal
          isOpen={paymentModal.isOpen}
          onClose={() => setPaymentModal({ isOpen: false, studentId: 0 })}
          studentId={paymentModal.studentId}
          cursoId=""
          onRecordPayment={handleRecordPayment}
          onUpdatePayment={updatePayment}
        />
      )}

      <TeacherProfileModal
        isOpen={isTeacherProfileModalOpen}
        onClose={handleCloseTeacherProfileModal}
        teacher={selectedTeacher}
        onSave={handleSaveTeacherProfile}
      />

      <StudentProfileModal
        isOpen={isStudentProfileModalOpen}
        onClose={handleCloseStudentProfileModal}
        student={selectedStudent}
        currentUserRole="admin"
        onSave={handleSaveStudentProfile}
        onViewPaymentDetails={handleViewPaymentDetails}
        onResetPassword={handleResetStudentPassword}
      />

      <GeneralSettingsModal
        isOpen={generalSettingsModal}
        onClose={() => setGeneralSettingsModal(false)}
        onSave={handleSaveSettings}
        currentSettings={settings}
        onSendMessage={() => {
          setGeneralSettingsModal(false);
          setShowChatModal(true);
        }}
      />

      <CourseProfileModal
        isOpen={courseProfileModal.isOpen}
        onClose={() => setCourseProfileModal({ isOpen: false, course: null })}
        course={courseProfileModal.course as any}
      />

      <RegistrationStudentModal
        isOpen={registrationModal.isOpen}
        onClose={() => setRegistrationModal({ isOpen: false, registrationData: null, isEditing: false, preSelectedStudentId: null })}
        registrationData={registrationModal.registrationData}
        isEditing={registrationModal.isEditing}
        onSave={handleSaveRegistration}
        existingRegistrations={registrations}
        preSelectedStudentId={registrationModal.preSelectedStudentId}
      />

      {launchGradesModal.classInfo && (
        <LaunchGradesModal
          isOpen={launchGradesModal.isOpen}
          onClose={handleCloseLaunchGrades}
          classInfo={launchGradesModal.classInfo}
          readOnly
        />
      )}

      {/* CHAT MODAL */}
      {showChatModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-lg w-full">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-2xl font-bold text-[#004B87]">Enviar Mensagem</h3>
              <button
                type="button"
                onClick={() => setShowChatModal(false)}
                aria-label="Fechar"
                className="h-8 w-8 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-slate-600 mb-6">
              Envie uma mensagem para os usuários do sistema
            </p>

            <textarea
              className="w-full h-40 p-4 border-2 border-slate-200 rounded-xl focus:border-[#FDA803] focus:outline-none resize-none mb-4 text-sm"
              placeholder="Digite sua mensagem aqui..."
              value={chatMessage}
              onChange={(e) => setChatMessage(e.target.value)}
            />

            <div className="flex gap-3">
              <Button
                variant="ghost"
                onClick={() => {
                  setShowChatModal(false);
                  setChatMessage("");
                }}
                className="flex-1"
              >
                Cancelar
              </Button>
              <GradientButton
                onClick={() => {
                  if (chatMessage.trim()) {
                    toast.success("Mensagem enviada com sucesso!");
                    setShowChatModal(false);
                    setChatMessage("");
                  } else {
                    toast.error("Digite uma mensagem");
                  }
                }}
                className="flex-1"
              >
                Enviar
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
