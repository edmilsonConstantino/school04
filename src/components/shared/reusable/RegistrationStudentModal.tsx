// src/components/shared/RegistrationStudentModal.tsx

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  BookOpen,
  ChevronRight,
  DollarSign,
  FileText,
  Sparkles,
  User,
  Printer,
  MessageCircle,
  CheckCircle2,
  ClipboardCheck,
  AlertTriangle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import { Registration } from "./RegistrationList";

import courseService from "@/services/courseService";
import studentService from "@/services/studentService";
import classService from "@/services/classService";
import { useSettingsData } from "@/hooks/useSettingsData";

import { StudentTab } from "../registration-student-modal/tabs/StudentTab";
import { CourseTab } from "../registration-student-modal/tabs/CourseTab";
import { PaymentTab } from "../registration-student-modal/tabs/PaymentTab";
import { ConfirmationTab } from "../registration-student-modal/tabs/ConfirmationTab";
// Removido: CredentialsTab - credenciais são geradas na INSCRIÇÃO, não na matrícula

import { generateCurrentPeriod } from "../registration-student-modal/utils/generateCurrentPeriod";
import { formatCurrency } from "../registration-student-modal/utils/formatCurrency";
import { generateStudentCode } from "../registration-student-modal/utils/generateStudentCode";
// Removido: generateUsername e generatePassword - credenciais são geradas na INSCRIÇÃO

import type {
  RegistrationModalTab,
  RegistrationFormData,
  RegistrationFormErrors,
  Student,
  Course,
  ClassItem,
} from "../registration-student-modal/types/registrationModal.types";

interface RegistrationStudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  registrationData?: Registration | null;
  isEditing?: boolean;
  onSave: (registrationData: Partial<Registration>) => void;
  existingRegistrations?: Registration[];
  preSelectedStudentId?: number | null;
}

// Removido: credentials tab - credenciais são geradas na INSCRIÇÃO, não na matrícula
const TABS: Array<{
  id: RegistrationModalTab;
  label: string;
  desc: string;
  icon: any;
}> = [
  { id: "student", label: "Estudante", desc: "Selecionar Aluno", icon: User },
  { id: "course", label: "Curso e Turma", desc: "Escolher Curso", icon: BookOpen },
  { id: "payment", label: "Valores", desc: "Taxas e Mensalidade", icon: DollarSign },
  { id: "confirmation", label: "Confirmação", desc: "Resumo e Pagamento", icon: ClipboardCheck },
];

// Removido: username e password - credenciais são geradas na INSCRIÇÃO, não na matrícula
const buildInitialFormData = (): RegistrationFormData => ({
  studentId: 0,
  studentName: "",
  studentCode: "",
  courseId: "",
  courseName: "",
  classId: undefined,
  className: "",
  turno: undefined, // ✅ Turno obrigatório para avançar
  period: generateCurrentPeriod(),
  enrollmentDate: new Date().toISOString().split("T")[0],
  status: "pending", // ✅ Pendente até pagar taxa obrigatória
  paymentStatus: "pending",
  enrollmentFee: 0,
  enrollmentFeeIsento: false,
  monthlyFee: 0,
  observations: "",
  registrationType: "new",
  // Campos de pagamento (ConfirmationTab)
  paidAmount: 0,
  paymentMethod: "cash",
  paymentReference: "",
  includeFirstMonth: false,
});

