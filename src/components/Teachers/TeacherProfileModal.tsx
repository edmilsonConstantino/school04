// src/components/Teachers/TeacherProfileModal.tsx - USANDO ProfileModalBase

import React, { useState, useEffect } from "react";
import { ProfileModalBase, ProfileTab, PROFILE_MODAL_STYLES } from "@/components/shared/ProfileModalBase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  User,
  GraduationCap,
  Users,
  BookOpen,
  Sun,
  Sunset,
  Moon,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Activity,
  Clock,
  KeyRound,
  Edit3,
  FileText,
  X,
} from "lucide-react";
import courseService from "@/services/courseService";
import classService from "@/services/classService";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface Course {
  id: number;
  codigo: string;
  nome: string;
  status: string;
}

interface AssignedClass {
  id: number;
  name: string;
  code?: string;
  curso?: string;
  schedule?: string;
  students?: number;
  room?: string;
  teacher_id?: number;
  teacherId?: number;
}

interface Teacher {
  id: number;
  name: string;
  email: string;
  classes: number;
  students: number;
  status: "active" | "inactive" | "suspended";
  phone?: string;
  genero?: 'M' | 'F';
  specialization?: string;
  contractType?: string;
  cursos?: string;
  turnos?: string;
  experience?: string;
  qualifications?: string;
  lastActivity?: string;
  activityLog?: {
    id: string;
    action: string;
    date: string;
    details: string;
    type?: 'login' | 'update' | 'assignment' | 'other';
  }[];
}

interface TeacherProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  teacher: Teacher | null;
  onSave?: (updatedTeacher: Teacher) => void;
}

