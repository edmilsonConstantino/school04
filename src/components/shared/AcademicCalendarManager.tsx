import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Layers,
  Plus,
  Pencil,
  Trash2,
  Save,
  Lock,
  Unlock,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Users,
  ShieldAlert,
  RotateCcw,
  Loader2,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";
import courseService, { Course } from "@/services/courseService";
import academicCalendarService, {
  CourseCalendarOverview,
  CourseEdition,
  CourseGradePeriodRule,
  EditionStatus,
  EffectiveGradePeriod,
  PeriodStatus,
  TurmaWithEffectivePeriods,
} from "@/services/academicCalendarService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function getPeriodLabel(
  period: { period_number: number; label?: string },
  fallbackList?: Array<{ period_number: number; label?: string }>
): string {
  if (period.label) return period.label;
  const fromList = fallbackList?.find((p) => p.period_number === period.period_number);
  if (fromList?.label) return fromList.label;
  return `${period.period_number}ª Avaliação`;
}

const EDITION_STATUS_META: Record<
  EditionStatus,
  { label: string; className: string; dotClass: string }
> = {
  active: {
    label: "Ativo",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    dotClass: "bg-emerald-500",
  },
  planned: {
    label: "Planeado",
    className: "bg-sky-50 text-sky-700 border-sky-200/80",
    dotClass: "bg-sky-500",
  },
  closed: {
    label: "Encerrado",
    className: "bg-slate-100 text-slate-600 border-slate-200/80",
    dotClass: "bg-slate-400",
  },
};

const PERIOD_STATUS_META: Record<
  PeriodStatus,
  { label: string; className: string }
> = {
  open: { label: "Aberto", className: "bg-emerald-50 text-emerald-700 border-emerald-200/80" },
  upcoming: { label: "Aguardando", className: "bg-sky-50 text-sky-700 border-sky-200/80" },
  expired: { label: "Expirado", className: "bg-rose-50 text-rose-700 border-rose-200/80" },
  locked: { label: "Bloqueado", className: "bg-rose-50 text-rose-700 border-rose-200/80" },
  unconfigured: { label: "Não definido", className: "bg-slate-100 text-slate-600 border-slate-200/80" },
};

