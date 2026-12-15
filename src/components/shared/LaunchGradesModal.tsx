// src/components/shared/LaunchGradesModal.tsx
import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Save,
  Download,
  CheckCircle,
  AlertCircle,
  Search,
  X,
  Users,
  XCircle,
  Star,
  Edit3,
  BookOpen,
  GraduationCap,
  TrendingUp,
  Loader2,
  FileDown,
} from "lucide-react";
import classService from "@/services/classService";
import gradeService, { StudentGrade as ApiStudentGrade } from "@/services/gradeService";

interface StudentGradeRow {
  id: number;
  name: string;
  email: string;
  evaluation1: string;
  evaluation2: string;
  evaluation3: string;
  evaluation4: string;
  finalResult: string;
  attendance: number;
}

interface LaunchGradesModalProps {
  isOpen: boolean;
  onClose: () => void;
  classInfo: {
    id: number;
    name: string;
    course: string;
  };
  readOnly?: boolean;
}

const escapeCsv = (value: unknown): string => {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

const downloadCsv = (filename: string, rows: Array<Array<unknown>>) => {
  const csvContent = "\uFEFF" + rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
};

export function LaunchGradesModal({
  isOpen,
  onClose,
  classInfo,
  readOnly = false,
}: LaunchGradesModalProps) {
  const [students, setStudents] = useState<StudentGradeRow[]>([]);
  const [initialStudents, setInitialStudents] = useState<StudentGradeRow[]>([]);
  const [rawGrades, setRawGrades] = useState<ApiStudentGrade[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadClassGrades = useCallback(async () => {
    if (!classInfo?.id) return;
    setIsLoading(true);
    try {
      const [classStudents, apiGrades] = await Promise.all([
        classService.getClassStudents(classInfo.id),
        gradeService.getByClass(classInfo.id),
      ]);

      setRawGrades(apiGrades);

      const byStudent = new Map<number, ApiStudentGrade[]>();
      for (const g of apiGrades) {
        const list = byStudent.get(g.student_id) || [];
        list.push(g);
        byStudent.set(g.student_id, list);
      }

      const studentMap = new Map<number, { id: number; name: string; email: string; attendance: number }>();
      for (const s of classStudents) {
        const id = Number(s.id);
        if (!id) continue;
        studentMap.set(id, {
          id,
          name: String(s.nome || s.name || `Estudante #${id}`),
          email: String(s.email || ""),
          attendance: Number(s.frequencia || 0),
        });
      }

      // Include any student that has grades in this class even if inactive/transferred
      for (const g of apiGrades) {
        if (!studentMap.has(g.student_id)) {
          studentMap.set(g.student_id, {
            id: g.student_id,
            name: g.student_name || `Estudante #${g.student_id}`,
            email: g.student_email || "",
            attendance: Number(g.attendance || 0),
          });
        }
      }

      const rows: StudentGradeRow[] = Array.from(studentMap.values()).map((st) => {
        const stGrades = byStudent.get(st.id) || [];
        const getPeriodVal = (period: number) => {
          const found = stGrades.find((g) => Number(g.period_number) === period);
          return found?.final_grade !== null && found?.final_grade !== undefined
            ? Number(found.final_grade).toFixed(1)
            : "";
        };

        const p5 = getPeriodVal(5);
        const filled = [1, 2, 3, 4]
          .map((p) => getPeriodVal(p))
          .filter((v) => v !== "")
          .map(Number);
        const computedAvg =
          filled.length > 0
            ? (filled.reduce((a, b) => a + b, 0) / filled.length).toFixed(1)
            : "";

        return {
          id: st.id,
          name: st.name,
          email: st.email,
          evaluation1: getPeriodVal(1),
          evaluation2: getPeriodVal(2),
          evaluation3: getPeriodVal(3),
          evaluation4: getPeriodVal(4),
          finalResult: p5 || computedAvg,
          attendance: st.attendance,
        };
      });

      setStudents(rows);
      setInitialStudents(rows);
      setHasUnsavedChanges(false);
    } catch {
      toast.error("Erro ao carregar notas da turma");
      setStudents([]);
      setInitialStudents([]);
    } finally {
      setIsLoading(false);
    }
  }, [classInfo?.id]);

  useEffect(() => {
    if (isOpen && classInfo?.id) {
      setIsEditMode(false);
      setSearchTerm("");
      void loadClassGrades();
    }
  }, [isOpen, classInfo?.id, loadClassGrades]);

  const filteredStudents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleGradeChange = (studentId: number, field: keyof StudentGradeRow, value: string) => {
    if (value !== "" && (!/^\d*\.?\d{0,1}$/.test(value) || Number(value) > 10)) {
      return;
    }
    setStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, [field]: value } : s))
    );
    setHasUnsavedChanges(true);
  };

  const calculateAverage = (student: StudentGradeRow): number | null => {
    const grades = [
      student.evaluation1,
      student.evaluation2,
      student.evaluation3,
      student.evaluation4,
    ]
      .filter((v) => v !== "")
      .map(Number)
      .filter((n) => Number.isFinite(n));

    if (grades.length === 0) return null;
    return Math.round((grades.reduce((a, b) => a + b, 0) / grades.length) * 10) / 10;
  };

  const getEffectiveFinal = (student: StudentGradeRow): number | null => {
    if (student.finalResult !== "" && Number.isFinite(Number(student.finalResult))) {
      return Number(student.finalResult);
    }
    return calculateAverage(student);
  };

  const handleSaveGrades = async () => {
    if (!classInfo?.id) return;
    setIsSaving(true);
    try {
      const periodFields: Array<{ field: keyof StudentGradeRow; period: number }> = [
        { field: "evaluation1", period: 1 },
        { field: "evaluation2", period: 2 },
        { field: "evaluation3", period: 3 },
        { field: "evaluation4", period: 4 },
        { field: "finalResult", period: 5 },
      ];

      const savePromises: Promise<unknown>[] = [];

      for (const student of students) {
        const original = initialStudents.find((s) => s.id === student.id);
        for (const { field, period } of periodFields) {
          const val = String(student[field] || "").trim();
          const prevVal = String(original?.[field] || "").trim();
          if (val !== prevVal && val !== "") {
            const numVal = Number(val);
            savePromises.push(
              gradeService.save({
                class_id: classInfo.id,
                student_id: student.id,
                period_number: period,
                grade_tests: numVal,
                grade_participation: numVal,
                grade_homework: numVal,
                grade_projects: numVal,
              })
            );
          }
        }
      }

      if (savePromises.length > 0) {
        await Promise.all(savePromises);
      }

      toast.success("Notas salvas com sucesso!", {
        description: "As notas foram registradas nesta turma.",
      });
      setHasUnsavedChanges(false);
      setIsEditMode(false);
      await loadClassGrades();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Erro ao salvar notas";
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEditing = () => {
    setStudents(initialStudents);
    setIsEditMode(false);
    setHasUnsavedChanges(false);
  };

  const handleExportClassGrades = () => {
    if (students.length === 0) {
      toast.error("Não há estudantes nesta turma para exportar");
      return;
    }

    const rows: Array<Array<unknown>> = [
      ["Turma", "Curso", "Estudante", "Email", "1ª Aval", "2ª Aval", "3ª Aval", "4ª Aval", "Média", "Nota Final", "Presença (%)", "Status"],
      ...students.map((s) => {
        const avg = calculateAverage(s);
        const finalVal = getEffectiveFinal(s);
        const status = getGradeStatus(finalVal).label;
        return [
          classInfo.name,
          classInfo.course,
          s.name,
          s.email || "-",
          s.evaluation1 || "-",
          s.evaluation2 || "-",
          s.evaluation3 || "-",
          s.evaluation4 || "-",
          avg !== null ? avg.toFixed(1) : "-",
          finalVal !== null ? finalVal.toFixed(1) : "-",
          s.attendance ? `${s.attendance}%` : "-",
          status,
        ];
      }),
    ];

    const safeClass = classInfo.name.replace(/\s+/g, "_");
    downloadCsv(`pauta_turma_${safeClass}_${new Date().toISOString().split("T")[0]}.csv`, rows);
    toast.success("Pauta da turma exportada com sucesso!");
  };

  const handleExportStudentGrades = (student: StudentGradeRow) => {
    const studentDetails = rawGrades
      .filter((g) => g.student_id === student.id)
      .sort((a, b) => Number(a.period_number) - Number(b.period_number));

    const avg = calculateAverage(student);
    const finalVal = getEffectiveFinal(student);
    const statusLabel = getGradeStatus(finalVal).label;

    const rows: Array<Array<unknown>> = [
      ["Boletim Individual de Notas"],
      ["Estudante", student.name],
      ["Email", student.email || "-"],
      ["Turma", classInfo.name],
      ["Curso", classInfo.course],
      ["Média Geral", finalVal !== null ? finalVal.toFixed(1) : avg !== null ? avg.toFixed(1) : "-"],
      ["Situação", statusLabel],
      [],
      [
        "Período",
        "Participação",
        "TPC",
        "Provas",
        "Projetos",
        "Listening",
        "Speaking",
        "Reading",
        "Writing",
        "Grammar",
        "Vocabulary",
        "Pronunciation",
        "Nota Final",
        "Presença (%)",
        "Status",
        "Observações",
      ],
    ];

    if (studentDetails.length > 0) {
      for (const g of studentDetails) {
        const periodLabel = Number(g.period_number) === 5 ? "Avaliação Final" : `${g.period_number}ª Avaliação`;
        rows.push([
          periodLabel,
          g.grade_participation ?? "-",
          g.grade_homework ?? "-",
          g.grade_tests ?? "-",
          g.grade_projects ?? "-",
          g.grade_listening ?? "-",
          g.grade_speaking ?? "-",
          g.grade_reading ?? "-",
          g.grade_writing ?? "-",
          g.grade_grammar ?? "-",
          g.grade_vocabulary ?? "-",
          g.grade_pronunciation ?? "-",
          g.final_grade ?? "-",
          g.attendance ?? "-",
          gradeService.getStatusLabel(g.status),
          g.notes || g.recommendations || "-",
        ]);
      }
    } else {
      rows.push([
        "Resumo da Turma",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        finalVal !== null ? finalVal.toFixed(1) : "-",
        student.attendance || "-",
        statusLabel,
        "Sem avaliações detalhadas por período",
      ]);
    }

    const safeStudent = student.name.replace(/\s+/g, "_");
    const safeClass = classInfo.name.replace(/\s+/g, "_");
    downloadCsv(`notas_${safeStudent}_${safeClass}_${new Date().toISOString().split("T")[0]}.csv`, rows);
    toast.success(`Notas de ${student.name} exportadas!`);
  };

  const handleClose = () => {
    setHasUnsavedChanges(false);
    setIsEditMode(false);
    onClose();
  };

  const getGradeColor = (grade: string | number | null): string => {
    if (grade === "" || grade === null || grade === undefined) return "text-slate-400";
    const num = Number(grade);
    if (!Number.isFinite(num)) return "text-slate-400";
    if (num >= 9) return "text-purple-600";
    if (num >= 7) return "text-green-600";
    if (num >= 5) return "text-amber-600";
    return "text-red-600";
  };

  const getGradeStatus = (grade: string | number | null): { label: string; class: string } => {
    if (grade === "" || grade === null || grade === undefined) {
      return { label: "Pendente", class: "bg-slate-100 text-slate-600 border-slate-200" };
    }
    const num = Number(grade);
    if (!Number.isFinite(num)) {
      return { label: "Pendente", class: "bg-slate-100 text-slate-600 border-slate-200" };
    }
    if (num >= 9) return { label: "Excelente", class: "bg-purple-50 text-purple-700 border-purple-200" };
    if (num >= 7) return { label: "Aprovado", class: "bg-green-50 text-green-700 border-green-200" };
    if (num >= 5) return { label: "Recuperação", class: "bg-amber-50 text-amber-700 border-amber-200" };
    return { label: "Reprovado", class: "bg-red-50 text-red-700 border-red-200" };
  };

  const finals = students.map(getEffectiveFinal).filter((n): n is number => n !== null);
  const stats = {
    total: students.length,
    approved: finals.filter((n) => n >= 7).length,
    failed: finals.filter((n) => n < 5).length,
    excellent: finals.filter((n) => n >= 9).length,
    averageGrade: finals.length > 0 ? (finals.reduce((sum, n) => sum + n, 0) / finals.length).toFixed(1) : "0.0",
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent
        className="max-w-6xl max-h-[90vh] p-0 overflow-hidden rounded-2xl border-0 shadow-2xl flex flex-col"
        onInteractOutside={(e) => e.preventDefault()}
      >
        {/* Compact Header */}
        <div className="bg-gradient-to-r from-[#004B87] to-[#0066B3] px-5 py-3 relative">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 bg-white/15 rounded-lg flex items-center justify-center">
                <GraduationCap className="h-4.5 w-4.5 text-white" />
              </div>
              <div>
                <DialogHeader className="p-0">
                  <DialogTitle className="text-base font-bold text-white">
                    {readOnly ? "Consulta e Exportação de Notas" : "Notas da Turma"}
                  </DialogTitle>
                </DialogHeader>
                <div className="flex items-center gap-2 text-blue-200 text-xs mt-0.5">
                  <BookOpen className="h-3 w-3" />
                  <span>{classInfo.name}</span>
                  <span className="text-blue-300/40">|</span>
                  <span>{classInfo.course}</span>
                </div>
              </div>
            </div>

            {/* Inline Stats */}
            <div className="flex items-center gap-4 mr-8">
              <div className="flex items-center gap-1.5" title="Total de estudantes">
                <Users className="h-3.5 w-3.5 text-blue-200" />
                <span className="text-white font-bold text-sm">{stats.total}</span>
              </div>
              <div className="flex items-center gap-1.5" title="Aprovados (≥ 7.0)">
                <CheckCircle className="h-3.5 w-3.5 text-green-300" />
                <span className="text-white font-bold text-sm">{stats.approved}</span>
              </div>
              <div className="flex items-center gap-1.5" title="Reprovados (< 5.0)">
                <XCircle className="h-3.5 w-3.5 text-red-300" />
                <span className="text-white font-bold text-sm">{stats.failed}</span>
              </div>
              <div className="flex items-center gap-1.5" title="Excelentes (≥ 9.0)">
                <Star className="h-3.5 w-3.5 text-yellow-300" />
                <span className="text-white font-bold text-sm">{stats.excellent}</span>
              </div>
              <div className="flex items-center gap-1.5 bg-white/10 rounded-lg px-2 py-1" title="Média da turma (0–10)">
                <TrendingUp className="h-3.5 w-3.5 text-yellow-300" />
                <span className="text-white font-bold text-sm">{stats.averageGrade}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Buscar estudante por nome ou email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9 border-slate-200 text-sm"
            />
          </div>

          {isEditMode && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-yellow-50 rounded-lg border border-yellow-200">
              <Edit3 className="h-3 w-3 text-yellow-500" />
              <span className="text-[11px] font-semibold text-yellow-600">Editando (0–10)</span>
            </div>
          )}

          {!isEditMode ? (
            <>
              {!readOnly && students.length > 0 && (
                <Button
                  onClick={() => setIsEditMode(true)}
                  className="bg-[#FDA803] hover:bg-[#E89A00] text-[#0B2B60] h-9 px-4 text-sm"
                >
                  <Edit3 className="h-3.5 w-3.5 mr-1.5" />
                  Lançar Notas
                </Button>
              )}
              <Button
                onClick={handleExportClassGrades}
                variant="outline"
                className="h-9 px-3 border-slate-200 text-slate-700 text-sm"
                title="Exportar pauta completa da turma"
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Exportar Turma (CSV)
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={handleCancelEditing}
                variant="outline"
                disabled={isSaving}
                className="h-9 px-4 border-slate-200 text-slate-600 text-sm"
              >
                <X className="h-3.5 w-3.5 mr-1.5" />
                Cancelar
              </Button>
              <Button
                onClick={handleSaveGrades}
                disabled={!hasUnsavedChanges || isSaving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 px-4 text-sm disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                    Salvar
                  </>
                )}
              </Button>
            </>
          )}
        </div>

        {/* Grades Table */}
        <div className="flex-1 overflow-auto">
          {isLoading ? (
            <div className="text-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-[#004B87] mx-auto mb-3" />
              <p className="text-slate-500 text-sm font-medium">Carregando notas da turma...</p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="text-center py-16">
              <Users className="h-10 w-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 font-medium">
                {searchTerm ? "Nenhum estudante encontrado para esta busca" : "Nenhum estudante inscrito nesta turma"}
              </p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 border-b-2 border-slate-200">
                  <th className="text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider px-5 py-3 w-[230px]">
                    Estudante
                  </th>
                  <th className="text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider px-3 py-3">
                    1ª Aval
                  </th>
                  <th className="text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider px-3 py-3">
                    2ª Aval
                  </th>
                  <th className="text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider px-3 py-3">
                    3ª Aval
                  </th>
                  <th className="text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider px-3 py-3">
                    4ª Aval
                  </th>
                  <th className="text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider px-3 py-3">
                    Média
                  </th>
                  <th className="text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider px-3 py-3">
                    Final
                  </th>
                  <th className="text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider px-3 py-3">
                    Status
                  </th>
                  <th className="text-right text-[11px] font-bold text-slate-500 uppercase tracking-wider px-5 py-3">
                    Exportar
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((student, index) => {
                  const average = calculateAverage(student);
                  const finalGrade = getEffectiveFinal(student);
                  const status = getGradeStatus(finalGrade);

                  return (
                    <tr
                      key={student.id}
                      className={`border-b border-slate-100 transition-colors ${
                        index % 2 === 0 ? "bg-white" : "bg-slate-50/40"
                      } hover:bg-blue-50/30`}
                    >
                      {/* Student */}
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 bg-gradient-to-br from-[#004B87] to-[#0066B3] rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm">
                            <span className="text-white font-bold text-sm">
                              {student.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-slate-800 truncate">{student.name}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {student.email || `Nº ${student.id}`}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Evaluations 1-4 */}
                      {(["evaluation1", "evaluation2", "evaluation3", "evaluation4"] as const).map((field) => (
                        <td key={field} className="px-3 py-3 text-center">
                          {isEditMode ? (
                            <Input
                              type="text"
                              inputMode="decimal"
                              placeholder="—"
                              value={student[field]}
                              onChange={(e) => handleGradeChange(student.id, field, e.target.value)}
                              className={`text-center h-10 w-16 mx-auto text-base font-semibold border-2 rounded-lg focus:border-[#FDA803] focus:ring-1 focus:ring-[#FDA803]/20 ${getGradeColor(student[field])} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                            />
                          ) : (
                            <span className={`text-base font-bold ${getGradeColor(student[field])}`}>
                              {student[field] || "—"}
                            </span>
                          )}
                        </td>
                      ))}

                      {/* Average */}
                      <td className="px-3 py-3 text-center">
                        <span className={`inline-block text-base font-bold px-3 py-1 rounded-lg bg-slate-100 ${getGradeColor(average)}`}>
                          {average !== null ? average.toFixed(1) : "—"}
                        </span>
                      </td>

                      {/* Final */}
                      <td className="px-3 py-3 text-center">
                        {isEditMode ? (
                          <Input
                            type="text"
                            inputMode="decimal"
                            placeholder="—"
                            value={student.finalResult}
                            onChange={(e) => handleGradeChange(student.id, "finalResult", e.target.value)}
                            className={`text-center h-10 w-16 mx-auto text-base font-bold border-2 rounded-lg focus:border-[#FDA803] focus:ring-1 focus:ring-[#FDA803]/20 ${getGradeColor(student.finalResult)} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                          />
                        ) : (
                          <span className={`text-lg font-bold ${getGradeColor(finalGrade)}`}>
                            {finalGrade !== null ? finalGrade.toFixed(1) : "—"}
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-3 py-3 text-center">
                        <Badge className={`${status.class} border text-[11px] px-2.5 py-0.5 font-semibold`}>
                          {status.label}
                        </Badge>
                      </td>

                      {/* Per-student Export */}
                      <td className="px-5 py-3 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleExportStudentGrades(student)}
                          className="h-8 px-2.5 text-xs border-slate-200 text-[#004B87] hover:bg-blue-50 hover:border-[#004B87]"
                          title={`Exportar boletim de ${student.name}`}
                        >
                          <FileDown className="h-3.5 w-3.5 mr-1" />
                          Notas
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Minimal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <p className="text-xs text-slate-500">
              {filteredStudents.length} de {students.length} estudantes
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="ml-2 text-[#8A5E00] hover:text-[#6E4A00] font-medium"
                >
                  Limpar
                </button>
              )}
            </p>
            {hasUnsavedChanges && (
              <div className="flex items-center gap-1.5 text-xs text-yellow-600 bg-yellow-50 px-2 py-1 rounded-md border border-yellow-200">
                <AlertCircle className="h-3 w-3" />
                <span className="font-medium">Não salvo</span>
              </div>
            )}
          </div>
          <Button
            variant="outline"
            onClick={handleClose}
            className="h-8 px-4 border-slate-200 text-sm"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