export function TeacherProfileModal({
  isOpen,
  onClose,
  teacher,
  onSave,
}: TeacherProfileModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<Teacher | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [courses, setCourses] = useState<Course[]>([]);
  const [teacherClasses, setTeacherClasses] = useState<AssignedClass[]>([]);
  const [allClasses, setAllClasses] = useState<AssignedClass[]>([]);
  const [showAssignClasses, setShowAssignClasses] = useState(false);
  const [activeTab, setActiveTab] = useState<'perfil' | 'turmas' | 'historico'>('perfil');

  useEffect(() => {
    if (teacher && isOpen) {
      setFormData({ ...teacher });
      setIsEditing(false);
      setErrors({});
      setShowAssignClasses(false);
      setActiveTab('perfil');
      loadCourses();
      loadTeacherClasses(teacher.id);
      loadAllClasses();
    }
  }, [teacher, isOpen]);

  const loadCourses = async () => {
    try {
      const result = await courseService.getAll();
      if (Array.isArray(result)) {
        setCourses(result.filter((c: Course) => c.status === 'ativo'));
      }
    } catch (error) {
      console.error('Erro ao carregar cursos:', error);
    }
  };

  const loadTeacherClasses = async (teacherId: number) => {
    try {
      const classes = await classService.getByTeacher(teacherId);
      setTeacherClasses(classes.map(cls => ({
        id: cls.id!,
        name: cls.name,
        code: cls.code,
        curso: cls.curso,
        schedule: cls.schedule,
        students: cls.students,
        room: cls.room,
        teacher_id: cls.teacher_id ?? undefined,
      })));
    } catch (error) {
      console.error('Erro ao carregar turmas do docente:', error);
    }
  };

  const loadAllClasses = async () => {
    try {
      const classes = await classService.getAll();
      setAllClasses(classes.map(cls => ({
        id: cls.id!,
        name: cls.name,
        code: cls.code,
        curso: cls.curso,
        schedule: cls.schedule,
        students: cls.students,
        room: cls.room,
        teacher_id: cls.teacher_id ?? undefined,
      })));
    } catch (error) {
      console.error('Erro ao carregar todas as turmas:', error);
    }
  };

  if (!teacher || !formData) return null;

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = "Nome é obrigatório";
    if (!formData.email.trim()) {
      newErrors.email = "Email é obrigatório";
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = "Email inválido";
    }
    if (formData.phone && !/^\+?[\d\s\-()]+$/.test(formData.phone)) {
      newErrors.phone = "Telefone inválido";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleEdit = () => { setIsEditing(true); setErrors({}); };
  const handleCancel = () => { setIsEditing(false); setFormData({ ...teacher }); setErrors({}); };

  const handleSave = () => {
    if (!validateForm()) return;
    if (formData && onSave) onSave(formData);
    setIsEditing(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => prev ? { ...prev, [name]: value } : null);
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: "" }));
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => prev ? { ...prev, [name]: value } : null);
  };

  const handleSelectChange = (name: string, value: string) => {
    setFormData(prev => prev ? { ...prev, [name]: value } : null);
  };

  const handleStatusChange = (newStatus: "active" | "inactive" | "suspended") => {
    if (isEditing) setFormData(prev => prev ? { ...prev, status: newStatus } : null);
  };

  const toggleCurso = (codigo: string) => {
    if (!isEditing) return;
    setFormData(prev => {
      if (!prev) return null;
      const currentCursos = prev.cursos ? prev.cursos.split(',').filter(c => c.trim()) : [];
      const newCursos = currentCursos.includes(codigo)
        ? currentCursos.filter(c => c !== codigo)
        : [...currentCursos, codigo];
      return { ...prev, cursos: newCursos.join(',') };
    });
  };

  const toggleTurno = (turno: string) => {
    if (!isEditing) return;
    setFormData(prev => {
      if (!prev) return null;
      const currentTurnos = prev.turnos ? prev.turnos.split(',').filter(t => t.trim()) : [];
      let newTurnos: string[];
      if (turno === 'todos') {
        newTurnos = currentTurnos.includes('todos') ? [] : ['todos'];
      } else {
        newTurnos = currentTurnos.filter(t => t !== 'todos');
        newTurnos = newTurnos.includes(turno)
          ? newTurnos.filter(t => t !== turno)
          : [...newTurnos, turno];
      }
      return { ...prev, turnos: newTurnos.join(',') };
    });
  };

  const handleUnassignClass = async (classId: number) => {
    try {
      await classService.assignTeacher(classId, null);
      setTeacherClasses(prev => prev.filter(c => c.id !== classId));
      toast.success("Turma desatribuída com sucesso");
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Erro ao desatribuir turma";
      toast.error(msg);
    }
  };

  const handleAssignClass = async (classId: number) => {
    try {
      await classService.assignTeacher(classId, teacher.id);
      const cls = allClasses.find(c => c.id === classId);
      if (cls) setTeacherClasses(prev => [...prev, cls]);
      toast.success("Turma atribuída com sucesso");
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Erro ao atribuir turma";
      toast.error(msg);
    }
  };

  const getContractTypeLabel = (contractType?: string) => {
    const types: Record<string, string> = {
      'full-time': 'Integral', 'part-time': 'Parcial',
      'freelance': 'Freelancer', 'substitute': 'Substituto'
    };
    return types[contractType || ''] || contractType || "Não definido";
  };

  const getTurnoLabel = (t: string) => {
    const map: Record<string, string> = {
      'manha': 'Manhã',
      'tarde': 'Tarde',
      'noite': 'Noite',
      'todos': 'Todos'
    };
    return map[t.trim()] || t;
  };

  const getInitials = (fullName: string) => {
    const cleaned = fullName.replace(/^(Prof\.?|Dr\.?|Dra\.?)\s+/i, '').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'DC';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  const getLastActivityLabel = (lastActivity?: string) => {
    if (!lastActivity) return 'Sem atividade registrada';
    try {
      const now = new Date();
      const activityDate = new Date(lastActivity);
      const diffDays = Math.floor((now.getTime() - activityDate.getTime()) / 86400000);
      if (diffDays === 0) return 'Ativo hoje';
      if (diffDays === 1) return 'Ativo há 1 dia';
      if (diffDays < 7) return `Ativo há ${diffDays} dias`;
      if (diffDays < 30) return `Ativo há ${Math.floor(diffDays / 7)} semanas`;
      return `Ativo há ${Math.floor(diffDays / 30)} meses`;
    } catch {
      return 'Data inválida';
    }
  };

  const renderActivityIcon = (type?: string) => {
    switch (type) {
      case 'login':
        return <KeyRound className="h-4 w-4 text-emerald-600" />;
      case 'update':
        return <Edit3 className="h-4 w-4 text-purple-600" />;
      case 'assignment':
        return <BookOpen className="h-4 w-4 text-[#004B87]" />;
      default:
        return <FileText className="h-4 w-4 text-slate-600" />;
    }
  };

  const cursosArray = formData.cursos ? formData.cursos.split(',').filter(c => c.trim()) : [];
  const turnosArray = formData.turnos ? formData.turnos.split(',').filter(t => t.trim()) : [];
  const formattedTurnos = turnosArray.length > 0
    ? turnosArray.map(getTurnoLabel).join(', ')
    : 'Não definido';
  const totalStudentsCount = teacherClasses.length > 0
    ? teacherClasses.reduce((sum, cls) => sum + (cls.students || 0), 0)
    : (formData.students || 0);

  const getAvailableToAssign = () => {
    const assignedIds = teacherClasses.map(c => c.id);
    return allClasses.filter(cls => {
      if (assignedIds.includes(cls.id)) return false;
      if (cls.teacher_id && cls.teacher_id !== teacher.id) return false;
      const matchesCourse = cursosArray.length === 0 || cursosArray.some(c => cls.curso === c || cls.code?.includes(c));
      const matchesTurno = turnosArray.length === 0 || turnosArray.includes('todos') || (cls.schedule ? turnosArray.includes(cls.schedule) : false);
      return matchesCourse && matchesTurno;
    });
  };

  const inputBaseClass = cn(
    "h-9 text-sm transition-colors",
    !isEditing
      ? "bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
      : "bg-white border-[#FDA803] focus-visible:ring-[#FDA803]/25"
  );

  // ============================================================
  // DEFINIR AS TABS
  // ============================================================
  const tabs: ProfileTab[] = [
    {
      id: 'perfil',
      label: 'Perfil',
      icon: User,
      color: PROFILE_MODAL_STYLES.tabs.blue,
      content: (
        <div className="space-y-6">
          {/* Seção 1: Identificação & Contacto */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-[#004B87]">
                Identificação e Contacto
              </h4>
              <span className="text-xs text-slate-400">Dados principais do docente</span>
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
                  value={formData.phone || ""}
                  onChange={handleInputChange}
                  placeholder="+258 84 000 0000"
                  disabled={!isEditing}
                  className={inputBaseClass}
                />
                {errors.phone && (
                  <p className="text-xs text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />{errors.phone}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-0.5">
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-600 font-semibold">Tipo de Contrato</Label>
                {isEditing ? (
                  <select
                    name="contractType"
                    value={formData.contractType || ""}
                    onChange={(e) => handleSelectChange('contractType', e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-[#FDA803] rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FDA803]/25"
                  >
                    <option value="">Selecione...</option>
                    <option value="full-time">Integral</option>
                    <option value="part-time">Parcial</option>
                    <option value="freelance">Freelancer</option>
                    <option value="substitute">Substituto</option>
                  </select>
                ) : (
                  <Input
                    value={getContractTypeLabel(formData.contractType)}
                    disabled
                    className="h-9 text-sm bg-slate-50/80 border-slate-200 text-slate-800 disabled:opacity-100"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-600 font-semibold">Situação Actual</Label>
                <div className="grid grid-cols-3 gap-2">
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

          {/* Seção 2: Formação & Especialidade */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-[#004B87]">
                Formação Académica e Experiência
              </h4>
              <span className="text-xs text-slate-400">Habilitações e percurso</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="specialization" className="text-xs text-slate-600 font-semibold">
                  Especializações
                </Label>
                <Input
                  id="specialization"
                  name="specialization"
                  value={formData.specialization || ""}
                  onChange={handleInputChange}
                  placeholder="Ex: Inglês Geral & Business"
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
                <Label htmlFor="qualifications" className="text-xs text-slate-600 font-semibold">
                  Qualificações
                </Label>
                <Input
                  id="qualifications"
                  name="qualifications"
                  value={formData.qualifications || ""}
                  onChange={handleInputChange}
                  placeholder="Licenciatura, mestrado ou certificações"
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
                <Label htmlFor="experience" className="text-xs text-slate-600 font-semibold">
                  Experiência
                </Label>
                <textarea
                  id="experience"
                  name="experience"
                  value={formData.experience || ""}
                  onChange={handleTextareaChange}
                  placeholder="Anos de experiência e áreas de atuação"
                  rows={1}
                  className={cn(
                    "w-full px-3 py-2 text-sm border rounded-lg min-h-[36px] h-9 resize-y text-slate-800",
                    !isEditing
                      ? "bg-slate-50/80 border-slate-200"
                      : "bg-white border-[#004B87] focus:border-[#004B87] focus:outline-none"
                  )}
                  disabled={!isEditing}
                />
              </div>
            </div>
          </section>

          {/* Seção 3: Cursos & Turnos */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-[#004B87]">
                Cursos e Disponibilidade de Turnos
              </h4>
              <span className="text-xs text-slate-400">Alocação curricular</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <Label className="text-xs text-slate-600 font-semibold">Cursos que Lecciona</Label>
                {isEditing ? (
                  <div className="flex flex-wrap gap-2">
                    {courses.map(course => {
                      const isSelected = cursosArray.includes(course.codigo);
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => toggleCurso(course.codigo)}
                          className={cn(
                            "h-9 rounded-lg border font-medium transition-all inline-flex items-center gap-1.5 text-xs px-3 whitespace-nowrap",
                            isSelected
                              ? "border-[#FDA803] bg-amber-50 text-[#8A5E00]"
                              : "border-slate-200 bg-white hover:border-slate-300 text-slate-600"
                          )}
                        >
                          <BookOpen className="h-3.5 w-3.5 shrink-0" />
                          <span>{course.nome}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-h-[36px] px-3 py-2 rounded-lg bg-slate-50/80 border border-slate-200 text-sm text-slate-800">
                    {cursosArray.length > 0 ? cursosArray.map((c, idx) => (
                      <React.Fragment key={c}>
                        {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                        <span className="font-medium text-[#004B87]">
                          {courses.find(co => co.codigo === c)?.nome || c}
                        </span>
                      </React.Fragment>
                    )) : (
                      <span className="text-xs text-slate-400">Nenhum curso atribuído</span>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-slate-600 font-semibold">Turnos de Leccionação</Label>
                {isEditing ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([
                      { id: 'manha', label: 'Manhã', icon: Sun, color: 'amber' },
                      { id: 'tarde', label: 'Tarde', icon: Sunset, color: 'orange' },
                      { id: 'noite', label: 'Noite', icon: Moon, color: 'indigo' },
                      { id: 'todos', label: 'Todos', icon: CheckCircle2, color: 'emerald' },
                    ]).map(turno => {
                      const isSelected = turnosArray.includes(turno.id);
                      const Icon = turno.icon;
                      return (
                        <button
                          key={turno.id}
                          type="button"
                          onClick={() => toggleTurno(turno.id)}
                          className={cn(
                            "h-9 rounded-lg border font-medium transition-all inline-flex items-center justify-center gap-1.5 text-xs px-2.5 whitespace-nowrap",
                            isSelected
                              ? turno.color === 'amber' ? "border-[#FDA803] bg-amber-50 text-[#8A5E00]" :
                                turno.color === 'orange' ? "border-[#FDA803] bg-amber-50 text-[#8A5E00]" :
                                turno.color === 'indigo' ? "border-indigo-500 bg-indigo-50 text-indigo-700" :
                                "border-emerald-500 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-white hover:border-slate-300 text-slate-600"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{turno.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-h-[36px] px-3 py-2 rounded-lg bg-slate-50/80 border border-slate-200 text-sm text-slate-800">
                    {turnosArray.length > 0 ? turnosArray.map((t, idx) => (
                      <React.Fragment key={t}>
                        {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                        <span className="font-medium text-slate-700">{getTurnoLabel(t)}</span>
                      </React.Fragment>
                    )) : (
                      <span className="text-xs text-slate-400">Nenhum turno definido</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )
    },
    {
      id: 'turmas',
      label: `Turmas (${teacherClasses.length})`,
      icon: Users,
      color: PROFILE_MODAL_STYLES.tabs.orange,
      content: (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#004B87]">
                Turmas Atribuídas ({teacherClasses.length})
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Gerencie as turmas associadas a este docente
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAssignClasses(!showAssignClasses)}
              className="border border-[#FDA803] text-[#8A5E00] hover:bg-[#FDA803] hover:text-[#0B2B60] text-xs h-9 px-3.5 font-semibold whitespace-nowrap"
            >
              {showAssignClasses ? 'Fechar seleção' : '+ Atribuir Turma'}
            </Button>
          </div>

          {teacherClasses.length === 0 ? (
            <div className="text-center py-10 rounded-xl bg-slate-50/70 border border-dashed border-slate-200">
              <Users className="h-10 w-10 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">Nenhuma turma atribuída</p>
              <p className="text-xs text-slate-400 mt-1">
                Clique em &ldquo;+ Atribuir Turma&rdquo; para associar uma turma disponível.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {teacherClasses.map(cls => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between p-3.5 bg-slate-50/70 rounded-xl border border-slate-200 hover:border-[#004B87]/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#004B87] truncate">{cls.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate tabular-nums">
                      {[
                        cls.code || cls.curso,
                        cls.schedule ? getTurnoLabel(cls.schedule) : null,
                        typeof cls.students === 'number' ? `${cls.students} alunos` : null,
                      ].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-red-500 hover:bg-red-50 hover:text-red-600 shrink-0"
                    onClick={() => handleUnassignClass(cls.id)}
                    title="Desatribuir turma"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {showAssignClasses && (
            <div className="p-4 bg-slate-50 rounded-xl border border-dashed border-slate-300">
              <p className="text-xs text-slate-700 font-semibold mb-2.5">
                Turmas disponíveis para atribuição
              </p>
              {getAvailableToAssign().length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  Nenhuma turma disponível compatível com os cursos e turnos do docente
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[220px] overflow-y-auto">
                  {getAvailableToAssign().map(cls => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => handleAssignClass(cls.id)}
                      className="flex items-center justify-between p-3 bg-white rounded-lg border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition-all text-left"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-xs text-slate-800 truncate">{cls.name}</p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {[cls.code || cls.curso, cls.schedule ? getTurnoLabel(cls.schedule) : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )
    },
    {
      id: 'historico',
      label: 'Histórico',
      icon: Activity,
      color: 'purple-500',
      content: (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#004B87]">Histórico de Atividades</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Registos recentes de acesso e alterações do docente
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {getLastActivityLabel(formData.lastActivity)}
            </span>
          </div>

          {/* Métricas de atividade em tabela compacta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center justify-between p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-emerald-600" />
                <span className="text-xs text-slate-600 font-semibold">Último Acesso</span>
              </div>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {formData.lastActivity ? formatDate(formData.lastActivity) : 'Nunca'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
              <div className="flex items-center gap-2.5">
                <Activity className="h-4 w-4 text-[#004B87]" />
                <span className="text-xs text-slate-600 font-semibold">Total de Atividades</span>
              </div>
              <span className="text-sm font-bold text-[#004B87] tabular-nums">
                {formData.activityLog?.length || 0} registos
              </span>
            </div>
          </div>

          {/* Timeline limpa com divisores finos */}
          {(!formData.activityLog || formData.activityLog.length === 0) ? (
            <div className="text-center py-10 rounded-xl bg-slate-50/70 border border-dashed border-slate-200">
              <Activity className="h-10 w-10 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">Nenhuma atividade registrada</p>
              <p className="text-xs text-slate-400 mt-1">
                As atividades do docente aparecerão aqui automaticamente
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 border border-slate-200 rounded-xl bg-white overflow-hidden">
              {formData.activityLog.map(log => (
                <div
                  key={log.id}
                  className="flex items-start gap-3 p-3.5 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 border border-slate-200/80">
                    {renderActivityIcon(log.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs sm:text-sm font-semibold text-slate-800">{log.action}</p>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDate(log.date)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{log.details}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )
    }
  ];

  // ============================================================
  // COLUNA LATERAL DO PERFIL (SEM SCROLL INTERNO EXCESSIVO)
  // ============================================================
  const statusLabel =
    formData.status === 'active' ? 'Activo' : formData.status === 'suspended' ? 'Suspenso' : 'Inactivo';
  const statusTextClass =
    formData.status === 'active'
      ? 'text-emerald-700'
      : formData.status === 'suspended'
        ? 'text-[#9A6700]'
        : 'text-slate-500';

  const profileSidebar = (
    <div className="space-y-4">
      {/* Avatar + identidade */}
      <div className="flex flex-col items-center text-center pb-4 border-b border-slate-200">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#004B87] to-[#0066B3] text-white font-bold text-lg shadow-sm">
          {getInitials(formData.name || 'Docente')}
        </div>
        <h3 className="mt-3 text-sm font-bold leading-snug text-slate-900">
          {formData.name || 'Docente'}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Docente <span aria-hidden="true">·</span>{' '}
          <span className={cn("font-semibold", statusTextClass)}>{statusLabel}</span>
        </p>
      </div>

      {/* Mini métricas em linha com divisor */}
      <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white py-2.5 text-center">
        <div>
          <p className="text-lg font-bold text-[#004B87] leading-none tabular-nums">
            {teacherClasses.length}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500">Turmas</p>
        </div>
        <div>
          <p className="text-lg font-bold text-[#9A6700] leading-none tabular-nums">
            {totalStudentsCount}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500">Alunos</p>
        </div>
      </div>

      {/* Lista limpa de detalhes com divisores finos (sem caixas aninhadas) */}
      <dl className="divide-y divide-slate-200/80 text-xs">
        {[
          { label: 'Email', value: formData.email || '—', breakAll: true },
          { label: 'Telefone', value: formData.phone || '—', breakAll: false },
          { label: 'Especialização', value: formData.specialization || '—', breakAll: false },
          { label: 'Turnos', value: formattedTurnos, breakAll: false },
          { label: 'Contrato', value: getContractTypeLabel(formData.contractType), breakAll: false },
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
    <ProfileModalBase
      isOpen={isOpen}
      onClose={onClose}
      title={formData.name}
      headerSubtitle={formData.specialization || 'Perfil Profissional do Docente'}
      headerIcon={GraduationCap}
      status={formData.status}
      isEditing={isEditing}
      onEdit={handleEdit}
      onSave={handleSave}
      onCancel={handleCancel}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(tab) => setActiveTab(tab as 'perfil' | 'turmas' | 'historico')}
      showEditButton={!!onSave}
      maxWidth="5xl"
      sidebar={profileSidebar}
    />
  );
}