export function RegistrationStudentModal({
  isOpen,
  onClose,
  registrationData,
  isEditing = false,
  onSave,
  existingRegistrations = [],
  preSelectedStudentId,
}: RegistrationStudentModalProps) {
  const [activeTab, setActiveTab] = useState<RegistrationModalTab>("student");
  const { settings } = useSettingsData();

  const [students, setStudents] = useState<Student[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);

  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [isLoadingCourses, setIsLoadingCourses] = useState(false);
  const [isLoadingClasses, setIsLoadingClasses] = useState(false);

  const [studentSearch, setStudentSearch] = useState("");
  const [showChatPrompt, setShowChatPrompt] = useState(false);
  const [showReceiptPrompt, setShowReceiptPrompt] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const [formData, setFormData] = useState<RegistrationFormData>(buildInitialFormData);
  const [formErrors, setFormErrors] = useState<RegistrationFormErrors>({});

  // -----------------------------
  // Helpers
  // -----------------------------
  const onChangeField = <K extends keyof RegistrationFormData>(field: K, value: RegistrationFormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setFormErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === formData.studentId),
    [students, formData.studentId]
  );

  const selectedCourse = useMemo(
    () => courses.find((c) => c.codigo === formData.courseId),
    [courses, formData.courseId]
  );

  const filteredClasses = useMemo(() => {
    if (!formData.courseId) return [];
    return classes.filter((c) => c.curso === formData.courseId);
  }, [classes, formData.courseId]);

  const filteredStudents = useMemo(() => {
    const query = studentSearch.toLowerCase().trim();
    return students.filter((s) => {
      // não listar o já selecionado
      if (formData.studentId && s.id === formData.studentId) return false;

      if (!query) return true;

      return (
        (s.name?.toLowerCase() || "").includes(query) ||
        (s.email?.toLowerCase() || "").includes(query) ||
        (s.username?.toLowerCase() || "").includes(query)
      );
    });
  }, [students, studentSearch, formData.studentId]);

  // -----------------------------
  // Load base data (students/courses/classes)
  // -----------------------------
  useEffect(() => {
    const loadData = async () => {
      if (!isOpen) return;

      try {
        setIsLoadingStudents(true);
        setIsLoadingCourses(true);
        setIsLoadingClasses(true);

        const [studentsData, coursesData, classesData] = await Promise.all([
          studentService.getAll(),
          courseService.getAll(),
          classService.getAll(),
        ]);

        setStudents(studentsData);
        setCourses(coursesData);

        // classService returns fields in English (name, schedule, code, schedule_days).
        // CourseTab expects Portuguese field names (nome, turno, codigo, dias_semana).
        // Map here so CourseTab filters work correctly.
        const mappedClasses: ClassItem[] = (classesData as ClassItem[]).map((c) => ({
          id: c.id,
          nome: c.name ?? c.nome ?? '',
          codigo: c.code ?? c.codigo ?? null,
          dias_semana: c.schedule_days ?? c.dias_semana ?? null,
          curso: c.curso ?? null,
          turno: (c.schedule ?? c.turno ?? null) as ClassItem['turno'],
          capacity: c.capacity ?? null,
          students: c.students ?? null,
        }));
        setClasses(mappedClasses);
      } catch (error) {
        console.error("Erro ao carregar dados:", error);
        toast.error("Erro ao carregar dados");
      } finally {
        setIsLoadingStudents(false);
        setIsLoadingCourses(false);
        setIsLoadingClasses(false);
      }
    };

    loadData();
  }, [isOpen]);

  // -----------------------------
  // Reset/open behavior
  // -----------------------------
  useEffect(() => {
    if (!isOpen) return;

    setActiveTab("student");
    setStudentSearch("");
    setFormErrors({});

    if (registrationData && isEditing) {
      // se vier do backend com campos em snake_case, ideal: mapear antes.
      // aqui estamos assumindo que registrationData já vem no formato esperado do formulário.
      setFormData(registrationData as any);
    } else {
      // Se veio da inscrição, pré-selecionar "new" como tipo
      const initialData = buildInitialFormData();
      if (preSelectedStudentId) {
        initialData.registrationType = "new"; // Novo Estudante - Primeira Matrícula
      }
      setFormData(initialData);
    }
  }, [isOpen, registrationData, isEditing, preSelectedStudentId]);

  // -----------------------------
  // Pré-selecionar estudante quando vem da inscrição
  // -----------------------------
  useEffect(() => {
    if (!isOpen || !preSelectedStudentId || students.length === 0) return;

    // Encontrar o estudante pré-selecionado
    const student = students.find(s => s.id === preSelectedStudentId);
    if (student) {
      // Pré-selecionar o estudante automaticamente
      onChangeField("studentId", student.id);
      onChangeField("studentName", student.name || "");
      onChangeField("studentCode", student.username || `MAT${student.id}`);
      onChangeField("registrationType", "new"); // Primeira matrícula
    }
  }, [isOpen, preSelectedStudentId, students]);

  // -----------------------------
  // Select handlers
  // -----------------------------
  const handleSelectStudent = (student: Student) => {
    onChangeField("studentId", student.id);
    onChangeField("studentName", student.name || "");
    onChangeField("studentCode", student.username || `MAT${student.id}`);
    setStudentSearch("");
  };

  const handleClearStudent = () => {
    onChangeField("studentId", 0);
    onChangeField("studentName", "");
    onChangeField("studentCode", "");
  };

  const handleSelectCourse = (course: Course) => {
    onChangeField("courseId", course.codigo);
    onChangeField("courseName", course.nome);

    onChangeField("monthlyFee", (course.mensalidade as any) || 2500);

    // Taxa de matrícula: lógica de prioridade
    // 1. Se curso é isento → SEMPRE isento (independente do global)
    // 2. Se definições globais estão activas + isento global → isento para todos
    // 3. Se definições globais estão activas → usar valor global
    // 4. Se definições globais desactivadas → usar valor do curso
    if (course.isento_matricula) {
      onChangeField("enrollmentFee", 0);
      onChangeField("enrollmentFeeIsento", true);
    } else if (settings.registrationFeeGlobalEnabled && settings.registrationFeeIsento) {
      onChangeField("enrollmentFee", 0);
      onChangeField("enrollmentFeeIsento", true);
    } else if (settings.registrationFeeGlobalEnabled) {
      onChangeField("enrollmentFee", settings.registrationFee || 0);
      onChangeField("enrollmentFeeIsento", false);
    } else {
      onChangeField("enrollmentFee", (course.taxa_matricula as any) || 0);
      onChangeField("enrollmentFeeIsento", false);
    }

    // reset turma ao trocar curso
    onChangeField("classId", undefined);
    onChangeField("className", "");
  };

  const handleSelectClass = (classItem: ClassItem) => {
    onChangeField("classId", classItem.id);
    onChangeField("className", classItem.nome);
  };

  // O username (STUDXX.0001.ANO) é gerado automaticamente pelo backend.

  // -----------------------------
  // Validation
  // (Removida validação de username/password - credenciais são geradas na INSCRIÇÃO)
  // -----------------------------

  // Verificar se a taxa de matrícula foi paga (ou se é isento)
  const enrollmentFee = Number(formData.enrollmentFee || 0);
  const paidAmount = Number(formData.paidAmount || 0);
  const isEnrollmentIsento = formData.enrollmentFeeIsento === true || enrollmentFee === 0;
  const isEnrollmentPaid = isEnrollmentIsento || (paidAmount >= enrollmentFee && enrollmentFee > 0);

  const validateForm = (): boolean => {
    const errors: RegistrationFormErrors = {};

    if (!formData.registrationType) errors.registrationType = "Selecione o tipo de inscrição";
    if (!formData.studentId || formData.studentId === 0) errors.studentId = "Selecione um estudante";
    if (!formData.courseId) errors.courseId = "Selecione um curso";
    if (!formData.period) errors.period = "Período é obrigatório";
    if (!formData.enrollmentDate) errors.enrollmentDate = "Data de matrícula é obrigatória";

    // ✅ VALIDAÇÃO DE PAGAMENTO OBRIGATÓRIO
    if (!isEnrollmentPaid) {
      errors.payment = "A taxa de matrícula deve ser paga para confirmar a matrícula";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Validação por tab - retorna mensagem de erro ou null se válido
  // ATUALIZADO: Tipo de matrícula e turno são obrigatórios no CourseTab
  const validateTab = (tabId: RegistrationModalTab): string | null => {
    switch (tabId) {
      case "student":
        // StudentTab: apenas seleção do estudante
        if (!formData.studentId || formData.studentId === 0) return "Selecione um estudante primeiro";
        return null;
      case "course":
        // CourseTab: curso + tipo de matrícula + turno (TODOS OBRIGATÓRIOS)
        if (!formData.courseId) return "Selecione um curso primeiro";
        if (!formData.registrationType) return "Selecione o tipo de matrícula";
        if (!formData.turno) return "Selecione o turno (manhã, tarde ou noite)";
        return null;
      case "payment":
        // 0 is a valid fee (means free). Only block if fee is null/undefined or negative.
        if (!formData.enrollmentFeeIsento && (formData.enrollmentFee == null || Number(formData.enrollmentFee) < 0)) return "Defina a taxa de matrícula";
        if (!formData.monthlyFee || Number(formData.monthlyFee) <= 0) return "Defina a mensalidade";
        return null;
      case "confirmation":
        return null;
      default:
        return null;
    }
  };

  // Verifica se pode navegar para um tab específico
  const canNavigateToTab = (targetTab: RegistrationModalTab): { allowed: boolean; error?: string } => {
    const tabOrder: RegistrationModalTab[] = ["student", "course", "payment", "confirmation"];
    const currentIndex = tabOrder.indexOf(activeTab);
    const targetIndex = tabOrder.indexOf(targetTab);

    // Sempre pode voltar para tabs anteriores ou ficar no mesmo
    if (targetIndex <= currentIndex) {
      return { allowed: true };
    }

    // Para avançar, precisa validar todos os tabs anteriores ao destino
    for (let i = 0; i < targetIndex; i++) {
      const error = validateTab(tabOrder[i]);
      if (error) {
        return { allowed: false, error };
      }
    }

    return { allowed: true };
  };

  // Handler para clique no sidebar
  const handleTabClick = (tabId: RegistrationModalTab) => {
    const { allowed, error } = canNavigateToTab(tabId);
    if (allowed) {
      setActiveTab(tabId);
    } else if (error) {
      toast.error(error);
    }
  };

  const validateAndNext = () => {
    const error = validateTab(activeTab);
    if (error) {
      toast.error(error);
      return;
    }

    // Ordem dos tabs incluindo confirmation
    const order: RegistrationModalTab[] = ["student", "course", "payment", "confirmation"];
    const nextIndex = order.indexOf(activeTab) + 1;
    if (nextIndex < order.length) setActiveTab(order[nextIndex]);
  };

  // -----------------------------
  // Save
  // -----------------------------
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    // ✅ Verificar pagamento primeiro
    if (!isEnrollmentPaid) {
      toast.error("A taxa de matrícula deve ser paga para confirmar a matrícula");
      return;
    }

    if (!validateForm()) {
      toast.error("Preencha todos os campos obrigatórios");
      setActiveTab("student");
      return;
    }

    // ✅ Mapeamento para API
    // username é gerado automaticamente pelo backend
    const mappedData = {
      student_id: formData.studentId,
      course_id: formData.courseId,
      class_id: formData.classId || null,
      period: formData.period,
      enrollment_date: formData.enrollmentDate,
      // Pagamento já foi validado (isEnrollmentPaid=true) → matrícula activa
      status: isEnrollmentPaid ? 'active' : formData.status,
      payment_status: isEnrollmentPaid ? 'paid' : formData.paymentStatus,
      enrollment_fee: formData.enrollmentFee,
      monthly_fee: formData.monthlyFee,
      observations: formData.observations,
      registration_type: formData.registrationType,
      // Campos de pagamento (ConfirmationTab)
      paid_amount: formData.paidAmount || 0,
      payment_method: formData.paymentMethod || 'cash',
      payment_reference: formData.paymentReference || '',
      include_first_month: formData.includeFirstMonth || false,
    };

    setIsSaving(true);
    try {
      await onSave(mappedData as any);
      // Mostrar modal de sucesso após salvar (sem toast duplicado)
      setShowReceiptPrompt(true);
    } catch (error: any) {
      console.error("Erro ao salvar matrícula:", error);
      toast.error(error.message || "Erro ao salvar matrícula");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrintReceipt = () => {
    const receiptContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Recibo de Matrícula - ${formData.studentName}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; }
          .header { text-align: center; margin-bottom: 40px; border-bottom: 3px solid #004B87; padding-bottom: 20px; }
          .header h1 { color: #004B87; margin: 0; font-size: 28px; }
          .header p { color: #666; margin: 5px 0; }
          .section { margin: 30px 0; }
          .section h2 { color: #004B87; font-size: 18px; margin-bottom: 15px; border-bottom: 2px solid #FDA803; padding-bottom: 5px; }
          .info-row { display: flex; justify-content: space-between; padding: 10px; border-bottom: 1px solid #eee; }
          .info-row strong { color: #333; }
          .total { background: #f8f9fa; padding: 15px; margin-top: 20px; border-left: 4px solid #FDA803; }
          .footer { margin-top: 50px; text-align: center; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Bright Minds Business School</h1>
          <p>Recibo de Matrícula</p>
          <p>Data: ${new Date().toLocaleDateString('pt-PT')}</p>
        </div>

        <div class="section">
          <h2>Dados do Estudante</h2>
          <div class="info-row"><span><strong>Nome:</strong></span><span>${formData.studentName}</span></div>
          <div class="info-row"><span><strong>Código:</strong></span><span>${formData.studentCode}</span></div>
          <div class="info-row"><span><strong>Email:</strong></span><span>${selectedStudent?.email || '-'}</span></div>
        </div>

        <div class="section">
          <h2>Dados do Curso</h2>
          <div class="info-row"><span><strong>Curso:</strong></span><span>${formData.courseName}</span></div>
          <div class="info-row"><span><strong>Turma:</strong></span><span>${formData.className || 'Não atribuída'}</span></div>
          <div class="info-row"><span><strong>Período:</strong></span><span>${formData.period}</span></div>
          <div class="info-row"><span><strong>Data de Matrícula:</strong></span><span>${new Date(formData.enrollmentDate).toLocaleDateString('pt-PT')}</span></div>
        </div>

        <div class="section">
          <h2>Dados Financeiros</h2>
          <div class="info-row"><span><strong>Taxa de Matrícula:</strong></span><span>${formatCurrency(formData.enrollmentFee)}</span></div>
          <div class="info-row"><span><strong>Mensalidade:</strong></span><span>${formatCurrency(formData.monthlyFee)}</span></div>
          <div class="total">
            <strong>Total a Pagar:</strong> ${formatCurrency(formData.enrollmentFee + formData.monthlyFee)}
          </div>
        </div>

        <div class="footer">
          <p>Este documento comprova a matrícula do estudante no curso indicado.</p>
          <p>Gerado em ${new Date().toLocaleString('pt-PT')}</p>
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(receiptContent);
      printWindow.document.close();
      printWindow.print();
      toast.success("Recibo de matrícula gerado!");
    }
  };

  // -----------------------------
  // UI
  // -----------------------------
  return (
    <Dialog open={isOpen} onOpenChange={() => setShowCancelConfirm(true)}>
      <DialogContent
        className="max-w-5xl p-0 overflow-hidden border-none shadow-2xl bg-white"
        preventOutsideClose={true}
      >
        <div className="flex h-[620px] max-h-[calc(100dvh-2rem)]">
          {/* SIDEBAR (por enquanto no pai) */}
          <div className="w-72 bg-[#004B87] p-8 flex flex-col text-white">
            <div className="flex items-center gap-3 mb-12">
              <div className="h-10 w-10 bg-[#FDA803] rounded-xl flex items-center justify-center shadow-lg shadow-yellow-500/30">
                <FileText className="text-white h-6 w-6" />
              </div>
              <div>
                <h2 className="font-bold text-lg leading-none">Matrícula</h2>
                <span className="text-[10px] text-blue-200 uppercase tracking-widest">
                  {isEditing ? "Editar Matrícula" : "Nova Matrícula"}
                </span>
              </div>
            </div>

            <nav className="space-y-4 flex-1">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => handleTabClick(tab.id)}
                  className={cn(
                    "w-full flex items-start gap-4 p-4 rounded-2xl transition-all duration-300 text-left group",
                    activeTab === tab.id
                      ? "bg-white/10 text-white ring-1 ring-[#FDA803]/30 shadow-xl"
                      : "text-blue-200/60 hover:text-white hover:bg-white/5"
                  )}
                >
                  <div
                    className={cn(
                      "p-2 rounded-lg transition-colors",
                      activeTab === tab.id
                        ? "bg-[#FDA803] text-[#0B2B60]"
                        : "bg-[#003A6B] text-blue-300 group-hover:bg-[#003A6B]/80"
                    )}
                  >
                    <tab.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">{tab.label}</p>
                    <p className="text-[11px] opacity-60">{tab.desc}</p>
                  </div>
                </button>
              ))}
            </nav>

            <div className="mt-auto p-4 bg-[#FDA803]/10 border border-[#FDA803]/20 rounded-2xl">
              <div className="flex items-center gap-2 mb-2 text-[#8A5E00]">
                <Sparkles className="h-4 w-4" />
                <span className="text-xs font-bold uppercase">Importante</span>
              </div>
              <p className="text-[11px] text-blue-100 leading-relaxed">
                O estudante deve estar previamente cadastrado no sistema.
              </p>
            </div>
          </div>

          {/* CONTENT */}
          <div className="flex-1 flex flex-col">
            <header className="px-10 py-8 border-b border-slate-100">
              <DialogTitle className="text-2xl font-black text-slate-800 tracking-tight">
                {isEditing ? "Editar Matrícula" : "Nova Matrícula"}
              </DialogTitle>
              <div className="flex items-center gap-2 text-slate-400 text-sm mt-1">
                <span>Gestão de Matrículas</span>
                <ChevronRight className="h-3 w-3" />
                <span className="text-[#8A5E00] font-medium">{activeTab.toUpperCase()}</span>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto px-10 py-8 custom-scrollbar bg-slate-50/30">
              {activeTab === "student" && (
                <StudentTab
                  formData={formData}
                  formErrors={formErrors}
                  studentSearch={studentSearch}
                  onStudentSearchChange={setStudentSearch}
                  students={students}
                  filteredStudents={filteredStudents}
                  selectedStudent={selectedStudent}
                  isLoadingStudents={isLoadingStudents}
                  onSelectStudent={handleSelectStudent}
                  onClearStudent={handleClearStudent}
                  onChangeField={onChangeField}
                  isPreSelected={Boolean(preSelectedStudentId)}
                />
              )}

              {activeTab === "course" && (
                <CourseTab
                  formData={formData}
                  formErrors={formErrors}
                  courses={courses}
                  classes={classes}
                  filteredClasses={filteredClasses}
                  isLoadingCourses={isLoadingCourses}
                  isLoadingClasses={isLoadingClasses}
                  existingRegistrations={existingRegistrations}
                  onSelectCourse={handleSelectCourse}
                  onSelectClass={handleSelectClass}
                  onChangeField={onChangeField}
                  formatCurrency={formatCurrency}
                  isPreSelected={Boolean(preSelectedStudentId)}
                  getStudentCourseHistory={(studentId, courseId) => {
                    // Verificar histórico do estudante no curso
                    // Por enquanto, verifica nas existingRegistrations
                    const hasHistory = existingRegistrations.some(
                      (reg) => reg.studentId === studentId && reg.courseId === courseId
                    );

                    // TODO: Implementar API para buscar módulos reprovados
                    // Por enquanto, retorna sem módulos reprovados
                    return {
                      hasHistory,
                      hasFailedModules: false,
                      failedModules: [],
                    };
                  }}
                />
              )}

              {activeTab === "payment" && (
                <PaymentTab
                  formData={formData}
                  onChangeField={onChangeField}
                  formatCurrency={formatCurrency}
                />
              )}

              {activeTab === "confirmation" && (
                <ConfirmationTab
                  formData={formData}
                  onChangeField={onChangeField}
                  formatCurrency={formatCurrency}
                  selectedStudent={selectedStudent}
                  selectedCourse={selectedCourse}
                />
              )}
              {/* Removido: CredentialsTab - credenciais são geradas na INSCRIÇÃO */}
            </div>

            {/* FOOTER */}
            <footer className="px-10 py-6 border-t border-slate-100 bg-white flex justify-between items-center">
              <Button
                variant="ghost"
                onClick={() => setShowCancelConfirm(true)}
                className="text-slate-400 hover:text-slate-600 font-bold uppercase text-[11px] tracking-widest"
              >
                Cancelar
              </Button>

              <div className="flex gap-3">
                {activeTab !== "confirmation" ? (
                  <Button
                    onClick={validateAndNext}
                    className="bg-[#FDA803] text-[#0B2B60] hover:bg-[#E89A00] px-8 h-12 rounded-xl flex gap-2 font-bold transition-all active:scale-95 shadow-lg shadow-yellow-200"
                  >
                    Próximo Passo <ChevronRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <div className="flex flex-col items-end gap-2">
                    {/* Aviso de pagamento pendente */}
                    {!isEnrollmentPaid && (
                      <p className="text-xs text-red-500 font-medium">
                        ⚠️ Confirme o pagamento da taxa para finalizar
                      </p>
                    )}
                    <Button
                      onClick={handleSave}
                      disabled={isSaving || !isEnrollmentPaid}
                      className={cn(
                        "px-10 h-12 rounded-xl flex gap-2 font-bold transition-all active:scale-95 shadow-xl disabled:opacity-70 disabled:cursor-not-allowed",
                        isEnrollmentPaid
                          ? "bg-gradient-to-r from-green-500 to-emerald-600 text-white hover:from-green-600 hover:to-emerald-700 shadow-green-500/30"
                          : "bg-gradient-to-r from-slate-400 to-slate-500 text-white shadow-slate-300/30"
                      )}
                    >
                      {isSaving ? (
                        <>
                          <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          Salvando...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          {isEditing ? "Atualizar Matrícula" : "Confirmar Matrícula"}
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </footer>

            {/* FLOATING CHAT BUTTON */}
            <button
              onClick={() => setShowChatPrompt(true)}
              className="fixed bottom-6 right-6 h-14 w-14 bg-gradient-to-r from-[#FDA803] to-[#FFC24D] hover:from-[#E89A00] hover:to-[#F5B33A] text-[#0B2B60] rounded-full shadow-2xl flex items-center justify-center transition-all hover:scale-110 active:scale-95 z-50"
              title="Enviar mensagem"
            >
              <MessageCircle className="h-6 w-6" />
            </button>

            {/* RECEIPT PROMPT MODAL - SUCESSO DA MATRÍCULA */}
            {showReceiptPrompt && (
              <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl shadow-2xl overflow-hidden max-w-lg w-full">
                  {/* Header azul de sucesso */}
                  <div className="relative bg-gradient-to-r from-[#004B87] to-[#0066B3] px-8 py-6 text-white text-center">
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Fechar"
                      className="absolute right-4 top-4 h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    <div className="h-16 w-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <CheckCircle2 className="h-10 w-10 text-white" />
                    </div>
                    <h3 className="text-2xl font-bold mb-1">Matrícula Concluída!</h3>
                    <p className="text-blue-100 text-sm">O estudante foi matriculado com sucesso no curso <strong>{formData.courseName}</strong></p>
                  </div>

                  {/* Conteúdo */}
                  <div className="px-8 py-6">
                    {/* Resumo do estudante */}
                    <div className="bg-slate-50 rounded-xl p-4 mb-6">
                      <div className="flex items-center gap-4">
                        <div className="h-14 w-14 bg-gradient-to-br from-[#004B87] to-[#0066B3] rounded-xl flex items-center justify-center text-white font-bold text-xl">
                          {formData.studentName?.charAt(0)?.toUpperCase() || 'E'}
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-800">{formData.studentName}</h4>
                          <p className="text-sm text-slate-500">{formData.courseName}</p>
                          <p className="text-xs text-[#8A5E00] font-mono">{formData.studentCode}</p>
                        </div>
                      </div>
                    </div>

                    <p className="text-slate-600 text-center mb-6">
                      Deseja imprimir o recibo de matrícula agora?
                    </p>

                    {/* Botões */}
                    <div className="flex gap-3">
                      <Button
                        variant="outline"
                        onClick={() => {
                          setShowReceiptPrompt(false);
                          onClose();
                        }}
                        className="flex-1 h-12 border-2 border-slate-300 hover:border-slate-400"
                      >
                        Concluído
                      </Button>
                      <Button
                        onClick={() => {
                          handlePrintReceipt();
                          setShowReceiptPrompt(false);
                          onClose();
                        }}
                        className="flex-1 h-12 bg-gradient-to-r from-[#004B87] to-[#0066B3] hover:from-[#003A6B] hover:to-[#005599] text-white font-bold"
                      >
                        <Printer className="h-4 w-4 mr-2" />
                        Imprimir Recibo
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* CHAT PROMPT MODAL */}
            {showChatPrompt && (
              <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full relative">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold text-[#004B87]">Enviar Mensagem</h3>
                    <button
                      type="button"
                      onClick={() => setShowChatPrompt(false)}
                      aria-label="Fechar"
                      className="h-8 w-8 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-slate-600 mb-6">
                    Deseja enviar uma mensagem de boas-vindas ao estudante <strong>{formData.studentName}</strong>?
                  </p>

                  <textarea
                    className="w-full h-32 p-3 border-2 border-slate-200 rounded-xl focus:border-[#FDA803] focus:outline-none resize-none mb-4"
                    placeholder="Digite sua mensagem aqui..."
                    defaultValue={`Olá ${formData.studentName},\n\nSeja bem-vindo(a) ao Bright Minds!\n\nSua matrícula foi realizada com sucesso no curso ${formData.courseName}.\n\nEstamos muito felizes em tê-lo(a) conosco!`}
                  />

                  <div className="flex gap-3">
                    <Button
                      variant="ghost"
                      onClick={() => setShowChatPrompt(false)}
                      className="flex-1"
                    >
                      Cancelar
                    </Button>
                    <Button
                      onClick={() => {
                        toast.success("Mensagem enviada com sucesso!");
                        setShowChatPrompt(false);
                      }}
                      className="flex-1 bg-gradient-to-r from-[#FDA803] to-[#FFC24D] hover:from-[#E89A00] hover:to-[#F5B33A] text-[#0B2B60]"
                    >
                      Enviar
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* CANCEL CONFIRMATION MODAL */}
            {showCancelConfirm && (
              <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-md w-full animate-in zoom-in-95 duration-200">
                  {/* Header com ícone de alerta */}
                  <div className="bg-gradient-to-r from-[#FDA803] to-[#FFC24D] px-6 py-5 text-[#0B2B60]">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 bg-white/20 rounded-full flex items-center justify-center">
                          <AlertTriangle className="h-7 w-7 text-white" />
                        </div>
                        <div>
                          <h3 className="text-xl font-bold">Cancelar Matrícula</h3>
                          <p className="text-yellow-100 text-sm">Os dados não salvos serão perdidos</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCancelConfirm(false)}
                        aria-label="Fechar"
                        className="h-8 w-8 rounded-full bg-white/25 hover:bg-white/40 flex items-center justify-center text-[#0B2B60] transition-colors"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Conteúdo */}
                  <div className="p-6">
                    <p className="text-slate-600 text-center mb-6">
                      Tem certeza que deseja cancelar o processo de matrícula?
                      {formData.studentName && (
                        <span className="block mt-2 text-slate-800 font-medium">
                          Estudante: <strong>{formData.studentName}</strong>
                        </span>
                      )}
                    </p>

                    {/* Botões */}
                    <div className="flex gap-3">
                      <Button
                        variant="outline"
                        onClick={() => setShowCancelConfirm(false)}
                        className="flex-1 h-12 border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50 font-bold"
                      >
                        Não, Continuar
                      </Button>
                      <Button
                        onClick={() => {
                          setShowCancelConfirm(false);
                          onClose();
                        }}
                        className="flex-1 h-12 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-bold"
                      >
                        Sim, Cancelar
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
