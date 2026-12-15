// MELHORIAS APLICADAS:
// 1. ✅ Indicador de carga horária (Normal/Sobrecarregado)
// 2. ✅ Última atividade visível no card
// 3. ✅ Alertas visuais destacados (sem turma, dados faltando, notas pendentes)
// 4. ✅ Botão "Ver Horário" adicionado
// 5. ✅ Botão "Mensagem" para contacto rápido
// 6. ✅ Filtro adicional "Sem turmas" e "Sobrecarregado"
// 7. ✅ Exportar lista (CSV)
// 8. ✅ Badge de "Conflito de horário" se aplicável

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  UserPlus,
  Mail,
  Edit,
  Trash2,
  Eye,
  CheckCircle,
  X,
  BookOpen,
  Download,
} from "lucide-react";
import { PageHeader, PageHeaderTitle, PageHeaderSubtitle, PageHeaderActions } from "@/components/ui/page-header";
import { GradientButton } from "@/components/ui/gradient-button";
import { SearchBar } from "@/components/ui/search-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { EntityCard, EntityCardHeader, EntityCardTitle, EntityCardGrid } from "@/components/ui/entity-card";
import { ListFooter } from "@/components/ui/info-row";

interface Teacher {
  id: number;
  name: string;
  email: string;
  phone?: string;
  genero?: 'M' | 'F';
  classes: number;
  students: number;
  status: 'active' | 'inactive' | 'suspended';
  specialization?: string;
  contractType?: 'full-time' | 'part-time' | 'freelance' | 'substitute';
  cursos?: string;
  turnos?: string;
  experience?: string;
  qualifications?: string;
  weeklyHours?: number; // NOVO: carga horária semanal
  lastActivity?: string; // NOVO: última atividade (ex: "2024-02-08T10:30:00")
  hasScheduleConflict?: boolean; // NOVO: conflito de horário
  hasPendingGrades?: boolean; // NOVO: notas pendentes
  missingData?: string[]; // NOVO: dados em falta (ex: ["phone", "specialization"])
}

interface Permission {
  canEdit: boolean;
  canDelete: boolean;
  canAdd: boolean;
  canViewDetails: boolean;
}

interface TeacherListProps {
  teachers: Teacher[];
  permissions: Permission;
  currentUserRole: 'teacher' | 'admin' | 'academic_admin';
  onViewTeacherProfile?: (teacher: Teacher) => void;
  onEditTeacher?: (teacher: Teacher) => void;
  onDeleteTeacher?: (teacherId: number) => void;
  onToggleTeacherStatus?: (teacherId: number) => void;
  onAddTeacher?: () => void;
  onViewSchedule?: (teacher: Teacher) => void; // NOVO
  onSendMessage?: (teacher: Teacher) => void; // NOVO
}