function formatDatePt(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const parts = dateStr.slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function AcademicCalendarManager() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>("");
  const [selectedEditionId, setSelectedEditionId] = useState<number | null>(null);
  const [overview, setOverview] = useState<CourseCalendarOverview | null>(null);
  const [draftRules, setDraftRules] = useState<CourseGradePeriodRule[]>([]);
  const [courseEvalCount, setCourseEvalCount] = useState<number>(4);
  const [courseHasFinal, setCourseHasFinal] = useState<boolean>(true);
  const [isSavingEvalConfig, setIsSavingEvalConfig] = useState(false);

  const [isLoadingCourses, setIsLoadingCourses] = useState(true);
  const [isLoadingOverview, setIsLoadingOverview] = useState(false);
  const [isSavingRules, setIsSavingRules] = useState(false);

  // Modal de Edição (Período Independente do Curso)
  const [editionModal, setEditionModal] = useState<{
    isOpen: boolean;
    editing: CourseEdition | null;
    name: string;
    duration_label: string;
    status: EditionStatus;
    observations: string;
  }>({
    isOpen: false,
    editing: null,
    name: "",
    duration_label: "",
    status: "active",
    observations: "",
  });
  const [isSavingEdition, setIsSavingEdition] = useState(false);

  // Modal de Exceção para Turma em Atraso
  const [exceptionModal, setExceptionModal] = useState<{
    isOpen: boolean;
    turma: TurmaWithEffectivePeriods | null;
    period_number: number;
    start_date: string;
    end_date: string;
    is_locked: number;
    exception_reason: string;
  }>({
    isOpen: false,
    turma: null,
    period_number: 1,
    start_date: "",
    end_date: "",
    is_locked: 0,
    exception_reason: "",
  });
  const [isSavingException, setIsSavingException] = useState(false);
  const [busyTurmaId, setBusyTurmaId] = useState<number | null>(null);

  const loadCourses = useCallback(async () => {
    setIsLoadingCourses(true);
    try {
      const list = await courseService.getAll();
      setCourses(list);
      if (list.length > 0) {
        setSelectedCourseCode((prev) =>
          prev && list.some((c) => c.codigo === prev) ? prev : list[0].codigo
        );
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar cursos");
    } finally {
      setIsLoadingCourses(false);
    }
  }, []);

  const loadOverview = useCallback(async (courseCode: string, editionId: number | null) => {
    if (!courseCode) return;
    setIsLoadingOverview(true);
    try {
      const data = await academicCalendarService.getCourseOverview(courseCode, editionId);
      setOverview(data);
      setCourseEvalCount(data.course_config?.num_avaliacoes ?? 4);
      setCourseHasFinal(data.course_config?.tem_avaliacao_final !== false);
      setDraftRules(data.course_periods);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar dados do curso");
    } finally {
      setIsLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (selectedCourseCode) {
      loadOverview(selectedCourseCode, selectedEditionId);
    }
  }, [selectedCourseCode, selectedEditionId, loadOverview]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.codigo === selectedCourseCode) ?? null,
    [courses, selectedCourseCode]
  );

  const selectedEdition = useMemo(
    () => overview?.editions.find((e) => e.id === selectedEditionId) ?? null,
    [overview, selectedEditionId]
  );

  const handleSelectCourse = (courseCode: string) => {
    setSelectedCourseCode(courseCode);
    setSelectedEditionId(null);
  };

  const handleDraftRuleChange = (
    periodNumber: number,
    field: "start_date" | "end_date" | "is_locked",
    value: string | number
  ) => {
    setDraftRules((prev) =>
      prev.map((rule) =>
        rule.period_number === periodNumber
          ? {
              ...rule,
              [field]: field === "is_locked" ? Number(value) : value || null,
            }
          : rule
      )
    );
  };

  const handleSaveCourseRules = async () => {
    if (!selectedCourseCode) return;
    for (const rule of draftRules) {
      if (rule.start_date && rule.end_date && rule.start_date > rule.end_date) {
        toast.error(
          `${getPeriodLabel(rule)}: a data de início deve ser anterior à data limite.`
        );
        return;
      }
    }

    setIsSavingRules(true);
    try {
      await academicCalendarService.saveCourseGradePeriods({
        course_id: selectedCourseCode,
        edition_id: selectedEditionId,
        periods: draftRules.map((r) => ({
          period_number: r.period_number,
          start_date: r.start_date || null,
          end_date: r.end_date || null,
          is_locked: r.is_locked ? 1 : 0,
        })),
      });
      toast.success(
        selectedEdition
          ? `Períodos de lançamento guardados para "${selectedEdition.name}".`
          : `Períodos padrão guardados para ${selectedCourse?.nome || selectedCourseCode}.`
      );
      await loadOverview(selectedCourseCode, selectedEditionId);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao guardar regras");
    } finally {
      setIsSavingRules(false);
    }
  };

  const handleSaveCourseEvaluations = async () => {
    if (!selectedCourseCode) return;
    setIsSavingEvalConfig(true);
    try {
      await academicCalendarService.updateCourseEvaluations({
        course_id: selectedCourseCode,
        num_avaliacoes: courseEvalCount,
        tem_avaliacao_final: courseHasFinal,
      });
      toast.success(
        `Estrutura atualizada para ${courseEvalCount} ${
          courseEvalCount === 1 ? "avaliação" : "avaliações"
        }${courseHasFinal ? " + Avaliação Final" : ""}.`
      );
      await loadOverview(selectedCourseCode, selectedEditionId);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao guardar estrutura de avaliações");
    } finally {
      setIsSavingEvalConfig(false);
    }
  };

  const openCreateEditionModal = () => {
    setEditionModal({
      isOpen: true,
      editing: null,
      name: "",
      duration_label: "",
      status: "active",
      observations: "",
    });
  };

  const openEditEditionModal = (edition: CourseEdition) => {
    setEditionModal({
      isOpen: true,
      editing: edition,
      name: edition.name,
      duration_label: edition.duration_label || "",
      status: edition.status || "active",
      observations: edition.observations || "",
    });
  };

  const handleSaveEdition = async () => {
    const trimmedName = editionModal.name.trim();
    if (!trimmedName || !selectedCourseCode) {
      toast.error("Indique o nome do período/edição (ex: Turma Março/2026).");
      return;
    }

    setIsSavingEdition(true);
    try {
      if (editionModal.editing) {
        await academicCalendarService.updateEdition({
          id: editionModal.editing.id,
          name: trimmedName,
          duration_label: editionModal.duration_label.trim() || null,
          status: editionModal.status,
          observations: editionModal.observations.trim() || null,
        });
        toast.success("Período/edição atualizado.");
      } else {
        const created = await academicCalendarService.createEdition({
          course_id: selectedCourseCode,
          name: trimmedName,
          duration_label: editionModal.duration_label.trim() || null,
          status: editionModal.status,
          observations: editionModal.observations.trim() || null,
        });
        toast.success(`Edição "${created.name}" criada.`);
      }
      setEditionModal((prev) => ({ ...prev, isOpen: false }));
      await loadOverview(selectedCourseCode, selectedEditionId);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao guardar edição");
    } finally {
      setIsSavingEdition(false);
    }
  };

  const handleDeleteEdition = async (edition: CourseEdition) => {
    setBusyTurmaId(-edition.id);
    try {
      await academicCalendarService.deleteEdition(edition.id);
      toast.success(`Edição "${edition.name}" removida.`);
      if (selectedEditionId === edition.id) {
        setSelectedEditionId(null);
      } else {
        await loadOverview(selectedCourseCode, selectedEditionId);
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao remover edição");
    } finally {
      setBusyTurmaId(null);
    }
  };

  const handleAssignTurmaEdition = async (turmaId: number, rawEditionId: string) => {
    const nextEditionId = rawEditionId ? Number(rawEditionId) : null;
    setBusyTurmaId(turmaId);
    try {
      await academicCalendarService.assignTurmaEdition(turmaId, nextEditionId);
      toast.success("Turma atualizada.");
      await loadOverview(selectedCourseCode, selectedEditionId);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao associar edição");
    } finally {
      setBusyTurmaId(null);
    }
  };

  const openExceptionModal = (turma: TurmaWithEffectivePeriods, periodNumber = 1) => {
    const currentPeriod = turma.effective_periods.find(
      (p) => p.period_number === periodNumber
    );
    const today = new Date().toISOString().slice(0, 10);
    setExceptionModal({
      isOpen: true,
      turma,
      period_number: periodNumber,
      start_date: currentPeriod?.start_date || today,
      end_date: currentPeriod?.end_date || today,
      is_locked: 0,
      exception_reason: currentPeriod?.exception_reason || "",
    });
  };

  const handleExceptionPeriodChange = (periodNumber: number) => {
    const turma = exceptionModal.turma;
    const currentPeriod = turma?.effective_periods.find(
      (p) => p.period_number === periodNumber
    );
    const today = new Date().toISOString().slice(0, 10);
    setExceptionModal((prev) => ({
      ...prev,
      period_number: periodNumber,
      start_date: currentPeriod?.start_date || today,
      end_date: currentPeriod?.end_date || today,
      is_locked: currentPeriod?.is_exception ? currentPeriod.is_locked : 0,
      exception_reason: currentPeriod?.exception_reason || prev.exception_reason,
    }));
  };

  const handleSaveException = async () => {
    if (!exceptionModal.turma) return;
    if (!exceptionModal.end_date) {
      toast.error("Indique a nova data limite para a exceção.");
      return;
    }
    if (
      exceptionModal.start_date &&
      exceptionModal.start_date > exceptionModal.end_date
    ) {
      toast.error("A data de início não pode ser posterior à data limite.");
      return;
    }

    setIsSavingException(true);
    try {
      await academicCalendarService.saveTurmaException({
        turma_id: exceptionModal.turma.id,
        period_number: exceptionModal.period_number,
        start_date: exceptionModal.start_date || null,
        end_date: exceptionModal.end_date,
        is_locked: exceptionModal.is_locked,
        exception_reason:
          exceptionModal.exception_reason.trim() || "Prorrogação por atraso da turma",
      });
      const exPeriod = exceptionModal.turma.effective_periods.find(
        (p) => p.period_number === exceptionModal.period_number
      );
      toast.success(
        `Exceção aberta para ${exceptionModal.turma.nome} (${getPeriodLabel(
          { period_number: exceptionModal.period_number, label: exPeriod?.label },
          draftRules
        )}).`
      );
      setExceptionModal((prev) => ({ ...prev, isOpen: false }));
      await loadOverview(selectedCourseCode, selectedEditionId);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao abrir exceção");
    } finally {
      setIsSavingException(false);
    }
  };

  const handleClearException = async (turma: TurmaWithEffectivePeriods, periodNumber: number) => {
    setBusyTurmaId(turma.id);
    try {
      await academicCalendarService.clearTurmaException(turma.id, periodNumber);
      toast.success(
        `Exceção removida de ${turma.nome}. A turma segue agora o padrão do curso.`
      );
      await loadOverview(selectedCourseCode, selectedEditionId);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Erro ao remover exceção");
    } finally {
      setBusyTurmaId(null);
    }
  };

  const renderEffectiveBadge = (p: EffectiveGradePeriod) => {
    const statusMeta = PERIOD_STATUS_META[p.status] || PERIOD_STATUS_META.unconfigured;
    return (
      <div
        key={p.period_number}
        className={`rounded-xl border p-3 text-xs transition-colors ${
          p.is_exception
            ? "border-amber-200/90 bg-amber-50/60"
            : "border-slate-200/80 bg-slate-50/60"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 mb-1.5">
          <span className="font-semibold text-slate-800 truncate">
            {getPeriodLabel(p, draftRules)}
          </span>
          <Badge className={`text-[10px] font-medium px-2 py-0.5 border shadow-none shrink-0 ${statusMeta.className}`}>
            {statusMeta.label}
          </Badge>
        </div>

        <div className="text-[11px] text-slate-600 tabular-nums">
          {p.start_date || p.end_date
            ? `${formatDatePt(p.start_date)} → ${formatDatePt(p.end_date)}`
            : "Sem janela definida"}
        </div>

        <div className="mt-2 flex items-center justify-between gap-1">
          {p.is_exception ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
              <ShieldAlert className="h-3 w-3 shrink-0" />
              Exceção da turma
            </span>
          ) : p.source === "edition" ? (
            <span className="text-[11px] font-medium text-[#004B87]">
              Regra da edição
            </span>
          ) : p.source === "course" ? (
            <span className="text-[11px] text-slate-500">
              Padrão do curso
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              {p.source === "turma" ? "Config. local" : "Sem regra"}
            </span>
          )}
        </div>

        {p.is_exception && p.exception_reason && (
          <p className="mt-1.5 text-[11px] text-amber-900/80 line-clamp-2 leading-snug">
            “{p.exception_reason}”
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Cabeçalho + Seletor de Curso */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-[#004B87]/10 text-[#004B87] border border-[#004B87]/15 flex items-center justify-center shrink-0">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">
                Calendário Académico
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                Edições independentes por curso, janelas de lançamento de notas e exceções por atraso de turma.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="min-w-[270px]">
              <Label className="text-xs font-medium text-slate-500 mb-1.5 block">
                Curso selecionado
              </Label>
              <select
                value={selectedCourseCode}
                onChange={(e) => handleSelectCourse(e.target.value)}
                disabled={isLoadingCourses || courses.length === 0}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-[13px] font-medium text-slate-800 hover:border-slate-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#004B87]/20 focus:border-[#004B87]/50 transition-colors"
              >
                {courses.length === 0 && <option value="">Sem cursos disponíveis</option>}
                {courses.map((course) => (
                  <option key={course.codigo} value={course.codigo}>
                    {course.nome} ({course.codigo})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {isLoadingCourses ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 flex items-center justify-center gap-3 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#004B87]" />
          <span>A carregar cursos e calendários…</span>
        </div>
      ) : !selectedCourse ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-sm text-slate-500">
          Nenhum curso encontrado para configurar.
        </div>
      ) : (
        <>
          {/* Painel 1: Períodos / Edições Independentes do Curso */}
          <Card className="bg-white border-slate-200/80 shadow-sm rounded-2xl">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-100 text-[#004B87] flex items-center justify-center shrink-0 mt-0.5">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">
                    Períodos / Edições — {selectedCourse.nome}
                  </CardTitle>
                  <CardDescription className="text-[13px] text-slate-500 mt-0.5">
                    Cada curso pode ter ciclos próprios (ex: Turma Março/2026, Intensivo 2 Meses), sem depender de semestres fixos.
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                onClick={openCreateEditionModal}
                className="border-slate-200 bg-white text-[#004B87] hover:bg-[#004B87]/5 hover:border-[#004B87]/35 font-medium text-[13px] rounded-xl h-9 px-3.5 shrink-0"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Novo Período / Edição
              </Button>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* Filtro/Seleção de escopo de regra */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedEditionId(null)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-all ${
                    selectedEditionId === null
                      ? "bg-[#004B87] text-white border-[#004B87] shadow-xs"
                      : "bg-slate-50/80 text-slate-600 border-slate-200/90 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  Padrão Geral do Curso
                </button>

                {overview?.editions.map((ed) => {
                  const isActive = selectedEditionId === ed.id;
                  const meta = EDITION_STATUS_META[ed.status] || EDITION_STATUS_META.active;
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      onClick={() => setSelectedEditionId(ed.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs border transition-all inline-flex items-center gap-2 ${
                        isActive
                          ? "bg-[#004B87]/10 text-[#004B87] border-[#004B87]/40 font-semibold ring-1 ring-[#004B87]/15"
                          : "bg-white text-slate-600 border-slate-200/90 font-medium hover:border-slate-300 hover:text-slate-900"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full shrink-0 ${meta.dotClass}`} />
                      <span>{ed.name}</span>
                      {ed.duration_label && (
                        <span className="text-slate-400 font-normal">· {ed.duration_label}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Lista detalhada das edições do curso */}
              {overview && overview.editions.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 pt-1">
                  {overview.editions.map((ed) => {
                    const meta = EDITION_STATUS_META[ed.status] || EDITION_STATUS_META.active;
                    const linkedCount = overview.turmas.filter(
                      (t) => Number(t.edition_id) === ed.id
                    ).length;
                    const isSelected = selectedEditionId === ed.id;

                    return (
                      <div
                        key={ed.id}
                        onClick={() => setSelectedEditionId(ed.id)}
                        className={`rounded-xl border p-4 transition-all cursor-pointer ${
                          isSelected
                            ? "border-[#004B87]/45 bg-[#004B87]/[0.025] ring-1 ring-[#004B87]/15"
                            : "border-slate-200/80 bg-slate-50/40 hover:bg-slate-50/90 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-semibold text-sm text-slate-900 truncate">
                              {ed.name}
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {ed.duration_label || "Duração livre"}
                            </p>
                          </div>
                          <Badge className={`border shadow-none text-[11px] font-medium shrink-0 ${meta.className}`}>
                            {meta.label}
                          </Badge>
                        </div>

                        {ed.observations && (
                          <p className="text-xs text-slate-500 mt-2.5 line-clamp-2 leading-relaxed">
                            {ed.observations}
                          </p>
                        )}

                        <div className="mt-3.5 pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-slate-400" />
                            {linkedCount} {linkedCount === 1 ? "turma" : "turmas"}
                          </span>
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditEditionModal(ed)}
                              className="h-7 px-2 text-slate-500 hover:text-[#004B87] hover:bg-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyTurmaId === -ed.id}
                              onClick={() => handleDeleteEdition(ed)}
                              className="h-7 px-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-[13px] text-slate-500">
                  Este curso ainda não possui edições específicas. Pode criar edições acima (ex: “Turma Março/2026”) ou configurar diretamente o padrão geral abaixo.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Painel 2: Regra de Lançamento de Notas (Curso / Edição) */}
          <Card className="bg-white border-slate-200/80 shadow-sm rounded-2xl">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-100 text-[#004B87] flex items-center justify-center shrink-0 mt-0.5">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">
                    Períodos de Lançamento de Notas —{" "}
                    <span className="text-[#004B87]">
                      {selectedEdition ? selectedEdition.name : `Padrão de ${selectedCourse.nome}`}
                    </span>
                  </CardTitle>
                  <CardDescription className="text-[13px] text-slate-500 mt-0.5">
                    {selectedEdition
                      ? `Define o prazo padrão para todas as turmas associadas à edição "${selectedEdition.name}".`
                      : "Define o prazo padrão herdado automaticamente por todas as turmas deste curso sem exceção ativa."}
                  </CardDescription>
                </div>
              </div>
              <Button
                onClick={handleSaveCourseRules}
                disabled={isSavingRules || isLoadingOverview}
                className="bg-[#004B87] hover:bg-[#003A6B] text-white font-medium text-[13px] rounded-xl h-9 px-4 shadow-xs shrink-0"
              >
                {isSavingRules ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Guardar Prazos do {selectedEdition ? "Período" : "Curso"}
              </Button>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* Configuração da quantidade de avaliações deste curso */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2.5">
                    <Label className="text-xs font-medium text-slate-600 whitespace-nowrap">
                      Avaliações do curso
                    </Label>
                    <select
                      value={courseEvalCount}
                      onChange={(e) => setCourseEvalCount(Number(e.target.value))}
                      disabled={isSavingEvalConfig || isLoadingOverview}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#004B87]/20"
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? "Avaliação" : "Avaliações"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={courseHasFinal}
                      onChange={(e) => setCourseHasFinal(e.target.checked)}
                      disabled={isSavingEvalConfig || isLoadingOverview}
                      className="h-4 w-4 rounded border-slate-300 text-[#004B87] focus:ring-[#004B87]/20"
                    />
                    Inclui Avaliação Final
                  </label>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSaveCourseEvaluations}
                  disabled={isSavingEvalConfig || isLoadingOverview}
                  className="border-slate-200 bg-white text-[#004B87] hover:bg-[#004B87] hover:text-white hover:border-[#004B87] rounded-lg h-8 px-3 text-xs font-medium self-start md:self-auto transition-colors"
                >
                  {isSavingEvalConfig && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                  Aplicar estrutura ({courseEvalCount + (courseHasFinal ? 1 : 0)} no total)
                </Button>
              </div>

              {isLoadingOverview ? (
                <div className="py-8 flex items-center justify-center gap-2 text-slate-500 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin text-[#004B87]" />
                  <span>A carregar regras de lançamento…</span>
                </div>
              ) : (
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 ${
                    draftRules.length <= 3
                      ? "xl:grid-cols-3"
                      : draftRules.length === 4
                        ? "xl:grid-cols-4"
                        : "xl:grid-cols-5"
                  } gap-3`}
                >
                  {draftRules.map((rule) => {
                    const meta =
                      PERIOD_STATUS_META[rule.status] || PERIOD_STATUS_META.unconfigured;
                    return (
                      <div
                        key={rule.period_number}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 space-y-3 hover:border-slate-300/80 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13px] text-slate-800">
                            {getPeriodLabel(rule)}
                          </span>
                          <Badge className={`text-[10px] font-medium border shadow-none px-2 py-0.5 ${meta.className}`}>
                            {meta.label}
                          </Badge>
                        </div>

                        <div className="space-y-2.5">
                          <div>
                            <Label className="text-[11px] font-medium text-slate-500">
                              Início do lançamento
                            </Label>
                            <Input
                              type="date"
                              value={rule.start_date || ""}
                              onChange={(e) =>
                                handleDraftRuleChange(
                                  rule.period_number,
                                  "start_date",
                                  e.target.value
                                )
                              }
                              className="h-9 mt-1 bg-white border-slate-200 text-xs text-slate-700"
                            />
                          </div>
                          <div>
                            <Label className="text-[11px] font-medium text-slate-500">
                              Data limite
                            </Label>
                            <Input
                              type="date"
                              value={rule.end_date || ""}
                              onChange={(e) =>
                                handleDraftRuleChange(
                                  rule.period_number,
                                  "end_date",
                                  e.target.value
                                )
                              }
                              className="h-9 mt-1 bg-white border-slate-200 text-xs text-slate-700"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleDraftRuleChange(
                              rule.period_number,
                              "is_locked",
                              rule.is_locked ? 0 : 1
                            )
                          }
                          className={`w-full h-8 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
                            rule.is_locked
                              ? "bg-rose-50 text-rose-700 border-rose-200/80 hover:bg-rose-100/70"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/70"
                          }`}
                        >
                          {rule.is_locked ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              Bloqueado
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              Aberto no prazo
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Painel 3: Turmas do Curso & Exceções de Atraso */}
          <Card className="bg-white border-slate-200/80 shadow-sm rounded-2xl">
            <CardHeader className="pb-4 border-b border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-lg bg-slate-100 text-[#004B87] flex items-center justify-center shrink-0 mt-0.5">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">
                      Turmas do Curso & Exceções por Atraso
                    </CardTitle>
                    <CardDescription className="text-[13px] text-slate-500 mt-0.5">
                      As turmas herdam os prazos definidos acima. Caso alguma esteja em atraso, abra uma exceção individual para prorrogar o lançamento.
                    </CardDescription>
                  </div>
                </div>
                <Badge className="bg-slate-100 text-slate-700 border border-slate-200/80 shadow-none font-medium text-xs self-start sm:self-center">
                  {overview?.turmas.length ?? 0}{" "}
                  {overview?.turmas.length === 1 ? "turma listada" : "turmas listadas"}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {!overview || overview.turmas.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-[13px] text-slate-500">
                  Não existem turmas registadas para este curso/filtro no momento.
                </div>
              ) : (
                overview.turmas.map((turma) => {
                  const hasException = turma.active_exceptions_count > 0;
                  const isBusy = busyTurmaId === turma.id;
                  return (
                    <div
                      key={turma.id}
                      className={`rounded-xl border p-4 sm:p-5 transition-all ${
                        hasException
                          ? "border-amber-200 bg-amber-50/25"
                          : "border-slate-200/80 bg-white"
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-semibold text-[15px] text-slate-900">
                              {turma.nome}
                            </h4>
                            {turma.codigo && (
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                {turma.codigo}
                              </span>
                            )}
                            {hasException ? (
                              <Badge className="bg-amber-50 text-amber-800 border border-amber-200/80 shadow-none text-[11px] font-medium">
                                <AlertTriangle className="h-3 w-3 mr-1" />
                                {turma.active_exceptions_count}{" "}
                                {turma.active_exceptions_count === 1
                                  ? "exceção ativa"
                                  : "exceções ativas"}
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-none text-[11px] font-medium">
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                Segue o padrão
                              </Badge>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span>
                              Docente:{" "}
                              <span className="font-medium text-slate-700">
                                {turma.professor_nome || "Não atribuído"}
                              </span>
                            </span>
                            <span>
                              Turno:{" "}
                              <span className="font-medium text-slate-700 capitalize">
                                {turma.turno || "—"}
                              </span>
                            </span>
                            <span>
                              Estudantes:{" "}
                              <span className="font-medium text-slate-700 tabular-nums">
                                {turma.vagas_ocupadas}/{turma.capacidade_maxima}
                              </span>
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-slate-500">
                              Edição:
                            </span>
                            <select
                              value={turma.edition_id ? String(turma.edition_id) : ""}
                              disabled={isBusy}
                              onChange={(e) =>
                                handleAssignTurmaEdition(turma.id, e.target.value)
                              }
                              className="h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#004B87]/20"
                            >
                              <option value="">Padrão Geral do Curso</option>
                              {overview.editions.map((ed) => (
                                <option key={ed.id} value={ed.id}>
                                  {ed.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openExceptionModal(turma, 1)}
                            className="border-[#004B87]/30 bg-white text-[#004B87] hover:bg-[#004B87] hover:text-white rounded-xl h-9 text-xs font-medium transition-colors"
                          >
                            <ShieldAlert className="h-3.5 w-3.5 mr-1.5" />
                            Abrir Exceção
                          </Button>
                        </div>
                      </div>

                      {/* Estado efetivo de cada avaliação da turma */}
                      <div
                        className={`grid grid-cols-1 sm:grid-cols-2 ${
                          turma.effective_periods.length <= 3
                            ? "lg:grid-cols-3"
                            : turma.effective_periods.length === 4
                              ? "lg:grid-cols-4"
                              : "lg:grid-cols-5"
                        } gap-2.5 pt-4`}
                      >
                        {turma.effective_periods.map((p) => (
                          <div key={p.period_number} className="space-y-1.5">
                            {renderEffectiveBadge(p)}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openExceptionModal(turma, p.period_number)}
                                className="flex-1 text-[11px] font-medium text-[#004B87] hover:bg-[#004B87]/5 py-1 rounded-lg transition-colors"
                              >
                                {p.is_exception ? "Editar exceção" : "Prorrogar"}
                              </button>
                              {p.is_exception && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleClearException(turma, p.period_number)
                                  }
                                  title="Remover exceção e voltar ao padrão do curso"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg transition-colors"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Padrão
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Modal: Criar / Editar Período Independente (Edição) */}
      <Dialog
        open={editionModal.isOpen}
        onOpenChange={(open) => setEditionModal((prev) => ({ ...prev, isOpen: open }))}
      >
        <DialogContent className="sm:max-w-[480px] bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900 font-semibold">
              {editionModal.editing
                ? "Editar Período / Edição do Curso"
                : "Novo Período / Edição do Curso"}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-slate-500">
              Crie ciclos independentes para este curso (ex: “Turma Março/2026” ou “Intensivo 2 Meses”).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-medium text-slate-700">Nome do Período / Edição *</Label>
              <Input
                value={editionModal.name}
                onChange={(e) =>
                  setEditionModal((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Ex: Edição Março/2026 ou Intensivo 2 Meses"
                className="mt-1.5 bg-white border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium text-slate-700">Duração / Ritmo</Label>
                <Input
                  value={editionModal.duration_label}
                  onChange={(e) =>
                    setEditionModal((prev) => ({
                      ...prev,
                      duration_label: e.target.value,
                    }))
                  }
                  placeholder="Ex: 2 meses, 8 semanas"
                  className="mt-1.5 bg-white border-slate-200 text-sm"
                />
              </div>

              <div>
                <Label className="text-xs font-medium text-slate-700">Estado</Label>
                <select
                  value={editionModal.status}
                  onChange={(e) =>
                    setEditionModal((prev) => ({
                      ...prev,
                      status: e.target.value as EditionStatus,
                    }))
                  }
                  className="mt-1.5 w-full h-10 px-3 rounded-md border border-slate-200 bg-white text-sm text-slate-800"
                >
                  <option value="active">Ativo</option>
                  <option value="planned">Planeado</option>
                  <option value="closed">Encerrado</option>
                </select>
              </div>
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-700">Observações</Label>
              <Textarea
                value={editionModal.observations}
                onChange={(e) =>
                  setEditionModal((prev) => ({
                    ...prev,
                    observations: e.target.value,
                  }))
                }
                placeholder="Notas internas sobre esta edição..."
                rows={3}
                className="mt-1.5 bg-white border-slate-200 text-sm"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditionModal((prev) => ({ ...prev, isOpen: false }))}
              disabled={isSavingEdition}
              className="border-slate-200 text-slate-700"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveEdition}
              disabled={isSavingEdition}
              className="bg-[#004B87] hover:bg-[#003A6B] text-white font-medium"
            >
              {isSavingEdition && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {editionModal.editing ? "Guardar Alterações" : "Criar Edição"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Abrir / Editar Exceção para Turma em Atraso */}
      <Dialog
        open={exceptionModal.isOpen}
        onOpenChange={(open) => setExceptionModal((prev) => ({ ...prev, isOpen: open }))}
      >
        <DialogContent className="sm:max-w-[500px] bg-white">
          <DialogHeader>
            <DialogTitle className="text-slate-900 font-semibold flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-600" />
              Exceção de Lançamento — {exceptionModal.turma?.nome}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-slate-500">
              Abra uma janela específica para esta turma sem afetar as restantes turmas do curso.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-medium text-slate-700">Avaliação</Label>
              <select
                value={exceptionModal.period_number}
                onChange={(e) => handleExceptionPeriodChange(Number(e.target.value))}
                className="mt-1.5 w-full h-10 px-3 rounded-md border border-slate-200 bg-white text-sm font-medium text-slate-800"
              >
                {(exceptionModal.turma?.effective_periods ?? draftRules).map((p) => (
                  <option key={p.period_number} value={p.period_number}>
                    {getPeriodLabel(p, draftRules)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium text-slate-700">Nova Data de Início</Label>
                <Input
                  type="date"
                  value={exceptionModal.start_date}
                  onChange={(e) =>
                    setExceptionModal((prev) => ({ ...prev, start_date: e.target.value }))
                  }
                  className="mt-1.5 bg-white border-slate-200 text-sm"
                />
              </div>
              <div>
                <Label className="text-xs font-medium text-slate-700">Nova Data Limite *</Label>
                <Input
                  type="date"
                  value={exceptionModal.end_date}
                  onChange={(e) =>
                    setExceptionModal((prev) => ({ ...prev, end_date: e.target.value }))
                  }
                  className="mt-1.5 bg-white border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-medium text-slate-700">Motivo da Exceção / Atraso *</Label>
              <Textarea
                value={exceptionModal.exception_reason}
                onChange={(e) =>
                  setExceptionModal((prev) => ({
                    ...prev,
                    exception_reason: e.target.value,
                  }))
                }
                placeholder="Ex: Turma iniciou com 2 semanas de atraso ou reposição de aulas."
                rows={2}
                className="mt-1.5 bg-white border-slate-200 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setExceptionModal((prev) => ({
                  ...prev,
                  is_locked: prev.is_locked ? 0 : 1,
                }))
              }
              className={`w-full h-9 rounded-lg text-xs font-medium border flex items-center justify-center gap-2 transition-colors ${
                exceptionModal.is_locked
                  ? "bg-rose-50 text-rose-700 border-rose-200/80"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200/80"
              }`}
            >
              {exceptionModal.is_locked ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Manter Bloqueado
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Desbloqueado para Lançamento até a Data Limite
                </>
              )}
            </button>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setExceptionModal((prev) => ({ ...prev, isOpen: false }))}
              disabled={isSavingException}
              className="border-slate-200 text-slate-700"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveException}
              disabled={isSavingException}
              className="bg-[#004B87] hover:bg-[#003A6B] text-white font-medium"
            >
              {isSavingException && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Guardar Exceção
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AcademicCalendarManager;
