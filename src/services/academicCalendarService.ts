import { AxiosError } from 'axios';
import apiClient from '@/services/api';

export type PeriodStatus = 'open' | 'locked' | 'upcoming' | 'expired' | 'unconfigured';
export type EditionStatus = 'active' | 'planned' | 'closed';

export interface CourseEdition {
  id: number;
  course_id: string;
  name: string;
  duration_label?: string | null;
  status: EditionStatus;
  observations?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CourseEvaluationConfig {
  num_avaliacoes: number;
  tem_avaliacao_final: boolean;
}

export interface CourseGradePeriodRule {
  period_number: number;
  label: string;
  is_final: boolean;
  start_date: string | null;
  end_date: string | null;
  is_locked: number;
  status: PeriodStatus;
}

export interface EffectiveGradePeriod {
  period_number: number;
  label: string;
  is_final: boolean;
  start_date: string | null;
  end_date: string | null;
  is_locked: number;
  source: 'exception' | 'edition' | 'course' | 'turma' | 'none';
  is_exception: boolean;
  exception_reason: string | null;
  granted_by?: number | null;
  status: PeriodStatus;
}

export interface TurmaWithEffectivePeriods {
  id: number;
  nome: string;
  codigo: string | null;
  curso_id: string | null;
  edition_id: number | null;
  edition_name: string | null;
  professor_id: number | null;
  professor_nome: string | null;
  turno: string | null;
  status: string | null;
  vagas_ocupadas: number;
  capacidade_maxima: number;
  effective_periods: EffectiveGradePeriod[];
  active_exceptions_count: number;
}

export interface CourseCalendarOverview {
  course_config: CourseEvaluationConfig;
  editions: CourseEdition[];
  course_periods: CourseGradePeriodRule[];
  turmas: TurmaWithEffectivePeriods[];
}

export interface SaveCoursePeriodInput {
  period_number: number;
  start_date: string | null;
  end_date: string | null;
  is_locked: number;
}

function getErrMsg(error: unknown, fallback: string): string {
  const axiosErr = error as AxiosError<{ message?: string }>;
  return axiosErr?.response?.data?.message || (error instanceof Error ? error.message : fallback);
}

class AcademicCalendarService {
  async getEditions(courseId?: string): Promise<CourseEdition[]> {
    try {
      const qs = courseId ? `&course_id=${encodeURIComponent(courseId)}` : '';
      const response = await apiClient.get<{ data?: CourseEdition[] }>(
        `/api/academic-calendar.php?action=editions${qs}`
      );
      return response.data?.data ?? [];
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao carregar edições do curso'));
    }
  }

  async getCourseOverview(
    courseId: string,
    editionId?: number | null
  ): Promise<CourseCalendarOverview> {
    try {
      const edParam =
        editionId !== undefined && editionId !== null ? `&edition_id=${editionId}` : '';
      const response = await apiClient.get<CourseCalendarOverview>(
        `/api/academic-calendar.php?action=course_overview&course_id=${encodeURIComponent(courseId)}${edParam}`
      );
      return {
        course_config: response.data?.course_config ?? {
          num_avaliacoes: 4,
          tem_avaliacao_final: true,
        },
        editions: response.data?.editions ?? [],
        course_periods: response.data?.course_periods ?? [],
        turmas: response.data?.turmas ?? [],
      };
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao carregar calendário do curso'));
    }
  }

  async getEffectiveGradePeriods(turmaId: number): Promise<EffectiveGradePeriod[]> {
    try {
      const response = await apiClient.get<{ data?: EffectiveGradePeriod[] }>(
        `/api/academic-calendar.php?action=effective_grade_periods&turma_id=${turmaId}`
      );
      return response.data?.data ?? [];
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao carregar regras de lançamento da turma'));
    }
  }

  async createEdition(payload: {
    course_id: string;
    name: string;
    duration_label?: string | null;
    status?: EditionStatus;
    observations?: string | null;
  }): Promise<CourseEdition> {
    try {
      const response = await apiClient.post<{ data: CourseEdition }>('/api/academic-calendar.php', {
        action: 'create_edition',
        ...payload,
      });
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao criar período/edição'));
    }
  }

  async updateEdition(payload: {
    id: number;
    name: string;
    duration_label?: string | null;
    status?: EditionStatus;
    observations?: string | null;
  }): Promise<CourseEdition> {
    try {
      const response = await apiClient.post<{ data: CourseEdition }>('/api/academic-calendar.php', {
        action: 'update_edition',
        ...payload,
      });
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao atualizar período/edição'));
    }
  }

  async deleteEdition(id: number): Promise<void> {
    try {
      await apiClient.post('/api/academic-calendar.php', {
        action: 'delete_edition',
        id,
      });
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao remover período/edição'));
    }
  }

  async assignTurmaEdition(turmaId: number, editionId: number | null): Promise<void> {
    try {
      await apiClient.post('/api/academic-calendar.php', {
        action: 'assign_turma_edition',
        turma_id: turmaId,
        edition_id: editionId,
      });
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao associar turma à edição'));
    }
  }

  async updateCourseEvaluations(payload: {
    course_id: string;
    num_avaliacoes: number;
    tem_avaliacao_final: boolean;
  }): Promise<CourseEvaluationConfig> {
    try {
      const response = await apiClient.post<{ data: CourseEvaluationConfig }>(
        '/api/academic-calendar.php',
        {
          action: 'update_course_evaluations',
          ...payload,
        }
      );
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao atualizar estrutura de avaliações do curso'));
    }
  }

  async saveCourseGradePeriods(payload: {
    course_id: string;
    edition_id?: number | null;
    periods: SaveCoursePeriodInput[];
  }): Promise<void> {
    try {
      await apiClient.post('/api/academic-calendar.php', {
        action: 'save_course_grade_periods',
        ...payload,
      });
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao guardar períodos de lançamento'));
    }
  }

  async saveTurmaException(payload: {
    turma_id: number;
    period_number: number;
    start_date?: string | null;
    end_date: string;
    is_locked?: number;
    exception_reason: string;
  }): Promise<void> {
    try {
      await apiClient.post('/api/academic-calendar.php', {
        action: 'save_turma_exception',
        ...payload,
      });
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao abrir exceção para a turma'));
    }
  }

  async clearTurmaException(turmaId: number, periodNumber: number): Promise<void> {
    try {
      await apiClient.post('/api/academic-calendar.php', {
        action: 'clear_turma_exception',
        turma_id: turmaId,
        period_number: periodNumber,
      });
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao remover exceção da turma'));
    }
  }
}

export default new AcademicCalendarService();
