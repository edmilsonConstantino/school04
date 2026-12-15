// src/components/Students/StudentProfileModal.tsx - USANDO ProfileModalBase

import React, { useState, useEffect } from "react";
import { ProfileModalBase, ProfileTab, PROFILE_MODAL_STYLES } from "@/components/shared/ProfileModalBase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import {
  User,
  GraduationCap,
  DollarSign,
  AlertCircle,
  Activity,
  Lock,
  Key,
  Eye,
  EyeOff,
  Loader2,
  BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Student } from "../../types";
import classService, { Class as ServiceClass } from "@/services/classService";
import registrationService, { Registration } from "@/services/registrationService";
import gradeService, { StudentGrade } from "@/services/gradeService";
import studentFinanceService, { StudentPaymentInfo } from "@/services/studentFinanceService";

interface StudentProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  currentUserRole: 'admin' | 'teacher';
  onSave: (updatedStudent: Student) => void;
  onToggleStatus?: (studentId: number) => void;
  onViewPaymentDetails?: (student: Student) => void;
  onResetPassword?: (studentId: number, newPassword: string) => void;
}

interface StudentFormState {
  name: string;
  email: string;
  phone: string;
  address: string;
  birthDate: string;
  parentName: string;
  parentPhone: string;
  emergencyContact: string;
  emergencyPhone: string;
  notes: string;
  level: string;
  enrollmentDate: string;
  status: 'active' | 'inactive' | 'suspended';
}

