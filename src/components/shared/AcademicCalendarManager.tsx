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

const PERIOD_LABELS: Record<number, string> = {
  1: "1ª Avaliação",
  2: "2ª Avaliação",
  3: "3ª Avaliação",
  4: "4ª Avaliação",
  5: "Avaliação Final",
};

const EDITION_STATUS_META: Record<
  EditionStatus,
  { label: string; className: string }
> = {
  active: { label: "Ativo", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  planned: { label: "Planeado", className: "bg-blue-100 text-blue-800 border-blue-200" },
  closed: { label: "Encerrado", className: "bg-slate-100 text-slate-700 border-slate-200" },
};

const PERIOD_STATUS_META: Record<
  PeriodStatus,
  { label: string; className: string }
> = {
  open: { label: "Aberto", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  upcoming: { label: "Aguardando", className: "bg-blue-100 text-blue-800 border-blue-200" },
  expired: { label: "Prazo Expirado", className: "bg-red-100 text-red-800 border-red-200" },
  locked: { label: "Bloqueado", className: "bg-red-100 text-red-800 border-red-200" },
  unconfigured: { label: "Não configurado", className: "bg-slate-100 text-slate-600 border-slate-200" },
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
      setDraftRules(
        [1, 2, 3, 4, 5].map((num) => {
          const found = data.course_periods.find((p) => p.period_number === num);
          return (
            found ?? {
              period_number: num,
              start_date: null,
              end_date: null,
              is_locked: 0,
              status: "unconfigured",
            }
          );
        })
      );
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
          `${PERIOD_LABELS[rule.period_number]}: a data de início deve ser anterior à data limite.`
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
      toast.success(
        `Exceção aberta para ${exceptionModal.turma.nome} (${PERIOD_LABELS[exceptionModal.period_number]}).`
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
        className={`rounded-xl border p-2.5 text-xs transition-colors ${
          p.is_exception
            ? "border-amber-300 bg-amber-50/80"
            : "border-slate-200 bg-slate-50/70"
        }`}
      >
        <div className="flex items-center justify-between gap-1 mb-1">
          <span className="font-bold text-slate-800">{PERIOD_LABELS[p.period_number]}</span>
          <Badge className={`text-[10px] px-1.5 py-0 border ${statusMeta.className}`}>
            {statusMeta.label}
          </Badge>
        </div>

        <div className="text-[11px] text-slate-600 tabular-nums">
          {p.start_date || p.end_date
            ? `${formatDatePt(p.start_date)} → ${formatDatePt(p.end_date)}`
            : "Sem janela definida"}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-1">
          {p.is_exception ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800">
              <ShieldAlert className="h-3 w-3" />
              Exceção da Turma
            </span>
          ) : p.source === "edition" ? (
            <span className="text-[10px] font-medium text-[#004B87]">
              Padrão da Edição
            </span>
          ) : p.source === "course" ? (
            <span className="text-[10px] font-medium text-slate-500">
              Padrão do Curso
            </span>
          ) : (
            <span className="text-[10px] text-slate-400">
              {p.source === "turma" ? "Config. local" : "Sem regra"}
            </span>
          )}
        </div>

        {p.is_exception && p.exception_reason && (
          <p className="mt-1 text-[10px] text-amber-900/90 line-clamp-2 italic">
            “{p.exception_reason}”
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho + Seletor de Curso */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#004B87] to-[#002648] text-white flex items-center justify-center shadow-sm shrink-0">
              <CalendarDays className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#002648]">
                Calendário Académico Dinâmico
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Edições independentes por curso, janelas de lançamento de notas e exceções por atraso de turma.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="min-w-[260px]">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1 block">
                Curso Selecionado
              </Label>
              <select
                value={selectedCourseCode}
                onChange={(e) => handleSelectCourse(e.target.value)}
                disabled={isLoadingCourses || courses.length === 0}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#004B87]/30"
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
        <div className="bg-white rounded-2xl border border-slate-100 p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#004B87]" />
          <span>A carregar cursos e calendários…</span>
        </div>
      ) : !selectedCourse ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center text-slate-500">
          Nenhum curso encontrado para configurar.
        </div>
      ) : (
        <>
          {/* Painel 1: Períodos / Edições Independentes do Curso */}
          <Card className="border-slate-100 shadow-sm rounded-2xl">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
              <div>
                <CardTitle className="text-base font-bold text-[#002648] flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[#004B87]" />
                  Períodos / Edições do Curso — {selectedCourse.nome}
                </CardTitle>
                <CardDescription>
                  Cada curso pode ter edições ou ciclos próprios (ex: Turma Março/2026, Intensivo 2 Meses), sem depender de semestres fixos.
                </CardDescription>
              </div>
              <Button
                onClick={openCreateEditionModal}
                className="bg-[#004B87] hover:bg-[#003866] text-white rounded-xl shrink-0"
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Novo Período / Edição
              </Button>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Filtro/Seleção de escopo de regra */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedEditionId(null)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                    selectedEditionId === null
                      ? "bg-[#004B87] text-white border-[#004B87] shadow-sm"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  Padrão Geral do Curso (Todas as Edições)
                </button>

                {overview?.editions.map((ed) => {
                  const isActive = selectedEditionId === ed.id;
                  const meta = EDITION_STATUS_META[ed.status] || EDITION_STATUS_META.active;
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      onClick={() => setSelectedEditionId(ed.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
                        isActive
                          ? "bg-[#FDA803] text-[#0B2B60] border-[#FDA803] shadow-sm"
                          : "bg-white text-slate-700 border-slate-200 hover:border-[#004B87]/40"
                      }`}
                    >
                      <span>{ed.name}</span>
                      {ed.duration_label && (
                        <span className="opacity-75 font-medium">({ed.duration_label})</span>
                      )}
                      <span className={`px-1.5 py-0.5 rounded text-[10px] border ${meta.className}`}>
                        {meta.label}
                      </span>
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
                        className={`rounded-xl border p-4 transition-all ${
                          isSelected
                            ? "border-[#FDA803] bg-amber-50/40 shadow-sm"
                            : "border-slate-200 bg-slate-50/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-bold text-sm text-slate-800 truncate">
                              {ed.name}
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {ed.duration_label || "Duração livre"}
                            </p>
                          </div>
                          <Badge className={`border text-[10px] shrink-0 ${meta.className}`}>
                            {meta.label}
                          </Badge>
                        </div>

                        {ed.observations && (
                          <p className="text-xs text-slate-600 mt-2 line-clamp-2">
                            {ed.observations}
                          </p>
                        )}

                        <div className="mt-3 pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-600 flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-[#004B87]" />
                            {linkedCount} {linkedCount === 1 ? "turma" : "turmas"}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditEditionModal(ed)}
                              className="h-7 px-2 text-slate-600 hover:text-[#004B87]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyTurmaId === -ed.id}
                              onClick={() => handleDeleteEdition(ed)}
                              className="h-7 px-2 text-red-600 hover:text-red-700 hover:bg-red-50"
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
                <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                  Este curso ainda não possui edições específicas. Pode criar edições acima (ex: “Turma Março/2026”) ou configurar diretamente o padrão geral abaixo.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Painel 2: Regra de Lançamento de Notas (Curso / Edição) */}
          <Card className="border-slate-100 shadow-sm rounded-2xl">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
              <div>
                <CardTitle className="text-base font-bold text-[#002648] flex items-center gap-2">
                  <Clock className="h-5 w-5 text-[#004B87]" />
                  Períodos de Lançamento de Notas —{" "}
                  <span className="text-[#004B87]">
                    {selectedEdition ? selectedEdition.name : `Padrão de ${selectedCourse.nome}`}
                  </span>
                </CardTitle>
                <CardDescription>
                  {selectedEdition
                    ? `Define o prazo padrão para todas as turmas associadas à edição "${selectedEdition.name}".`
                    : "Define o prazo padrão herdado automaticamente por todas as turmas deste curso que não tenham regra própria nem exceção."}
                </CardDescription>
              </div>
              <Button
                onClick={handleSaveCourseRules}
                disabled={isSavingRules || isLoadingOverview}
                className="bg-gradient-to-r from-[#FDA803] to-[#FFC24D] hover:from-[#E89A00] hover:to-[#F5B33A] text-[#0B2B60] font-bold rounded-xl shrink-0"
              >
                {isSavingRules ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Guardar Prazos do {selectedEdition ? "Período" : "Curso"}
              </Button>
            </CardHeader>

            <CardContent>
              {isLoadingOverview ? (
                <div className="py-8 flex items-center justify-center gap-2 text-slate-500 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin text-[#004B87]" />
                  <span>A carregar regras de lançamento…</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                  {draftRules.map((rule) => {
                    const meta =
                      PERIOD_STATUS_META[rule.status] || PERIOD_STATUS_META.unconfigured;
                    return (
                      <div
                        key={rule.period_number}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-800">
                            {PERIOD_LABELS[rule.period_number]}
                          </span>
                          <Badge className={`text-[10px] border ${meta.className}`}>
                            {meta.label}
                          </Badge>
                        </div>

                        <div className="space-y-2">
                          <div>
                            <Label className="text-[10px] font-bold uppercase text-slate-500">
                              Início do Lançamento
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
                              className="h-9 mt-1 bg-white text-xs"
                            />
                          </div>
                          <div>
                            <Label className="text-[10px] font-bold uppercase text-slate-500">
                              Data Limite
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
                              className="h-9 mt-1 bg-white text-xs"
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
                          className={`w-full h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                            rule.is_locked
                              ? "bg-red-100 text-red-700 hover:bg-red-200"
                              : "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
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
                              Aberto no Prazo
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
          <Card className="border-slate-100 shadow-sm rounded-2xl">
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-bold text-[#002648] flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-[#004B87]" />
                    Turmas do Curso & Exceções por Atraso
                  </CardTitle>
                  <CardDescription>
                    Todas as turmas abaixo herdam os prazos acima. Caso alguma turma esteja em atraso, abra uma exceção individual para prorrogar o lançamento de notas.
                  </CardDescription>
                </div>
                <Badge className="bg-blue-50 text-[#004B87] border border-blue-200 self-start sm:self-center">
                  {overview?.turmas.length ?? 0}{" "}
                  {overview?.turmas.length === 1 ? "turma listada" : "turmas listadas"}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {!overview || overview.turmas.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                  Não existem turmas registadas para este curso/filtro no momento.
                </div>
              ) : (
                overview.turmas.map((turma) => {
                  const hasException = turma.active_exceptions_count > 0;
                  const isBusy = busyTurmaId === turma.id;
                  return (
                    <div
                      key={turma.id}
                      className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                        hasException
                          ? "border-amber-300 bg-amber-50/20"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-bold text-base text-slate-900">
                              {turma.nome}
                            </h4>
                            {turma.codigo && (
                              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                {turma.codigo}
                              </span>
                            )}
                            {hasException ? (
                              <Badge className="bg-amber-100 text-amber-800 border border-amber-300 text-xs">
                                <AlertTriangle className="h-3 w-3 mr-1" />
                                {turma.active_exceptions_count}{" "}
                                {turma.active_exceptions_count === 1
                                  ? "exceção ativa"
                                  : "exceções ativas"}
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs">
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                Segue o Padrão
                              </Badge>
                            )}
                          </div>

                          <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span>
                              Docente:{" "}
                              <strong className="text-slate-700">
                                {turma.professor_nome || "Não atribuído"}
                              </strong>
                            </span>
                            <span>
                              Turno:{" "}
                              <strong className="text-slate-700 capitalize">
                                {turma.turno || "—"}
                              </strong>
                            </span>
                            <span>
                              Estudantes:{" "}
                              <strong className="text-slate-700 tabular-nums">
                                {turma.vagas_ocupadas}/{turma.capacidade_maxima}
                              </strong>
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-500">
                              Edição:
                            </span>
                            <select
                              value={turma.edition_id ? String(turma.edition_id) : ""}
                              disabled={isBusy}
                              onChange={(e) =>
                                handleAssignTurmaEdition(turma.id, e.target.value)
                              }
                              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#004B87]/30"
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
                            onClick={() => openExceptionModal(turma, 1)}
                            className="bg-[#004B87] hover:bg-[#003866] text-white rounded-xl h-9"
                          >
                            <ShieldAlert className="h-4 w-4 mr-1.5" />
                            Abrir Exceção
                          </Button>
                        </div>
                      </div>

                      {/* Estado efetivo de cada avaliação da turma */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-4">
                        {turma.effective_periods.map((p) => (
                          <div key={p.period_number} className="space-y-1.5">
                            {renderEffectiveBadge(p)}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openExceptionModal(turma, p.period_number)}
                                className="flex-1 text-[11px] font-semibold text-[#004B87] hover:bg-blue-50 py-1 rounded-lg transition-colors"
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
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors"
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
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-[#002648]">
              {editionModal.editing
                ? "Editar Período / Edição do Curso"
                : "Novo Período / Edição do Curso"}
            </DialogTitle>
            <DialogDescription>
              Crie ciclos independentes para este curso (ex: “Turma Março/2026” ou “Intensivo 2 Meses”).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label>Nome do Período / Edição *</Label>
              <Input
                value={editionModal.name}
                onChange={(e) =>
                  setEditionModal((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Ex: Edição Março/2026 ou Intensivo 2 Meses"
                className="mt-1.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Duração / Ritmo</Label>
                <Input
                  value={editionModal.duration_label}
                  onChange={(e) =>
                    setEditionModal((prev) => ({
                      ...prev,
                      duration_label: e.target.value,
                    }))
                  }
                  placeholder="Ex: 2 meses, 8 semanas"
                  className="mt-1.5"
                />
              </div>

              <div>
                <Label>Estado</Label>
                <select
                  value={editionModal.status}
                  onChange={(e) =>
                    setEditionModal((prev) => ({
                      ...prev,
                      status: e.target.value as EditionStatus,
                    }))
                  }
                  className="mt-1.5 w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                >
                  <option value="active">Ativo</option>
                  <option value="planned">Planeado</option>
                  <option value="closed">Encerrado</option>
                </select>
              </div>
            </div>

            <div>
              <Label>Observações</Label>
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
                className="mt-1.5"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditionModal((prev) => ({ ...prev, isOpen: false }))}
              disabled={isSavingEdition}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveEdition}
              disabled={isSavingEdition}
              className="bg-[#004B87] hover:bg-[#003866] text-white"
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
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="text-[#002648] flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-600" />
              Exceção de Lançamento — {exceptionModal.turma?.nome}
            </DialogTitle>
            <DialogDescription>
              Abra uma janela específica para esta turma sem afetar as restantes turmas do curso.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label>Avaliação</Label>
              <select
                value={exceptionModal.period_number}
                onChange={(e) => handleExceptionPeriodChange(Number(e.target.value))}
                className="mt-1.5 w-full h-10 px-3 rounded-md border border-input bg-background text-sm font-medium"
              >
                {[1, 2, 3, 4, 5].map((num) => (
                  <option key={num} value={num}>
                    {PERIOD_LABELS[num]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Nova Data de Início</Label>
                <Input
                  type="date"
                  value={exceptionModal.start_date}
                  onChange={(e) =>
                    setExceptionModal((prev) => ({ ...prev, start_date: e.target.value }))
                  }
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label>Nova Data Limite *</Label>
                <Input
                  type="date"
                  value={exceptionModal.end_date}
                  onChange={(e) =>
                    setExceptionModal((prev) => ({ ...prev, end_date: e.target.value }))
                  }
                  className="mt-1.5"
                />
              </div>
            </div>

            <div>
              <Label>Motivo da Exceção / Atraso *</Label>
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
                className="mt-1.5"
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
              className={`w-full h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                exceptionModal.is_locked
                  ? "bg-red-100 text-red-700"
                  : "bg-emerald-100 text-emerald-700"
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
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveException}
              disabled={isSavingException}
              className="bg-[#FDA803] hover:bg-[#E89A00] text-[#0B2B60] font-bold"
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