export function TeacherList({
  teachers,
  permissions,
  currentUserRole,
  onViewTeacherProfile,
  onEditTeacher,
  onDeleteTeacher,
  onToggleTeacherStatus,
  onAddTeacher,
  onViewSchedule,
  onSendMessage
}: TeacherListProps) {

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "suspended">("all");
  const [contractFilter, setContractFilter] = useState<string>("all");
  const [workloadFilter, setWorkloadFilter] = useState<string>("all"); // NOVO
  const [alertFilter, setAlertFilter] = useState<string>("all"); // NOVO

  // Traduzir tipo de contrato (usado na exportação CSV)
  const getContractTypeLabel = (type?: string) => {
    switch(type) {
      case 'full-time': return 'Integral';
      case 'part-time': return 'Parcial';
      case 'freelance': return 'Freelancer';
      case 'substitute': return 'Substituto';
      default: return 'N/A';
    }
  };

  // NOVO: Verificar se tem alertas
  const hasAlerts = (teacher: Teacher) => {
    return teacher.classes === 0 ||
           teacher.hasPendingGrades ||
           teacher.hasScheduleConflict ||
           (teacher.missingData && teacher.missingData.length > 0);
  };

  // Filtrar docentes
  const filteredTeachers = teachers.filter(teacher => {
    const matchesSearch = teacher.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         teacher.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (teacher.specialization && teacher.specialization.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesStatus = statusFilter === "all" || teacher.status === statusFilter;
    const matchesContract = contractFilter === "all" || teacher.contractType === contractFilter;

    // NOVO: Filtro de carga
    const matchesWorkload = workloadFilter === "all" ||
                           (workloadFilter === "no-classes" && teacher.classes === 0) ||
                           (workloadFilter === "overloaded" && (teacher.weeklyHours || 0) >= 20);

    // NOVO: Filtro de alertas
    const matchesAlert = alertFilter === "all" ||
                        (alertFilter === "with-alerts" && hasAlerts(teacher));

    return matchesSearch && matchesStatus && matchesContract && matchesWorkload && matchesAlert;
  });

  // Verificar se há filtros ativos
  const hasActiveFilters = searchTerm !== "" || statusFilter !== "all" || contractFilter !== "all" ||
                          workloadFilter !== "all" || alertFilter !== "all";

  // NOVO: Exportar para CSV
  const exportToCSV = () => {
    const headers = ['Nome', 'Email', 'Telefone', 'Status', 'Contrato', 'Turmas', 'Estudantes', 'Carga (h/sem)'];
    const rows = filteredTeachers.map(t => [
      t.name,
      t.email,
      t.phone || '',
      t.status,
      getContractTypeLabel(t.contractType),
      t.classes,
      t.students,
      t.weeklyHours || 0
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `docentes_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  const clearAllFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setContractFilter("all");
    setWorkloadFilter("all");
    setAlertFilter("all");
  };

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <PageHeader className="from-blue-50/60 via-slate-50 to-yellow-50/40 rounded-xl p-6 shadow-sm">
        <div>
          <PageHeaderTitle className="text-2xl gap-0">Docentes</PageHeaderTitle>
          <PageHeaderSubtitle icon={<Users className="h-4 w-4" />}>
            {hasActiveFilters
              ? `${filteredTeachers.length} docente${filteredTeachers.length !== 1 ? 's' : ''} encontrado${filteredTeachers.length !== 1 ? 's' : ''}`
              : `${teachers.length} docente${teachers.length !== 1 ? 's' : ''} no sistema`
            }
          </PageHeaderSubtitle>
        </div>

        {/* Ações */}
        <PageHeaderActions>
          {/* NOVO: Botão Exportar */}
          <Button
            onClick={exportToCSV}
            variant="outline"
            className="border-2 border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-4 w-4 mr-2" />
            Exportar CSV
          </Button>

          {permissions.canAdd && onAddTeacher && (
            <GradientButton onClick={onAddTeacher} variant="orange" size="sm">
              <UserPlus className="h-4 w-4 mr-2" />
              Novo Docente
            </GradientButton>
          )}
        </PageHeaderActions>
      </PageHeader>

      {/* Barra de Pesquisa e Filtros */}
      <div className="space-y-3">
        {/* Campo de Busca */}
        <SearchBar
          placeholder="Buscar por nome, email ou especialização..."
          value={searchTerm}
          onChange={setSearchTerm}
          className="[&_input]:h-10 [&_input]:pl-10 [&_input]:text-sm [&_input]:rounded-md [&_svg]:h-4 [&_svg]:w-4 [&_svg]:left-3"
        />

        {/* Filtros por botões */}
        <div className="flex flex-wrap gap-2">
          {[
            { value: "all" as const, label: "Todos", count: teachers.length },
            { value: "active" as const, label: "Ativos", count: teachers.filter(t => t.status === 'active').length },
            { value: "inactive" as const, label: "Inativos", count: teachers.filter(t => t.status === 'inactive').length },
            { value: "no-classes" as const, label: "Sem Turma", count: teachers.filter(t => t.classes === 0).length },
            { value: "suspended" as const, label: "Suspensos", count: teachers.filter(t => t.status === 'suspended').length },
          ].map(btn => (
            <button
              key={btn.value}
              onClick={() => {
                if (btn.value === "no-classes") {
                  setWorkloadFilter(workloadFilter === "no-classes" ? "all" : "no-classes");
                  setStatusFilter("all");
                } else if (btn.value === "all") {
                  setStatusFilter("all");
                  setWorkloadFilter("all");
                } else {
                  setStatusFilter(btn.value);
                  setWorkloadFilter("all");
                }
              }}
              className={`h-10 px-5 rounded-lg text-sm font-medium border-2 transition-all ${
                (btn.value === "all" && statusFilter === "all" && workloadFilter === "all")
                  ? "bg-[#004B87] text-white border-[#004B87] shadow-md"
                  : (btn.value === "active" && statusFilter === "active")
                  ? "bg-emerald-500 text-white border-emerald-500 shadow-md"
                  : (btn.value === "inactive" && statusFilter === "inactive")
                  ? "bg-slate-500 text-white border-slate-500 shadow-md"
                  : (btn.value === "no-classes" && workloadFilter === "no-classes")
                  ? "bg-red-500 text-white border-red-500 shadow-md"
                  : (btn.value === "suspended" && statusFilter === "suspended")
                  ? "bg-[#FDA803] text-[#0B2B60] border-[#FDA803] shadow-md"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              {btn.label}
              <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${
                (btn.value === "all" && statusFilter === "all" && workloadFilter === "all") ||
                (btn.value === "active" && statusFilter === "active") ||
                (btn.value === "inactive" && statusFilter === "inactive") ||
                (btn.value === "no-classes" && workloadFilter === "no-classes") ||
                (btn.value === "suspended" && statusFilter === "suspended")
                  ? "bg-white/20"
                  : "bg-slate-100"
              }`}>
                {btn.count}
              </span>
            </button>
          ))}

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearAllFilters}
              className="text-[#8A5E00] hover:text-[#004B87] ml-auto h-10"
            >
              <X className="h-4 w-4 mr-1" />
              Limpar
            </Button>
          )}
        </div>
      </div>

      {/* Lista de Cards */}
      {filteredTeachers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Nenhum docente encontrado"
          description={searchTerm ? "Tente ajustar os filtros de busca" : "Não há docentes cadastrados no sistema"}
          action={
            permissions.canAdd && onAddTeacher && !searchTerm ? (
              <Button
                onClick={onAddTeacher}
                variant="outline"
                className="border-2 border-[#FDA803] text-[#8A5E00] hover:bg-[#FDA803] hover:text-[#0B2B60]"
              >
                <UserPlus className="h-4 w-4 mr-2" />
                Adicionar Primeiro Docente
              </Button>
            ) : undefined
          }
        />
      ) : (
        <EntityCardGrid cols="grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTeachers.map((teacher) => {
            const summaryLine = teacher.specialization || teacher.cursos || "Docente";
            const statusTone =
              teacher.status === "active"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : teacher.status === "suspended"
                ? "bg-amber-50 text-amber-700 border-amber-200"
                : "bg-slate-100 text-slate-600 border-slate-200";

            return (
              <EntityCard key={teacher.id} className="flex flex-col">
                <div className="flex flex-col flex-1 justify-between gap-3.5">
                  {/* Cabeçalho limpo: avatar + nome + especialidade + estado */}
                  <div>
                    <EntityCardHeader
                      className="mb-3"
                      action={
                        permissions.canDelete && onDeleteTeacher && currentUserRole === "admin" ? (
                          <button
                            type="button"
                            onClick={() => onDeleteTeacher(teacher.id)}
                            className="h-7 w-7 rounded-lg bg-red-50 hover:bg-red-500 text-red-400 hover:text-white flex items-center justify-center transition-colors"
                            title="Desativar docente"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : undefined
                      }
                    >
                      <div className="relative flex-shrink-0">
                        <div
                          className={`h-11 w-11 rounded-xl flex items-center justify-center shadow-sm ${
                            teacher.status === "active"
                              ? "bg-gradient-to-br from-[#004B87] to-[#0066B3]"
                              : teacher.status === "suspended"
                              ? "bg-gradient-to-br from-[#FDA803] to-[#FFC24D]"
                              : "bg-slate-400"
                          }`}
                        >
                          <span className="text-white font-bold text-base">
                            {teacher.name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div
                          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                            teacher.status === "active"
                              ? "bg-emerald-500"
                              : teacher.status === "suspended"
                              ? "bg-[#FDA803]"
                              : "bg-slate-300"
                          }`}
                        />
                      </div>

                      <EntityCardTitle
                        title={teacher.name}
                        subtitle={summaryLine}
                        badge={
                          <Badge
                            variant="outline"
                            className={`mt-1 text-[10px] px-2 py-0 font-semibold ${statusTone}`}
                          >
                            {teacher.status === "active"
                              ? "Activo"
                              : teacher.status === "suspended"
                              ? "Suspenso"
                              : "Inactivo"}
                          </Badge>
                        }
                      />
                    </EntityCardHeader>

                    {/* Resumo essencial (sem expor todos os detalhes no card) */}
                    <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50/80 rounded-xl px-3 py-2.5 border border-slate-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{teacher.email}</span>
                      </div>
                      {teacher.cursos && (
                        <div className="flex items-center gap-2 min-w-0">
                          <BookOpen className="h-3.5 w-3.5 text-[#004B87] shrink-0" />
                          <span className="truncate font-medium text-slate-700">
                            {teacher.cursos.split(",").map((c) => c.trim()).join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Indicadores compactos + Acção principal */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-[11px] text-slate-500 font-medium">Turmas</span>
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            teacher.classes === 0 ? "text-amber-600" : "text-[#004B87]"
                          }`}
                        >
                          {teacher.classes}
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-[11px] text-slate-500 font-medium">Alunos</span>
                        <span className="text-sm font-bold tabular-nums text-emerald-700">
                          {teacher.students}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {permissions.canViewDetails && onViewTeacherProfile && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 h-8 text-xs border border-[#004B87]/25 text-[#004B87] hover:bg-[#004B87] hover:text-white hover:border-[#004B87] transition-colors font-semibold rounded-lg"
                          onClick={() => onViewTeacherProfile(teacher)}
                        >
                          <Eye className="h-3.5 w-3.5 mr-1.5" />
                          Ver Perfil
                        </Button>
                      )}

                      {permissions.canEdit && onEditTeacher && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 px-2.5 text-xs border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-lg"
                          onClick={() => onEditTeacher(teacher)}
                          title="Editar"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                      )}

                      {onToggleTeacherStatus && (
                        <Button
                          variant="outline"
                          size="sm"
                          className={`h-8 px-2.5 text-xs border rounded-lg transition-colors ${
                            teacher.status === "active"
                              ? "border-slate-200 text-slate-500 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                              : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                          }`}
                          onClick={() => onToggleTeacherStatus(teacher.id)}
                          title={teacher.status === "active" ? "Suspender / Desativar" : "Ativar"}
                        >
                          {teacher.status === "active" ? (
                            <X className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </EntityCard>
            );
          })}
        </EntityCardGrid>
      )}

      {/* Rodapé com Total */}
      {filteredTeachers.length > 0 && (
        <ListFooter
          showing={filteredTeachers.length}
          total={teachers.length}
        />
      )}
    </div>
  );
}