function normalizeStudentStatus(status?: Student['status']): 'active' | 'inactive' | 'suspended' {
  if (status === 'suspended') return 'suspended';
  if (status === 'inactive' || status === 'dropped') return 'inactive';
  return 'active';
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ES';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatScheduleLabel(cls: ServiceClass | null): string {
  if (!cls) return '—';
  const turnoMap: Record<string, string> = {
    manha: 'Manhã',
    tarde: 'Tarde',
    noite: 'Noite',
  };
  const turno = cls.schedule ? (turnoMap[cls.schedule] || cls.schedule) : '';
  const timeRange =
    cls.start_time && cls.end_time
      ? `${cls.start_time}–${cls.end_time}`
      : cls.start_time || '';
  const parts = [turno, cls.schedule_days, timeRange].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

export function StudentProfileModal({
  isOpen,
  onClose,
  student,
  currentUserRole,
  onSave,
  onViewPaymentDetails,
  onResetPassword,
}: StudentProfileModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<StudentFormState>({
    name: '',
    email: '',
    phone: '',
    address: '',
    birthDate: '',
    parentName: '',
    parentPhone: '',
    emergencyContact: '',
    emergencyPhone: '',
    notes: '',
    level: '',
    enrollmentDate: '',
    status: 'active',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Password reset state
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [passwordData, setPasswordData] = useState({ password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [activeTab, setActiveTab] = useState<'perfil' | 'academico' | 'historico'>('perfil');

  // Real data fetched from API
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [studentClass, setStudentClass] = useState<ServiceClass | null>(null);
  const [activeRegistration, setActiveRegistration] = useState<Registration | null>(null);
  const [gradeRecords, setGradeRecords] = useState<StudentGrade[]>([]);
  const [financeInfo, setFinanceInfo] = useState<StudentPaymentInfo | null>(null);

  useEffect(() => {
    if (!student || !isOpen) return;

    setFormData({
      name: student.name || '',
      email: student.email || '',
      phone: student.phone || '',
      address: student.address || '',
      birthDate: student.birthDate || '',
      parentName: student.parentName || '',
      parentPhone: student.parentPhone || '',
      emergencyContact: student.emergencyContact || '',
      emergencyPhone: student.emergencyPhone || '',
      notes: student.notes || '',
      level: student.level || '',
      enrollmentDate: student.enrollmentDate || '',
      status: normalizeStudentStatus(student.status),
    });
    setIsEditing(false);
    setErrors({});
    setActiveTab('perfil');
    setStudentClass(null);
    setActiveRegistration(null);
    setGradeRecords([]);
    setFinanceInfo(null);

    let cancelled = false;

    const loadStudentDetails = async () => {
      setIsLoadingDetails(true);
      try {
        const [classesRes, regsRes, gradesRes] = await Promise.all([
          classService.getByStudent(student.id).catch(() => [] as ServiceClass[]),
          registrationService.getByStudent(student.id).catch(() => [] as Registration[]),
          gradeService.getAllByStudent(student.id).catch(() => [] as StudentGrade[]),
        ]);

        if (cancelled) return;

        const currentClass =
          classesRes.find((c) => c.id === student.classId) || classesRes[0] || null;
        const currentReg =
          regsRes.find((r) => r.status === 'active') || regsRes[0] || null;

        setStudentClass(currentClass);
        setActiveRegistration(currentReg);
        setGradeRecords(gradesRes);

        const resolvedCourseId =
          student.cursoId || currentReg?.course_id || currentClass?.curso || '';

        if (currentUserRole === 'admin' && resolvedCourseId) {
          const finance = await studentFinanceService
            .getStudentFinance({ student_id: student.id, curso_id: resolvedCourseId })
            .catch(() => null);
          if (!cancelled) {
            setFinanceInfo(finance);
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoadingDetails(false);
        }
      }
    };

    loadStudentDetails();

    return () => {
      cancelled = true;
    };
  }, [student, isOpen, currentUserRole]);

  if (!student) return null;

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = "Nome é obrigatório";
    if (!formData.email.trim()) {
      newErrors.email = "Email é obrigatório";
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = "Email inválido";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleEdit = () => {
    if (currentUserRole !== 'admin') return;
    setIsEditing(true);
    setErrors({});
  };

  const handleCancel = () => {
    setIsEditing(false);
    setFormData({
      name: student.name || '',
      email: student.email || '',
      phone: student.phone || '',
      address: student.address || '',
      birthDate: student.birthDate || '',
      parentName: student.parentName || '',
      parentPhone: student.parentPhone || '',
      emergencyContact: student.emergencyContact || '',
      emergencyPhone: student.emergencyPhone || '',
      notes: student.notes || '',
      level: student.level || '',
      enrollmentDate: student.enrollmentDate || '',
      status: normalizeStudentStatus(student.status),
    });
    setErrors({});
  };

  const handleSave = () => {
    if (!validateForm()) return;
    const updatedStudent: Student = {
      ...student,
      ...formData,
    };
    onSave(updatedStudent);
    setIsEditing(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleStatusChange = (newStatus: "active" | "inactive" | "suspended") => {
    if (isEditing) setFormData((prev) => ({ ...prev, status: newStatus }));
  };

  const handlePasswordReset = () => {
    setPasswordError('');
    if (!passwordData.password || !passwordData.confirmPassword) {
      setPasswordError('Preencha ambos os campos de senha');
      return;
    }
    if (passwordData.password.length < 6) {
      setPasswordError('A senha deve ter no mínimo 6 caracteres');
      return;
    }
    if (passwordData.password !== passwordData.confirmPassword) {
      setPasswordError('As senhas não coincidem');
      return;
    }
    if (student.id && onResetPassword) {
      onResetPassword(student.id, passwordData.password);
      setShowPasswordReset(false);
      setPasswordData({ password: '', confirmPassword: '' });
      setPasswordError('');
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('pt-MZ', {
      style: 'currency',
      currency: 'MZN',
    }).format(amount);

  const formatDate = (value?: string) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('pt-PT');
  };

  // Real computed metrics from API grades + student fallback
  const validGrades = gradeRecords
    .map((g) => (g.final_grade !== null && g.final_grade !== undefined ? Number(g.final_grade) : null))
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const averageGrade: number | null =
    validGrades.length > 0
      ? Number((validGrades.reduce((sum, v) => sum + v, 0) / validGrades.length).toFixed(1))
      : student.grade > 0
        ? Number(student.grade.toFixed(1))
        : null;

  const validAttendances = gradeRecords
    .map((g) => (g.attendance !== null && g.attendance !== undefined ? Number(g.attendance) : null))
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const averageAttendance: number | null =
    validAttendances.length > 0
      ? Math.round(validAttendances.reduce((sum, v) => sum + v, 0) / validAttendances.length)
      : typeof student.attendance === 'number' && student.attendance > 0
        ? Math.round(student.attendance)
        : null;

  const resolvedClassName =
    studentClass?.name ||
    activeRegistration?.class_name ||
    student.className ||
    'Sem turma atribuída';

  const resolvedCourseName =
    activeRegistration?.course_name ||
    studentClass?.curso ||
    student.cursoId ||
    '—';

  const resolvedMonthlyFee =
    financeInfo && financeInfo.monthlyFee > 0
      ? financeInfo.monthlyFee
      : activeRegistration?.monthly_fee
        ? Number(activeRegistration.monthly_fee)
        : 0;

  const resolvedTotalPaid = financeInfo ? financeInfo.totalPaid : 0;
  const overdueCount = financeInfo ? financeInfo.overduePayments.length : 0;
  const hasFinancePlan = Boolean(financeInfo && financeInfo.paymentHistory.length > 0);

  const financeStatusSummary = (() => {
    if (isLoadingDetails) return { label: 'A carregar...', tone: 'text-slate-500' };
    if (!hasFinancePlan) {
      if (activeRegistration?.payment_status === 'paid') return { label: 'Em dia', tone: 'text-emerald-700' };
      if (activeRegistration?.payment_status === 'overdue') return { label: 'Em atraso', tone: 'text-red-600' };
      if (activeRegistration?.payment_status === 'pending') return { label: 'Pendente', tone: 'text-[#9A6700]' };
      return { label: 'Sem plano activo', tone: 'text-slate-500' };
    }
    if (overdueCount > 0) return { label: `${overdueCount} em atraso`, tone: 'text-red-600' };
    if (financeInfo && financeInfo.currentBalance < 0) return { label: 'Pendente', tone: 'text-[#9A6700]' };
    return { label: 'Em dia', tone: 'text-emerald-700' };
  })();

  const inputBaseClass = cn(
    "h-9 text-sm transition-colors",
    !isEditing
      ? "bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
      : "bg-white border-[#FDA803] focus-visible:ring-[#FDA803]/25"
  );

  const statusLabel =
    formData.status === 'active'
      ? 'Activo'
      : formData.status === 'suspended'
        ? 'Suspenso'
        : 'Inactivo';
  const statusTextClass =
    formData.status === 'active'
      ? 'text-emerald-700'
      : formData.status === 'suspended'
        ? 'text-[#9A6700]'
        : 'text-slate-500';

  const tabs: ProfileTab[] = [
    {
      id: 'perfil',
      label: 'Perfil',
      icon: User,
      color: PROFILE_MODAL_STYLES.tabs.blue,
      content: (
        <div className="space-y-6">
          {/* Seção 1: Identificação e Contacto */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-[#004B87]">
                Identificação e Contacto
              </h4>
              <span className="text-xs text-slate-400">Dados principais do estudante</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs text-slate-600 font-semibold">
                  Nome Completo <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className={inputBaseClass}
                />
                {errors.name && (
                  <p className="text-xs text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />{errors.name}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs text-slate-600 font-semibold">
                  Email <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className={inputBaseClass}
                />
                {errors.email && (
                  <p className="text-xs text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />{errors.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="phone" className="text-xs text-slate-600 font-semibold">
                  Telefone
                </Label>
                <Input
                  id="phone"
                  name="phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  placeholder="+258 84 000 0000"
                  disabled={!isEditing}
                  className={inputBaseClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-0.5">
              <div className="space-y-1.5">
                <Label htmlFor="birthDate" className="text-xs text-slate-600 font-semibold">
                  Data de Nascimento
                </Label>
                <Input
                  id="birthDate"
                  name="birthDate"
                  type="date"
                  value={formData.birthDate}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className={inputBaseClass}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="address" className="text-xs text-slate-600 font-semibold">
                  Endereço
                </Label>
                <Input
                  id="address"
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                  placeholder="Bairro / Cidade"
                  disabled={!isEditing}
                  className={inputBaseClass}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-600 font-semibold">Situação Actual</Label>
                <div className="grid grid-cols-3 gap-1.5">
                  <Button
                    type="button"
                    variant={formData.status === "active" ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleStatusChange("active")}
                    disabled={!isEditing}
                    className={cn(
                      "h-9 text-xs font-semibold whitespace-nowrap",
                      formData.status === "active"
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-100"
                        : "border border-slate-200 text-slate-600"
                    )}
                  >
                    Activo
                  </Button>

                  <Button
                    type="button"
                    variant={formData.status === "suspended" ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleStatusChange("suspended")}
                    disabled={!isEditing}
                    className={cn(
                      "h-9 text-xs font-semibold whitespace-nowrap",
                      formData.status === "suspended"
                        ? "bg-[#FDA803] hover:bg-[#E89A00] text-[#0B2B60] disabled:opacity-100"
                        : "border border-slate-200 text-slate-600"
                    )}
                  >
                    Suspenso
                  </Button>

                  <Button
                    type="button"
                    variant={formData.status === "inactive" ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleStatusChange("inactive")}
                    disabled={!isEditing}
                    className={cn(
                      "h-9 text-xs font-semibold whitespace-nowrap",
                      formData.status === "inactive"
                        ? "bg-slate-600 hover:bg-slate-700 text-white disabled:opacity-100"
                        : "border border-slate-200 text-slate-600"
                    )}
                  >
                    Inactivo
                  </Button>
                </div>
              </div>
            </div>
          </section>

          {/* Seção 2: Responsável e Emergência */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-[#004B87]">
                Responsável e Contactos de Emergência
              </h4>
              <span className="text-xs text-slate-400">Encarregado e contacto alternativo</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="parentName" className="text-xs text-slate-600 font-semibold">
                  Nome do Responsável
                </Label>
                <Input
                  id="parentName"
                  name="parentName"
                  value={formData.parentName}
                  onChange={handleInputChange}
                  placeholder="Opcional"
                  disabled={!isEditing}
                  className={cn(
                    "h-9 text-sm",
                    !isEditing
                      ? "bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
                      : PROFILE_MODAL_STYLES.input.blue
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="parentPhone" className="text-xs text-slate-600 font-semibold">
                  Tel. Responsável
                </Label>
                <Input
                  id="parentPhone"
                  name="parentPhone"
                  value={formData.parentPhone}
                  onChange={handleInputChange}
                  placeholder="+258..."
                  disabled={!isEditing}
                  className={cn(
                    "h-9 text-sm",
                    !isEditing
                      ? "bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
                      : PROFILE_MODAL_STYLES.input.blue
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emergencyContact" className="text-xs text-slate-600 font-semibold">
                  Contacto de Emergência
                </Label>
                <Input
                  id="emergencyContact"
                  name="emergencyContact"
                  value={formData.emergencyContact}
                  onChange={handleInputChange}
                  placeholder="Nome ou relação"
                  disabled={!isEditing}
                  className={cn(
                    "h-9 text-sm",
                    !isEditing
                      ? "bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
                      : PROFILE_MODAL_STYLES.input.blue
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emergencyPhone" className="text-xs text-slate-600 font-semibold">
                  Tel. Emergência
                </Label>
                <Input
                  id="emergencyPhone"
                  name="emergencyPhone"
                  value={formData.emergencyPhone}
                  onChange={handleInputChange}
                  placeholder="+258..."
                  disabled={!isEditing}
                  className={cn(
                    "h-9 text-sm",
                    !isEditing
                      ? "bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
                      : PROFILE_MODAL_STYLES.input.blue
                  )}
                />
              </div>
            </div>
          </section>

          {/* Seção 3: Acesso ao Portal (apenas admin) */}
          {currentUserRole === 'admin' && onResetPassword && (
            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h4 className="text-sm font-bold text-[#004B87]">Acesso ao Portal</h4>
                <span className="text-xs text-slate-400">Credenciais de estudante</span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-[#8A5E00]">
                    <Key className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">Senha de Acesso</p>
                    <p className="text-xs text-slate-500">
                      Defina uma senha temporária para o próximo início de sessão do estudante.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={() => setShowPasswordReset(true)}
                  variant="outline"
                  size="sm"
                  className="border border-[#FDA803] text-[#8A5E00] hover:bg-[#FDA803] hover:text-[#0B2B60] h-9 px-3.5 text-xs font-semibold shrink-0"
                >
                  <Lock className="h-3.5 w-3.5 mr-1.5" />
                  Resetar Senha
                </Button>
              </div>
            </section>
          )}
        </div>
      ),
    },
    {
      id: 'academico',
      label: 'Acadêmico',
      icon: GraduationCap,
      color: PROFILE_MODAL_STYLES.tabs.orange,
      content: (
        <div className="space-y-6">
          {/* Seção 1: Dados Académicos */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-[#004B87]">Informações Académicas</h4>
              <span className="text-xs text-slate-400">Nível e observações pedagógicas</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="level" className="text-xs text-slate-600 font-semibold">
                  Nível
                </Label>
                <Select
                  value={formData.level}
                  onValueChange={(value) => handleSelectChange('level', value)}
                  disabled={!isEditing}
                >
                  <SelectTrigger className={cn("h-9 text-sm", !isEditing ? "bg-slate-50/80" : "")}>
                    <SelectValue placeholder="Não definido" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A1">A1 - Básico</SelectItem>
                    <SelectItem value="A2">A2 - Elementar</SelectItem>
                    <SelectItem value="B1">B1 - Intermediário</SelectItem>
                    <SelectItem value="B2">B2 - Intermediário Superior</SelectItem>
                    <SelectItem value="C1">C1 - Avançado</SelectItem>
                    <SelectItem value="C2">C2 - Proficiência</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="enrollmentDate" className="text-xs text-slate-600 font-semibold">
                  Data de Matrícula
                </Label>
                <Input
                  id="enrollmentDate"
                  name="enrollmentDate"
                  type="date"
                  value={formData.enrollmentDate}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className={cn(
                    "h-9 text-sm",
                    !isEditing
                      ? "bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
                      : PROFILE_MODAL_STYLES.input.blue
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-600 font-semibold">Curso</Label>
                <Input
                  value={resolvedCourseName}
                  disabled
                  className="h-9 text-sm bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes" className="text-xs text-slate-600 font-semibold">
                Observações
              </Label>
              <Textarea
                id="notes"
                name="notes"
                value={formData.notes}
                onChange={handleTextareaChange}
                placeholder="Sem observações registadas"
                className={cn(
                  "text-sm h-20 resize-none",
                  !isEditing
                    ? "bg-slate-50/80 border-slate-200 text-slate-800"
                    : "border-[#004B87] focus:border-[#004B87] focus:outline-none"
                )}
                disabled={!isEditing}
              />
            </div>
          </section>

          {/* Seção 2: Turma Atual (Dados reais) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-[#004B87] flex items-center gap-2">
                <BookOpen className="h-4 w-4" />
                Turma Atual
              </h4>
              {isLoadingDetails && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  A sincronizar...
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Turma</p>
                <p className="mt-1 text-sm font-bold text-[#004B87] truncate" title={resolvedClassName}>
                  {resolvedClassName}
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Turno / Horário</p>
                <p className="mt-1 text-xs font-semibold text-slate-700 leading-snug">
                  {formatScheduleLabel(studentClass)}
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Sala</p>
                <p className="mt-1 text-sm font-bold text-slate-800 tabular-nums">
                  {studentClass?.room || '—'}
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Docente</p>
                <p className="mt-1 text-xs font-semibold text-slate-700 truncate">
                  {studentClass?.teacher_name || '—'}
                </p>
              </div>
            </div>
          </section>

          {/* Seção 3: Resumo Financeiro (Admin) */}
          {currentUserRole === 'admin' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h4 className="text-sm font-bold text-[#004B87] flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-emerald-600" />
                  Resumo Financeiro
                </h4>
                <span className={cn("text-xs font-semibold", financeStatusSummary.tone)}>
                  {financeStatusSummary.label}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white">
                <div className="p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Mensalidade</p>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                    {resolvedMonthlyFee > 0 ? formatCurrency(resolvedMonthlyFee) : '—'}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Total Pago</p>
                  <p className="mt-1 text-base font-bold text-emerald-700 tabular-nums">
                    {financeInfo ? formatCurrency(resolvedTotalPaid) : '—'}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">Saldo Actual</p>
                  <p
                    className={cn(
                      "mt-1 text-base font-bold tabular-nums",
                      !financeInfo
                        ? "text-slate-600"
                        : financeInfo.currentBalance < 0
                          ? "text-red-600"
                          : "text-emerald-700"
                    )}
                  >
                    {financeInfo ? formatCurrency(financeInfo.currentBalance) : '—'}
                  </p>
                </div>
              </div>

              {onViewPaymentDetails && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => onViewPaymentDetails(student)}
                    className="bg-gradient-to-r from-[#FDA803] to-[#FFC24D] hover:from-[#E89A00] hover:to-[#F5B33A] text-[#0B2B60] font-semibold h-9 px-4 text-xs"
                  >
                    <DollarSign className="h-3.5 w-3.5 mr-1.5" />
                    Ver Histórico Financeiro Completo
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
      ),
    },
    {
      id: 'historico',
      label: `Histórico (${gradeRecords.length})`,
      icon: Activity,
      color: PROFILE_MODAL_STYLES.tabs.purple,
      content: (
        <div className="space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#004B87]">Histórico de Desempenho</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Avaliações e assiduidade registadas nas turmas do estudante
              </p>
            </div>
            {isLoadingDetails && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                A carregar...
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/70 text-center">
            <div className="py-3 px-2">
              <p className="text-xl font-bold text-[#004B87] tabular-nums">
                {averageGrade !== null ? averageGrade.toFixed(1) : '—'}
              </p>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5">Média Geral</p>
            </div>
            <div className="py-3 px-2">
              <p className="text-xl font-bold text-emerald-700 tabular-nums">
                {averageAttendance !== null ? `${averageAttendance}%` : '—'}
              </p>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5">Presença</p>
            </div>
            <div className="py-3 px-2">
              <p className="text-xl font-bold text-slate-800 tabular-nums">
                {gradeRecords.length}
              </p>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5">Avaliações</p>
            </div>
          </div>

          {gradeRecords.length === 0 ? (
            <div className="text-center py-10 rounded-xl bg-slate-50/70 border border-dashed border-slate-200">
              <Activity className="h-10 w-10 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">Sem avaliações registadas</p>
              <p className="text-xs text-slate-400 mt-1">
                As notas e presenças aparecerão aqui assim que forem lançadas pelo docente.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 border border-slate-200 rounded-xl bg-white overflow-hidden">
              {gradeRecords.map((g, index) => {
                const statusInfo =
                  g.status === 'passed'
                    ? { label: 'Aprovado', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' }
                    : g.status === 'recovery'
                      ? { label: 'Recuperação', cls: 'text-[#9A6700] bg-amber-50 border-amber-200' }
                      : g.status === 'failed'
                        ? { label: 'Reprovado', cls: 'text-red-700 bg-red-50 border-red-200' }
                        : { label: 'Em curso', cls: 'text-slate-600 bg-slate-50 border-slate-200' };

                return (
                  <div
                    key={g.id ?? `${g.class_id}-${g.period_number}-${index}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {g.class_name || resolvedClassName} · Período {g.period_number}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {[
                          g.components_grade != null ? `Avaliações: ${Number(g.components_grade).toFixed(1)}` : null,
                          g.skills_grade != null ? `Competências: ${Number(g.skills_grade).toFixed(1)}` : null,
                          g.attendance != null ? `Presença: ${Math.round(Number(g.attendance))}%` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Sem detalhe por componente'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-base font-bold text-[#004B87] tabular-nums">
                        {g.final_grade != null ? Number(g.final_grade).toFixed(1) : '—'}
                      </span>
                      <span
                        className={cn(
                          "text-[11px] font-semibold px-2.5 py-0.5 rounded-md border",
                          statusInfo.cls
                        )}
                      >
                        {statusInfo.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ),
    },
  ];

  const profileSidebar = (
    <div className="space-y-4">
      <div className="flex flex-col items-center text-center pb-4 border-b border-slate-200">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#004B87] to-[#0066B3] text-white font-bold text-lg shadow-sm">
          {getInitials(formData.name || 'Estudante')}
        </div>
        <h3 className="mt-3 text-sm font-bold leading-snug text-slate-900">
          {formData.name || 'Estudante'}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Estudante <span aria-hidden="true">·</span>{' '}
          <span className={cn("font-semibold", statusTextClass)}>{statusLabel}</span>
        </p>
      </div>

      <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white py-2.5 text-center">
        <div>
          <p className="text-lg font-bold text-[#004B87] leading-none tabular-nums">
            {averageGrade !== null ? averageGrade.toFixed(1) : '—'}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500">Média</p>
        </div>
        <div>
          <p className="text-lg font-bold text-[#9A6700] leading-none tabular-nums">
            {averageAttendance !== null ? `${averageAttendance}%` : '—'}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500">Presença</p>
        </div>
      </div>

      <dl className="divide-y divide-slate-200/80 text-xs">
        {[
          { label: 'Email', value: formData.email || '—', breakAll: true },
          { label: 'Telefone', value: formData.phone || '—', breakAll: false },
          { label: 'Nascimento', value: formatDate(formData.birthDate), breakAll: false },
          { label: 'Turma', value: resolvedClassName, breakAll: false },
          { label: 'Nível', value: formData.level || '—', breakAll: false },
          ...(currentUserRole === 'admin'
            ? [{ label: 'Financeiro', value: financeStatusSummary.label, breakAll: false }]
            : []),
        ].map(({ label, value, breakAll }) => (
          <div key={label} className="py-2 first:pt-0 last:pb-0">
            <dt className="text-[11px] font-medium text-slate-400">{label}</dt>
            <dd
              title={value}
              className={cn(
                "mt-0.5 text-xs font-semibold text-slate-700 leading-snug",
                breakAll ? "break-all" : "break-words"
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );

  return (
    <>
      <ProfileModalBase
        isOpen={isOpen}
        onClose={onClose}
        title={formData.name || 'Estudante'}
        headerSubtitle={resolvedClassName}
        headerIcon={GraduationCap}
        status={formData.status}
        isEditing={isEditing}
        onEdit={handleEdit}
        onSave={handleSave}
        onCancel={handleCancel}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab as 'perfil' | 'academico' | 'historico')}
        showEditButton={currentUserRole === 'admin'}
        maxWidth="5xl"
        sidebar={profileSidebar}
      />

      {/* Password Reset Dialog */}
      <AlertDialog open={showPasswordReset} onOpenChange={setShowPasswordReset}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="h-11 w-11 bg-gradient-to-br from-[#FDA803] to-[#FFC24D] rounded-xl flex items-center justify-center shrink-0">
                <Lock className="h-5 w-5 text-[#0B2B60]" />
              </div>
              <div>
                <AlertDialogTitle className="text-[#004B87]">Resetar Senha</AlertDialogTitle>
                <AlertDialogDescription className="text-xs">
                  Defina uma nova senha para {student.name}
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs text-slate-700 font-semibold">
                Nova Senha
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={passwordData.password}
                  onChange={(e) => setPasswordData((prev) => ({ ...prev, password: e.target.value }))}
                  className="pl-10 pr-10 h-9 text-sm"
                  placeholder="Digite a nova senha"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-muted-foreground hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword" className="text-xs text-slate-700 font-semibold">
                Confirmar Nova Senha
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={passwordData.confirmPassword}
                  onChange={(e) =>
                    setPasswordData((prev) => ({ ...prev, confirmPassword: e.target.value }))
                  }
                  className="pl-10 pr-10 h-9 text-sm"
                  placeholder="Confirme a nova senha"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-2.5 text-muted-foreground hover:text-slate-700"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {passwordError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
                  <p className="text-xs text-red-700">{passwordError}</p>
                </div>
              </div>
            )}

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
              <p className="text-xs text-[#8A5E00] font-semibold">O que acontece após o reset:</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                O estudante fará login com a senha temporária definida aqui e será obrigado a criar uma nova senha pessoal antes de aceder ao sistema.
              </p>
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setPasswordData({ password: '', confirmPassword: '' });
                setPasswordError('');
              }}
              className="text-xs h-9"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handlePasswordReset}
              className="bg-gradient-to-r from-[#FDA803] to-[#FFC24D] hover:from-[#E89A00] hover:to-[#F5B33A] text-[#0B2B60] text-xs h-9 font-semibold"
            >
              <Key className="h-3.5 w-3.5 mr-1.5" />
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
